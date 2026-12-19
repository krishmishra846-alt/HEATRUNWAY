from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.db.models import (
    AssistanceRequest,
    AuditLog,
    HeatEstimate,
    Household,
    OutageEvent,
    Profile,
    Resource,
    TemperatureReading,
    Volunteer,
    WarmingCentre,
)
from app.services.priority_service import evaluate_priority
from app.services.thermal_service import ThermalInput, estimate_heat_runway


def seed_demo_data(db: Session) -> None:
    """Idempotent deterministic synthetic seed for Demo Town."""
    if db.query(Profile).first() is not None:
        return

    now = datetime.now(timezone.utc)

    # 1. Profiles
    profiles = [
        Profile(
            id="00000000-0000-0000-0000-000000000101",
            role="resident",
            display_name="Krish (Demo Resident)",
            preferred_language="en",
            verification_status="verified",
        ),
        Profile(
            id="00000000-0000-0000-0000-000000000201",
            role="coordinator",
            display_name="Alex (Demo Coordinator)",
            preferred_language="en",
            verification_status="verified",
        ),
        Profile(
            id="00000000-0000-0000-0000-000000000301",
            role="volunteer",
            display_name="Volunteer V-02",
            preferred_language="en",
            verification_status="verified",
        ),
        Profile(
            id="00000000-0000-0000-0000-000000000302",
            role="volunteer",
            display_name="Volunteer V-05",
            preferred_language="en",
            verification_status="verified",
        ),
        Profile(
            id="00000000-0000-0000-0000-000000000401",
            role="resource_manager",
            display_name="Sam (Resource Manager)",
            preferred_language="en",
            verification_status="verified",
        ),
    ]
    for i in range(2, 11):
        profiles.append(
            Profile(
                id=f"00000000-0000-0000-0000-0000000001{i:02d}",
                role="resident",
                display_name=f"Synthetic Resident {i}",
                preferred_language="en",
                verification_status="verified",
            )
        )
    db.add_all(profiles)
    db.flush()

    # 2. Outage event
    db.add(
        OutageEvent(
            id="00000000-0000-0000-0000-000000000901",
            zone_name="Demo Town North & East",
            center_lat=44.651,
            center_lon=-63.579,
            status="active",
            source="synthetic_demo",
            started_at=now - timedelta(hours=2),
            last_updated_at=now - timedelta(minutes=10),
        )
    )

    # 3. Warming centres + resources
    centres = [
        WarmingCentre(
            id="00000000-0000-0000-0000-000000000501",
            name="Northside Centre",
            lat=44.656,
            lon=-63.584,
            zone_name="Demo Town North",
            capacity_total=16,
            capacity_available=12,
            accessibility_json={"wheelchair_access": True, "step_free_entry": True, "label": "Wheelchair access"},
            status="verified",
            verified_at=now - timedelta(minutes=15),
        ),
        WarmingCentre(
            id="00000000-0000-0000-0000-000000000502",
            name="Riverside Hall",
            lat=44.645,
            lon=-63.568,
            zone_name="Demo Town East",
            capacity_total=10,
            capacity_available=8,
            accessibility_json={"wheelchair_access": True, "step_free_entry": True, "label": "Step-free entry"},
            status="verified",
            verified_at=now - timedelta(minutes=30),
        ),
        WarmingCentre(
            id="00000000-0000-0000-0000-000000000503",
            name="East Hall",
            lat=44.649,
            lon=-63.560,
            zone_name="Demo Town East",
            capacity_total=8,
            capacity_available=6,
            accessibility_json={"wheelchair_access": False, "step_free_entry": False, "label": "Limited access"},
            status="check_needed",
            verified_at=now - timedelta(hours=2),
        ),
        WarmingCentre(
            id="00000000-0000-0000-0000-000000000504",
            name="South School",
            lat=44.638,
            lon=-63.582,
            zone_name="Demo Town South",
            capacity_total=20,
            capacity_available=0,
            accessibility_json={"wheelchair_access": True, "step_free_entry": True, "label": "Accessible"},
            status="stale",
            verified_at=now - timedelta(days=1),
        ),
    ]
    db.add_all(centres)
    db.flush()

    db.add_all(
        [
            Resource(centre_id=centres[0].id, resource_type="Blankets", quantity_available=18, unit="blankets", verified_at=now - timedelta(minutes=15)),
            Resource(centre_id=centres[1].id, resource_type="Water", quantity_available=24, unit="liters", verified_at=now - timedelta(minutes=30)),
            Resource(centre_id=centres[2].id, resource_type="Blankets", quantity_available=4, unit="blankets", verified_at=now - timedelta(hours=2)),
        ]
    )

    # 4. Volunteers
    volunteers = [
        Volunteer(
            id="00000000-0000-0000-0000-000000000601",
            profile_id="00000000-0000-0000-0000-000000000301",
            code_name="Volunteer V-02",
            skills=["transport", "welfare_check", "supplies"],
            availability="available",
            verification_state="verified",
            approx_lat=44.653,
            approx_lon=-63.578,
            zone_name="Demo Town North",
        ),
        Volunteer(
            id="00000000-0000-0000-0000-000000000602",
            profile_id="00000000-0000-0000-0000-000000000302",
            code_name="Volunteer V-05",
            skills=["welfare_check", "supplies"],
            availability="available",
            verification_state="verified",
            approx_lat=44.647,
            approx_lon=-63.572,
            zone_name="Demo Town East",
        ),
    ]
    db.add_all(volunteers)
    db.flush()

    # 5. 10 Synthetic households + readings + estimates + sample requests
    synthetic_specs = [
        ("HR-014", "00000000-0000-0000-0000-000000000101", 44.654, -63.581, "Demo Town North", 19.2, 18.4, 30.0, False, "average", "transport", 18.0, "in_review"),
        ("HR-021", "00000000-0000-0000-0000-000000000102", 44.650, -63.573, "Demo Town East", 18.8, 17.6, 40.0, False, "poor", "welfare_check", 16.0, "submitted"),
        ("HR-008", "00000000-0000-0000-0000-000000000103", 44.648, -63.585, "Demo Town West", 19.5, 18.9, 45.0, False, "average", "supplies", 22.0, "submitted"),
        ("HR-018", "00000000-0000-0000-0000-000000000104", 44.644, -63.574, "Demo Town South", 20.1, 19.5, 50.0, True, "good", "welfare_check", 20.0, "submitted"),
        ("HR-031", "00000000-0000-0000-0000-000000000105", 44.646, -63.567, "Demo Town East", 20.8, 20.4, 60.0, True, "good", "welfare_check", 18.0, "in_review"),
        ("HR-035", "00000000-0000-0000-0000-000000000106", 44.655, -63.571, "Demo Town North", 18.5, 18.4, 15.0, False, "unknown", "supplies", 24.0, "submitted"),
        ("HR-040", "00000000-0000-0000-0000-000000000107", 44.641, -63.579, "Demo Town South", 21.0, 20.7, 60.0, True, "good", "welfare_check", 20.0, "in_review"),
        ("HR-042", "00000000-0000-0000-0000-000000000108", 44.652, -63.588, "Demo Town West", 19.0, 18.2, 45.0, False, "poor", "transport", 25.0, "submitted"),
        ("HR-047", "00000000-0000-0000-0000-000000000109", 44.649, -63.565, "Demo Town East", 20.4, 20.0, 50.0, True, "average", "supplies", 19.0, "submitted"),
        ("HR-051", "00000000-0000-0000-0000-000000000110", 44.657, -63.577, "Demo Town North", 19.8, 19.1, 45.0, False, "average", "welfare_check", 17.0, "submitted"),
    ]

    for idx, (code, owner_id, lat, lon, zone, t1, t2, dt_min, backup, insul, req_type, est_resp, req_status) in enumerate(synthetic_specs):
        hh = Household(
            id=f"00000000-0000-0000-0000-0000000007{idx+1:02d}",
            owner_user_id=owner_id,
            pseudonym_code=code,
            approx_lat=lat,
            approx_lon=lon,
            approximate_zone=zone,
            consent_status=True,
            home_context={"has_backup_heat": backup, "insulation": insul, "target_temp_c": 15.0},
        )
        db.add(hh)
        db.flush()

        db.add_all(
            [
                TemperatureReading(
                    household_id=hh.id,
                    indoor_temp_c=t1,
                    recorded_at=now - timedelta(minutes=dt_min + 8),
                    source="synthetic_demo",
                    quality_flag="valid",
                ),
                TemperatureReading(
                    household_id=hh.id,
                    indoor_temp_c=t2,
                    recorded_at=now - timedelta(minutes=8),
                    source="synthetic_demo",
                    quality_flag="valid",
                ),
            ]
        )

        thermal = estimate_heat_runway(
            ThermalInput(
                earlier_temp_c=t1,
                latest_temp_c=t2,
                elapsed_minutes=dt_min,
                outdoor_temp_c=-12.0,
                target_temp_c=15.0,
                has_backup_heat=backup,
                insulation_context=insul,
            )
        )
        est = HeatEstimate(
            household_id=hh.id,
            runway_low_min=thermal.runway_low_min,
            runway_high_min=thermal.runway_high_min,
            confidence=thermal.confidence,
            assumptions_json=thermal.assumptions,
            inputs_used_json=thermal.inputs_used,
            warnings_json=thermal.warnings,
            explanation=thermal.explanation,
            target_temp_c=15.0,
            outdoor_temp_c=-12.0,
            inputs_hash=thermal.inputs_hash,
            calculated_at=now - timedelta(minutes=6),
        )
        db.add(est)
        db.flush()

        prio = evaluate_priority(
            runway_low_min=thermal.runway_low_min,
            confidence=thermal.confidence,
            estimated_response_min=est_resp,
            has_backup_heat=backup,
            immediate_danger=False,
            support_requested=True,
        )

        req = AssistanceRequest(
            reference_code=code,
            household_id=hh.id,
            estimate_id=est.id,
            request_type=req_type,
            status=req_status,
            priority_tier=prio.priority_tier,
            reason_codes=prio.reason_codes,
            intervention_slack_min=prio.intervention_slack_min,
            estimated_response_min=est_resp,
            immediate_danger=False,
            consent=True,
            notes_minimized="Synthetic demo outage scenario household.",
            created_at=now - timedelta(minutes=15 + idx * 3),
        )
        db.add(req)
        db.flush()

        db.add(
            AuditLog(
                actor_id=owner_id,
                action="DEMO_SEED_CREATED",
                entity_type="assistance_request",
                entity_id=req.id,
                metadata_minimized={"reference_code": code, "priority_tier": prio.priority_tier},
            )
        )

    db.commit()
