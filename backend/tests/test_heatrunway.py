import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Ensure backend root is on sys.path and use an isolated test DB
BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
os.environ["DATABASE_URL"] = "sqlite:///./test_heatrunway.db"
os.environ["DEMO_MODE"] = "true"

from app.db.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.priority_service import evaluate_priority  # noqa: E402
from app.services.simulator_service import SimParams, run_simulation  # noqa: E402
from app.services.thermal_service import DISCLAIMER_TEXT, ThermalInput, estimate_heat_runway  # noqa: E402


@pytest.fixture(scope="module")
def client():
    db_file = Path("test_heatrunway.db")
    if db_file.exists():
        db_file.unlink()
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if db_file.exists():
        db_file.unlink()


def test_thermal_valid_cooling():
    res = estimate_heat_runway(
        ThermalInput(
            earlier_temp_c=19.2,
            latest_temp_c=18.4,
            elapsed_minutes=45.0,
            outdoor_temp_c=-12.0,
            target_temp_c=15.0,
        )
    )
    assert res.confidence == "HIGH"
    assert res.runway_low_min is not None and res.runway_high_min is not None
    assert 0 < res.runway_low_min < res.runway_high_min
    assert res.disclaimer == DISCLAIMER_TEXT


def test_thermal_insufficient_on_warming():
    res = estimate_heat_runway(
        ThermalInput(
            earlier_temp_c=18.0,
            latest_temp_c=18.5,
            elapsed_minutes=30.0,
            outdoor_temp_c=-10.0,
            target_temp_c=15.0,
        )
    )
    assert res.confidence == "INSUFFICIENT"
    assert res.runway_low_min is None
    assert res.runway_high_min is None
    assert res.disclaimer == DISCLAIMER_TEXT


def test_thermal_insufficient_on_missing_outdoor():
    res = estimate_heat_runway(
        ThermalInput(
            earlier_temp_c=19.0,
            latest_temp_c=18.0,
            elapsed_minutes=30.0,
            outdoor_temp_c=None,
            target_temp_c=15.0,
        )
    )
    assert res.confidence == "INSUFFICIENT"
    assert res.runway_low_min is None


def test_thermal_target_below_outdoor_returns_no_number():
    res = estimate_heat_runway(
        ThermalInput(
            earlier_temp_c=19.0,
            latest_temp_c=18.0,
            elapsed_minutes=30.0,
            outdoor_temp_c=5.0,
            target_temp_c=4.0,
        )
    )
    assert res.confidence == "INSUFFICIENT"
    assert res.runway_low_min is None


def test_thermal_already_below_threshold():
    res = estimate_heat_runway(
        ThermalInput(
            earlier_temp_c=15.5,
            latest_temp_c=14.8,
            elapsed_minutes=45.0,
            outdoor_temp_c=-10.0,
            target_temp_c=15.0,
        )
    )
    assert res.runway_low_min == 0.0
    assert res.runway_high_min == 0.0


def test_priority_immediate_danger_and_low_confidence():
    danger = evaluate_priority(
        runway_low_min=200.0,
        confidence="HIGH",
        estimated_response_min=20.0,
        has_backup_heat=True,
        immediate_danger=True,
        support_requested=True,
    )
    assert danger.priority_tier == "EMERGENCY_ESCALATION"
    assert danger.requires_human_review is True

    low_conf = evaluate_priority(
        runway_low_min=None,
        confidence="INSUFFICIENT",
        estimated_response_min=None,
        has_backup_heat=False,
        immediate_danger=False,
        support_requested=True,
    )
    assert low_conf.priority_tier == "URGENT_REVIEW"
    assert "SLACK_UNKNOWN_HUMAN_REVIEW" in low_conf.reason_codes


def test_simulator_determinism():
    r1 = run_simulation(SimParams(seed=123, num_households=10, num_volunteers=2, centre_capacity=8))
    r2 = run_simulation(SimParams(seed=123, num_households=10, num_volunteers=2, centre_capacity=8))
    assert r1 == r2
    assert "Synthetic simulation outputs only" in r1["synthetic_disclaimer"]


