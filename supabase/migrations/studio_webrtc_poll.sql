-- Studio parity: durable polls and moderation. Service role only.
alter table public.studio_room_sessions add column if not exists kicked boolean not null default false;
create table if not exists public.studio_polls (
 id uuid primary key default gen_random_uuid(), room_id uuid not null references public.video_rooms(id) on delete cascade,
 question text not null, options text[] not null, is_active boolean not null default true,
 created_at timestamptz not null default now(), check(cardinality(options) between 2 and 6)
);
create unique index if not exists studio_one_active_poll on public.studio_polls(room_id) where is_active;
create index if not exists studio_poll_latest on public.studio_polls(room_id,created_at desc);
create table if not exists public.studio_poll_votes (
 poll_id uuid not null references public.studio_polls(id) on delete cascade, voter text not null, option_index int not null check(option_index between 0 and 5),
 primary key(poll_id,voter)
);
alter table public.studio_polls enable row level security;
alter table public.studio_poll_votes enable row level security;
revoke all on public.studio_polls,public.studio_poll_votes from public,anon,authenticated;
grant select,insert,update,delete on public.studio_polls,public.studio_poll_votes to service_role;
create or replace function public.studio_poll_action(p_room uuid,p_voter text,p_host boolean,p_body jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare p studio_polls%rowtype; a text:=coalesce(p_body->>'action','read'); op text[]; q text; v int; n int; counts int[]; shares int[];
begin
 if a in ('poll_start','poll_end','poll_vote') then
  perform 1 from video_rooms where id=p_room for update;
 end if;
 select * into p from studio_polls where room_id=p_room order by created_at desc,id desc limit 1;
 if a='poll_start' then
  if not p_host or jsonb_typeof(p_body->'options')<>'array' then raise exception 'FORBIDDEN'; end if;
  q:=left(trim(p_body->>'question'),300);
  select array_agg(left(trim(value),200) order by ord) into op from jsonb_array_elements_text(p_body->'options') with ordinality t(value,ord) where length(trim(value))>0;
  if coalesce(length(q),0)=0 or coalesce(cardinality(op),0) not between 2 and 6 then raise exception 'INVALID_POLL'; end if;
  update studio_polls set is_active=false where room_id=p_room and is_active;
  insert into studio_polls(room_id,question,options) values(p_room,q,op) returning * into p;
 elsif a='poll_end' then
  if not p_host then raise exception 'FORBIDDEN'; end if;
  if p.id is not null and p.id::text=p_body->>'poll_id' then update studio_polls set is_active=false where id=p.id returning * into p; end if;
 elsif a='poll_vote' then
  if p.id is null or not p.is_active or p.id::text<>coalesce(p_body->>'poll_id','') then raise exception 'INVALID_POLL'; end if;
  if (p_body->>'option') is null or (p_body->>'option') !~ '^[0-5]$' then raise exception 'INVALID_POLL'; end if;
  v:=(p_body->>'option')::int;
  if v>=cardinality(p.options) then raise exception 'INVALID_POLL'; end if;
  insert into studio_poll_votes(poll_id,voter,option_index) values(p.id,p_voter,v) on conflict(poll_id,voter) do nothing;
 end if;
 if p.id is null then return null; end if;
 select option_index into v from studio_poll_votes where poll_id=p.id and voter=p_voter;
 if p_host or v is not null or not p.is_active then
  select array_agg(coalesce(c.n,0) order by i),coalesce(sum(c.n),0) into counts,n from generate_series(0,cardinality(p.options)-1) i left join
   (select option_index,count(*)::int n from studio_poll_votes where poll_id=p.id group by option_index) c on c.option_index=i;
  select array_agg(case when n>0 then round(100.0*k/n)::int else 0 end order by ord) into shares from unnest(counts) with ordinality t(k,ord);
 end if;
 return jsonb_build_object('id',p.id,'question',p.question,'options',p.options,'is_active',p.is_active,'my_vote',v,'percents',shares,'counts',case when p_host then counts else null end,'total',case when p_host then n else null end);
end $$;
revoke all on function public.studio_poll_action(uuid,text,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.studio_poll_action(uuid,text,boolean,jsonb) to service_role;

create or replace function public.studio_join_session(
 p_room uuid,p_user uuid,p_hash text,p_reg text,p_admin uuid,p_name text
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare r video_rooms%rowtype; a boolean; old studio_room_sessions%rowtype;
begin
 select * into r from video_rooms where id=p_room for update;
 if not found or r.status='ended' then raise exception 'ROOM_CLOSED'; end if;
 if p_admin is not null and p_admin<>r.host_user_id then raise exception 'FORBIDDEN'; end if;
 if p_admin is null and not exists(select 1 from registrations where id=p_reg and event_id=r.event_id and status in ('Zapisany','Obecny')) then raise exception 'FORBIDDEN'; end if;
 if p_reg is not null and exists(select 1 from studio_room_sessions where room_id=p_room and registration_id=p_reg and kicked) then raise exception 'FORBIDDEN'; end if;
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
 if p_reg is not null and a then update registrations set joined_at=coalesce(joined_at,now()) where id=p_reg; end if;
 return jsonb_build_object('admitted',a,'room_id',r.id,'user_id',p_user,'is_host',p_admin is not null,'mode',r.room_type,'title',r.room_name);
end $$;
revoke all on function public.studio_join_session(uuid,uuid,text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.studio_join_session(uuid,uuid,text,text,uuid,text) to service_role;

-- Identity is taken only from the opaque session, not from caller-provided room or sender IDs.
create or replace function public.studio_exchange(p_hash text,p_body jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare s studio_room_sessions%rowtype; r video_rooms%rowtype; self video_room_participants%rowtype;
 action text:=coalesce(p_body->>'action','poll'); target uuid; item jsonb; msg text; roster jsonb; signals jsonb; messages jsonb; lobby jsonb;
 host boolean; typ text; poll_result jsonb;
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
   update studio_room_sessions set revoked=true,kicked=true where room_id=r.id and user_id=target;
   delete from video_room_participants where room_id=r.id and user_id=target;
  elsif action='speaker' then
   update video_room_participants set is_speaker=coalesce((p_body->>'value')::boolean,false) where room_id=r.id and user_id=target;
  elsif action='force_mute' then
   update video_room_participants set force_muted=coalesce((p_body->>'value')::boolean,true),is_muted=true where room_id=r.id and user_id=target;
  elsif action='chat_mute' then
   update video_room_participants set chat_muted=coalesce((p_body->>'value')::boolean,true) where room_id=r.id and user_id=target;
  end if;
 elsif action in ('poll_start','poll_end','poll_vote') then
  if not s.admitted or (r.status<>'live' and not host) then raise exception 'FORBIDDEN'; end if;
  perform public.studio_poll_action(r.id,coalesce('reg:'||s.registration_id,'admin:'||s.admin_user_id::text),host,p_body);
 elsif action='room_state' and host then
  if jsonb_typeof(p_body->'state')<>'object' or length((p_body->'state')::text)>10000 then raise exception 'INVALID_STATE'; end if;
  update video_rooms set studio_state=p_body->'state' where id=r.id;
 elsif action<>'poll' then raise exception 'FORBIDDEN';
 end if;
 select * into r from video_rooms where id=s.room_id;
 if not s.admitted or (r.status<>'live' and not host) then
  return jsonb_build_object('admitted',false,'status',r.status,'mode',r.room_type);
 end if;
 if s.registration_id is not null then update registrations set joined_at=now() where id=s.registration_id and joined_at is null; end if;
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
 poll_result:=public.studio_poll_action(r.id,coalesce('reg:'||s.registration_id,'admin:'||s.admin_user_id::text),host,'{}'::jsonb);
 return jsonb_build_object('poll',poll_result,'admitted',true,'status',r.status,'mode',r.room_type,'participants',roster,'signals',signals,'messages',messages,'lobby',coalesce(lobby,'[]'),'state',r.studio_state);
end $$;
revoke all on function public.studio_exchange(text,jsonb) from public,anon,authenticated;
grant execute on function public.studio_exchange(text,jsonb) to service_role;
