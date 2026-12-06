-- Mail "restaurants ouverts, restez ou passez en ligne" aux livreurs (06/12/2026).
-- À lancer UNE FOIS dans Supabase > SQL Editor, AVANT de déployer l'API.
ALTER TABLE public."Rider"
  ADD COLUMN IF NOT EXISTS last_open_restaurants_mail_at timestamptz;
