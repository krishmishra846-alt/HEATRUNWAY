from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import logging
import random
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import and_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import AuthUser, get_current_user, rate_limit, require_roles
from app.db.database import Base, SessionLocal, engine, get_db
from app.db.models import (
    Assignment,
    AssistanceRequest,
    AuditLog,
    CheckIn,
    HeatEstimate,
    Household,
    OutageEvent,
    Profile,
    Resource,
    TemperatureReading,
    Volunteer,
    WarmingCentre,
)
from app.db.seed import seed_demo_data
from app.schemas import (
    AssignmentDeclineBody,
    AssignmentStatusBody,
    AssistanceRequestCreate,
    CentreCreateBody,
    CentreUpdateBody,
    CoordinatorAssignBody,
    CoordinatorReviewBody,
    OnboardingBody,
    ResidentConfirmBody,
    SimulatorRunBody,
    ThermalEstimateRequest,
    ThermalEstimateResponse,
    VolunteerApprovalBody,
    VolunteerAvailabilityBody,
)
from app.services.matching_service import estimate_travel_minutes, rank_response_candidates
from app.services.priority_service import evaluate_priority
from app.services.simulator_service import SimParams, run_simulation
from app.services.thermal_service import ThermalInput, estimate_heat_runway
from app.services.weather_service import fetch_weather

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("heatrunway")

ACTIVE_ASSIGNMENT_STATUSES = ("pending_acceptance", "accepted", "en_route", "arrived")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if settings.demo_mode:
            seed_demo_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="HeatRunway API",
    version="0.1.0",
    description="Winter emergency preparedness and community-assistance coordination API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _log_audit(
    db: Session,
    actor_id: Optional[str],
    action: str,
    entity_type: str,
    entity_id: str,
    metadata: Optional[dict] = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            metadata_minimized=metadata or {},
        )
    )


def _serialize_estimate(est: HeatEstimate) -> dict:
    return {
        "id": est.id,
        "household_id": est.household_id,
        "runway_low_min": est.runway_low_min,
        "runway_high_min": est.runway_high_min,
        "confidence": est.confidence,
        "assumptions": est.assumptions_json,
        "inputs_used": est.inputs_used_json,
        "warnings": est.warnings_json,
        "explanation": est.explanation,
        "target_temp_c": est.target_temp_c,
        "outdoor_temp_c": est.outdoor_temp_c,
        "calculated_at": est.calculated_at.isoformat(),
        "disclaimer": "Planning estimate only. Not a medical safety prediction or guarantee.",
    }


def _serialize_request_summary(req: AssistanceRequest) -> dict:
    hh = req.household
    est = req.estimate
    latest_reading = (
        sorted(hh.readings, key=lambda r: r.recorded_at, reverse=True)[0] if hh and hh.readings else None
    )
    active_assign = next((a for a in req.assignments if a.status in ACTIVE_ASSIGNMENT_STATUSES), None)
    return {
        "id": req.id,
        "reference_code": req.reference_code,
        "household_id": req.household_id,
        "pseudonym_code": hh.pseudonym_code if hh else req.reference_code,
        "approximate_zone": hh.approximate_zone if hh else "Demo Town",
        "approx_lat": hh.approx_lat if hh else None,
        "approx_lon": hh.approx_lon if hh else None,
        "request_type": req.request_type,
        "status": req.status,
        "priority_tier": req.priority_tier,
        "reason_codes": req.reason_codes,
        "intervention_slack_min": req.intervention_slack_min,
        "estimated_response_min": req.estimated_response_min,
        "immediate_danger": req.immediate_danger,
        "latest_indoor_temp_c": latest_reading.indoor_temp_c if latest_reading else None,
        "latest_reading_at": latest_reading.recorded_at.isoformat() if latest_reading else None,
        "estimate": _serialize_estimate(est) if est else None,
        "active_assignment_id": active_assign.id if active_assign else None,
        "active_assignment_status": active_assign.status if active_assign else None,
        "created_at": req.created_at.isoformat(),
        "updated_at": req.updated_at.isoformat(),
    }


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "heatrunway-api",
        "demo_mode": settings.demo_mode,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def _ensure_profile(db: Session, user: AuthUser) -> Profile:
    profile = db.query(Profile).filter(Profile.id == user.user_id).first()
    if not profile:
        safe_role = user.role if user.role in ("resident", "volunteer", "coordinator", "resource_manager", "admin") else "resident"
        approval = "pending_approval" if (safe_role == "volunteer" and not user.is_demo) else "approved"
        profile = Profile(
            id=user.user_id,
            role=safe_role,
            display_name=user.display_name,
            full_name=user.display_name,
            email=user.email,
            account_status="active",
            approval_status=approval,
            verification_status="pending" if approval == "pending_approval" else "verified",
            onboarding_completed=user.is_demo,
        )
        db.add(profile)
        db.flush()
        if safe_role == "volunteer":
            existing_vol = db.query(Volunteer).filter(Volunteer.profile_id == profile.id).first()
            if not existing_vol:
                db.add(
                    Volunteer(
                        profile_id=profile.id,
                        code_name=f"V-{profile.id[:4].upper()}",
                        skills=[],
                        availability="offline",
                        verification_state="pending" if approval == "pending_approval" else "verified",
                    )
                )
        db.commit()
        db.refresh(profile)
    return profile


