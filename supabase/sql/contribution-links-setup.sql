BEGIN;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS available_oc_positions text;
CREATE SCHEMA IF NOT EXISTS private;
CREATE TABLE IF NOT EXISTS private.contribution_links (
  token text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  event_id varchar(50) NOT NULL REFERENCES public.events(event_id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
ALTER TABLE private.contribution_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.contribution_links FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.event_contributions (
  event_id varchar(50) REFERENCES public.events ON DELETE CASCADE,
  st_id varchar(50) REFERENCES public.members(st_id) ON DELETE CASCADE,
  position_title varchar(100) NOT NULL,
  details text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  function_id bigint,
  PRIMARY KEY (event_id, st_id)
);
ALTER TABLE private.event_contributions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.event_contributions FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.generate_contribution_link(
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
    RAISE EXCEPTION 'Only approved admins and editors can generate contribution links.'
      USING ERRCODE = '42501';
  END IF;

  IF p_expires_at IS NULL OR NOT isfinite(p_expires_at) OR p_expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'Choose a future expiration date and time.';
  END IF;

  INSERT INTO private.contribution_links (event_id, expires_at)
  SELECT event_id, p_expires_at FROM public.events WHERE event_id = p_event_id
  RETURNING token INTO v_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.';
  END IF;

  RETURN jsonb_build_object('token', v_token, 'expires_at', p_expires_at);
END;
$$;

-- Opening a link only previews it. Recheck identity and expiry on every submission.
CREATE OR REPLACE FUNCTION public.event_contribution(
  p_token text, p_position text DEFAULT NULL, p_details text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_st_id text;
  v_event record;
  v_submission private.event_contributions%ROWTYPE;
BEGIN
  SELECT m.st_id INTO v_st_id
  FROM public.profiles p JOIN public.members m ON m.st_id = p.st_id
  WHERE p.id = auth.uid() AND p.status = 'approved' AND trim(m.st_id) <> '';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'member_required');
  END IF;

  SELECT e.event_id, e.name, e.date, e.time, e.description, e.available_oc_positions, l.expires_at
  INTO v_event
  FROM private.contribution_links l JOIN public.events e ON e.event_id = l.event_id
  WHERE l.token = p_token;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  IF v_event.expires_at <= clock_timestamp() THEN
    RETURN jsonb_build_object('status', 'expired');
  END IF;

  IF p_position IS NOT NULL OR p_details IS NOT NULL THEN
    IF coalesce(length(trim(p_position)),0) NOT BETWEEN 1 AND 100
      OR coalesce(length(trim(p_details)),0) NOT BETWEEN 1 AND 500
      OR p_position !~ '[^[:space:]]' OR p_details !~ '[^[:space:]]' THEN
      RAISE EXCEPTION 'Choose a position and describe your contribution in 500 characters or fewer.';
    END IF;
    INSERT INTO private.event_contributions(event_id, st_id, position_title, details)
    VALUES (v_event.event_id, v_st_id, trim(p_position), trim(p_details))
    ON CONFLICT (event_id, st_id) DO NOTHING;
  END IF;

  SELECT * INTO v_submission FROM private.event_contributions
    WHERE event_id = v_event.event_id AND st_id = v_st_id;
  RETURN jsonb_build_object(
    'status', coalesce(v_submission.status, 'ready'), 'st_id', v_st_id,
    'event', to_jsonb(v_event), 'server_time', clock_timestamp(),
    'position', v_submission.position_title, 'details', v_submission.details
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.list_event_contributions(p_event_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid()
    AND status = 'approved' AND role IN ('admin','editor')) THEN
    RAISE insufficient_privilege;
  END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
    'st_id', c.st_id, 'name', m.name, 'position', c.position_title, 'details', c.details,
    'status', c.status, 'submitted_at', c.submitted_at, 'function_id', c.function_id
  ) ORDER BY (c.status = 'pending') DESC, c.submitted_at DESC)
  FROM private.event_contributions c JOIN public.members m ON m.st_id = c.st_id
  WHERE c.event_id = p_event_id), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.review_event_contribution(
  p_event_id text, p_st_id text, p_approve boolean, p_function_id bigint DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  submission private.event_contributions%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid()
    AND status = 'approved' AND role IN ('admin','editor')) THEN
    RAISE insufficient_privilege;
  END IF;
  SELECT * INTO submission FROM private.event_contributions
    WHERE event_id = p_event_id AND st_id = p_st_id FOR UPDATE;
  IF NOT FOUND OR submission.status <> 'pending' OR p_approve IS NULL THEN
    RAISE EXCEPTION 'Submission is no longer pending. Refresh the review list.';
  END IF;
  IF p_approve THEN
    IF p_function_id IS NULL THEN RAISE EXCEPTION 'Select a function first.'; END IF;
    INSERT INTO public.oc(event_id, st_id, function_id, oc_position, apply_status)
    VALUES (p_event_id, p_st_id, p_function_id, submission.position_title, 'Accept')
    ON CONFLICT (event_id, st_id, function_id) DO NOTHING;
    IF NOT FOUND AND NOT EXISTS (
      SELECT FROM public.oc WHERE event_id = p_event_id AND st_id = p_st_id
        AND function_id = p_function_id AND apply_status = 'Accept'
        AND oc_position = submission.position_title
    ) THEN
      RAISE EXCEPTION 'This member already has a different record in that function. Review it in Committee first.';
    END IF;
  END IF;
  UPDATE private.event_contributions SET
    status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by = auth.uid(), reviewed_at = now(),
    function_id = CASE WHEN p_approve THEN p_function_id END
  WHERE event_id = p_event_id AND st_id = p_st_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_rejected_contribution(
  p_event_id text, p_st_id text, p_submitted_at timestamptz
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid()
    AND status = 'approved' AND role IN ('admin','editor')) THEN
    RAISE insufficient_privilege;
  END IF;
  -- A stale review window must not delete a later submission.
  DELETE FROM private.event_contributions
  WHERE event_id = p_event_id AND st_id = p_st_id
    AND submitted_at = p_submitted_at AND status = 'rejected';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Rejected contribution no longer available. Refresh the review list.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.remove_rejected_contribution(text,text,timestamptz),
  public.generate_contribution_link(text,timestamptz),
  public.event_contribution(text,text,text), public.list_event_contributions(text),
  public.review_event_contribution(text,text,boolean,bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_rejected_contribution(text,text,timestamptz),
  public.generate_contribution_link(text,timestamptz),
  public.event_contribution(text,text,text), public.list_event_contributions(text),
  public.review_event_contribution(text,text,boolean,bigint) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
