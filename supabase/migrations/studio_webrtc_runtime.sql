-- Runtime for the original EQApp WebRTC engine on Exmortis.
-- All communication with these tables is through studioRoom (service role only).
alter table public.video_rooms add column if not exists event_id text references public.events(id) on delete cascade;
alter table public.video_rooms add column if not exists studio_state jsonb not null default '{}'::jsonb;
create unique index if not exists studio_event_room_idx on public.video_rooms(event_id);
alter table public.video_room_participants add column if not exists is_speaker boolean not null default false;
alter table public.video_room_participants add column if not exists hand_raised boolean not null default false;
alter table public.video_room_participants add column if not exists chat_muted boolean not null default false;
alter table public.video_room_participants add column if not exists force_muted boolean not null default false;
alter table public.video_room_messages add column if not exists display_name text not null default '';
alter table public.video_room_messages add column if not exists message_type text not null default 'chat';
alter table public.studio_turn_configuration add column if not exists shared_secret text not null default '';
create table if not exists public.studio_room_sessions (
  token_hash text primary key check (length(token_hash)=64),
  room_id uuid not null references public.video_rooms(id) on delete cascade,
  user_id uuid not null,
  registration_id text references public.registrations(id) on delete cascade,
  admin_user_id uuid references auth.users(id) on delete cascade,
  admitted boolean not null default false,
  revoked boolean not null default false,
  expires_at timestamptz not null,
  last_seen timestamptz not null default now(),
  unique(room_id,user_id)
);
create index if not exists studio_sessions_room_active on public.studio_room_sessions(room_id,last_seen) where not revoked;
create index if not exists studio_sessions_registration on public.studio_room_sessions(room_id,registration_id) where not revoked;
create index if not exists studio_signals_delivery on public.video_room_signals(room_id,to_user_id,created_at);
create index if not exists studio_messages_room_time on public.video_room_messages(room_id,created_at desc);
create index if not exists studio_reg_event_status on public.registrations(event_id,status);
create table if not exists public.studio_access_attempts (key text primary key, at timestamptz not null default now(), attempts int not null default 1);
alter table public.studio_room_sessions enable row level security;
alter table public.studio_access_attempts enable row level security;
revoke all on public.video_rooms, public.video_room_participants, public.video_room_signals, public.video_room_messages, public.studio_turn_configuration, public.studio_room_sessions, public.studio_access_attempts from public, anon, authenticated;
grant select,insert,update,delete on public.video_rooms, public.video_room_participants, public.video_room_signals, public.video_room_messages, public.studio_turn_configuration, public.studio_room_sessions, public.studio_access_attempts to service_role;
-- One atomic operation to replace the preceding session for the same registration.
create or replace function public.studio_join_session(
 p_room uuid,p_user uuid,p_hash text,p_reg text,p_admin uuid,p_name text
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare r video_rooms%rowtype; a boolean; old studio_room_sessions%rowtype;
begin
 select * into r from video_rooms where id=p_room for update;
 if not found or r.status='ended' then raise exception 'ROOM_CLOSED'; end if;
 if p_admin is not null and p_admin<>r.host_user_id then raise exception 'FORBIDDEN'; end if;
 if p_admin is null and not exists(select 1 from registrations where id=p_reg and event_id=r.event_id and status in ('Zapisany','Obecny')) then raise exception 'FORBIDDEN'; end if;
 for old in select * from studio_room_sessions where room_id=p_room and not revoked and ((p_reg is not null and registration_id=p_reg) or (p_admin is not null and admin_user_id=p_admin)) loop
  update studio_room_sessions set revoked=true where token_hash=old.token_hash;
  delete from video_room_participants where room_id=p_room and user_id=old.user_id;
 end loop;
 if (select count(*) from studio_room_sessions where room_id=p_room and not revoked and last_seen>now()-interval '45 seconds')>=r.max_participants then raise exception 'ROOM_FULL'; end if;
 a:=p_admin is not null or (not coalesce(r.enable_lobby,true) and r.status='live');
 insert into studio_room_sessions(token_hash,room_id,user_id,registration_id,admin_user_id,admitted,expires_at)
 values(p_hash,p_room,p_user,p_reg,p_admin,a,now()+interval '12 hours');
 insert into video_room_participants(room_id,user_id,display_name,is_host,is_speaker,is_muted,is_video_off)
 values(p_room,p_user,left(p_name,100),p_admin is not null,p_admin is not null,true,true);
 if p_reg is not null then update registrations set joined_at=coalesce(joined_at,now()) where id=p_reg; end if;
 return jsonb_build_object('admitted',a,'room_id',r.id,'user_id',p_user,'is_host',p_admin is not null,'mode',r.room_type,'title',r.room_name);
end $$;
revoke all on function public.studio_join_session(uuid,uuid,text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.studio_join_session(uuid,uuid,text,text,uuid,text) to service_role;

-- Identity is taken only from the opaque session, not from caller-provided room or sender IDs.
create or replace function public.studio_exchange(p_hash text,p_body jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare s studio_room_sessions%rowtype; r video_rooms%rowtype; self video_room_participants%rowtype;
 action text:=coalesce(p_body->>'action','poll'); target uuid; item jsonb; msg text; roster jsonb; signals jsonb; messages jsonb; lobby jsonb;
 host boolean; typ text;
begin
 select * into s from studio_room_sessions where token_hash=p_hash and not revoked and expires_at>now() for update;
 if not found then return jsonb_build_object('closed',true,'reason','Sesja wygasła lub została zakończona.'); end if;
 select * into r from video_rooms where id=s.room_id;
 select * into self from video_room_participants where room_id=s.room_id and user_id=s.user_id;
 host:=s.admin_user_id is not null and s.admin_user_id=r.host_user_id;
 if r.status='ended' or not exists(select 1 from events where id=r.event_id and status<>'Odwołane') or self.id is null or
  (not host and not exists(select 1 from registrations where id=s.registration_id and event_id=r.event_id and status in ('Zapisany','Obecny'))) then
  return jsonb_build_object('closed',true,'reason','Spotkanie zostało zakończone lub dostęp cofnięty.');
 end if;
 update studio_room_sessions set last_seen=now() where token_hash=p_hash;
 update video_room_participants set last_ping_at=now() where id=self.id;
 if action='leave' then
  update studio_room_sessions set revoked=true where token_hash=p_hash;
  delete from video_room_participants where id=self.id;
  return jsonb_build_object('closed',true);
 end if;
 if action='start' and host then
  update video_rooms set status='live',started_at=coalesce(started_at,now()) where id=r.id;
  if not coalesce(r.enable_lobby,true) then update studio_room_sessions set admitted=true where room_id=r.id and not revoked; end if;
 elsif action='end' and host then
  update video_rooms set status='ended',ended_at=now() where id=r.id;
  update studio_room_sessions set revoked=true where room_id=r.id;
  return jsonb_build_object('closed',true);
 elsif action in ('admit','kick','speaker','force_mute','chat_mute') and host then
  target:=(p_body->>'target')::uuid;
  if target=s.user_id then raise exception 'FORBIDDEN'; end if;
  if action='admit' then
   update studio_room_sessions set admitted=true where room_id=r.id and user_id=target and not revoked;
  elsif action='kick' then
   update studio_room_sessions set revoked=true where room_id=r.id and user_id=target;
   delete from video_room_participants where room_id=r.id and user_id=target;
  elsif action='speaker' then
   update video_room_participants set is_speaker=coalesce((p_body->>'value')::boolean,false) where room_id=r.id and user_id=target;
  elsif action='force_mute' then
   update video_room_participants set force_muted=coalesce((p_body->>'value')::boolean,true),is_muted=true where room_id=r.id and user_id=target;
  elsif action='chat_mute' then
   update video_room_participants set chat_muted=coalesce((p_body->>'value')::boolean,true) where room_id=r.id and user_id=target;
  end if;
 elsif action='room_state' and host then
  if jsonb_typeof(p_body->'state')<>'object' or length((p_body->'state')::text)>10000 then raise exception 'INVALID_STATE'; end if;
  update video_rooms set studio_state=p_body->'state' where id=r.id;
 elsif action<>'poll' then raise exception 'FORBIDDEN';
 end if;
 select * into r from video_rooms where id=s.room_id;
 if not s.admitted or (r.status<>'live' and not host) then
  return jsonb_build_object('admitted',false,'status',r.status,'mode',r.room_type);
 end if;
 if jsonb_typeof(p_body->'status')='object' then
  update video_room_participants set
   is_muted=case when force_muted or (r.room_type='broadcast' and not (host or is_speaker)) then true else coalesce((p_body->'status'->>'is_muted')::boolean,is_muted) end,
   is_video_off=case when r.room_type='broadcast' and not (host or is_speaker) then true else coalesce((p_body->'status'->>'is_video_off')::boolean,is_video_off) end,
   is_screen_sharing=case when host or is_speaker or r.room_type<>'broadcast' then coalesce((p_body->'status'->>'is_screen_sharing')::boolean,is_screen_sharing) else false end,
   hand_raised=coalesce((p_body->'status'->>'hand_raised')::boolean,hand_raised)
   where id=self.id;
 end if;
 -- ACKs are scoped to this recipient. A failed HTTP response is safely retried.
 delete from video_room_signals where room_id=r.id and to_user_id=s.user_id and id in (
  select value::uuid from jsonb_array_elements_text(case when jsonb_typeof(p_body->'acks')='array' then p_body->'acks' else '[]'::jsonb end) limit 500);
 for item in select value from jsonb_array_elements(case when jsonb_typeof(p_body->'outgoing')='array' then p_body->'outgoing' else '[]'::jsonb end) limit 48 loop
  typ:=item->>'signal_type';
  if typ not in ('offer','answer','ice-candidate','join','leave') or length(coalesce((item->'signal_data')::text,''))>64000 then continue; end if;
  if item->>'to_user_id' is null then
   if typ not in ('join','leave') then continue; end if;
   insert into video_room_signals(id,room_id,from_user_id,to_user_id,signal_type,signal_data,expires_at)
    select md5((item->>'id')||q.user_id::text)::uuid,r.id,s.user_id,q.user_id,typ,item->'signal_data',now()+interval '90 seconds'
    from studio_room_sessions q where q.room_id=r.id and q.user_id<>s.user_id and q.admitted and not q.revoked and q.last_seen>now()-interval '45 seconds'
    on conflict(id) do nothing;
  else
   target:=(item->>'to_user_id')::uuid;
   if target=s.user_id or not exists(select 1 from studio_room_sessions q join video_room_participants v on v.room_id=q.room_id and v.user_id=q.user_id where q.room_id=r.id and q.user_id=target and q.admitted and not q.revoked and q.last_seen>now()-interval '45 seconds' and (r.room_type<>'broadcast' or host or self.is_speaker or v.is_host or v.is_speaker)) then continue; end if;
   insert into video_room_signals(id,room_id,from_user_id,to_user_id,signal_type,signal_data,expires_at)
    values((item->>'id')::uuid,r.id,s.user_id,target,typ,item->'signal_data',now()+interval '90 seconds') on conflict(id) do nothing;
  end if;
 end loop;
 if coalesce(r.enable_chat,true) and not self.chat_muted and jsonb_typeof(p_body->'chat')='array' then
  for item in select value from jsonb_array_elements(p_body->'chat') limit 5 loop
   msg:=left(trim(item->>'content'),2000);
   typ:=case when item->>'type' in ('reaction','question') then item->>'type' else 'chat' end;
   if length(msg)>0 then
    insert into video_room_messages(id,room_id,user_id,content,display_name,message_type) values((item->>'id')::uuid,r.id,s.user_id,msg,self.display_name,typ) on conflict(id) do nothing;
   end if;
  end loop;
 end if;
 select coalesce(jsonb_agg(to_jsonb(v) order by v.is_host desc,v.joined_at),'[]') into roster
 from video_room_participants v join studio_room_sessions q on q.room_id=v.room_id and q.user_id=v.user_id
 where v.room_id=r.id and q.admitted and not q.revoked and q.last_seen>now()-interval '45 seconds';
 select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at,v.id),'[]') into signals from
 (select * from video_room_signals where room_id=r.id and to_user_id=s.user_id and expires_at>now() order by created_at,id limit 500) v;
 select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at,v.id),'[]') into messages from
 (select * from video_room_messages where room_id=r.id order by created_at desc,id desc limit 100) v;
 if host then
 select coalesce(jsonb_agg(to_jsonb(v)),'[]') into lobby from video_room_participants v join studio_room_sessions q on q.room_id=v.room_id and q.user_id=v.user_id
 where v.room_id=r.id and not q.admitted and not q.revoked and q.last_seen>now()-interval '45 seconds';
 end if;
 return jsonb_build_object('admitted',true,'status',r.status,'mode',r.room_type,'participants',roster,'signals',signals,'messages',messages,'lobby',coalesce(lobby,'[]'),'state',r.studio_state);
end $$;
revoke all on function public.studio_exchange(text,jsonb) from public,anon,authenticated;
grant execute on function public.studio_exchange(text,jsonb) to service_role;
