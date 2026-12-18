-- Run with psql -f supabase/tests/attendance-links.sql in an empty disposable database.
-- Stub Supabase Auth and just the tables this feature uses. No CSV or QR setup.
\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$
  SELECT current_setting('request.jwt.claim.sub')::uuid
$$;
CREATE TABLE profiles (id uuid PRIMARY KEY, role text, status text, st_id text);
CREATE TABLE members (st_id text PRIMARY KEY);
CREATE TABLE events (event_id varchar(50) PRIMARY KEY, name text, date date, time text, description text);
CREATE TABLE attendance (
  st_id text REFERENCES members, event_id varchar(50) REFERENCES events ON DELETE CASCADE,
  attend varchar(3), PRIMARY KEY (st_id, event_id)
);
INSERT INTO events VALUES ('E', 'Workshop', current_date, '10 AM', 'Online');
INSERT INTO members VALUES ('SC/1'), ('SC/2');
INSERT INTO attendance VALUES ('SC/2', 'E', 'NO');
INSERT INTO profiles VALUES
  ('00000000-0000-0000-0000-000000000001', 'member', 'approved', 'SC/1'),
  ('00000000-0000-0000-0000-000000000002', 'member', 'approved', 'SC/2'),
  ('00000000-0000-0000-0000-000000000003', 'editor', 'approved', NULL),
  ('00000000-0000-0000-0000-000000000004', 'admin', 'approved', NULL),
  ('00000000-0000-0000-0000-000000000005', 'editor', 'pending', 'SC/2');

\ir ../sql/attendance-links-setup.sql

SET ROLE authenticated;
DO $$
DECLARE
  deadline timestamptz := now() + interval '1 hour';
  first_link text;
  second_link text;
BEGIN
  ASSERT NOT has_function_privilege('anon', 'check_in_with_attendance_link(text,boolean)', 'execute');
  ASSERT NOT has_function_privilege('anon', 'generate_attendance_link(text,timestamptz)', 'execute');
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
  first_link := generate_attendance_link('E', deadline)->>'token';
  ASSERT check_in_with_attendance_link(first_link, true)->>'status' = 'member_required';
  BEGIN
    PERFORM generate_attendance_link('E', now() - interval '1 minute');
    RAISE EXCEPTION 'Past deadline accepted';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'Choose a future expiration date and time.';
  END;
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
  second_link := generate_attendance_link('E', deadline)->>'token';
  ASSERT first_link <> second_link;

  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
  ASSERT check_in_with_attendance_link(first_link, true)->>'status' = 'member_required';
  BEGIN
    PERFORM generate_attendance_link('E', deadline);
    RAISE EXCEPTION 'Pending editor generated a link';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
  BEGIN
    PERFORM generate_attendance_link('E', deadline);
    RAISE EXCEPTION 'Member generated a link';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  ASSERT check_in_with_attendance_link('unknown', true)->>'status' = 'invalid';
  ASSERT check_in_with_attendance_link(first_link)->'event'->>'name' = 'Workshop';
  ASSERT check_in_with_attendance_link(first_link, true)->>'status' = 'recorded';
  ASSERT check_in_with_attendance_link(first_link, true)->>'status' = 'already_present';
  ASSERT check_in_with_attendance_link(second_link, true)->>'status' = 'already_present';
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
  ASSERT check_in_with_attendance_link(first_link)->>'status' = 'ready';
  ASSERT check_in_with_attendance_link(first_link, true)->>'status' = 'recorded';
END;
$$;
RESET ROLE;

UPDATE private.attendance_links SET expires_at = now();
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DO $$
DECLARE
  expired_link text := (SELECT token FROM private.attendance_links LIMIT 1);
BEGIN
  ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid = 'private.attendance_links'::regclass);
  ASSERT NOT has_table_privilege('anon', 'private.attendance_links', 'select');
  ASSERT NOT has_table_privilege('authenticated', 'private.attendance_links', 'select');
  ASSERT (SELECT count(*) FROM attendance WHERE attend = 'YES') = 2;
  UPDATE attendance SET attend = 'NO';
  ASSERT check_in_with_attendance_link(expired_link)->>'status' = 'expired';
  ASSERT check_in_with_attendance_link(expired_link, true)->>'status' = 'expired';
  ASSERT NOT EXISTS (SELECT FROM attendance WHERE attend = 'YES');
  DELETE FROM events WHERE event_id = 'E';
  ASSERT check_in_with_attendance_link(expired_link, true)->>'status' = 'invalid';
END;
$$;
