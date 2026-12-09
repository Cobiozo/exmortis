import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, escStr, requireAdmin } from "../_shared/supabase.ts";
import { waitUntil } from "../_shared/shim.ts";
import { loadAppUrl, APP_URL } from "../_shared/settings.ts";
import { sendMail, adminTo } from "../_shared/smtp.ts";
import { isUrgent } from "../_shared/crisis.ts";

// Podcast (9.12.2026, prośba Dawida): oceny 1–5 i komentarze pod odcinkami — tylko osoby z kontem.
// get      — bez logowania: średnia, liczba ocen, widoczne komentarze (podpis, treść, data, odpowiedź Dawida). Bez e-maili.
//            Zalogowana osoba widzi dodatkowo swoją ocenę i swoje komentarze, także ukryte (z dopiskiem).
// rate     — ocena 1–5 (zmiana w każdej chwili), unrate — usunięcie oceny.
// comment  — komentarz do 1500 znaków; limity: 5 na godzinę, 20 na dobę. Treść z sygnałami kryzysu NIE jest publikowana
//            (status „pilny”): osoba dostaje numery pomocy, Dawid — mail bez treści z linkiem do panelu.
// delete   — usunięcie własnego komentarza.
// admin_*  — tylko admin: lista, pokaż/ukryj, odpowiedź pod komentarzem, usunięcie.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (error: string, status = 400) => Response.json({ error }, { status });
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
const mail = (body: string) => `<div style="background:#0A0A0B;color:#E2E2E2;font-family:Georgia,serif;padding:32px;max-width:520px"><p style="letter-spacing:4px;color:#C9A24A;font-size:13px">EXMORTIS</p>${body}</div>`;

// Podpis pod komentarzem: to, co osoba wpisała, albo imię z konta (bez nazwiska). Nigdy fragment e-maila.
function signature(wanted: unknown, me: Record<string, unknown>) {
  const w = clean(wanted, 40).replace(/\s+/g, " ");
  if (w && !/@/.test(w)) return w;
  const local = String(me.email || "").split("@")[0].toLowerCase();
  const full = String(me.full_name || "").trim();
  if (!full || full.toLowerCase() === local) return "Osoba słuchająca";
  const [first, second] = full.split(/\s+/);
  return second ? `${first} ${second[0].toUpperCase()}.` : first;
}

