-- ============================================================================
-- UITS Event Raiders - Supabase Database Schema
-- Central Database Integration for User Roles, Submissions & Review Workflow
-- ============================================================================

-- 1. Create table for project-level roles (Admin, Moderator, Member)
CREATE TABLE IF NOT EXISTS public.event_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('admin', 'mod', 'user')) DEFAULT 'user',
    assigned_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast user_id lookups
CREATE INDEX IF NOT EXISTS idx_event_roles_user_id ON public.event_roles(user_id);

-- Enable Row Level Security (RLS)
ALTER TABLE public.event_roles ENABLE ROW LEVEL SECURITY;

-- 2. Create table for event proposals and updates
CREATE TABLE IF NOT EXISTS public.event_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    user_email TEXT NOT NULL,
    user_name TEXT,
    submission_type TEXT NOT NULL CHECK (submission_type IN ('new', 'update')),
    raid_num INT,
    data JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewer_id UUID REFERENCES auth.users(id),
    reviewer_email TEXT,
    review_notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

-- Indexes for status and user lookups
CREATE INDEX IF NOT EXISTS idx_event_submissions_status ON public.event_submissions(status);
CREATE INDEX IF NOT EXISTS idx_event_submissions_user_id ON public.event_submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_event_submissions_created_at ON public.event_submissions(created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE public.event_submissions ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Helper Security-Definer Functions to Check Roles without Infinite RLS Recursion
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_event_admin(lookup_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
  -- Prevent non-admin callers from probing arbitrary user_id admin status via RPC
  IF lookup_user_id IS NULL THEN
    RETURN false;
  END IF;
  IF auth.uid() IS NOT NULL AND lookup_user_id <> auth.uid() THEN
    IF NOT (
      EXISTS (SELECT 1 FROM public.event_roles WHERE user_id = auth.uid() AND role = 'admin')
      OR EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND (project_tags @> ARRAY['events_admin'] OR project_tags @> ARRAY['admin'])
      )
    ) THEN
      RETURN false;
    END IF;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.event_roles
    WHERE user_id = lookup_user_id AND role = 'admin'
  ) OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = lookup_user_id
      AND (project_tags @> ARRAY['events_admin'] OR project_tags @> ARRAY['admin'])
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.is_event_admin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_event_admin(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_event_staff(lookup_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
  -- Prevent non-staff callers from probing arbitrary user_id staff status via RPC
  IF lookup_user_id IS NULL THEN
    RETURN false;
  END IF;
  IF auth.uid() IS NOT NULL AND lookup_user_id <> auth.uid() THEN
    IF NOT (
      EXISTS (SELECT 1 FROM public.event_roles WHERE user_id = auth.uid() AND role IN ('admin', 'mod'))
      OR EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND (project_tags && ARRAY['events_admin', 'admin', 'events_mod', 'mod'])
      )
    ) THEN
      RETURN false;
    END IF;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.event_roles
    WHERE user_id = lookup_user_id AND role IN ('admin', 'mod')
  ) OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = lookup_user_id
      AND (project_tags && ARRAY['events_admin', 'admin', 'events_mod', 'mod'])
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.is_event_staff(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_event_staff(UUID) TO authenticated;

-- Securely list all community users for Event Raiders Admins in Moderator Management
CREATE OR REPLACE FUNCTION public.get_event_community_users()
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  email TEXT,
  student_id TEXT,
  department TEXT,
  project_tags TEXT[],
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  IF NOT public.is_event_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: Event Raiders admin role required';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.full_name,
    p.email,
    p.student_id,
    p.department,
    p.project_tags,
    p.created_at
  FROM public.profiles p
  ORDER BY p.created_at DESC NULLS LAST
  LIMIT 200;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.get_event_community_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_event_community_users() TO authenticated;

-- ============================================================================
-- RLS Policies for event_roles
-- ============================================================================

-- Users can view their own role; Admins can view all assigned roles
DROP POLICY IF EXISTS "Authenticated users can view event roles" ON public.event_roles;
CREATE POLICY "Authenticated users can view event roles" ON public.event_roles
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id OR public.is_event_admin(auth.uid()));

