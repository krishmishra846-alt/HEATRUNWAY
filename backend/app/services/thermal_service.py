from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import json
import math
from typing import List, Optional


DISCLAIMER_TEXT = "Planning estimate only. Not a medical safety prediction or guarantee."

# Configurable prototype uncertainty half-widths (uncalibrated heuristic, explicitly documented)
UNCERTAINTY_BANDS = {
    "HIGH": 0.15,    # +/- 15%
    "MEDIUM": 0.25,  # +/- 25%
    "LOW": 0.35,     # +/- 35%
}


@dataclass
class ThermalInput:
    earlier_temp_c: float
    latest_temp_c: float
    elapsed_minutes: float
    outdoor_temp_c: Optional[float]
    target_temp_c: float
    outdoor_stale: bool = False
    has_backup_heat: bool = False
    insulation_context: Optional[str] = None


@dataclass
class ThermalResult:
    runway_low_min: Optional[float]
    runway_high_min: Optional[float]
    runway_point_min: Optional[float]
    tau_minutes: Optional[float]
    confidence: str  # HIGH | MEDIUM | LOW | INSUFFICIENT
    assumptions: List[str]
    inputs_used: List[str]
    warnings: List[str]
    explanation: str
    disclaimer: str
    inputs_hash: str
    calculated_at: datetime


