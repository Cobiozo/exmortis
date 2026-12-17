-- EXLIVE v2 (17.12.2026): pokój w układzie z noweeqq — treść sceny (slajdy, YouTube, tablica), pytania z odpowiedziami
-- i poparciem, pytanie pokazane wszystkim, latające reakcje, nagrywanie na hosting (server.js).
-- studio_exchange = wersja z exlive_obecnosc.sql (goście, pokoje bez event_id, scena w poczekalni, prywatność webinaru,
-- studio_presence) + nowe akcje. Pole messages zostaje bez zmian, więc dotychczasowy front działa dalej.
alter table public.video_rooms add column if not exists studio_content jsonb;
alter table public.video_rooms add column if not exists studio_content_v integer not null default 0;
alter table public.video_room_messages add column if not exists answer text;
alter table public.video_room_messages add column if not exists answered_at timestamptz;
alter table public.video_room_messages add column if not exists pinned boolean not null default false;
alter table public.video_room_messages add column if not exists supporters uuid[] not null default '{}';
create index if not exists video_room_messages_room_type_idx on public.video_room_messages(room_id,message_type,created_at desc);

CREATE OR REPLACE FUNCTION public.studio_exchange(p_hash text, p_body jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare s studio_room_sessions%rowtype; r video_rooms%rowtype; self video_room_participants%rowtype;
 action text:=coalesce(p_body->>'action','poll'); target uuid; item jsonb; msg text; roster jsonb; signals jsonb; messages jsonb; lobby jsonb;
 host boolean; typ text; poll_result jsonb;
 v_questions jsonb; v_reactions jsonb; v_pinned jsonb; qid uuid; v_flag boolean;
begin
 select * into s from studio_room_sessions where token_hash=p_hash and not revoked and expires_at>now() for update;
 if not found then return jsonb_build_object('closed',true,'reason','Sesja wygasła lub została zakończona.'); end if;
 select * into r from video_rooms where id=s.room_id;
 select * into self from video_room_participants where room_id=s.room_id and user_id=s.user_id;
 host:=s.admin_user_id is not null and s.admin_user_id=r.host_user_id;
 if r.status='ended' or (r.event_id is not null and not exists(select 1 from events where id=r.event_id and status<>'Odwołane')) or self.id is null or
  (not host and s.guest_id is null and not exists(select 1 from registrations where id=s.registration_id and event_id=r.event_id and status in ('Zapisany','Obecny'))) then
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
  perform public.studio_poll_action(r.id,coalesce('reg:'||s.registration_id,'admin:'||s.admin_user_id::text,'guest:'||s.guest_id),host,p_body);
 -- EXLIVE v2: treść sceny (slajdy, film YouTube, tablica) — osobno od studio_state (scena Studia + CTA), z numerem wersji.
 elsif action='content' and host then
  if jsonb_typeof(p_body->'content')<>'object' or length((p_body->'content')::text)>60000 then raise exception 'INVALID_STATE'; end if;
  update video_rooms set studio_content=p_body->'content',studio_content_v=coalesce(studio_content_v,0)+1 where id=r.id;
 -- EXLIVE v2: pytania (odpowiedź, omówione, pokazanie wszystkim, usunięcie) — tylko prowadzący.
 elsif action in ('question_answer','question_pin','message_delete') and host then
  qid:=(p_body->>'target')::uuid;
  if action='question_answer' then
   update video_room_messages set answer=nullif(left(trim(coalesce(p_body->>'answer','')),4000),''),answered_at=coalesce(answered_at,now())
    where id=qid and room_id=r.id and message_type='question';
  elsif action='question_pin' then
   v_flag:=coalesce((p_body->>'value')::boolean,true);
   update video_room_messages set pinned=false where room_id=r.id and pinned and id<>qid;
   update video_room_messages set pinned=v_flag where id=qid and room_id=r.id and message_type='question';
  else
   delete from video_room_messages where id=qid and room_id=r.id;
  end if;
 -- Poparcie pytania: tylko w spotkaniu (w webinarze widz widzi wyłącznie swoje pytania), nie własnego.
 elsif action='question_vote' then
  if not s.admitted or r.status<>'live' or r.room_type='broadcast' then raise exception 'FORBIDDEN'; end if;
  qid:=(p_body->>'target')::uuid;
  update video_room_messages set supporters=case when s.user_id=any(supporters) then array_remove(supporters,s.user_id) else array_append(supporters,s.user_id) end
   where id=qid and room_id=r.id and message_type='question' and user_id<>s.user_id;
 elsif action='room_state' and host then
  if jsonb_typeof(p_body->'state')<>'object' or length((p_body->'state')::text)>10000 then raise exception 'INVALID_STATE'; end if;
  update video_rooms set studio_state=p_body->'state' where id=r.id;
 elsif action<>'poll' then raise exception 'FORBIDDEN';
 end if;
 select * into r from video_rooms where id=s.room_id;
 if not s.admitted or (r.status<>'live' and not host) then
  return jsonb_build_object('admitted',false,'status',r.status,'mode',r.room_type,'state',jsonb_build_object('scene',r.studio_state->'scene'));
 end if;
 if s.registration_id is not null then update registrations set joined_at=now() where id=s.registration_id and joined_at is null; end if;
 insert into studio_presence(room_id,user_id,minute,is_host) values(r.id,s.user_id,date_trunc('minute',now()),host) on conflict do nothing;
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
 where v.room_id=r.id and q.admitted and not q.revoked and q.last_seen>now()-interval '45 seconds'
   and (r.room_type<>'broadcast' or host or self.is_speaker or v.is_host or v.is_speaker or v.user_id=s.user_id);
 select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at,v.id),'[]') into signals from
 (select * from video_room_signals where room_id=r.id and to_user_id=s.user_id and expires_at>now() order by created_at,id limit 500) v;
 select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at,v.id),'[]') into messages from
 (select * from video_room_messages where room_id=r.id
   and (r.room_type<>'broadcast' or host or message_type is distinct from 'question' or user_id=s.user_id)
   order by created_at desc,id desc limit 100) v;
 if host then
 select coalesce(jsonb_agg(to_jsonb(v)),'[]') into lobby from video_room_participants v join studio_room_sessions q on q.room_id=v.room_id and q.user_id=v.user_id
 where v.room_id=r.id and not q.admitted and not q.revoked and q.last_seen>now()-interval '45 seconds';
 end if;
 -- EXLIVE v2: pytania osobno (ta sama zasada prywatności co w messages), pytanie pokazane wszystkim, reakcje z ostatnich sekund.
 select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at,v.id),'[]') into v_questions from
 (select id,user_id,display_name,content,created_at,answer,answered_at,pinned,cardinality(supporters) as votes,(s.user_id=any(supporters)) as voted
   from video_room_messages where room_id=r.id and message_type='question'
   and (r.room_type<>'broadcast' or host or user_id=s.user_id)
   order by created_at desc,id desc limit 200) v;
 -- Prywatność webinaru: w trybie broadcast widz nie dostaje imienia autora pokazanego pytania.
 select jsonb_build_object('id',id,'display_name',case when r.room_type='broadcast' and not host then null else display_name end,'content',content,'answer',answer) into v_pinned
  from video_room_messages where room_id=r.id and message_type='question' and pinned limit 1;
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'content',v.content)),'[]') into v_reactions from
 (select id,content from video_room_messages where room_id=r.id and message_type='reaction' and created_at>now()-interval '8 seconds'
   order by created_at desc limit 40) v;
 poll_result:=public.studio_poll_action(r.id,coalesce('reg:'||s.registration_id,'admin:'||s.admin_user_id::text,'guest:'||s.guest_id),host,'{}'::jsonb);
 return jsonb_build_object('poll',poll_result,'admitted',true,'status',r.status,'mode',r.room_type,'participants',roster,'signals',signals,'messages',messages,'lobby',coalesce(lobby,'[]'),'state',r.studio_state)
  || jsonb_build_object('questions',v_questions,'pinned',v_pinned,'reactions',v_reactions,'content_v',coalesce(r.studio_content_v,0),
     'content',case when jsonb_typeof(p_body->'content_v')='number' and (p_body->>'content_v')::numeric=coalesce(r.studio_content_v,0) then null else r.studio_content end);
end $function$;

