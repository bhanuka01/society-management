-- ============================================================================
-- ADSS Portal Intelligence — Q&A Audit & Student Logs Table
-- Run this in Supabase SQL Editor.
-- Stores student/user questions & AI answers. Viewable ONLY by Admin users.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ai_chat_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  st_id varchar(50),
  user_name text,
  user_email text,
  user_role text NOT NULL DEFAULT 'guest'
    CHECK (user_role IN ('guest', 'member', 'editor', 'admin')),
  question text NOT NULL,
  answer text NOT NULL,
  tools_used text[] NOT NULL DEFAULT '{}',
  model_used text,
  prompt_tokens integer,
  output_tokens integer,
  total_tokens integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.ai_chat_logs IS
  'Audit log of questions asked to ADSS Portal Intelligence and generated answers. Restricted strictly to Admin role via RLS.';

-- Indexes for fast Admin dashboard filtering & chronological sorting
CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_created_at
  ON public.ai_chat_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_role_created_at
  ON public.ai_chat_logs (user_role, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_st_id
  ON public.ai_chat_logs (st_id)
  WHERE st_id IS NOT NULL;

-- Enable Row-Level Security (strictly Admin-only visibility)
ALTER TABLE public.ai_chat_logs ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if re-running script
DROP POLICY IF EXISTS "Admins can view all AI chat logs" ON public.ai_chat_logs;
DROP POLICY IF EXISTS "Admins can delete AI chat logs" ON public.ai_chat_logs;

-- Only users with role = 'admin' (via public.is_admin()) can read Q&A logs
CREATE POLICY "Admins can view all AI chat logs"
  ON public.ai_chat_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

-- Only users with role = 'admin' can delete Q&A logs
CREATE POLICY "Admins can delete AI chat logs"
  ON public.ai_chat_logs
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- Note: INSERTs are performed exclusively server-side by the `chat-assistant`
-- Edge Function using the service_role key, preventing client-side spoofing.