def _hash_inputs(data: ThermalInput) -> str:
    payload = {
        "t1": round(data.earlier_temp_c, 3),
        "t2": round(data.latest_temp_c, 3),
        "dt_min": round(data.elapsed_minutes, 3),
        "tout": round(data.outdoor_temp_c, 3) if data.outdoor_temp_c is not None else None,
        "target": round(data.target_temp_c, 3),
        "outdoor_stale": data.outdoor_stale,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()


def _insufficient_result(
    data: ThermalInput,
    reason: str,
    warnings: List[str],
    inputs_used: List[str],
    assumptions: List[str],
) -> ThermalResult:
    return ThermalResult(
        runway_low_min=None,
        runway_high_min=None,
        runway_point_min=None,
        tau_minutes=None,
        confidence="INSUFFICIENT",
        assumptions=assumptions,
        inputs_used=inputs_used,
        warnings=warnings,
        explanation=f"Insufficient data to compute a reliable cooling runway: {reason} Request verification before planning.",
        disclaimer=DISCLAIMER_TEXT,
        inputs_hash=_hash_inputs(data),
        calculated_at=datetime.now(timezone.utc),
    )


def estimate_heat_runway(data: ThermalInput) -> ThermalResult:
    """
    Deterministic first-order indoor cooling model (internal time unit: minutes).
    T_in(t) = T_out + (T_0 - T_out) * exp(-t / tau)
    Note: Insulation labels are stored as context only and never used to invent a cooling rate.
    """
    now = datetime.now(timezone.utc)
    inputs_used = [
        f"Earlier indoor reading: {data.earlier_temp_c:.1f} °C",
        f"Latest indoor reading: {data.latest_temp_c:.1f} °C",
        f"Elapsed interval: {data.elapsed_minutes:.1f} minutes",
        f"Resident planning threshold: {data.target_temp_c:.1f} °C",
    ]
    if data.outdoor_temp_c is not None:
        inputs_used.append(f"Outdoor baseline: {data.outdoor_temp_c:.1f} °C")
    if data.insulation_context:
        inputs_used.append(f"Self-described insulation (context only): {data.insulation_context}")

    assumptions = [
        "First-order Newtonian cooling toward a constant assumed outdoor baseline (internal unit: minutes).",
        "No internal heat gains (appliances, occupants, solar) or sudden window/door openings during forecast window.",
        "Resident-selected threshold is a household planning target, not a medical or universal safety threshold.",
        "Prototype uncertainty band (+/-15% HIGH, +/-25% MEDIUM, +/-35% LOW) is an uncalibrated heuristic.",
    ]
    warnings: List[str] = []

    # 1. Validate elapsed time
    if data.elapsed_minutes <= 0 or math.isnan(data.elapsed_minutes):
        warnings.append("Elapsed time between readings must be positive.")
        return _insufficient_result(
            data, "Readings are not ordered with a positive elapsed interval.", warnings, inputs_used, assumptions
        )

    # 2. Validate outdoor baseline
    if data.outdoor_temp_c is None or math.isnan(data.outdoor_temp_c):
        warnings.append("Outdoor temperature baseline is missing.")
        return _insufficient_result(
            data, "Outdoor temperature baseline is unavailable.", warnings, inputs_used, assumptions
        )

    t1 = data.earlier_temp_c
    t2 = data.latest_temp_c
    dt = data.elapsed_minutes
    tout = data.outdoor_temp_c
    ttarget = data.target_temp_c

    if data.outdoor_stale:
        warnings.append("Outdoor temperature baseline is stale; uncertainty increased.")

    # 3. Validate physical domain (indoor readings must be above outdoor baseline)
    if t1 <= tout or t2 <= tout:
        warnings.append("Indoor temperature is at or below the assumed outdoor baseline.")
        return _insufficient_result(
            data, "Indoor readings must be above the outdoor baseline for cooling decay math.", warnings, inputs_used, assumptions
        )

    if ttarget <= tout:
        warnings.append("Selected planning threshold is at or below the outdoor baseline; exponential decay never reaches <= Tout.")
        return _insufficient_result(
            data, "Planning threshold is at or below outdoor baseline.", warnings, inputs_used, assumptions
        )

    # 4. Check for warming or flat readings
    if t2 >= t1:
        warnings.append("Indoor temperature is stable or warming between the two readings.")
        return _insufficient_result(
            data, "No cooling trend observed between readings (latest >= earlier).", warnings, inputs_used, assumptions
        )

    # 5. Compute decay rate k (per minute) and tau (minutes)
    ratio = (t2 - tout) / (t1 - tout)
    if ratio <= 0 or ratio >= 1:
        warnings.append("Cooling ratio is outside the valid physical domain (0, 1).")
        return _insufficient_result(
            data, "Invalid temperature decay ratio.", warnings, inputs_used, assumptions
        )

    k = -(1.0 / dt) * math.log(ratio)
    if k <= 0 or math.isnan(k) or math.isinf(k):
        warnings.append("Computed cooling rate k is non-positive or invalid.")
        return _insufficient_result(data, "Invalid cooling rate.", warnings, inputs_used, assumptions)

    tau_min = 1.0 / k

    # Implausibly fast cooling sanity check (e.g., tau < 15 min in a building)
    if tau_min < 15.0:
        warnings.append("Observed temperature drop is unusually rapid; verify thermometer placement and readings.")

    # 6. Check if already at or below target threshold
    if t2 <= ttarget:
        warnings.append("Latest indoor reading is already at or below your selected planning threshold.")
        return ThermalResult(
            runway_low_min=0.0,
            runway_high_min=0.0,
            runway_point_min=0.0,
            tau_minutes=round(tau_min, 2),
            confidence="HIGH" if dt >= 30 and not data.outdoor_stale else "MEDIUM",
            assumptions=assumptions,
            inputs_used=inputs_used,
            warnings=warnings,
            explanation=(
                f"Your latest indoor reading ({t2:.1f} °C) has already reached or fallen below your "
                f"selected planning threshold ({ttarget:.1f} °C)."
            ),
            disclaimer=DISCLAIMER_TEXT,
            inputs_hash=_hash_inputs(data),
            calculated_at=now,
        )

    # 7. Compute runway from latest reading T2 to Ttarget
    target_ratio = (ttarget - tout) / (t2 - tout)
    if target_ratio <= 0:
        warnings.append("Target ratio is non-positive.")
        return _insufficient_result(data, "Target temperature ratio invalid.", warnings, inputs_used, assumptions)

    runway_point = -(1.0 / k) * math.log(target_ratio)
    if runway_point < 0 or math.isnan(runway_point) or math.isinf(runway_point):
        warnings.append("Computed runway is invalid.")
        return _insufficient_result(data, "Runway computation fell outside valid bounds.", warnings, inputs_used, assumptions)

    # 8. Determine confidence level transparently
    temp_drop = t1 - t2
    if dt >= 45 and temp_drop >= 0.4 and not data.outdoor_stale and tau_min >= 15.0:
        confidence = "HIGH"
    elif dt >= 20 and temp_drop >= 0.2 and not data.outdoor_stale:
        confidence = "MEDIUM"
    else:
        confidence = "LOW"
        if dt < 20:
            warnings.append("Short interval (< 20 min) between readings reduces cooling-rate confidence.")
        if temp_drop < 0.2:
            warnings.append("Small temperature delta (< 0.2 °C) is sensitive to sensor noise.")

    band = UNCERTAINTY_BANDS[confidence]
    runway_low = max(0.0, round(runway_point * (1.0 - band), 1))
    runway_high = round(runway_point * (1.0 + band), 1)
    runway_point_rounded = round(runway_point, 1)

    if data.has_backup_heat:
        warnings.append("Backup heat was reported; actual cooling may be slower if backup heat remains active.")

    explanation = (
        f"Based on a {temp_drop:.1f} °C drop over {dt:.0f} minutes with an assumed {tout:.1f} °C outdoor baseline, "
        f"the first-order cooling time constant is ~{tau_min / 60:.1f} hours. "
        f"Estimated time to reach your {ttarget:.1f} °C planning threshold is {runway_low:.0f}–{runway_high:.0f} minutes "
        f"(point estimate {runway_point_rounded:.0f} min, {confidence} confidence)."
    )

    return ThermalResult(
        runway_low_min=runway_low,
        runway_high_min=runway_high,
        runway_point_min=runway_point_rounded,
        tau_minutes=round(tau_min, 2),
        confidence=confidence,
        assumptions=assumptions,
        inputs_used=inputs_used,
        warnings=warnings,
        explanation=explanation,
        disclaimer=DISCLAIMER_TEXT,
        inputs_hash=_hash_inputs(data),
        calculated_at=now,
    )
