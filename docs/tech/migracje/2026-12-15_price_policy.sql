BEGIN;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS price_policy jsonb,
  ADD COLUMN IF NOT EXISTS price_actor text;

CREATE TABLE IF NOT EXISTS public.product_price_events (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id text NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  event_kind text NOT NULL CHECK (event_kind IN ('observed', 'created', 'changed', 'removed')),
  source text NOT NULL,
  actor_id text,
  currency char(3) NOT NULL DEFAULT 'PLN' CHECK (currency = 'PLN'),
  configuration jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS product_price_events_product_at ON public.product_price_events(product_id, observed_at DESC, seq DESC);
ALTER TABLE public.product_price_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_price_events FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.product_price_events FROM service_role;
GRANT SELECT ON public.product_price_events TO service_role;

CREATE OR REPLACE FUNCTION public.exm_price_configuration(p jsonb) RETURNS jsonb
LANGUAGE SQL IMMUTABLE SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'price_cents', round((p->>'price')::numeric * 100),
    'regular_cents', round((p->>'price_regular')::numeric * 100),
    'start_cents', round((p->>'price_start')::numeric * 100),
    'promo_end_date', p->'promo_end_date',
    'price_steps', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('do', step->'do', 'cents', round((step->>'cena')::numeric * 100)))
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p->'price_steps') = 'array' THEN p->'price_steps' ELSE '[]'::jsonb END) AS step
      WHERE step->>'cena' ~ '^[0-9]+([.][0-9]+)?$'
    ), '[]'::jsonb),
    'price_policy', p->'price_policy',
    'active', p->'active', 'status', p->'status', 'is_free', p->'is_free',
    'product_type', p->'product_type', 'bez_kodow', p->'bez_kodow'
  );
$$;

CREATE OR REPLACE FUNCTION public.exm_record_price_config() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  row_data jsonb;
  cfg jsonb;
  actor text;
BEGIN
  row_data := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  cfg := public.exm_price_configuration(row_data);
  IF TG_OP = 'UPDATE' AND cfg = public.exm_price_configuration(to_jsonb(OLD)) THEN RETURN NEW; END IF;
  IF TG_OP = 'DELETE' THEN cfg := cfg || '{"active":false}'::jsonb; END IF;
  actor := row_data->>'price_actor';
  IF TG_OP = 'UPDATE' AND actor IS NOT DISTINCT FROM to_jsonb(OLD)->>'price_actor' THEN
    actor := NULL;
  END IF;
  INSERT INTO public.product_price_events(product_id, event_kind, source, actor_id, configuration)
  VALUES (row_data->>'id', CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'DELETE' THEN 'removed' ELSE 'changed' END,
    CASE WHEN actor IS NULL THEN 'system' ELSE 'admin' END, split_part(actor, '/', 1), cfg);
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.exm_price_configuration(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.exm_record_price_config() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS exm_record_price_config ON public.products;
CREATE TRIGGER exm_record_price_config AFTER INSERT OR UPDATE OR DELETE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.exm_record_price_config();

-- Stan zastany zapisujemy z chwilą jego rzeczywistej obserwacji.
INSERT INTO public.product_price_events(product_id, event_kind, source, configuration)
SELECT id::text, 'observed', 'migration', public.exm_price_configuration(to_jsonb(p))
FROM public.products p
WHERE NOT EXISTS (SELECT 1 FROM public.product_price_events e WHERE e.product_id = p.id::text);

COMMIT;
