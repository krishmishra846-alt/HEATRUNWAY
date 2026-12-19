-- HeatRunway Auth & Profile Security Migration (002)
-- Adds full profile lifecycle fields, secure signup trigger, and anti-escalation RLS.

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS full_name TEXT,
    ADD COLUMN IF NOT EXISTS email TEXT,
    ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active'
        CHECK (account_status IN ('active', 'suspended')),
    ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved'
        CHECK (approval_status IN ('approved', 'pending_approval', 'rejected')),
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{"email": true, "in_app": true}'::jsonb;

-- Backfill full_name from display_name where null
UPDATE profiles SET full_name = display_name WHERE full_name IS NULL;

-- Secure trigger on auth.users: only 'resident' or 'volunteer' allowed at public signup.
-- Volunteers start as 'pending_approval'; any attempt to pass 'coordinator'/'admin' is downgraded to 'resident'.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
DECLARE
    requested_role TEXT;
    safe_role TEXT;
    initial_approval TEXT;
    user_name TEXT;
BEGIN
    requested_role := COALESCE(NEW.raw_user_meta_data->>'account_type', 'resident');
    IF requested_role = 'volunteer' THEN
        safe_role := 'volunteer';
        initial_approval := 'pending_approval';
    ELSE
        safe_role := 'resident';
        initial_approval := 'approved';
    END IF;

    user_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1), 'User');

    INSERT INTO public.profiles (
        id, role, display_name, full_name, email,
        account_status, approval_status, verification_status, onboarding_completed
    )
    VALUES (
        NEW.id,
        safe_role,
        user_name,
        user_name,
        NEW.email,
        'active',
        initial_approval,
        CASE WHEN safe_role = 'volunteer' THEN 'pending' ELSE 'verified' END,
        FALSE
    )
    ON CONFLICT (id) DO NOTHING;

    IF safe_role = 'volunteer' THEN
        INSERT INTO public.volunteers (profile_id, code_name, skills, availability, verification_state)
        VALUES (
            NEW.id,
            'V-' || UPPER(SUBSTRING(REPLACE(NEW.id::text, '-', ''), 1, 4)),
            '[]'::jsonb,
            'offline',
            'pending'
        )
        ON CONFLICT (profile_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Prevent ordinary users from escalating their own role, account_status, or approval_status
DROP POLICY IF EXISTS profiles_self_update ON profiles;
CREATE POLICY profiles_self_update ON profiles
    FOR UPDATE USING (id = auth.uid())
    WITH CHECK (
        id = auth.uid()
        AND role = (SELECT p.role FROM profiles p WHERE p.id = auth.uid())
        AND account_status = (SELECT p.account_status FROM profiles p WHERE p.id = auth.uid())
        AND approval_status = (SELECT p.approval_status FROM profiles p WHERE p.id = auth.uid())
    );

-- Coordinators/admins can approve pending volunteers
CREATE POLICY profiles_coord_approve_volunteers ON profiles
    FOR UPDATE USING (public.current_user_role() IN ('coordinator', 'admin'))
    WITH CHECK (role IN ('resident', 'volunteer'));
