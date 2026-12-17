-- EXLIVE (17.12.2026): retencja danych pokoi (MASTER v2.0, sekcja 20). Uruchamiane co godzinę przez pg_cron.
-- • sygnały WebRTC: usuwane 10 min po wygaśnięciu (dane techniczne);
-- • czat, pytania, reakcje, uczestnicy i sesje pokoju: usuwane p_days dni po zakończeniu pokoju;
-- • próby wejścia (ograniczanie): 30 dni; zużyte/wygasłe/odwołane zaproszenia: 90 dni;
-- • obecność minutowa (studio_presence, bez danych osób): 365 dni — do statystyk.
-- Pokoje (video_rooms) zostają: statystyki zakończonych spotkań liczą się z ich numerów.
create or replace function public.exlive_cleanup(p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare n_sig int; n_msg int; n_part int; n_sess int; n_try int := 0; n_inv int; n_pres int;
begin
  delete from video_room_signals where expires_at < now() - interval '10 minutes';
  get diagnostics n_sig = row_count;
  delete from video_room_messages m using video_rooms r
    where m.room_id = r.id and r.status = 'ended' and r.ended_at < now() - make_interval(days => p_days);
  get diagnostics n_msg = row_count;
  delete from video_room_participants p using video_rooms r
    where p.room_id = r.id and r.status = 'ended' and r.ended_at < now() - make_interval(days => p_days);
  get diagnostics n_part = row_count;
  delete from studio_room_sessions s using video_rooms r
    where s.room_id = r.id and r.status = 'ended' and r.ended_at < now() - make_interval(days => p_days);
  get diagnostics n_sess = row_count;
  if to_regclass('public.studio_access_attempts') is not null then
    execute 'delete from public.studio_access_attempts where created_at < now() - interval ''30 days''';
    get diagnostics n_try = row_count;
  end if;
  delete from studio_share_links where kind = 'invite'
    and (not active or used_at is not null or expires_at < now()) and updated_at < now() - interval '90 days';
  get diagnostics n_inv = row_count;
  delete from studio_presence where minute < now() - interval '365 days';
  get diagnostics n_pres = row_count;
  return jsonb_build_object('signals', n_sig, 'messages', n_msg, 'participants', n_part, 'sessions', n_sess,
    'attempts', n_try, 'invites', n_inv, 'presence', n_pres);
end $$;
revoke all on function public.exlive_cleanup(int) from public, anon, authenticated;

select cron.unschedule('exlive_cleanup') where exists (select 1 from cron.job where jobname = 'exlive_cleanup');
select cron.schedule('exlive_cleanup', '23 * * * *', 'select public.exlive_cleanup(30)');
