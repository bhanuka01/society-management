-- Use the project reference in VITE_SUPABASE_URL and the branch containing the app's events.
-- Run after registration review and public event details are installed.
-- Links are independent of rotating QR tokens, CSV rosters and open self-attendance.
BEGIN;

DO $$
DECLARE
  missing_tables text;
BEGIN
  SELECT string_agg(name, ', ') INTO missing_tables
  FROM unnest(ARRAY['public.events', 'public.members', 'public.profiles', 'public.attendance']) AS required(name)
  WHERE to_regclass(name) IS NULL;
  IF missing_tables IS NOT NULL THEN
    RAISE EXCEPTION 'Attendance links require existing tables: %', missing_tables
      USING HINT = 'Check the project reference in VITE_SUPABASE_URL and select the branch with your society data. For a new database, follow the README database setup first.';
  END IF;
END;
$$;

CREATE SCHEMA IF NOT EXISTS private;
CREATE TABLE IF NOT EXISTS private.attendance_links (
  token text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  event_id varchar(50) NOT NULL REFERENCES public.events(event_id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
ALTER TABLE private.attendance_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.attendance_links FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.generate_attendance_link(
  p_event_id text, p_expires_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_token text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'approved' AND role IN ('admin', 'editor')
  ) THEN
    RAISE EXCEPTION 'Only approved admins and editors can generate attendance links.'
      USING ERRCODE = '42501';
  END IF;

  IF p_expires_at IS NULL OR NOT isfinite(p_expires_at) OR p_expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'Choose a future expiration date and time.';
  END IF;

  INSERT INTO private.attendance_links (event_id, expires_at)
  SELECT event_id, p_expires_at FROM public.events WHERE event_id = p_event_id
  RETURNING token INTO v_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.';
  END IF;

  RETURN jsonb_build_object('token', v_token, 'expires_at', p_expires_at);
END;
$$;

-- Opening a link only previews it. Recheck identity and expiry on every submission.
CREATE OR REPLACE FUNCTION public.check_in_with_attendance_link(
  p_token text, p_mark_present boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_st_id text;
  v_event record;
  v_status text;
BEGIN
  SELECT m.st_id INTO v_st_id
  FROM public.profiles p JOIN public.members m ON m.st_id = p.st_id
  WHERE p.id = auth.uid() AND p.status = 'approved' AND trim(m.st_id) <> '';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'member_required');
  END IF;

  SELECT e.event_id, e.name, e.date, e.time, e.description, l.expires_at
  INTO v_event
  FROM private.attendance_links l JOIN public.events e ON e.event_id = l.event_id
  WHERE l.token = p_token;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  IF v_event.expires_at <= clock_timestamp() THEN
    RETURN jsonb_build_object('status', 'expired');
  END IF;

  IF p_mark_present THEN
    -- The attendance primary key serializes concurrent submissions, even across links.
    INSERT INTO public.attendance AS a (st_id, event_id, attend)
    VALUES (v_st_id, v_event.event_id, 'YES')
    ON CONFLICT (st_id, event_id) DO UPDATE SET attend = 'YES'
      WHERE a.attend IS DISTINCT FROM 'YES';
    v_status := CASE WHEN FOUND THEN 'recorded' ELSE 'already_present' END;
  ELSIF EXISTS (
    SELECT 1 FROM public.attendance
    WHERE st_id = v_st_id AND event_id = v_event.event_id AND attend = 'YES'
  ) THEN
    v_status := 'already_present';
  ELSE
    v_status := 'ready';
  END IF;

  RETURN jsonb_build_object(
    'status', v_status, 'st_id', v_st_id, 'event', to_jsonb(v_event),
    'server_time', clock_timestamp()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.generate_attendance_link(text, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.check_in_with_attendance_link(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_attendance_link(text, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_in_with_attendance_link(text, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
