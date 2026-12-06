-- Suivi de l'envoi groupé de la Prospection (04/12/2026).
-- À lancer UNE FOIS dans Supabase > SQL Editor, AVANT de déployer l'API.
ALTER TABLE public.prospects
  ADD COLUMN IF NOT EXISTS responded_at timestamptz,
  ADD COLUMN IF NOT EXISTS facebook_contacted_at timestamptz;