-- Only Admins can insert/update/delete moderator roles
DROP POLICY IF EXISTS "Admins can manage event roles" ON public.event_roles;
CREATE POLICY "Admins can manage event roles" ON public.event_roles
    FOR ALL TO authenticated
    USING (public.is_event_admin(auth.uid()))
    WITH CHECK (public.is_event_admin(auth.uid()));

-- ============================================================================
-- RLS Policies for event_submissions
-- ============================================================================

-- Remove raw public table access and legacy views so submitter/reviewer emails are never exposed anonymously
DROP POLICY IF EXISTS "Public can view approved submissions" ON public.event_submissions;
DROP VIEW IF EXISTS public.public_approved_submissions;

-- Safe public read-only RPC for approved submissions (excludes user_id, user_email, reviewer_id, reviewer_email, review_notes)
CREATE OR REPLACE FUNCTION public.get_public_approved_submissions()
RETURNS TABLE (
    id UUID,
    submission_type TEXT,
    raid_num INT,
    data JSONB,
    created_at TIMESTAMPTZ,
    reviewed_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        es.id,
        es.submission_type,
        es.raid_num,
        es.data,
        es.created_at,
        es.reviewed_at
    FROM public.event_submissions es
    WHERE es.status = 'approved'
    ORDER BY es.created_at ASC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.get_public_approved_submissions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_approved_submissions() TO anon, authenticated;

-- Authenticated users can only insert their own PENDING submissions (prevents moderation bypass)
DROP POLICY IF EXISTS "Users can insert own submissions" ON public.event_submissions;
CREATE POLICY "Users can insert own submissions" ON public.event_submissions
    FOR INSERT TO authenticated
    WITH CHECK (
        auth.uid() = user_id
        AND status = 'pending'
        AND reviewer_id IS NULL
        AND reviewer_email IS NULL
        AND reviewed_at IS NULL
    );

-- Regular users can view their own submissions; Admins and Mods can view ALL submissions
DROP POLICY IF EXISTS "Users can view submissions" ON public.event_submissions;
CREATE POLICY "Users can view submissions" ON public.event_submissions
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id OR public.is_event_staff(auth.uid()));

-- Admins and Mods can update submissions (approve / reject / leave notes)
DROP POLICY IF EXISTS "Staff can review submissions" ON public.event_submissions;
CREATE POLICY "Staff can review submissions" ON public.event_submissions
    FOR UPDATE TO authenticated
    USING (public.is_event_staff(auth.uid()))
    WITH CHECK (public.is_event_staff(auth.uid()));

-- ============================================================================
-- 3. Temporary Event Writeups CMS Table (Public View Read, Author/Staff Base Access)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.event_writeups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    raid_num INT NOT NULL,
    raid_title TEXT,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    author_name TEXT NOT NULL,
    author_email TEXT,
    author_student_id TEXT,
    author_department TEXT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    tags TEXT[] DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_event_writeups_raid_num ON public.event_writeups(raid_num);
CREATE INDEX IF NOT EXISTS idx_event_writeups_user_id ON public.event_writeups(user_id);
CREATE INDEX IF NOT EXISTS idx_event_writeups_created_at ON public.event_writeups(created_at DESC);

ALTER TABLE public.event_writeups ENABLE ROW LEVEL SECURITY;

-- Restrict base-table SELECT to the author or staff so author_email / author_student_id PII is never exposed publicly
DROP POLICY IF EXISTS "Public can view event writeups" ON public.event_writeups;
DROP POLICY IF EXISTS "Authors and staff can view writeups" ON public.event_writeups;
CREATE POLICY "Authors and staff can view writeups" ON public.event_writeups
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id OR public.is_event_staff(auth.uid()));

-- Safe public read-only RPC for event writeups (omits author_email and author_student_id)
DROP VIEW IF EXISTS public.public_event_writeups;

