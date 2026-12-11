-- EXMORTIS: public legal documents remain public; author attribution does not.
-- Apply transactionally via the existing Supabase Management API only after preview.
-- No customer data, document text, version, date, hash or existing publication changes.
BEGIN;
LOCK TABLE public.exm_legaldocversion IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE IF NOT EXISTS public.exm_legaldocversion_author_private (
  version_id text PRIMARY KEY REFERENCES public.exm_legaldocversion(id)
    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  kto jsonb,
  created_by_id text
);
ALTER TABLE public.exm_legaldocversion_author_private ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.exm_legaldocversion_author_private FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.exm_legaldocversion_author_private TO service_role;

-- Keep an immutable comparison of the public record content for this transaction.
CREATE TEMP TABLE exm_legal_public_before ON COMMIT DROP AS
SELECT id, data - 'kto' AS data, created_date, updated_date
FROM public.exm_legaldocversion;
CREATE TEMP TABLE exm_legal_author_before ON COMMIT DROP AS
SELECT id, NULLIF(data->'kto', 'null'::jsonb) AS kto, created_by_id
FROM public.exm_legaldocversion
WHERE data ? 'kto' OR created_by_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.exm_legal_move_author_private()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
BEGIN
  IF NEW.data ? 'kto' OR NEW.created_by_id IS NOT NULL THEN
    INSERT INTO public.exm_legaldocversion_author_private AS a (version_id, kto, created_by_id)
    VALUES (NEW.id, NULLIF(NEW.data->'kto', 'null'::jsonb), NEW.created_by_id)
    ON CONFLICT (version_id) DO UPDATE SET
      kto = COALESCE(a.kto, EXCLUDED.kto),
      created_by_id = COALESCE(a.created_by_id, EXCLUDED.created_by_id);
  END IF;
  NEW.data := NEW.data - 'kto';
  NEW.created_by_id := NULL;
  RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.exm_legal_move_author_private() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS exm_legal_author_privacy ON public.exm_legaldocversion;
CREATE TRIGGER exm_legal_author_privacy BEFORE INSERT OR UPDATE ON public.exm_legaldocversion
FOR EACH ROW EXECUTE FUNCTION public.exm_legal_move_author_private();

-- The trigger preserves attribution and scrubs only the two public author fields.
UPDATE public.exm_legaldocversion SET data = data, created_by_id = created_by_id
WHERE data ? 'kto' OR created_by_id IS NOT NULL;

DO $check$
BEGIN
  IF EXISTS ((SELECT id, data, created_date, updated_date FROM public.exm_legaldocversion
             EXCEPT SELECT id, data, created_date, updated_date FROM pg_temp.exm_legal_public_before)
             UNION ALL
             (SELECT id, data, created_date, updated_date FROM pg_temp.exm_legal_public_before
             EXCEPT SELECT id, data, created_date, updated_date FROM public.exm_legaldocversion)) THEN
    RAISE EXCEPTION 'Legal archive contents or timestamps changed; rollback';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_temp.exm_legal_author_before b
    LEFT JOIN public.exm_legaldocversion_author_private a ON a.version_id = b.id
    WHERE a.version_id IS NULL OR (b.kto IS NOT NULL AND a.kto IS DISTINCT FROM b.kto)
    OR (b.created_by_id IS NOT NULL AND a.created_by_id IS DISTINCT FROM b.created_by_id)) THEN
    RAISE EXCEPTION 'Legal archive author attribution not preserved; rollback';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.exm_legaldocversion'::regclass AND conname = 'exm_legal_no_public_author') THEN
    ALTER TABLE public.exm_legaldocversion ADD CONSTRAINT exm_legal_no_public_author
      CHECK (NOT (data ? 'kto') AND created_by_id IS NULL);
  END IF;
END $check$;
COMMIT;
