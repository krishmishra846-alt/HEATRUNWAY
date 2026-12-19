import math
from dataclasses import dataclass
from typing import List, Optional

from app.db.models import Volunteer, WarmingCentre


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def estimate_travel_minutes(
    lat1: Optional[float],
    lon1: Optional[float],
    lat2: Optional[float],
    lon2: Optional[float],
    speed_kmh: float = 25.0,
    base_prep_min: float = 8.0,
) -> tuple[float, float]:
    """
    Explicitly approximate winter travel estimate (distance_km, estimated_minutes).
    Never presented as a guaranteed arrival time.
    """
    if None in (lat1, lon1, lat2, lon2):
        return 3.5, round(base_prep_min + (3.5 / speed_kmh) * 60.0, 1)
    dist = haversine_km(lat1, lon1, lat2, lon2)  # type: ignore[arg-type]
    est_min = base_prep_min + (dist / speed_kmh) * 60.0
    return round(dist, 2), round(est_min, 1)


@dataclass
class CandidateOption:
    candidate_type: str  # "volunteer" | "warming_centre"
    candidate_id: str
    label: str
    suitable: bool
    estimated_response_min: float
    distance_km: float
    status_badge: str
    reasons: List[str]
    capacity_available: Optional[int] = None


def rank_response_candidates(
    request_type: str,
    household_lat: Optional[float],
    household_lon: Optional[float],
    volunteers: List[Volunteer],
    centres: List[WarmingCentre],
    active_volunteer_loads: dict[str, int],
) -> List[CandidateOption]:
    """
    Filter and rank suitable volunteers and warming centres.
    Shows why each candidate appears and marks unsuitable ones clearly.
    """
    options: List[CandidateOption] = []

    needed_skill = {
        "transport": "transport",
        "welfare_check": "welfare_check",
        "supplies": "supplies",
        "emergency_flag": "welfare_check",
    }.get(request_type, "welfare_check")

    for vol in volunteers:
        skills = vol.skills or []
        has_skill = needed_skill in skills
        is_verified = vol.verification_state == "verified"
        is_avail = vol.availability == "available"
        workload = active_volunteer_loads.get(vol.id, 0)
        dist_km, est_min = estimate_travel_minutes(household_lat, household_lon, vol.approx_lat, vol.approx_lon)

        reasons = []
        if has_skill:
            reasons.append(f"Capability fit: {needed_skill.replace('_', ' ')}")
        else:
            reasons.append(f"Missing required capability: {needed_skill.replace('_', ' ')}")

        if is_avail:
            reasons.append("Currently marked available")
        else:
            reasons.append(f"Availability is '{vol.availability}'")

        if is_verified:
            reasons.append("Verification confirmed")
        else:
            reasons.append("Verification pending/unverified")

        reasons.append(f"Approx. {est_min:.0f} min travel ({dist_km:.1f} km, not guaranteed)")
        reasons.append(f"Active workload: {workload} task(s)")

        suitable = has_skill and is_avail and is_verified and workload < 2
        badge = "Available" if suitable else "Not suitable"

        options.append(
            CandidateOption(
                candidate_type="volunteer",
                candidate_id=vol.id,
                label=f"{vol.code_name} ({', '.join(skills) or 'general'})",
                suitable=suitable,
                estimated_response_min=est_min,
                distance_km=dist_km,
                status_badge=badge,
                reasons=reasons,
            )
        )

    for centre in centres:
        dist_km, est_min = estimate_travel_minutes(household_lat, household_lon, centre.lat, centre.lon)
        is_verified = centre.status == "verified"
        has_cap = centre.capacity_available > 0
        suitable = is_verified and has_cap and centre.status != "closed"

        reasons = [
            f"Centre status: {centre.status}",
            f"Confirmed available capacity: {centre.capacity_available}/{centre.capacity_total}",
            f"Approx. {est_min:.0f} min ({dist_km:.1f} km, not guaranteed)",
        ]
        if not is_verified:
            reasons.append("Capacity freshness is stale or needs check — confirm before directing resident")

        badge = "Verified" if suitable else ("Stale/Check" if has_cap else "Full/Closed")
        options.append(
            CandidateOption(
                candidate_type="warming_centre",
                candidate_id=centre.id,
                label=centre.name,
                suitable=suitable,
                estimated_response_min=est_min,
                distance_km=dist_km,
                status_badge=badge,
                reasons=reasons,
                capacity_available=centre.capacity_available,
            )
        )

    # Sort suitable candidates first, then by estimated response time
    options.sort(key=lambda c: (not c.suitable, c.estimated_response_min))
    return options
