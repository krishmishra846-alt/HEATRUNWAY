import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.db.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class Profile(Base):
    __tablename__ = "profiles"

    id = Column(String(36), primary_key=True, default=new_uuid)
    role = Column(String(32), nullable=False)
    display_name = Column(String(120), nullable=False)
    full_name = Column(String(120), nullable=True)
    email = Column(String(255), nullable=True)
    account_status = Column(String(32), nullable=False, default="active")
    approval_status = Column(String(32), nullable=False, default="approved")
    preferred_language = Column(String(16), nullable=False, default="en")
    avatar_url = Column(String(500), nullable=True)
    onboarding_completed = Column(Boolean, nullable=False, default=False)
    notification_prefs = Column(JSON, nullable=False, default=lambda: {"email": True, "in_app": True})
    verification_status = Column(String(32), nullable=False, default="unverified")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class Household(Base):
    __tablename__ = "households"

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_user_id = Column(String(36), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    pseudonym_code = Column(String(32), nullable=False, unique=True)
    approx_lat = Column(Float, nullable=True)
    approx_lon = Column(Float, nullable=True)
    approximate_zone = Column(String(120), nullable=False, default="Demo Town")
    consent_status = Column(Boolean, nullable=False, default=False)
    home_context = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    readings = relationship("TemperatureReading", back_populates="household", cascade="all, delete-orphan")
    estimates = relationship("HeatEstimate", back_populates="household", cascade="all, delete-orphan")
    requests = relationship("AssistanceRequest", back_populates="household", cascade="all, delete-orphan")


class TemperatureReading(Base):
    __tablename__ = "temperature_readings"

    id = Column(String(36), primary_key=True, default=new_uuid)
    household_id = Column(String(36), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    indoor_temp_c = Column(Float, nullable=False)
    recorded_at = Column(DateTime(timezone=True), nullable=False)
    source = Column(String(64), nullable=False, default="resident_manual")
    quality_flag = Column(String(32), nullable=False, default="valid")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    household = relationship("Household", back_populates="readings")


class OutageEvent(Base):
    __tablename__ = "outage_events"

    id = Column(String(36), primary_key=True, default=new_uuid)
    zone_name = Column(String(120), nullable=False)
    center_lat = Column(Float, nullable=True)
    center_lon = Column(Float, nullable=True)
    status = Column(String(32), nullable=False, default="active")
    source = Column(String(64), nullable=False, default="synthetic_demo")
    started_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    last_updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class HeatEstimate(Base):
    __tablename__ = "heat_estimates"

    id = Column(String(36), primary_key=True, default=new_uuid)
    household_id = Column(String(36), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    runway_low_min = Column(Float, nullable=True)
    runway_high_min = Column(Float, nullable=True)
    confidence = Column(String(32), nullable=False)
    assumptions_json = Column(JSON, nullable=False, default=list)
    inputs_used_json = Column(JSON, nullable=False, default=list)
    warnings_json = Column(JSON, nullable=False, default=list)
    explanation = Column(Text, nullable=False, default="")
    target_temp_c = Column(Float, nullable=False, default=15.0)
    outdoor_temp_c = Column(Float, nullable=True)
    inputs_hash = Column(String(64), nullable=False)
    calculated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    household = relationship("Household", back_populates="estimates")


class AssistanceRequest(Base):
    __tablename__ = "assistance_requests"

    id = Column(String(36), primary_key=True, default=new_uuid)
    reference_code = Column(String(32), nullable=False, unique=True)
    household_id = Column(String(36), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    estimate_id = Column(String(36), ForeignKey("heat_estimates.id", ondelete="SET NULL"), nullable=True)
    request_type = Column(String(32), nullable=False)
    status = Column(String(32), nullable=False, default="submitted", index=True)
    priority_tier = Column(String(32), nullable=False, default="URGENT_REVIEW")
    reason_codes = Column(JSON, nullable=False, default=list)
    intervention_slack_min = Column(Float, nullable=True)
    estimated_response_min = Column(Float, nullable=True)
    immediate_danger = Column(Boolean, nullable=False, default=False)
    consent = Column(Boolean, nullable=False, default=False)
    notes_minimized = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    household = relationship("Household", back_populates="requests")
    estimate = relationship("HeatEstimate")
    assignments = relationship("Assignment", back_populates="request", cascade="all, delete-orphan")


class WarmingCentre(Base):
    __tablename__ = "warming_centres"
    __table_args__ = (
        CheckConstraint("capacity_total >= 0", name="ck_centre_cap_total"),
        CheckConstraint("capacity_available >= 0", name="ck_centre_cap_avail_nonneg"),
        CheckConstraint("capacity_available <= capacity_total", name="ck_centre_cap_avail_max"),
    )

    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(120), nullable=False)
    lat = Column(Float, nullable=True)
    lon = Column(Float, nullable=True)
    zone_name = Column(String(120), nullable=False, default="Demo Town")
    capacity_total = Column(Integer, nullable=False)
    capacity_available = Column(Integer, nullable=False)
    accessibility_json = Column(JSON, nullable=False, default=dict)
    status = Column(String(32), nullable=False, default="verified")
    verified_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    resources = relationship("Resource", back_populates="centre", cascade="all, delete-orphan")


class Resource(Base):
    __tablename__ = "resources"
    __table_args__ = (CheckConstraint("quantity_available >= 0", name="ck_resource_qty_nonneg"),)

    id = Column(String(36), primary_key=True, default=new_uuid)
    centre_id = Column(String(36), ForeignKey("warming_centres.id", ondelete="CASCADE"), nullable=False, index=True)
    resource_type = Column(String(64), nullable=False)
    quantity_available = Column(Integer, nullable=False)
    unit = Column(String(32), nullable=False, default="units")
    verified_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    centre = relationship("WarmingCentre", back_populates="resources")


class Volunteer(Base):
    __tablename__ = "volunteers"

    id = Column(String(36), primary_key=True, default=new_uuid)
    profile_id = Column(String(36), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, unique=True)
    code_name = Column(String(32), nullable=False, unique=True)
    skills = Column(JSON, nullable=False, default=list)
    availability = Column(String(32), nullable=False, default="available")
    verification_state = Column(String(32), nullable=False, default="verified")
    approx_lat = Column(Float, nullable=True)
    approx_lon = Column(Float, nullable=True)
    zone_name = Column(String(120), nullable=False, default="Demo Town")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    profile = relationship("Profile")


class Assignment(Base):
    __tablename__ = "assignments"

    id = Column(String(36), primary_key=True, default=new_uuid)
    request_id = Column(String(36), ForeignKey("assistance_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    volunteer_id = Column(String(36), ForeignKey("volunteers.id", ondelete="SET NULL"), nullable=True, index=True)
    centre_id = Column(String(36), ForeignKey("warming_centres.id", ondelete="SET NULL"), nullable=True)
    status = Column(String(32), nullable=False, default="pending_acceptance")
    estimated_response_min = Column(Float, nullable=True)
    assigned_by = Column(String(36), ForeignKey("profiles.id"), nullable=False)
    outcome_notes = Column(Text, nullable=False, default="")
    assigned_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    accepted_at = Column(DateTime(timezone=True), nullable=True)
    en_route_at = Column(DateTime(timezone=True), nullable=True)
    arrived_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    request = relationship("AssistanceRequest", back_populates="assignments")
    volunteer = relationship("Volunteer")
    centre = relationship("WarmingCentre")


class CheckIn(Base):
    __tablename__ = "check_ins"

    id = Column(String(36), primary_key=True, default=new_uuid)
    household_id = Column(String(36), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    outcome = Column(String(64), nullable=False)
    actor_id = Column(String(36), ForeignKey("profiles.id"), nullable=False)
    notes_minimized = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=new_uuid)
    actor_id = Column(String(36), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(64), nullable=False)
    entity_type = Column(String(64), nullable=False, index=True)
    entity_id = Column(String(36), nullable=False, index=True)
    metadata_minimized = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
