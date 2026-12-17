-- EXLIVE (17.12.2026): jednorazowe zaproszenia do „Mojego pokoju”.
-- Zaproszenie = wiersz kind='invite' w studio_share_links: token 32 hex, etykieta, ważność, pierwsze użycie.
-- Po pierwszym wejściu zaproszenie jest przypięte do tej jednej rozmowy (current_room_id): ponowne wejście
-- po zerwaniu połączenia działa tylko do tej samej, wciąż otwartej rozmowy. Dostęp wyłącznie z funkcji serwera.
alter table public.studio_share_links drop constraint if exists studio_share_links_kind_check;
alter table public.studio_share_links add constraint studio_share_links_kind_check check (kind in ('event','personal','invite'));
alter table public.studio_share_links add column if not exists label text;
alter table public.studio_share_links add column if not exists expires_at timestamptz;
alter table public.studio_share_links add column if not exists used_at timestamptz;
create unique index if not exists studio_share_links_invite_token on public.studio_share_links(token) where kind='invite';
create index if not exists studio_share_links_invite_host on public.studio_share_links(host_user_id, created_at desc) where kind='invite';
