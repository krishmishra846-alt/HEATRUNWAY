from dataclasses import dataclass
from typing import List, Optional

PRIORITY_RULE_VERSION = "v1.0"


@dataclass
class PriorityResult:
    priority_tier: str  # EMERGENCY_ESCALATION | URGENT_REVIEW | SCHEDULED | MONITOR
    intervention_slack_min: Optional[float]
    reason_codes: List[str]
    requires_human_review: bool
    rule_version: str = PRIORITY_RULE_VERSION


def evaluate_priority(
    runway_low_min: Optional[float],
    confidence: str,
    estimated_response_min: Optional[float],
    has_backup_heat: bool,
    immediate_danger: bool,
    support_requested: bool,
) -> PriorityResult:
    """
    Transparent, versioned priority and Intervention Slack evaluation.
    Intervention Slack = runway_low_min - estimated_response_min.
    Low confidence or missing response estimate ALWAYS triggers human review
    and can NEVER lower a case's priority.
    """
    reasons: List[str] = []

    if immediate_danger:
        reasons.append("IMMEDIATE_DANGER_REPORTED")
        reasons.append("EMERGENCY_GUIDANCE_TRIGGERED")
        slack = (
            round(runway_low_min - estimated_response_min, 1)
            if runway_low_min is not None and estimated_response_min is not None
            else None
        )
        return PriorityResult(
            priority_tier="EMERGENCY_ESCALATION",
            intervention_slack_min=slack,
            reason_codes=reasons,
            requires_human_review=True,
        )

    slack: Optional[float] = None
    if runway_low_min is not None and estimated_response_min is not None:
        slack = round(runway_low_min - estimated_response_min, 1)
    else:
        reasons.append("SLACK_UNKNOWN_HUMAN_REVIEW")

    if confidence in ("LOW", "INSUFFICIENT"):
        reasons.append(f"CONFIDENCE_{confidence}_VERIFICATION_REQUIRED")

    if not has_backup_heat:
        reasons.append("NO_BACKUP_HEAT")

    if support_requested:
        reasons.append("EXPLICIT_ASSISTANCE_REQUEST")

    # Urgent review rules
    is_short_runway = runway_low_min is not None and runway_low_min <= 90.0
    is_low_slack = slack is not None and slack <= 30.0

    if is_short_runway:
        reasons.append("SHORT_LOWER_BOUND_RUNWAY")
    if is_low_slack:
        reasons.append("LOW_OR_NEGATIVE_INTERVENTION_SLACK")

    if is_short_runway or is_low_slack or (confidence in ("LOW", "INSUFFICIENT") and not has_backup_heat):
        return PriorityResult(
            priority_tier="URGENT_REVIEW",
            intervention_slack_min=slack,
            reason_codes=reasons,
            requires_human_review=True,
        )

    if support_requested or (slack is not None and slack <= 120.0) or confidence in ("LOW", "INSUFFICIENT"):
        if slack is not None and slack <= 120.0:
            reasons.append("MODERATE_INTERVENTION_SLACK")
        return PriorityResult(
            priority_tier="SCHEDULED",
            intervention_slack_min=slack,
            reason_codes=reasons,
            requires_human_review=True,
        )

    reasons.append("SUFFICIENT_MARGIN_FOR_MONITORING")
    return PriorityResult(
        priority_tier="MONITOR",
        intervention_slack_min=slack,
        reason_codes=reasons,
        requires_human_review=False,
    )