def test_end_to_end_workflow_and_concurrency_guards(client: TestClient):
    res_headers = {"X-Demo-User": "demo-resident"}
    coord_headers = {"X-Demo-User": "demo-coordinator"}
    vol_headers = {"X-Demo-User": "demo-volunteer"}

    # 1. Resident cannot access coordinator queue
    forbidden = client.get("/api/v1/coordinator/incidents", headers=res_headers)
    assert forbidden.status_code == 403

    # 2. Resident submits a request
    create_resp = client.post(
        "/api/v1/requests",
        headers=res_headers,
        json={
            "incident_type": "Power outage / Heating unavailable",
            "current_temp_c": 18.4,
            "earlier_temp_c": 19.2,
            "elapsed_minutes": 30,
            "outdoor_temp_c": -12.0,
            "target_temp_c": 15.0,
            "has_backup_heat": False,
            "insulation_context": "average",
            "request_type": "transport",
            "immediate_danger": False,
            "approximate_zone": "Demo Town North",
            "consent": True,
        },
    )
    assert create_resp.status_code == 201
    req_id = create_resp.json()["request"]["id"]

    # 3. Coordinator reviews & inspects candidates
    detail = client.get(f"/api/v1/coordinator/incidents/{req_id}", headers=coord_headers)
    assert detail.status_code == 200
    candidates = detail.json()["candidates"]
    vol_cand = next(c for c in candidates if c["candidate_type"] == "volunteer" and c["suitable"])
    centre_cand = next(c for c in candidates if c["candidate_type"] == "warming_centre" and c["suitable"])
    initial_cap = centre_cand["capacity_available"]

    # 4. Coordinator assigns volunteer + warming centre
    assign_resp = client.post(
        f"/api/v1/coordinator/incidents/{req_id}/assign",
        headers=coord_headers,
        json={"volunteer_id": vol_cand["candidate_id"], "centre_id": centre_cand["candidate_id"]},
    )
    assert assign_resp.status_code == 201
    assign_id = assign_resp.json()["assignment_id"]

    # Double-booking same request must fail with 409
    double_book = client.post(
        f"/api/v1/coordinator/incidents/{req_id}/assign",
        headers=coord_headers,
        json={"volunteer_id": vol_cand["candidate_id"]},
    )
    assert double_book.status_code == 409

    # Centre capacity decremented atomically
    centres_after = client.get("/api/v1/centres").json()["items"]
    updated_centre = next(c for c in centres_after if c["id"] == centre_cand["candidate_id"])
    assert updated_centre["capacity_available"] == initial_cap - 1

    # 5. Volunteer accepts and completes lifecycle
    assert client.post(f"/api/v1/assignments/{assign_id}/accept", headers=vol_headers).status_code == 200
    assert client.post(f"/api/v1/assignments/{assign_id}/status", headers=vol_headers, json={"status": "en_route"}).status_code == 200
    assert client.post(f"/api/v1/assignments/{assign_id}/status", headers=vol_headers, json={"status": "arrived"}).status_code == 200
    assert client.post(f"/api/v1/assignments/{assign_id}/status", headers=vol_headers, json={"status": "delivered"}).status_code == 200

    # 6. Resident confirms outcome & closes request
    confirm = client.post(
        f"/api/v1/requests/{req_id}/confirm",
        headers=res_headers,
        json={"outcome": "confirmed_safe_warm", "notes": "Warm at Northside Centre"},
    )
    assert confirm.status_code == 200
    assert confirm.json()["status"] == "confirmed_closed"


def test_role_escalation_prevention_and_auth_endpoints(client: TestClient):
    from app.core.security import _safe_signup_role

    assert _safe_signup_role("admin") == "resident"
    assert _safe_signup_role("coordinator") == "resident"
    assert _safe_signup_role("resource_manager") == "resident"
    assert _safe_signup_role("volunteer") == "volunteer"

    me = client.get("/api/v1/auth/me", headers={"X-Demo-User": "demo-resident"})
    assert me.status_code == 200
    assert me.json()["role"] == "resident"
    assert me.json()["is_demo"] is True

    # Unauthenticated request must fail with 401
    unauth = client.get("/api/v1/auth/me")
    assert unauth.status_code == 401