async function episodeOk(base44, id: string) {
  if (!id || id.length > 80) return false;
  const r = await runSql(base44, `SELECT 1 FROM public.exm_podcastepisode WHERE id = ${escStr(id)}
    AND data->>'status' IN ('opublikowany','zaplanowany') AND (data->>'publikacja') <= to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS') LIMIT 1`, true);
  return r.length > 0;
}

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "get");
    const me = await base44.auth.me().catch(() => null);
    const email = me?.email ? String(me.email).trim().toLowerCase() : "";
    if (me?.role === "zablokowane") return bad("To konto jest zablokowane.", 403);

    if (action === "get") {
      const ep = String(body.episode_id || "").slice(0, 80);
      if (!ep) return bad("Brak odcinka");
      const stats = (await runSql(base44, `SELECT round(avg(ocena)::numeric, 1)::float AS srednia, count(*)::int AS ile FROM public.podcast_oceny WHERE episode_id = ${escStr(ep)}`, true))[0] || {};
      const mine = email ? (await runSql(base44, `SELECT ocena FROM public.podcast_oceny WHERE episode_id = ${escStr(ep)} AND email = ${escStr(email)}`, true))[0]?.ocena || 0 : 0;
      const rows = await runSql(base44, `SELECT id, autor, tresc, status, odpowiedz, odpowiedz_at, created_at, (email = ${escStr(email || "-")}) AS mine
        FROM public.podcast_komentarze WHERE episode_id = ${escStr(ep)} AND (status = 'widoczny' OR email = ${escStr(email || "-")})
        ORDER BY created_at DESC LIMIT 200`, true);
      return Response.json({
        srednia: stats.ile ? stats.srednia : null, ile: stats.ile || 0, moja: mine, zalogowany: !!email,
        podpis: email ? signature("", me) : "",
        komentarze: rows.map((r) => ({ ...r, status: r.mine ? r.status : undefined })),
      });
    }

    if (["rate", "unrate", "comment", "delete"].includes(action)) {
      if (!email) return bad("Zaloguj się, aby oceniać i komentować.", 401);
      const ep = String(body.episode_id || "").slice(0, 80);

      if (action === "rate" || action === "unrate") {
        if (!(await episodeOk(base44, ep))) return bad("Nie ma takiego odcinka.", 404);
        if (action === "unrate") {
          await runSql(base44, `DELETE FROM public.podcast_oceny WHERE episode_id = ${escStr(ep)} AND email = ${escStr(email)}`);
        } else {
          const n = Math.round(Number(body.ocena));
          if (!(n >= 1 && n <= 5)) return bad("Ocena od 1 do 5.");
          await runSql(base44, `INSERT INTO public.podcast_oceny (episode_id, email, ocena) VALUES (${escStr(ep)}, ${escStr(email)}, ${n})
            ON CONFLICT (episode_id, email) DO UPDATE SET ocena = EXCLUDED.ocena, updated_at = now()`);
        }
        const s = (await runSql(base44, `SELECT round(avg(ocena)::numeric, 1)::float AS srednia, count(*)::int AS ile FROM public.podcast_oceny WHERE episode_id = ${escStr(ep)}`, true))[0] || {};
        return Response.json({ ok: true, srednia: s.ile ? s.srednia : null, ile: s.ile || 0, moja: action === "rate" ? Math.round(Number(body.ocena)) : 0 });
      }

      if (action === "delete") {
        const id = String(body.id || "");
        if (!UUID.test(id)) return bad("Nieprawidłowe dane.");
        await runSql(base44, `DELETE FROM public.podcast_komentarze WHERE id = ${escStr(id)} AND email = ${escStr(email)}`);
        return Response.json({ ok: true });
      }

      // comment
      if (!(await episodeOk(base44, ep))) return bad("Nie ma takiego odcinka.", 404);
      const tresc = clean(body.tresc, 1500);
      if (tresc.length < 2) return bad("Napisz kilka słów.");
      const lim = (await runSql(base44, `SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS h,
        count(*) FILTER (WHERE created_at > now() - interval '1 day')::int AS d FROM public.podcast_komentarze WHERE email = ${escStr(email)}`, true))[0] || {};
      if ((lim.h || 0) >= 5 || (lim.d || 0) >= 20) return bad("Dodano już dużo komentarzy. Spróbuj ponownie za jakiś czas.", 429);
      const pilny = isUrgent(tresc);
      const autor = signature(body.podpis, me);
      const row = (await runSql(base44, `INSERT INTO public.podcast_komentarze (episode_id, email, autor, tresc, status)
        VALUES (${escStr(ep)}, ${escStr(email)}, ${escStr(autor)}, ${escStr(tresc)}, ${pilny ? "'pilny'" : "'widoczny'"})
        RETURNING id, autor, tresc, status, created_at`))[0];
      waitUntil((async () => {
        await loadAppUrl(base44).catch(() => {});
        const admin = await adminTo(base44).catch(() => null);
        if (!admin) return;
        const link = `${APP_URL}/admin/glos?widok=podcast&tab=komentarze`;
        await sendMail(base44, {
          to: admin, kind: "inne",
          subject: pilny ? "Pilny komentarz pod odcinkiem podcastu" : "Nowy komentarz pod odcinkiem podcastu",
          html: mail(pilny
            ? `<h1 style="font-size:22px">Pilny komentarz</h1><p style="color:#8A8A8C;line-height:1.7">Komentarz ma sygnały kryzysu, więc nie został opublikowany. Przeczytaj go w panelu.</p><p><a href="${link}" style="color:#C9A24A">Otwórz panel</a></p>`
            : `<h1 style="font-size:22px">Nowy komentarz</h1><p style="color:#8A8A8C;line-height:1.7">Pod odcinkiem podcastu pojawił się nowy komentarz. Treść zobaczysz na stronie i w panelu.</p><p><a href="${link}" style="color:#C9A24A">Otwórz panel</a></p>`),
        }).catch(() => {});
      })());
      return Response.json({ ok: true, pilny, komentarz: { ...row, mine: true } });
    }

    // ===== Panel (tylko admin) =====
    await requireAdmin(base44);
    if (action === "admin_list") {
      const st = ["widoczny", "ukryty", "pilny"].includes(body.status) ? body.status : "";
      const rows = await runSql(base44, `SELECT k.id, k.episode_id, k.email, k.autor, k.tresc, k.status, k.odpowiedz, k.created_at,
          e.data->>'tytul' AS odcinek, e.data->>'slug' AS slug
        FROM public.podcast_komentarze k LEFT JOIN public.exm_podcastepisode e ON e.id = k.episode_id
        ${st ? `WHERE k.status = ${escStr(st)}` : ""} ORDER BY (k.status = 'pilny') DESC, k.created_at DESC LIMIT 300`, true);
      const counts = (await runSql(base44, `SELECT count(*) FILTER (WHERE status='pilny')::int AS pilne, count(*)::int AS wszystkie,
        count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS tydzien FROM public.podcast_komentarze`, true))[0] || {};
      return Response.json({ items: rows, counts });
    }
    const id = String(body.id || "");
    if (!UUID.test(id)) return bad("Nieprawidłowe dane.");
    if (action === "admin_status") {
      if (!["widoczny", "ukryty"].includes(body.status)) return bad("Nieprawidłowy status.");
      await runSql(base44, `UPDATE public.podcast_komentarze SET status = ${escStr(body.status)} WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true });
    }
    if (action === "admin_reply") {
      const t = clean(body.odpowiedz, 1500);
      await runSql(base44, `UPDATE public.podcast_komentarze SET odpowiedz = ${t ? escStr(t) : "NULL"}, odpowiedz_at = ${t ? "now()" : "NULL"} WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true });
    }
    if (action === "admin_delete") {
      await runSql(base44, `DELETE FROM public.podcast_komentarze WHERE id = ${escStr(id)}`);
      return Response.json({ ok: true });
    }
    return bad("Nieznana akcja");
  } catch (error) {
    const msg = String(error?.message || error);
    if (msg === "FORBIDDEN") return bad("Brak uprawnień", 403);
    console.error("podcastSpolecznosc:", msg.slice(0, 300));
    return bad("Coś poszło nie tak. Spróbuj ponownie.", 500);
  }
};

// === Supabase Edge ===
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const res = await handler(req);
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(CORS)) h.set(k, v);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  } catch (e) {
    const msg = String(e?.message || e);
    console.error("edge:", msg.slice(0, 300));
    return Response.json({ error: msg.slice(0, 300) }, { status: 500, headers: CORS });
  }
});
