-- HeatRunway Initial Schema for Supabase PostgreSQL + PostGIS
-- All timestamps stored in UTC (timestamptz).
-- Synthetic/demo records must not contain real personal addresses in public outputs.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- 1. Profiles
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role TEXT NOT NULL CHECK (role IN ('resident', 'coordinator', 'volunteer', 'resource_manager', 'admin')),
    display_name TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en',
    verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'pending', 'verified')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Households
CREATE TABLE IF NOT EXISTS households (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    pseudonym_code TEXT NOT NULL UNIQUE,
    approximate_location GEOGRAPHY(Point, 4326),
    approximate_zone TEXT NOT NULL DEFAULT 'Demo Town',
    consent_status BOOLEAN NOT NULL DEFAULT FALSE,
    home_context JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_households_owner ON households(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_households_geo ON households USING GIST(approximate_location);

-- 3. Temperature Readings
CREATE TABLE IF NOT EXISTS temperature_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    indoor_temp_c DOUBLE PRECISION NOT NULL CHECK (indoor_temp_c BETWEEN -40 AND 50),
    recorded_at TIMESTAMPTZ NOT NULL,
    source TEXT NOT NULL DEFAULT 'resident_manual',
    quality_flag TEXT NOT NULL DEFAULT 'valid' CHECK (quality_flag IN ('valid', 'suspect', 'stale')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_readings_household_time ON temperature_readings(household_id, recorded_at DESC);

-- 4. Outage Events
CREATE TABLE IF NOT EXISTS outage_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    geography GEOGRAPHY(Polygon, 4326),
    zone_name TEXT NOT NULL,
    started_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'monitoring', 'restored')),
    source TEXT NOT NULL DEFAULT 'synthetic_demo',
    last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Heat Estimates
CREATE TABLE IF NOT EXISTS heat_estimates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    runway_low_min DOUBLE PRECISION,
    runway_high_min DOUBLE PRECISION,
    confidence TEXT NOT NULL CHECK (confidence IN ('HIGH', 'MEDIUM', 'LOW', 'INSUFFICIENT')),
    assumptions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    inputs_hash TEXT NOT NULL,
    calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_estimates_household_calc ON heat_estimates(household_id, calculated_at DESC);

-- 6. Assistance Requests
CREATE TABLE IF NOT EXISTS assistance_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_code TEXT NOT NULL UNIQUE,
    household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    estimate_id UUID REFERENCES heat_estimates(id) ON DELETE SET NULL,
    request_type TEXT NOT NULL CHECK (request_type IN ('welfare_check', 'transport', 'supplies', 'emergency_flag')),
    status TEXT NOT NULL DEFAULT 'submitted' CHECK (
        status IN ('submitted', 'in_review', 'assigned', 'en_route', 'arrived', 'delivered', 'unsuccessful', 'confirmed_closed', 'escalated_emergency')
    ),
    priority_tier TEXT NOT NULL DEFAULT 'URGENT_REVIEW' CHECK (priority_tier IN ('EMERGENCY_ESCALATION', 'URGENT_REVIEW', 'SCHEDULED', 'MONITOR')),
    reason_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
    intervention_slack_min DOUBLE PRECISION,
    consent BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_requests_status ON assistance_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_household ON assistance_requests(household_id);

-- 7. Warming Centres
CREATE TABLE IF NOT EXISTS warming_centres (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    geolocation GEOGRAPHY(Point, 4326),
    zone_name TEXT NOT NULL DEFAULT 'Demo Town',
    capacity_total INTEGER NOT NULL CHECK (capacity_total >= 0),
    capacity_available INTEGER NOT NULL CHECK (capacity_available >= 0 AND capacity_available <= capacity_total),
    accessibility_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'check_needed', 'stale', 'closed')),
    verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_centres_geo ON warming_centres USING GIST(geolocation);

-- 8. Resources (inventory per centre)
CREATE TABLE IF NOT EXISTS resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    centre_id UUID NOT NULL REFERENCES warming_centres(id) ON DELETE CASCADE,
    resource_type TEXT NOT NULL,
    quantity_available INTEGER NOT NULL CHECK (quantity_available >= 0),
    unit TEXT NOT NULL DEFAULT 'units',
    verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_resources_centre ON resources(centre_id);

-- 9. Volunteers
CREATE TABLE IF NOT EXISTS volunteers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
    skills JSONB NOT NULL DEFAULT '[]'::jsonb,
    availability TEXT NOT NULL DEFAULT 'available' CHECK (availability IN ('available', 'busy', 'offline')),
    verification_state TEXT NOT NULL DEFAULT 'verified' CHECK (verification_state IN ('unverified', 'pending', 'verified')),
    approximate_location GEOGRAPHY(Point, 4326),
    zone_name TEXT NOT NULL DEFAULT 'Demo Town',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Assignments (with partial unique index preventing active double-booking of a request)