@app.get("/api/v1/auth/me")
def get_auth_me(
    user: AuthUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _ensure_profile(db, user)
    vol = db.query(Volunteer).filter(Volunteer.profile_id == profile.id).first() if profile.role == "volunteer" else None
    return {
        "id": profile.id,
        "role": profile.role,
        "display_name": profile.display_name,
        "full_name": profile.full_name or profile.display_name,
        "email": profile.email or user.email,
        "account_status": profile.account_status,
        "approval_status": profile.approval_status,
        "onboarding_completed": profile.onboarding_completed,
        "preferred_language": profile.preferred_language,
        "notification_prefs": profile.notification_prefs,
        "is_demo": user.is_demo,
        "volunteer": (
            {
                "id": vol.id,
                "code_name": vol.code_name,
                "skills": vol.skills,
                "availability": vol.availability,
                "verification_state": vol.verification_state,
            }
            if vol
            else None
        ),
    }


@app.post("/api/v1/auth/onboarding")
def complete_onboarding(
    body: OnboardingBody,
    user: AuthUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _ensure_profile(db, user)
    if body.full_name:
        profile.full_name = body.full_name
        profile.display_name = body.full_name
    profile.preferred_language = body.preferred_language
    profile.notification_prefs = body.notification_prefs
    profile.onboarding_completed = True

    if profile.role == "volunteer":
        vol = db.query(Volunteer).filter(Volunteer.profile_id == profile.id).first()
        if not vol:
            vol = Volunteer(
                profile_id=profile.id,
                code_name=f"V-{profile.id[:4].upper()}",
                skills=body.skills,
                availability="offline" if profile.approval_status != "approved" else body.availability,
                verification_state="pending" if profile.approval_status != "approved" else "verified",
                zone_name=body.zone_name,
            )
            db.add(vol)
        else:
            vol.skills = body.skills
            vol.zone_name = body.zone_name
            if profile.approval_status == "approved":
                vol.availability = body.availability

    _log_audit(db, profile.id, "ONBOARDING_COMPLETED", "profile", profile.id, {"role": profile.role})
    db.commit()
    return {"status": "ok", "onboarding_completed": True, "approval_status": profile.approval_status}


@app.post("/api/v1/coordinator/volunteers/{volunteer_id}/approve")
def approve_volunteer(
    volunteer_id: str,
    body: VolunteerApprovalBody,
    user: AuthUser = Depends(require_roles("coordinator", "admin")),
    db: Session = Depends(get_db),
):
    vol = db.query(Volunteer).filter(Volunteer.id == volunteer_id).first()
    if not vol:
        raise HTTPException(status_code=404, detail="Volunteer not found")
    profile = db.query(Profile).filter(Profile.id == vol.profile_id).first()
    if profile:
        profile.approval_status = body.approval_status
        profile.verification_status = "verified" if body.approval_status == "approved" else "unverified"
    vol.verification_state = "verified" if body.approval_status == "approved" else "unverified"
    if body.approval_status == "approved" and vol.availability == "offline":
        vol.availability = "available"
    _log_audit(
        db,
        user.user_id,
        "VOLUNTEER_APPROVAL_UPDATED",
        "volunteer",
        vol.id,
        {"approval_status": body.approval_status},
    )
    db.commit()
    return {"id": vol.id, "approval_status": body.approval_status, "verification_state": vol.verification_state}


@app.get("/api/v1/weather")
async def get_weather(
    lat: float = Query(default=44.6488, ge=-90, le=90),
    lon: float = Query(default=-63.5752, ge=-180, le=180),
):
    return await fetch_weather(lat, lon)


@app.get("/api/v1/public/overview")
def get_public_overview(db: Session = Depends(get_db)):
    centres = db.query(WarmingCentre).all()
    outages = db.query(OutageEvent).all()
    return {
        "synthetic_data": settings.demo_mode,
        "outage_zones": [
            {
                "id": o.id,
                "zone_name": o.zone_name,
                "status": o.status,
                "center_lat": o.center_lat,
                "center_lon": o.center_lon,
                "last_updated_at": o.last_updated_at.isoformat(),
            }
            for o in outages
        ],
        "centres_count": len(centres),
        "verified_capacity_total": sum(c.capacity_available for c in centres if c.status == "verified"),
    }


@app.post("/api/v1/estimates/heat-runway", response_model=ThermalEstimateResponse)
def compute_heat_runway(
    body: ThermalEstimateRequest,
    _: None = Depends(rate_limit(max_requests=60, window_seconds=60)),
):
    result = estimate_heat_runway(
        ThermalInput(
            earlier_temp_c=body.earlier_temp_c,
            latest_temp_c=body.latest_temp_c,
            elapsed_minutes=body.elapsed_minutes,
            outdoor_temp_c=body.outdoor_temp_c,
            target_temp_c=body.target_temp_c,
            outdoor_stale=body.outdoor_stale,
            has_backup_heat=body.has_backup_heat,
            insulation_context=body.insulation_context,
        )
    )
    return ThermalEstimateResponse(
        runway_low_min=result.runway_low_min,
        runway_high_min=result.runway_high_min,
        runway_point_min=result.runway_point_min,
        tau_minutes=result.tau_minutes,
        confidence=result.confidence,
        assumptions=result.assumptions,
        inputs_used=result.inputs_used,
        warnings=result.warnings,
        explanation=result.explanation,
        disclaimer=result.disclaimer,
        calculated_at=result.calculated_at,
    )


@app.get("/api/v1/estimates/{estimate_id}")
def get_estimate(
    estimate_id: str,
    user: AuthUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    est = db.query(HeatEstimate).filter(HeatEstimate.id == estimate_id).first()
    if not est:
        raise HTTPException(status_code=404, detail="Estimate not found")
    if user.role == "resident" and est.household.owner_user_id != user.user_id:
        raise HTTPException(status_code=403, detail="Not authorized to view this estimate")
    readings = (
        db.query(TemperatureReading)
        .filter(TemperatureReading.household_id == est.household_id)
        .order_by(TemperatureReading.recorded_at.asc())
        .all()
    )
    return {
        **_serialize_estimate(est),
        "pseudonym_code": est.household.pseudonym_code,
        "home_context": est.household.home_context,
        "readings": [
            {"indoor_temp_c": r.indoor_temp_c, "recorded_at": r.recorded_at.isoformat(), "source": r.source}
            for r in readings[-10:]
        ],
    }


@app.post("/api/v1/requests", status_code=status.HTTP_201_CREATED)
def create_assistance_request(
    body: AssistanceRequestCreate,
    user: AuthUser = Depends(require_roles("resident", "coordinator")),
    db: Session = Depends(get_db),
    _: None = Depends(rate_limit(max_requests=20, window_seconds=60)),
):
    if not body.consent:
        raise HTTPException(status_code=400, detail="Explicit consent is required to submit a request.")

    now = datetime.now(timezone.utc)

    # Ensure profile exists
    profile = db.query(Profile).filter(Profile.id == user.user_id).first()
    if not profile:
        profile = Profile(
            id=user.user_id,
            role=user.role,
            display_name=user.display_name,
            verification_status="verified",
        )
        db.add(profile)
        db.flush()

    # Reuse or create resident's household
    household = db.query(Household).filter(Household.owner_user_id == user.user_id).first()
    if not household:
        code = f"HR-{random.randint(100, 999)}"
        household = Household(
            owner_user_id=user.user_id,
            pseudonym_code=code,
            approx_lat=body.approx_lat,
            approx_lon=body.approx_lon,
            approximate_zone=body.approximate_zone,
            consent_status=body.consent,
            home_context={
                "has_backup_heat": body.has_backup_heat,
                "insulation": body.insulation_context,
                "target_temp_c": body.target_temp_c,
                "incident_type": body.incident_type,
            },
        )
        db.add(household)
        db.flush()
    else:
        household.approximate_zone = body.approximate_zone
        household.approx_lat = body.approx_lat
        household.approx_lon = body.approx_lon
        household.consent_status = body.consent
        household.home_context = {
            "has_backup_heat": body.has_backup_heat,
            "insulation": body.insulation_context,
            "target_temp_c": body.target_temp_c,
            "incident_type": body.incident_type,
        }

    # Persist ordered readings
    t_earlier = now - timedelta(minutes=body.elapsed_minutes)
    r1 = TemperatureReading(
        household_id=household.id,
        indoor_temp_c=body.earlier_temp_c,
        recorded_at=t_earlier,
        source="resident_manual",
        quality_flag="valid",
    )
    r2 = TemperatureReading(
        household_id=household.id,
        indoor_temp_c=body.current_temp_c,
        recorded_at=now,
        source="resident_manual",
        quality_flag="valid",
    )
    db.add_all([r1, r2])
    db.flush()

    # Compute deterministic thermal estimate
    thermal = estimate_heat_runway(
        ThermalInput(
            earlier_temp_c=body.earlier_temp_c,
            latest_temp_c=body.current_temp_c,
            elapsed_minutes=body.elapsed_minutes,
            outdoor_temp_c=body.outdoor_temp_c,
            target_temp_c=body.target_temp_c,
            has_backup_heat=body.has_backup_heat,
            insulation_context=body.insulation_context,
        )
    )
    estimate = HeatEstimate(
        household_id=household.id,
        runway_low_min=thermal.runway_low_min,
        runway_high_min=thermal.runway_high_min,
        confidence=thermal.confidence,
        assumptions_json=thermal.assumptions,
        inputs_used_json=thermal.inputs_used,
        warnings_json=thermal.warnings,
        explanation=thermal.explanation,
        target_temp_c=body.target_temp_c,
        outdoor_temp_c=body.outdoor_temp_c,
        inputs_hash=thermal.inputs_hash,
        calculated_at=thermal.calculated_at,
    )
    db.add(estimate)
    db.flush()

    # Estimate nearest suitable response time for initial Intervention Slack
    volunteers = db.query(Volunteer).filter(Volunteer.availability == "available").all()
    if volunteers:
        est_mins = [
            estimate_travel_minutes(household.approx_lat, household.approx_lon, v.approx_lat, v.approx_lon)[1]
            for v in volunteers
        ]
        est_resp: Optional[float] = min(est_mins)
    else:
        est_resp = None

    prio = evaluate_priority(
        runway_low_min=thermal.runway_low_min,
        confidence=thermal.confidence,
        estimated_response_min=est_resp,
        has_backup_heat=body.has_backup_heat,
        immediate_danger=body.immediate_danger,
        support_requested=True,
    )

    ref_code = f"HR-{random.randint(100, 999)}"
    while db.query(AssistanceRequest).filter(AssistanceRequest.reference_code == ref_code).first():
        ref_code = f"HR-{random.randint(100, 999)}"

    req_status = "escalated_emergency" if body.immediate_danger else "submitted"
    req = AssistanceRequest(
        reference_code=ref_code,
        household_id=household.id,
        estimate_id=estimate.id,
        request_type=body.request_type,
        status=req_status,
        priority_tier=prio.priority_tier,
        reason_codes=prio.reason_codes,
        intervention_slack_min=prio.intervention_slack_min,
        estimated_response_min=est_resp,
        immediate_danger=body.immediate_danger,
        consent=body.consent,
        notes_minimized=body.notes_minimized,
    )
    db.add(req)
    db.flush()

    _log_audit(
        db,
        user.user_id,
        "REQUEST_CREATED",
        "assistance_request",
        req.id,
        {"reference_code": ref_code, "priority_tier": prio.priority_tier, "confidence": thermal.confidence},
    )
    db.commit()
    db.refresh(req)

    return {
        "request": _serialize_request_summary(req),
        "emergency_guidance": (
            "If you are in immediate physical danger, call local emergency services (911 / 112) immediately. "
            "HeatRunway has flagged this case for immediate human coordinator review."
            if body.immediate_danger
            else None
        ),
    }


@app.get("/api/v1/requests/mine")
def get_my_requests(
    user: AuthUser = Depends(require_roles("resident", "coordinator")),
    db: Session = Depends(get_db),
):
    households = db.query(Household).filter(Household.owner_user_id == user.user_id).all()
    hh_ids = [h.id for h in households]
    if not hh_ids:
        return {"items": [], "latest_reading": None, "latest_estimate": None}

    requests = (
        db.query(AssistanceRequest)
        .filter(AssistanceRequest.household_id.in_(hh_ids))
        .order_by(AssistanceRequest.created_at.desc())
        .all()
    )
    latest_reading = (
        db.query(TemperatureReading)
        .filter(TemperatureReading.household_id.in_(hh_ids))
        .order_by(TemperatureReading.recorded_at.desc())
        .first()
    )
    latest_est = (
        db.query(HeatEstimate)
        .filter(HeatEstimate.household_id.in_(hh_ids))
        .order_by(HeatEstimate.calculated_at.desc())
        .first()
    )
    return {
        "items": [_serialize_request_summary(r) for r in requests],
        "latest_reading": (
            {"indoor_temp_c": latest_reading.indoor_temp_c, "recorded_at": latest_reading.recorded_at.isoformat()}
            if latest_reading
            else None
        ),
        "latest_estimate": _serialize_estimate(latest_est) if latest_est else None,
    }


@app.post("/api/v1/requests/{request_id}/confirm")
def confirm_request_outcome(
    request_id: str,
    body: ResidentConfirmBody,
    user: AuthUser = Depends(require_roles("resident", "coordinator")),
    db: Session = Depends(get_db),
):
    req = db.query(AssistanceRequest).filter(AssistanceRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if user.role == "resident" and req.household.owner_user_id != user.user_id:
        raise HTTPException(status_code=403, detail="Not authorized to confirm this request")

    if body.outcome == "confirmed_safe_warm":
        req.status = "confirmed_closed"
    else:
        req.status = "in_review"
        req.priority_tier = "URGENT_REVIEW"

    db.add(
        CheckIn(
            household_id=req.household_id,
            outcome=body.outcome,
            actor_id=user.user_id,
            notes_minimized=body.notes,
        )
    )
    _log_audit(db, user.user_id, "RESIDENT_CONFIRMED_OUTCOME", "assistance_request", req.id, {"outcome": body.outcome})
    db.commit()
    return _serialize_request_summary(req)


@app.get("/api/v1/coordinator/incidents")
def list_coordinator_incidents(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: AuthUser = Depends(require_roles("coordinator", "resource_manager")),
    db: Session = Depends(get_db),
):
    query = db.query(AssistanceRequest)
    if status_filter:
        query = query.filter(AssistanceRequest.status == status_filter)
    if priority:
        query = query.filter(AssistanceRequest.priority_tier == priority)

    all_items = query.all()
    tier_rank = {"EMERGENCY_ESCALATION": 0, "URGENT_REVIEW": 1, "SCHEDULED": 2, "MONITOR": 3}

    def sort_key(r: AssistanceRequest):
        slack = r.intervention_slack_min if r.intervention_slack_min is not None else -9999.0
        return (tier_rank.get(r.priority_tier, 9), slack, r.created_at)

    sorted_items = sorted(all_items, key=sort_key)
    paged = sorted_items[offset : offset + limit]

    centres = db.query(WarmingCentre).all()
    volunteers = db.query(Volunteer).all()

    return {
        "total": len(sorted_items),
        "kpis": {
            "open_requests": sum(1 for r in all_items if r.status != "confirmed_closed"),
            "urgent_review": sum(1 for r in all_items if r.priority_tier in ("URGENT_REVIEW", "EMERGENCY_ESCALATION") and r.status != "confirmed_closed"),
            "volunteers_available": sum(1 for v in volunteers if v.availability == "available"),
            "shelter_capacity_available": sum(c.capacity_available for c in centres if c.status == "verified"),
        },
        "items": [_serialize_request_summary(r) for r in paged],
    }


@app.get("/api/v1/coordinator/incidents/{incident_id}")
def get_coordinator_incident_detail(
    incident_id: str,
    user: AuthUser = Depends(require_roles("coordinator", "resource_manager")),
    db: Session = Depends(get_db),
):
    req = db.query(AssistanceRequest).filter(AssistanceRequest.id == incident_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Incident not found")

    volunteers = db.query(Volunteer).all()
    centres = db.query(WarmingCentre).all()
    active_assignments = db.query(Assignment).filter(Assignment.status.in_(ACTIVE_ASSIGNMENT_STATUSES)).all()
    loads: dict[str, int] = {}
    for a in active_assignments:
        if a.volunteer_id:
            loads[a.volunteer_id] = loads.get(a.volunteer_id, 0) + 1

    candidates = rank_response_candidates(
        request_type=req.request_type,
        household_lat=req.household.approx_lat,
        household_lon=req.household.approx_lon,
        volunteers=volunteers,
        centres=centres,
        active_volunteer_loads=loads,
    )
    audits = (
        db.query(AuditLog)
        .filter(AuditLog.entity_id == req.id)
        .order_by(AuditLog.created_at.desc())
        .limit(20)
        .all()
    )

    return {
        "incident": _serialize_request_summary(req),
        "home_context": req.household.home_context,
        "notes_minimized": req.notes_minimized,
        "candidates": [
            {
                "candidate_type": c.candidate_type,
                "candidate_id": c.candidate_id,
                "label": c.label,
                "suitable": c.suitable,
                "estimated_response_min": c.estimated_response_min,
                "distance_km": c.distance_km,
                "status_badge": c.status_badge,
                "reasons": c.reasons,
                "capacity_available": c.capacity_available,
            }
            for c in candidates
        ],
        "audit_trail": [
            {
                "id": a.id,
                "action": a.action,
                "actor_id": a.actor_id,
                "metadata": a.metadata_minimized,
                "created_at": a.created_at.isoformat(),
            }
            for a in audits
        ],
    }


@app.post("/api/v1/coordinator/incidents/{incident_id}/review")
def review_incident(
    incident_id: str,
    body: CoordinatorReviewBody,
    user: AuthUser = Depends(require_roles("coordinator")),
    db: Session = Depends(get_db),
):
    req = db.query(AssistanceRequest).filter(AssistanceRequest.id == incident_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Incident not found")
    if req.status == "submitted":
        req.status = "in_review"
    _log_audit(
        db,
        user.user_id,
        "COORDINATOR_REVIEWED",
        "assistance_request",
        req.id,
        {"notes": body.notes, "mark_verified": body.mark_verified},
    )
    db.commit()
    return _serialize_request_summary(req)


@app.post("/api/v1/coordinator/incidents/{incident_id}/assign", status_code=status.HTTP_201_CREATED)
def assign_incident(
    incident_id: str,
    body: CoordinatorAssignBody,
    user: AuthUser = Depends(require_roles("coordinator")),
    db: Session = Depends(get_db),
):
    if not body.volunteer_id and not body.centre_id:
        raise HTTPException(status_code=400, detail="Select a volunteer or a warming centre.")

    req = db.query(AssistanceRequest).filter(AssistanceRequest.id == incident_id).with_for_update().first()
    if not req:
        raise HTTPException(status_code=404, detail="Incident not found")

    if req.status == "confirmed_closed":
        raise HTTPException(status_code=409, detail="Request is already closed.")

    existing_active = (
        db.query(Assignment)
        .filter(
            and_(
                Assignment.request_id == req.id,
                Assignment.status.in_(ACTIVE_ASSIGNMENT_STATUSES),
            )
        )
        .first()
    )
    if existing_active:
        raise HTTPException(status_code=409, detail="Request already has an active assignment.")

    est_resp = body.estimated_response_min
    if body.volunteer_id:
        vol = db.query(Volunteer).filter(Volunteer.id == body.volunteer_id).with_for_update().first()
        if not vol:
            raise HTTPException(status_code=404, detail="Volunteer not found")
        if vol.availability != "available":
            raise HTTPException(status_code=409, detail="Volunteer is not currently available.")
        if est_resp is None:
            _, est_resp = estimate_travel_minutes(req.household.approx_lat, req.household.approx_lon, vol.approx_lat, vol.approx_lon)

    if body.centre_id:
        centre = db.query(WarmingCentre).filter(WarmingCentre.id == body.centre_id).with_for_update().first()
        if not centre:
            raise HTTPException(status_code=404, detail="Warming centre not found")
        if centre.status == "closed":
            raise HTTPException(status_code=409, detail="Warming centre is closed.")
        # Atomic decrement guard to prevent negative capacity under concurrency
        updated_rows = (
            db.query(WarmingCentre)
            .filter(and_(WarmingCentre.id == centre.id, WarmingCentre.capacity_available > 0))
            .update({WarmingCentre.capacity_available: WarmingCentre.capacity_available - 1})
        )
        if updated_rows == 0:
            raise HTTPException(status_code=409, detail="Warming centre has no available capacity.")
        if est_resp is None:
            _, est_resp = estimate_travel_minutes(req.household.approx_lat, req.household.approx_lon, centre.lat, centre.lon)

    assignment = Assignment(
        request_id=req.id,
        volunteer_id=body.volunteer_id,
        centre_id=body.centre_id,
        status="pending_acceptance" if body.volunteer_id else "accepted",
        estimated_response_min=est_resp,
        assigned_by=user.user_id,
    )
    db.add(assignment)
    req.status = "assigned"
    req.estimated_response_min = est_resp
    if req.estimate and req.estimate.runway_low_min is not None and est_resp is not None:
        req.intervention_slack_min = round(req.estimate.runway_low_min - est_resp, 1)

    db.flush()
    _log_audit(
        db,
        user.user_id,
        "COORDINATOR_ASSIGNED",
        "assistance_request",
        req.id,
        {"assignment_id": assignment.id, "volunteer_id": body.volunteer_id, "centre_id": body.centre_id},
    )
    db.commit()
    return {
        "assignment_id": assignment.id,
        "status": assignment.status,
        "estimated_response_min": assignment.estimated_response_min,
        "request_status": req.status,
    }


@app.get("/api/v1/coordinator/volunteers")
def list_volunteers(
    user: AuthUser = Depends(require_roles("coordinator", "resource_manager")),
    db: Session = Depends(get_db),
):
    vols = db.query(Volunteer).all()
    active_assignments = db.query(Assignment).filter(Assignment.status.in_(ACTIVE_ASSIGNMENT_STATUSES)).all()
    loads: dict[str, int] = {}
    for a in active_assignments:
        if a.volunteer_id:
            loads[a.volunteer_id] = loads.get(a.volunteer_id, 0) + 1
    return {
        "items": [
            {
                "id": v.id,
                "code_name": v.code_name,
                "skills": v.skills,
                "availability": v.availability,
                "verification_state": v.verification_state,
                "zone_name": v.zone_name,
                "active_tasks": loads.get(v.id, 0),
                "updated_at": v.updated_at.isoformat(),
            }
            for v in vols
        ]
    }


@app.get("/api/v1/volunteer/tasks")
def get_volunteer_tasks(
    user: AuthUser = Depends(require_roles("volunteer", "coordinator")),
    db: Session = Depends(get_db),
):
    vol = db.query(Volunteer).filter(Volunteer.profile_id == user.user_id).first()
    if not vol:
        return {"volunteer": None, "items": []}

    assignments = (
        db.query(Assignment)
        .filter(Assignment.volunteer_id == vol.id)
        .order_by(Assignment.assigned_at.desc())
        .all()
    )
    items = []
    for a in assignments:
        req = a.request
        is_accepted = a.status in ("accepted", "en_route", "arrived", "delivered")
        items.append(
            {
                "id": a.id,
                "request_id": req.id,
                "reference_code": req.reference_code,
                "request_type": req.request_type,
                "status": a.status,
                "estimated_response_min": a.estimated_response_min,
                "approximate_zone": req.household.approximate_zone,
                # Minimum-necessary location only after acceptance
                "approx_lat": req.household.approx_lat if is_accepted else None,
                "approx_lon": req.household.approx_lon if is_accepted else None,
                "destination_centre": a.centre.name if a.centre else "Resident zone",
                "instructions": f"Provide {req.request_type.replace('_', ' ')} for {req.reference_code}. Do not expose resident details.",
                "assigned_at": a.assigned_at.isoformat(),
            }
        )
    return {
        "volunteer": {
            "id": vol.id,
            "code_name": vol.code_name,
            "availability": vol.availability,
            "skills": vol.skills,
        },
        "items": items,
    }


@app.patch("/api/v1/volunteer/availability")
def update_volunteer_availability(
    body: VolunteerAvailabilityBody,
    user: AuthUser = Depends(require_roles("volunteer")),
    db: Session = Depends(get_db),
):
    vol = db.query(Volunteer).filter(Volunteer.profile_id == user.user_id).first()
    if not vol:
        raise HTTPException(status_code=404, detail="Volunteer profile not found")
    vol.availability = body.availability
    _log_audit(db, user.user_id, "VOLUNTEER_AVAILABILITY_UPDATED", "volunteer", vol.id, {"availability": body.availability})
    db.commit()
    return {"id": vol.id, "availability": vol.availability}


def _get_authorized_assignment(assignment_id: str, user: AuthUser, db: Session) -> Assignment:
    assign = db.query(Assignment).filter(Assignment.id == assignment_id).first()
    if not assign:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if user.role == "volunteer":
        profile = db.query(Profile).filter(Profile.id == user.user_id).first()
        if profile and profile.approval_status != "approved":
            raise HTTPException(status_code=403, detail="Volunteer application is pending coordinator approval.")
        vol = db.query(Volunteer).filter(Volunteer.profile_id == user.user_id).first()
        if not vol or assign.volunteer_id != vol.id:
            raise HTTPException(status_code=403, detail="Not authorized for this assignment")
    return assign


@app.post("/api/v1/assignments/{assignment_id}/accept")
def accept_assignment(
    assignment_id: str,
    user: AuthUser = Depends(require_roles("volunteer", "coordinator")),
    db: Session = Depends(get_db),
):
    assign = _get_authorized_assignment(assignment_id, user, db)
    if assign.status != "pending_acceptance":
        raise HTTPException(status_code=409, detail=f"Cannot accept assignment in status '{assign.status}'")
    now = datetime.now(timezone.utc)
    assign.status = "accepted"
    assign.accepted_at = now
    _log_audit(db, user.user_id, "ASSIGNMENT_ACCEPTED", "assistance_request", assign.request_id, {"assignment_id": assign.id})
    db.commit()
    return {"id": assign.id, "status": assign.status}


@app.post("/api/v1/assignments/{assignment_id}/decline")
def decline_assignment(
    assignment_id: str,
    body: AssignmentDeclineBody,
    user: AuthUser = Depends(require_roles("volunteer", "coordinator")),
    db: Session = Depends(get_db),
):
    assign = _get_authorized_assignment(assignment_id, user, db)
    if assign.status not in ("pending_acceptance", "accepted"):
        raise HTTPException(status_code=409, detail=f"Cannot decline assignment in status '{assign.status}'")
    assign.status = "declined"
    assign.outcome_notes = body.reason
    assign.request.status = "in_review"
    _log_audit(db, user.user_id, "ASSIGNMENT_DECLINED", "assistance_request", assign.request_id, {"reason": body.reason})
    db.commit()
    return {"id": assign.id, "status": assign.status, "request_status": assign.request.status}


@app.post("/api/v1/assignments/{assignment_id}/status")
def update_assignment_status(
    assignment_id: str,
    body: AssignmentStatusBody,
    user: AuthUser = Depends(require_roles("volunteer", "coordinator")),
    db: Session = Depends(get_db),
):
    assign = _get_authorized_assignment(assignment_id, user, db)
    allowed = {
        "accepted": ("en_route", "unsuccessful"),
        "en_route": ("arrived", "unsuccessful"),
        "arrived": ("delivered", "unsuccessful"),
    }
    if body.status not in allowed.get(assign.status, ()):
        raise HTTPException(status_code=409, detail=f"Invalid transition from '{assign.status}' to '{body.status}'")

    now = datetime.now(timezone.utc)
    assign.status = body.status
    if body.notes:
        assign.outcome_notes = body.notes
    if body.status == "en_route":
        assign.en_route_at = now
        assign.request.status = "en_route"
    elif body.status == "arrived":
        assign.arrived_at = now
        assign.request.status = "arrived"
    elif body.status == "delivered":
        assign.completed_at = now
        assign.request.status = "delivered"
        db.add(
            CheckIn(
                household_id=assign.request.household_id,
                outcome="delivered",
                actor_id=user.user_id,
                notes_minimized=body.notes,
            )
        )
    elif body.status == "unsuccessful":
        assign.completed_at = now
        assign.request.status = "in_review"
        db.add(
            CheckIn(
                household_id=assign.request.household_id,
                outcome="unsuccessful_attempt",
                actor_id=user.user_id,
                notes_minimized=body.notes,
            )
        )

    _log_audit(
        db,
        user.user_id,
        f"ASSIGNMENT_{body.status.upper()}",
        "assistance_request",
        assign.request_id,
        {"assignment_id": assign.id},
    )
    db.commit()
    return {"id": assign.id, "status": assign.status, "request_status": assign.request.status}


@app.get("/api/v1/centres")
def list_centres(db: Session = Depends(get_db)):
    centres = db.query(WarmingCentre).order_by(WarmingCentre.name.asc()).all()
    return {
        "items": [
            {
                "id": c.id,
                "name": c.name,
                "zone_name": c.zone_name,
                "lat": c.lat,
                "lon": c.lon,
                "capacity_total": c.capacity_total,
                "capacity_available": c.capacity_available,
                "accessibility_json": c.accessibility_json,
                "status": c.status,
                "verified_at": c.verified_at.isoformat(),
                "resources": [
                    {
                        "id": r.id,
                        "resource_type": r.resource_type,
                        "quantity_available": r.quantity_available,
                        "unit": r.unit,
                    }
                    for r in c.resources
                ],
            }
            for c in centres
        ]
    }


@app.post("/api/v1/centres", status_code=status.HTTP_201_CREATED)
def create_centre(
    body: CentreCreateBody,
    user: AuthUser = Depends(require_roles("coordinator", "resource_manager")),
    db: Session = Depends(get_db),
):
    if body.capacity_available > body.capacity_total:
        raise HTTPException(status_code=400, detail="Available capacity cannot exceed total capacity.")
    centre = WarmingCentre(
        name=body.name,
        zone_name=body.zone_name,
        lat=body.lat,
        lon=body.lon,
        capacity_total=body.capacity_total,
        capacity_available=body.capacity_available,
        accessibility_json=body.accessibility_json,
        status=body.status,
        verified_at=datetime.now(timezone.utc),
    )
    db.add(centre)
    db.flush()
    _log_audit(db, user.user_id, "CENTRE_CREATED", "warming_centre", centre.id, {"name": centre.name})
    db.commit()
    return {"id": centre.id, "name": centre.name, "status": centre.status}


@app.patch("/api/v1/centres/{centre_id}")
def update_centre(
    centre_id: str,
    body: CentreUpdateBody,
    user: AuthUser = Depends(require_roles("coordinator", "resource_manager")),
    db: Session = Depends(get_db),
):
    centre = db.query(WarmingCentre).filter(WarmingCentre.id == centre_id).first()
    if not centre:
        raise HTTPException(status_code=404, detail="Warming centre not found")
    new_total = body.capacity_total if body.capacity_total is not None else centre.capacity_total
    new_avail = body.capacity_available if body.capacity_available is not None else centre.capacity_available
    if new_avail > new_total:
        raise HTTPException(status_code=400, detail="Available capacity cannot exceed total capacity.")
    centre.capacity_total = new_total
    centre.capacity_available = new_avail
    if body.status is not None:
        centre.status = body.status
    if body.accessibility_json is not None:
        centre.accessibility_json = body.accessibility_json
    if body.verify_now:
        centre.verified_at = datetime.now(timezone.utc)
        if body.status is None and centre.status != "closed":
            centre.status = "verified"

    _log_audit(db, user.user_id, "CENTRE_UPDATED", "warming_centre", centre.id, {"capacity_available": new_avail, "status": centre.status})
    db.commit()
    return {"id": centre.id, "capacity_available": centre.capacity_available, "status": centre.status, "verified_at": centre.verified_at.isoformat()}


@app.post("/api/v1/simulator/run")
def run_simulator_endpoint(
    body: SimulatorRunBody,
    user: AuthUser = Depends(require_roles("coordinator", "resource_manager")),
):
    return run_simulation(
        SimParams(
            storm_severity=body.storm_severity,
            outage_duration_hours=body.outage_duration_hours,
            num_households=body.num_households,
            num_volunteers=body.num_volunteers,
            centre_capacity=body.centre_capacity,
            seed=body.seed,
        )
    )


@app.get("/api/v1/coordinator/reports")
def get_coordinator_reports(
    user: AuthUser = Depends(require_roles("coordinator", "resource_manager")),
    db: Session = Depends(get_db),
):
    reqs = db.query(AssistanceRequest).all()
    by_status: dict[str, int] = {}
    by_priority: dict[str, int] = {}
    for r in reqs:
        by_status[r.status] = by_status.get(r.status, 0) + 1
        by_priority[r.priority_tier] = by_priority.get(r.priority_tier, 0) + 1
    return {
        "disclaimer": "Operational counts only. Not a measure of real-world lives saved.",
        "total_requests": len(reqs),
        "by_status": by_status,
        "by_priority": by_priority,
    }
