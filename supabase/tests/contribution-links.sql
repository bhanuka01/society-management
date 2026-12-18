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
CREATE TABLE members (st_id text PRIMARY KEY, name text);
CREATE TABLE events (event_id varchar(50) PRIMARY KEY, name text, date date, time text, description text);
CREATE TABLE functions (id bigint PRIMARY KEY);
CREATE TABLE oc (event_id text, st_id text, function_id bigint REFERENCES functions,
  oc_position varchar(100), apply_status text, UNIQUE(event_id,st_id,function_id));
INSERT INTO functions VALUES (1);
INSERT INTO events VALUES ('E','Workshop',current_date,'10 AM','Online');
INSERT INTO members VALUES ('SC/1','A'),('SC/2','B');
INSERT INTO profiles VALUES
  ('00000000-0000-0000-0000-000000000001', 'member', 'approved', 'SC/1'),
  ('00000000-0000-0000-0000-000000000002', 'member', 'approved', 'SC/2'),
  ('00000000-0000-0000-0000-000000000003', 'editor', 'approved', NULL),
  ('00000000-0000-0000-0000-000000000004', 'admin', 'approved', NULL),
  ('00000000-0000-0000-0000-000000000005', 'editor', 'pending', 'SC/2');

\ir ../sql/contribution-links-setup.sql

SET ROLE authenticated;
DO $$
DECLARE
  deadline timestamptz := now() + interval '1 hour';
  first_link text;
  second_link text;
BEGIN
  ASSERT NOT has_function_privilege('anon','event_contribution(text,text,text)','execute');
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
  first_link := generate_contribution_link('E', deadline)->>'token';
  second_link := generate_contribution_link('E', deadline)->>'token';
  ASSERT event_contribution(first_link)->>'status' = 'member_required';
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
  ASSERT event_contribution('bogus')->>'status' = 'invalid';
  ASSERT event_contribution(first_link)->>'status' = 'ready';
  ASSERT event_contribution(first_link,'Marketing','Made flyers')->>'status' = 'pending';
  ASSERT event_contribution(second_link,'Other','Changed')->>'position' = 'Marketing';
  BEGIN
    PERFORM review_event_contribution('E','SC/1',true,1);
    RAISE EXCEPTION 'Member approved themselves';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM list_event_contributions('E');
    RAISE EXCEPTION 'Member saw submissions';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
  ASSERT event_contribution(first_link,'Volunteer','Checked tickets')->>'status' = 'pending';
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
  ASSERT jsonb_array_length(list_event_contributions('E')) = 2;
END;
$$;
RESET ROLE;
DO $$ BEGIN ASSERT NOT EXISTS (SELECT FROM oc); END; $$;
UPDATE private.contribution_links SET expires_at = now() - interval '1 hour';
SET ROLE authenticated;
DO $$
BEGIN
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
  PERFORM review_event_contribution('E','SC/1',true,1);
  PERFORM review_event_contribution('E','SC/2',false);
  BEGIN
    PERFORM review_event_contribution('E','SC/2',true,1);
    RAISE EXCEPTION 'Review repeated';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Submission is no longer pending%';
  END;
END;
$$;
RESET ROLE;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM oc) = 1;
  ASSERT EXISTS (SELECT FROM oc WHERE st_id='SC/1' AND oc_position='Marketing' AND apply_status='Accept');
  ASSERT EXISTS (SELECT FROM private.event_contributions WHERE st_id='SC/2' AND status='rejected');
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
  ASSERT event_contribution((SELECT token FROM private.contribution_links LIMIT 1))->>'status' = 'expired';
END;
$$;

SET ROLE authenticated;
DO $$
DECLARE
  submitted timestamptz;
  new_link text;
BEGIN
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
  SELECT (item->>'submitted_at')::timestamptz INTO submitted
  FROM jsonb_array_elements(list_event_contributions('E')) item WHERE item->>'st_id' = 'SC/2';
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
  BEGIN
    PERFORM remove_rejected_contribution('E','SC/2',submitted);
    RAISE EXCEPTION 'Member removed own rejection';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
  BEGIN
    PERFORM remove_rejected_contribution('E','SC/1',submitted);
    RAISE EXCEPTION 'Approved contribution removed';
  EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Rejected contribution no longer%';
  END;
  PERFORM remove_rejected_contribution('E','SC/2',submitted);
  ASSERT jsonb_array_length(list_event_contributions('E')) = 1;
  new_link := generate_contribution_link('E',now() + interval '1 day')->>'token';
  SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
  ASSERT event_contribution(new_link,'Volunteer','Updated details')->>'status' = 'pending';
END;
$$;
RESET ROLE;
DO $$ BEGIN ASSERT (SELECT count(*) FROM oc) = 1; END; $$;
