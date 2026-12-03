-- Ankiety po spotkaniach i Rozmowie na progu (3.12.2026). Dostęp wyłącznie przez funkcję Edge „ankiety” (service role).
CREATE TABLE IF NOT EXISTS public.ankiety (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  tytul text NOT NULL,
  wstep text NOT NULL DEFAULT '',
  rodzaj text NOT NULL DEFAULT 'wydarzenie' CHECK (rodzaj IN ('wydarzenie','konsultacja','temat')),
  szablon text NOT NULL DEFAULT '',
  event_id text,
  tryb text NOT NULL DEFAULT 'anonimowa' CHECK (tryb IN ('anonimowa','kontakt','anonimowa_kontakt')),
  status text NOT NULL DEFAULT 'szkic' CHECK (status IN ('szkic','aktywna','zamknieta','archiwalna')),
  zamknij_po timestamptz,
  kod boolean NOT NULL DEFAULT false,
  kod_limit int,
  wersja int NOT NULL DEFAULT 1,
  pytania jsonb NOT NULL DEFAULT '[]'::jsonb,
  podziekowanie text NOT NULL DEFAULT '',
  notatki jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ankiety_event_idx ON public.ankiety (event_id);

-- Odpowiedź: tylko dzień (bez godziny), bez IP. „sub” = HMAC identyfikatora wysyłki (idempotencja).
CREATE TABLE IF NOT EXISTS public.ankiety_odpowiedzi (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ankieta_id uuid NOT NULL REFERENCES public.ankiety(id) ON DELETE CASCADE,
  wersja int NOT NULL DEFAULT 1,
  dzien date NOT NULL,
  odpowiedzi jsonb NOT NULL DEFAULT '{}'::jsonb,
  teksty jsonb NOT NULL DEFAULT '{}'::jsonb,
  kontakt jsonb,
  sub text NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS ankiety_odp_ankieta_idx ON public.ankiety_odpowiedzi (ankieta_id, wersja);

-- Wydane kody: inny skrót tego samego identyfikatora wysyłki — brak wspólnego klucza z odpowiedzią.
CREATE TABLE IF NOT EXISTS public.ankiety_kody (
  ankieta_id uuid NOT NULL REFERENCES public.ankiety(id) ON DELETE CASCADE,
  sub text PRIMARY KEY,
  kod text NOT NULL UNIQUE,
  dzien date NOT NULL
);
CREATE INDEX IF NOT EXISTS ankiety_kody_ankieta_idx ON public.ankiety_kody (ankieta_id);

ALTER TABLE public.ankiety ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ankiety_odpowiedzi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ankiety_kody ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ankiety, public.ankiety_odpowiedzi, public.ankiety_kody FROM PUBLIC, anon, authenticated;