CREATE OR REPLACE FUNCTION public.get_public_event_writeups()
RETURNS TABLE (
    id UUID,
    raid_num INT,
    raid_title TEXT,
    user_id UUID,
    author_name TEXT,
    author_department TEXT,
    title TEXT,
    content TEXT,
    tags TEXT[],
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        ew.id,
        ew.raid_num,
        ew.raid_title,
        ew.user_id,
        ew.author_name,
        ew.author_department,
        ew.title,
        ew.content,
        ew.tags,
        ew.created_at,
        ew.updated_at
    FROM public.event_writeups ew
    ORDER BY ew.created_at DESC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.get_public_event_writeups() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_event_writeups() TO anon, authenticated;

-- Authenticated users can insert their own writeups
DROP POLICY IF EXISTS "Authenticated users can insert own writeups" ON public.event_writeups;
CREATE POLICY "Authenticated users can insert own writeups" ON public.event_writeups
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

-- Authors can update their own writeups; Admins and Mods can update any writeup
DROP POLICY IF EXISTS "Authors and staff can update writeups" ON public.event_writeups;
CREATE POLICY "Authors and staff can update writeups" ON public.event_writeups
    FOR UPDATE TO authenticated
    USING (auth.uid() = user_id OR public.is_event_staff(auth.uid()))
    WITH CHECK (auth.uid() = user_id OR public.is_event_staff(auth.uid()));

-- Authors can delete their own writeups; Admins and Mods can delete any writeup
DROP POLICY IF EXISTS "Authors and staff can delete writeups" ON public.event_writeups;
CREATE POLICY "Authors and staff can delete writeups" ON public.event_writeups
    FOR DELETE TO authenticated
    USING (auth.uid() = user_id OR public.is_event_staff(auth.uid()));

-- ============================================================================
-- 4. Official Event Notes CMS Table (Public Read, Admin/Mod Write)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.event_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    note_id TEXT NOT NULL UNIQUE,
    raid_num INT,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Delegation Notes',
    description TEXT,
    file_path TEXT NOT NULL UNIQUE,
    tags TEXT[] DEFAULT '{}',
    content TEXT NOT NULL,
    author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    author_name TEXT,
    last_updated DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_event_notes_raid_num ON public.event_notes(raid_num);
CREATE INDEX IF NOT EXISTS idx_event_notes_updated_at ON public.event_notes(updated_at DESC);

ALTER TABLE public.event_notes ENABLE ROW LEVEL SECURITY;

-- Anyone can read published Event Notes
DROP POLICY IF EXISTS "Public can view event notes" ON public.event_notes;
CREATE POLICY "Public can view event notes" ON public.event_notes
    FOR SELECT TO anon, authenticated
    USING (true);

-- Only Event Raiders Admins and Mods can insert, update, or delete official Event Notes
DROP POLICY IF EXISTS "Staff can insert event notes" ON public.event_notes;
CREATE POLICY "Staff can insert event notes" ON public.event_notes
    FOR INSERT TO authenticated
    WITH CHECK (public.is_event_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can update event notes" ON public.event_notes;
CREATE POLICY "Staff can update event notes" ON public.event_notes
    FOR UPDATE TO authenticated
    USING (public.is_event_staff(auth.uid()))
    WITH CHECK (public.is_event_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can delete event notes" ON public.event_notes;
CREATE POLICY "Staff can delete event notes" ON public.event_notes
    FOR DELETE TO authenticated
    USING (public.is_event_staff(auth.uid()));

-- ============================================================================
-- How to Designate Initial Admin (Direct Database Modification)
-- ============================================================================
-- In Supabase SQL Editor or Table View:
-- Run the following command with the user's UUID:
--
-- INSERT INTO public.event_roles (user_id, role)
-- VALUES ('<YOUR-USER-UUID-HERE>', 'admin')
-- ON CONFLICT (user_id) DO UPDATE SET role = 'admin', updated_at = NOW();
