-- EXLIVE (17.12.2026): link udostępnienia spotkania (goście bez zapisu, zawsze przez poczekalnię) i stały pokój „Mój pokój”.
alter table public.studio_room_sessions add column if not exists guest_id text;
alter table public.video_rooms add column if not exists personal_slug text;
create table if not exists public.studio_share_links(
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('event','personal')),
  event_id text references public.events(id) on delete cascade,
  slug text,
  token text,
  host_user_id uuid,
  current_room_id uuid references public.video_rooms(id) on delete set null,
  max_participants int not null default 2 check (max_participants between 2 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create unique index if not exists studio_share_links_event_active on public.studio_share_links(event_id) where kind='event' and active;
create unique index if not exists studio_share_links_slug on public.studio_share_links(slug) where kind='personal';
alter table public.studio_share_links enable row level security;
revoke all on public.studio_share_links from anon, authenticated;
grant select,insert,update,delete on public.studio_share_links to service_role;

create or replace function public.studio_join_guest(p_room uuid,p_user uuid,p_hash text,p_guest text,p_name text) returns jsonb
language plpgsql set search_path to 'public','pg_temp' as $g$
declare r video_rooms%rowtype;
begin
 select * into r from video_rooms where id=p_room for update;
 if not found or r.status='ended' then raise exception 'ROOM_CLOSED'; end if;
 if coalesce(p_guest,'')='' or length(p_guest)>120 then raise exception 'FORBIDDEN'; end if;
 if (select count(*) from studio_room_sessions where room_id=p_room and not revoked and last_seen>now()-interval '45 seconds')>=r.max_participants then raise exception 'ROOM_FULL'; end if;
 insert into studio_room_sessions(token_hash,room_id,user_id,guest_id,admitted,expires_at)
 values(p_hash,p_room,p_user,p_guest,false,now()+interval '6 hours');
 insert into video_room_participants(room_id,user_id,display_name,is_host,is_speaker,is_muted,is_video_off)
 values(p_room,p_user,left(coalesce(nullif(trim(p_name),''),'Gość'),100),false,false,true,true);
 return jsonb_build_object('admitted',false,'room_id',r.id,'user_id',p_user,'is_host',false,'mode',r.room_type,'title',r.room_name);
end $g$;
revoke all on function public.studio_join_guest(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.studio_join_guest(uuid,uuid,text,text,text) to service_role;

-- studio_exchange: sesje gości (guest_id) i pokoje bez wydarzenia (Mój pokój).
DO $mig$
DECLARE d text := pg_get_functiondef('public.studio_exchange(text,jsonb)'::regprocedure);
  a1 text := $q$not exists(select 1 from events where id=r.event_id and status<>'Odwołane')$q$;
  b1 text := $q$(r.event_id is not null and not exists(select 1 from events where id=r.event_id and status<>'Odwołane'))$q$;
  a2 text := $q$(not host and not exists(select 1 from registrations where id=s.registration_id$q$;
  b2 text := $q$(not host and s.guest_id is null and not exists(select 1 from registrations where id=s.registration_id$q$;
  a3 text := $q$coalesce('reg:'||s.registration_id,'admin:'||s.admin_user_id::text)$q$;
  b3 text := $q$coalesce('reg:'||s.registration_id,'admin:'||s.admin_user_id::text,'guest:'||s.guest_id)$q$;
BEGIN
  IF position(b2 in d) > 0 THEN RETURN; END IF; -- już zastosowane
  IF position(a1 in d)=0 OR position(a2 in d)=0 OR position(a3 in d)=0 THEN RAISE EXCEPTION 'studio_exchange: fragment not found'; END IF;
  EXECUTE replace(replace(replace(d, a1, b1), a2, b2), a3, b3);
END $mig$;
