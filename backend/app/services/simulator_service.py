import random
from dataclasses import dataclass
from typing import List

from app.services.thermal_service import ThermalInput, estimate_heat_runway


@dataclass
class SimParams:
    storm_severity: str = "severe"  # moderate | severe | extreme
    outage_duration_hours: int = 4
    num_households: int = 10
    num_volunteers: int = 2
    centre_capacity: int = 12
    seed: int = 42


def run_simulation(params: SimParams) -> dict:
    """
    Deterministic synthetic outage simulation comparing:
      A) First-come-first-served (FCFS) by arrival order
      B) HeatRunway Intervention Slack allocation (shortest slack + capability/capacity constraints)
    All outputs are synthetic. Never claims real-world lives saved.
    """
    rng = random.Random(params.seed)

    outdoor_temp = {"moderate": -6.0, "severe": -12.0, "extreme": -20.0}.get(params.storm_severity, -12.0)

    households = []
    for i in range(params.num_households):
        arrival_order = i
        t1 = round(rng.uniform(17.5, 21.0), 1)
        drop = round(rng.uniform(0.4, 2.2), 1)
        t2 = round(t1 - drop, 1)
        dt_min = rng.choice([30.0, 45.0, 60.0])
        target = 15.0
        est_response_min = round(rng.uniform(12.0, 35.0), 1)
        needs_transport = rng.random() < 0.45

        thermal = estimate_heat_runway(
            ThermalInput(
                earlier_temp_c=t1,
                latest_temp_c=t2,
                elapsed_minutes=dt_min,
                outdoor_temp_c=outdoor_temp,
                target_temp_c=target,
            )
        )
        runway_low = thermal.runway_low_min if thermal.runway_low_min is not None else 60.0
        slack = round(runway_low - est_response_min, 1)
        households.append(
            {
                "id": f"SIM-H{i+1:02d}",
                "arrival_order": arrival_order,
                "runway_low_min": runway_low,
                "estimated_response_min": est_response_min,
                "slack_min": slack,
                "needs_transport": needs_transport,
                "confidence": thermal.confidence,
            }
        )

    # Each volunteer can handle ~3 sequential tasks within the outage window, plus centre capacity
    max_volunteer_tasks = params.num_volunteers * max(1, params.outage_duration_hours)
    max_total_capacity = max_volunteer_tasks + params.centre_capacity

    def evaluate_strategy(ordered_households: List[dict]) -> dict:
        assigned = 0
        windows_met = 0
        unresolved = 0
        volunteer_tasks = 0
        centre_used = 0
        cumulative_time_by_vol = [0.0 for _ in range(max(1, params.num_volunteers))]

        for hh in ordered_households:
            if assigned >= max_total_capacity:
                unresolved += 1
                continue

            # Assign to least-loaded volunteer if within outage window, else warming centre if capacity remains
            assigned_this = False
            if params.num_volunteers > 0:
                min_idx = min(range(len(cumulative_time_by_vol)), key=lambda idx: cumulative_time_by_vol[idx])
                projected_arrival = cumulative_time_by_vol[min_idx] + hh["estimated_response_min"]
                if projected_arrival <= params.outage_duration_hours * 60:
                    cumulative_time_by_vol[min_idx] = projected_arrival + 15.0  # 15m on-site
                    volunteer_tasks += 1
                    assigned += 1
                    assigned_this = True
                    if projected_arrival <= hh["runway_low_min"]:
                        windows_met += 1

            if not assigned_this:
                if centre_used < params.centre_capacity:
                    centre_used += 1
                    assigned += 1
                    if hh["estimated_response_min"] <= hh["runway_low_min"]:
                        windows_met += 1
                else:
                    unresolved += 1

        avg_workload = round(volunteer_tasks / max(1, params.num_volunteers), 2)
        return {
            "requests_total": len(ordered_households),
            "requests_assigned": assigned,
            "intervention_windows_met": windows_met,
            "unresolved_requests": unresolved,
            "avg_volunteer_workload": avg_workload,
            "centre_capacity_remaining": max(0, params.centre_capacity - centre_used),
        }

    fcfs_order = sorted(households, key=lambda h: h["arrival_order"])
    slack_order = sorted(households, key=lambda h: (h["slack_min"], h["runway_low_min"]))

    return {
        "synthetic_disclaimer": "Synthetic simulation outputs only. Not a prediction of real-world outcomes or lives saved.",
        "seed": params.seed,
        "scenario": {
            "storm_severity": params.storm_severity,
            "assumed_outdoor_temp_c": outdoor_temp,
            "outage_duration_hours": params.outage_duration_hours,
            "num_households": params.num_households,
            "num_volunteers": params.num_volunteers,
            "centre_capacity": params.centre_capacity,
        },
        "first_come_first_served": evaluate_strategy(fcfs_order),
        "heatrunway_intervention_slack": evaluate_strategy(slack_order),
        "sample_households": households[:5],
    }
