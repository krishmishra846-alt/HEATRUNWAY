from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel, Field


class ThermalEstimateRequest(BaseModel):
    earlier_temp_c: float = Field(..., ge=-40, le=50)
    latest_temp_c: float = Field(..., ge=-40, le=50)
    elapsed_minutes: float = Field(..., gt=0, le=1440)
    outdoor_temp_c: Optional[float] = Field(default=None, ge=-60, le=45)
    target_temp_c: float = Field(default=15.0, ge=-10, le=30)
    outdoor_stale: bool = False
    has_backup_heat: bool = False
    insulation_context: Optional[str] = Field(default=None, max_length=64)


class ThermalEstimateResponse(BaseModel):
    estimate_id: Optional[str] = None
    runway_low_min: Optional[float]
    runway_high_min: Optional[float]
    runway_point_min: Optional[float]
    tau_minutes: Optional[float]
    confidence: str
    assumptions: List[str]
    inputs_used: List[str]
    warnings: List[str]
    explanation: str
    disclaimer: str
    calculated_at: datetime


class AssistanceRequestCreate(BaseModel):
    incident_type: str = Field(..., min_length=2, max_length=64)
    current_temp_c: float = Field(..., ge=-40, le=50)
    earlier_temp_c: float = Field(..., ge=-40, le=50)
    elapsed_minutes: float = Field(..., gt=0, le=1440)
    outdoor_temp_c: Optional[float] = Field(default=-12.0, ge=-60, le=45)
    target_temp_c: float = Field(default=15.0, ge=-10, le=30)
    has_backup_heat: bool = False
    insulation_context: str = Field(default="average", pattern="^(poor|average|good|unknown)$")
    request_type: str = Field(..., pattern="^(welfare_check|transport|supplies|emergency_flag)$")
    immediate_danger: bool = False
    approximate_zone: str = Field(default="Demo Town North", max_length=120)
    approx_lat: Optional[float] = Field(default=44.6488, ge=-90, le=90)
    approx_lon: Optional[float] = Field(default=-63.5752, ge=-180, le=180)
    consent: bool
    notes_minimized: str = Field(default="", max_length=300)


class CoordinatorReviewBody(BaseModel):
    notes: str = Field(default="", max_length=500)
    mark_verified: bool = True


class CoordinatorAssignBody(BaseModel):
    volunteer_id: Optional[str] = None
    centre_id: Optional[str] = None
    estimated_response_min: Optional[float] = Field(default=None, ge=0, le=600)


class AssignmentStatusBody(BaseModel):
    status: str = Field(..., pattern="^(en_route|arrived|delivered|unsuccessful)$")
    notes: str = Field(default="", max_length=300)


class AssignmentDeclineBody(BaseModel):
    reason: str = Field(default="Unavailable", max_length=300)


class ResidentConfirmBody(BaseModel):
    outcome: str = Field(default="confirmed_safe_warm", pattern="^(confirmed_safe_warm|still_needs_help)$")
    notes: str = Field(default="", max_length=300)


class CentreCreateBody(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    zone_name: str = Field(default="Demo Town", max_length=120)
    lat: Optional[float] = Field(default=44.652, ge=-90, le=90)
    lon: Optional[float] = Field(default=-63.580, ge=-180, le=180)
    capacity_total: int = Field(..., ge=0, le=5000)
    capacity_available: int = Field(..., ge=0, le=5000)
    accessibility_json: dict[str, Any] = Field(default_factory=dict)
    status: str = Field(default="verified", pattern="^(verified|check_needed|stale|closed)$")


class CentreUpdateBody(BaseModel):
    capacity_total: Optional[int] = Field(default=None, ge=0, le=5000)
    capacity_available: Optional[int] = Field(default=None, ge=0, le=5000)
    status: Optional[str] = Field(default=None, pattern="^(verified|check_needed|stale|closed)$")
    accessibility_json: Optional[dict[str, Any]] = None
    verify_now: bool = True


class VolunteerAvailabilityBody(BaseModel):
    availability: str = Field(..., pattern="^(available|busy|offline)$")


class SimulatorRunBody(BaseModel):
    storm_severity: str = Field(default="severe", pattern="^(moderate|severe|extreme)$")
    outage_duration_hours: int = Field(default=4, ge=1, le=72)
    num_households: int = Field(default=10, ge=2, le=50)
    num_volunteers: int = Field(default=2, ge=0, le=20)
    centre_capacity: int = Field(default=12, ge=0, le=100)
    seed: int = Field(default=42, ge=0, le=100000)


class OnboardingBody(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    preferred_language: str = Field(default="en", max_length=16)
    notification_prefs: dict[str, bool] = Field(default_factory=lambda: {"email": True, "in_app": True})
    skills: list[str] = Field(default_factory=list)
    availability: str = Field(default="offline", pattern="^(available|busy|offline)$")
    zone_name: str = Field(default="Demo Town", max_length=120)


class VolunteerApprovalBody(BaseModel):
    approval_status: str = Field(..., pattern="^(approved|rejected)$")