CREATE TABLE IF NOT EXISTS assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES assistance_requests(id) ON DELETE CASCADE,
    volunteer_id UUID REFERENCES volunteers(id) ON DELETE SET NULL,
    centre_id UUID REFERENCES warming_centres(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending_acceptance' CHECK (
        status IN ('pending_acceptance', 'accepted', 'declined', 'en_route', 'arrived', 'delivered', 'unsuccessful', 'cancelled')
    ),
    estimated_response_min DOUBLE PRECISION CHECK (estimated_response_min IS NULL OR estimated_response_min >= 0),
    assigned_by UUID NOT NULL REFERENCES profiles(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    en_route_at TIMESTAMPTZ,
    arrived_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (volunteer_id IS NOT NULL OR centre_id IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_assignment_per_request
    ON assignments(request_id)
    WHERE status IN ('pending_acceptance', 'accepted', 'en_route', 'arrived');
CREATE INDEX IF NOT EXISTS idx_assignments_volunteer ON assignments(volunteer_id, status);

-- 11. Check-ins
CREATE TABLE IF NOT EXISTS check_ins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    outcome TEXT NOT NULL CHECK (outcome IN ('confirmed_safe_warm', 'delivered', 'unsuccessful_attempt', 'escalated')),
    actor_id UUID NOT NULL REFERENCES profiles(id),
    notes_minimized TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_checkins_household ON check_ins(household_id, created_at DESC);

-- 12. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID NOT NULL,
    metadata_minimized JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id, created_at DESC);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE households ENABLE ROW LEVEL SECURITY;
ALTER TABLE temperature_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE outage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE heat_estimates ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE warming_centres ENABLE ROW LEVEL SECURITY;
ALTER TABLE resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE check_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper function to check user role
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
    SELECT role FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Profiles: own profile or coordinator/admin
CREATE POLICY profiles_self_read ON profiles
    FOR SELECT USING (id = auth.uid() OR public.current_user_role() IN ('coordinator', 'admin'));
CREATE POLICY profiles_self_update ON profiles
    FOR UPDATE USING (id = auth.uid());

-- Households: owner or coordinator
CREATE POLICY households_resident_own ON households
    FOR ALL USING (owner_user_id = auth.uid() OR public.current_user_role() IN ('coordinator', 'admin'));

-- Temperature readings: household owner or coordinator
CREATE POLICY readings_owner_or_coord ON temperature_readings
    FOR ALL USING (
        EXISTS (SELECT 1 FROM households h WHERE h.id = household_id AND h.owner_user_id = auth.uid())
        OR public.current_user_role() IN ('coordinator', 'admin')
    );

-- Heat estimates: household owner or coordinator
CREATE POLICY estimates_owner_or_coord ON heat_estimates
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM households h WHERE h.id = household_id AND h.owner_user_id = auth.uid())
        OR public.current_user_role() IN ('coordinator', 'admin')
    );

-- Assistance requests: owner or coordinator
CREATE POLICY requests_owner_or_coord ON assistance_requests
    FOR ALL USING (
        EXISTS (SELECT 1 FROM households h WHERE h.id = household_id AND h.owner_user_id = auth.uid())
        OR public.current_user_role() IN ('coordinator', 'admin')
    );

-- Warming centres & resources: public read, coordinator/resource_manager write
CREATE POLICY centres_public_read ON warming_centres FOR SELECT USING (TRUE);
CREATE POLICY centres_manager_write ON warming_centres
    FOR ALL USING (public.current_user_role() IN ('coordinator', 'resource_manager', 'admin'));

CREATE POLICY resources_public_read ON resources FOR SELECT USING (TRUE);
CREATE POLICY resources_manager_write ON resources
    FOR ALL USING (public.current_user_role() IN ('coordinator', 'resource_manager', 'admin'));

-- Outage events: public read (aggregate/synthetic zones only)
CREATE POLICY outages_public_read ON outage_events FOR SELECT USING (TRUE);

-- Volunteers: self or coordinator
CREATE POLICY volunteers_self_or_coord ON volunteers
    FOR ALL USING (profile_id = auth.uid() OR public.current_user_role() IN ('coordinator', 'admin'));

-- Assignments: assigned volunteer (minimum necessary) or coordinator
CREATE POLICY assignments_vol_or_coord ON assignments
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM volunteers v WHERE v.id = volunteer_id AND v.profile_id = auth.uid())
        OR public.current_user_role() IN ('coordinator', 'admin')
    );
CREATE POLICY assignments_coord_write ON assignments
    FOR INSERT WITH CHECK (public.current_user_role() IN ('coordinator', 'admin'));
CREATE POLICY assignments_vol_update ON assignments
    FOR UPDATE USING (
        EXISTS (SELECT 1 FROM volunteers v WHERE v.id = volunteer_id AND v.profile_id = auth.uid())
        OR public.current_user_role() IN ('coordinator', 'admin')
    );

-- Check-ins & Audit logs: coordinator/admin read, authorized insert
CREATE POLICY checkins_coord_or_actor ON check_ins
    FOR SELECT USING (actor_id = auth.uid() OR public.current_user_role() IN ('coordinator', 'admin'));
CREATE POLICY audit_coord_only ON audit_logs
    FOR SELECT USING (public.current_user_role() IN ('coordinator', 'admin'));
