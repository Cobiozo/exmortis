-- Additive, service-role-only helpers. No modifications to existing data.
BEGIN;
CREATE OR REPLACE FUNCTION public.exm_powrot_interest_submit(
  p_name text, p_email text, p_message text, p_adult boolean, p_notice boolean
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $fn$
DECLARE new_id text; t timestamptz := now(); mail text := lower(btrim(p_email));
BEGIN
  IF p_adult IS DISTINCT FROM true OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 200
     OR mail IS NULL OR length(mail) NOT BETWEEN 3 AND 320
     OR mail !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     OR length(coalesce(p_message,'')) > 2000 THEN
    RAISE EXCEPTION 'Invalid interest submission' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(mail, 20261211));
  IF EXISTS (SELECT 1 FROM public.powrot_applications
             WHERE lower(email) = mail AND created_date::timestamptz > t - interval '24 hours') THEN
    RETURN NULL;
  END IF;
  new_id := gen_random_uuid()::text;
  INSERT INTO public.powrot_applications
    (id, full_name, phone, email, situation, consent_rodo, consent_paid, consent_adult,
     consent_nabor_at, status, status_at, created_date, updated_date)
    VALUES (new_id,btrim(p_name),NULL,mail,nullif(btrim(p_message),''),true,false,true,
      CASE WHEN p_notice THEN t ELSE NULL END,'nowe',t,t,t);
  IF p_notice THEN
    INSERT INTO public.exm_consent (id,created_date,updated_date,data)
      VALUES (gen_random_uuid()::text,t,t,jsonb_build_object(
        'email',mail,'kind','powrot_nabor',
        'text','Chcę otrzymać jednorazową informację e-mail o rozpoczęciu naboru do programu POWRÓT.',
        'doc_version','powrot_nabor 2026-12-10','source','formularz /powrot — adres niepotwierdzony',
        'ref_id',new_id,'given_at',t,'status','oczekuje','address_verified',false));
  END IF;
  RETURN new_id;
END $fn$;
REVOKE ALL ON FUNCTION public.exm_powrot_interest_submit(text,text,text,boolean,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exm_powrot_interest_submit(text,text,text,boolean,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.exm_rate_limit_strict(
  p_ip text, p_kind text, p_max integer, p_window_ms integer, p_details text DEFAULT ''
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $fn$
DECLARE n integer;
BEGIN
  IF p_ip IS NULL OR p_ip = '' OR p_ip = 'brak' OR length(p_ip)>100
    OR p_kind IS NULL OR length(p_kind)>80 OR p_max NOT BETWEEN 1 AND 300
    OR p_window_ms NOT BETWEEN 1000 AND 86400000 THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_kind || ':' || p_ip, 20261212));
  SELECT count(*) INTO n FROM (
    SELECT 1 FROM public.exm_securitylog
    WHERE data->>'type' = p_kind AND data->>'ip' = p_ip
      AND created_date >= now() - make_interval(secs => p_window_ms::double precision / 1000)
    LIMIT p_max
  ) recent;
  IF n >= p_max THEN RETURN false; END IF;
  INSERT INTO public.exm_securitylog (id,created_date,updated_date,data)
    VALUES(gen_random_uuid()::text,now(),now(),jsonb_build_object(
      'type',p_kind,'ip',p_ip,'details',left(coalesce(p_details,''),80)));
  RETURN true;
END $fn$;
REVOKE ALL ON FUNCTION public.exm_rate_limit_strict(text,text,integer,integer,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exm_rate_limit_strict(text,text,integer,integer,text) TO service_role;
COMMIT;
