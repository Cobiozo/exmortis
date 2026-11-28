import { createClientFromRequest } from "../_shared/compat.ts";
import { runSql, requireAdmin, clientIp, escStr } from "../_shared/supabase.ts";
import { safeEqual } from "../_shared/libraryAccess.ts";
import { createBackup, KEEP } from "../_shared/backup.ts";
import { sendMail, adminTo } from "../_shared/smtp.ts";

// Kopie zapasowe: lista, pobranie (podpisany link 5 minut) i wykonanie na żądanie.
// Dostęp: administrator, a dla zadania tygodniowego — token zadania z mb_settings (jak libraryTick).

// Test odtworzenia najnowszej kopii — wywołanie z panelu (action „verify”) i automatycznie raz na kwartał po kopii tygodniowej.
async function verifyLatest(base44, me) {
    const list = await base44.asServiceRole.entities.BackupFile.list("-created_date", 20);
    const rec = (Array.isArray(list) ? list : list.items || []).find((b) => b.status === "gotowa" && b.file_uri);
    if (!rec) return { ok: false, error: "Nie ma gotowej kopii do sprawdzenia", tables: [] };
    const t0 = Date.now();
    const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri: rec.file_uri, expires_in: 300 });
    const res = await fetch(signed_url);
    if (!res.ok) throw new Error(`Nie udało się pobrać pliku kopii (${res.status})`);
    let stream: ReadableStream = res.body as ReadableStream;
    if (String(rec.format || "").endsWith(".gz")) stream = stream.pipeThrough(new DecompressionStream("gzip"));
    const parsed = JSON.parse(await new Response(stream).text());
    const data = parsed?.data || {};
    const metaRows = Object.fromEntries((parsed?.meta?.tables || []).map((t) => [t.table, Number(t.rows) || 0]));
    const tables = [];
    const live = async (t) => Number((await runSql(base44, `SELECT COUNT(*)::int AS n FROM public."${t}"`, true).catch(() => [{ n: null }]))?.[0]?.n ?? NaN);
    try {
      await runSql(base44, `DROP SCHEMA IF EXISTS restore_test CASCADE; CREATE SCHEMA restore_test`);
      for (const [t, rowsRaw] of Object.entries(data)) {
        const rows = Array.isArray(rowsRaw) ? rowsRaw : [];
        if (!/^[a-z_][a-z0-9_]*$/.test(t)) { tables.push({ table: t, kind: "encja", backup: rows.length, meta: metaRows[t] ?? null, ok: rows.length === (metaRows[t] ?? rows.length) }); continue; }
        const exists = (await runSql(base44, `SELECT to_regclass(${escStr("public." + t)}) IS NOT NULL AS ok`, true))?.[0]?.ok;
        if (!exists) { tables.push({ table: t, backup: rows.length, restored: null, live: null, ok: false, note: "brak tabeli w bazie" }); continue; }
        try {
          await runSql(base44, `CREATE TABLE restore_test."${t}" (LIKE public."${t}" INCLUDING DEFAULTS);
            DO $d$ DECLARE c record; BEGIN FOR c IN SELECT column_name FROM information_schema.columns WHERE table_schema = 'restore_test' AND table_name = ${escStr(t)} AND is_nullable = 'NO'
              LOOP EXECUTE format('ALTER TABLE restore_test.%I ALTER COLUMN %I DROP NOT NULL', ${escStr(t)}, c.column_name); END LOOP; END $d$`);
          const fixed = t === "app_settings" ? rows.map((r) => { const { name, ...rest } = r || {}; return { key: name, ...rest }; }) : rows;
          for (let i = 0; i < fixed.length; i += 300) {
            const chunk = JSON.stringify(fixed.slice(i, i + 300));
            await runSql(base44, `INSERT INTO restore_test."${t}" SELECT * FROM jsonb_populate_recordset(NULL::restore_test."${t}", ${escStr(chunk)}::jsonb)`);
          }
          const restored = Number((await runSql(base44, `SELECT COUNT(*)::int AS n FROM restore_test."${t}"`, true))?.[0]?.n ?? -1);
          tables.push({ table: t, backup: rows.length, restored, live: await live(t), ok: restored === rows.length });
        } catch (e) {
          tables.push({ table: t, backup: rows.length, restored: null, live: await live(t), ok: false, note: String(e?.message || e).slice(0, 200) });
        }
      }
    } finally {
      await runSql(base44, `DROP SCHEMA IF EXISTS restore_test CASCADE`).catch(() => {});
    }
    const result = {
      at: new Date().toISOString(), by: me.email || "", backup_at: rec.created_at || rec.created_date || null,
      size: rec.size || 0, seconds: Math.round((Date.now() - t0) / 1000),
      ok: tables.every((t) => t.ok), failed: tables.filter((t) => !t.ok).length, tables,
    };
    await runSql(base44, `INSERT INTO public.app_settings (key, value, updated_date) VALUES ('kopia_test', ${escStr(JSON.stringify({ ...result, tables: result.tables.filter((t) => !t.ok) }))}::jsonb, now())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_date = now()`).catch(() => {});
    return result;
}

const handler = async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");

    // Zadanie tygodniowe z cronTick — bez sesji administratora, po tokenie zadania.
    if (action === "weekly") {
      const rows = await runSql(base44, `SELECT tick_token FROM public.mb_settings WHERE id = 1`, true).catch(() => null);
      const stored = rows && rows[0] ? rows[0].tick_token : null;
      const given = typeof body.tick_token === "string" ? body.tick_token : "";
      const who = await base44.auth.me().catch(() => null);
      if (who?.role !== "admin" && (!stored || !given || !safeEqual(given, stored))) {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
      const r = await createBackup(base44, { kto: "zadanie tygodniowe" });
      console.log("backupAdmin weekly", JSON.stringify({ size: r.size, rows: r.rows, format: r.format }));
      // Raz na kwartał (gdy ostatni test starszy niż 85 dni albo go nie było): test odtworzenia świeżej kopii.
      // Wynik w app_settings „kopia_test”; przy problemie — mail do administratora.
      const [lastT] = await runSql(base44, `SELECT updated_date FROM public.app_settings WHERE key = 'kopia_test' AND updated_date > now() - interval '85 days'`, true).catch(() => []);
      if (!lastT) {
        try {
          const v = await verifyLatest(base44, { email: "zadanie kwartalne" });
          console.log("backupAdmin verify", JSON.stringify({ ok: v.ok, failed: v.failed, seconds: v.seconds }));
          if (!v.ok) {
            const to = await adminTo(base44);
            if (to) await sendMail(base44, { kind: "kopia_test", to, subject: "exmortis: test odtworzenia kopii — są problemy",
              html: `<p>Test odtworzenia najnowszej kopii zapasowej wykrył problemy w ${v.failed || "?"} tabelach.</p><p>Szczegóły: Panel → Ustawienia → Kopie zapasowe → „Sprawdź odtworzenie najnowszej kopii”.</p>` }).catch(() => {});
          }
        } catch (e) { console.error("backupAdmin verify:", String(e?.message || e).slice(0, 300)); }
      }
      return Response.json(r);
    }

    const me = await requireAdmin(base44);

    if (action === "list") {
      const list = await base44.asServiceRole.entities.BackupFile.list("-created_date", KEEP + 12);
      const items = (Array.isArray(list) ? list : list.items || []).map((b) => ({
        id: b.id,
        size: b.size || 0,
        format: b.format || "json",
        rows: b.rows || 0,
        tables: Array.isArray(b.tables) ? b.tables : [],
        status: b.status || "gotowa",
        blad: b.blad || "",
        kto: b.kto || "",
        created_at: b.created_at || b.created_date || null,
      }));
      return Response.json({ items, keep: KEEP });
    }

    if (action === "now") {
      const r = await createBackup(base44, { kto: me.email || "panel" });
      return Response.json(r);
    }

    if (action === "download") {
      const id = String(body.id || "");
      const rec = await base44.asServiceRole.entities.BackupFile.get(id).catch(() => null);
      if (!rec || !rec.file_uri) return Response.json({ error: "Nie ma takiej kopii" }, { status: 404 });
      const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
        file_uri: rec.file_uri,
        expires_in: 300,
      });
      await base44.asServiceRole.entities.SecurityLog.create({
        type: "kopia",
        user_email: me.email || "",
        ip: clientIp(req),
        details: `Pobranie kopii zapasowej · ${(Number(rec.size) / 1024 / 1024).toFixed(1)} MB · ${rec.format || "json"}`,
      }).catch(() => {});
      const stamp = String(rec.created_at || rec.created_date || "").slice(0, 10);
      return Response.json({ url: signed_url, name: `exmortis-kopia-${stamp}.${rec.format || "json"}` });
    }

    // Test odtworzenia (28.11.2026): najnowsza kopia → tymczasowy schemat restore_test (struktura tabel jak w public,
    // bez ograniczeń NOT NULL, bo pola z sekretami są w kopii puste) → porównanie liczby wierszy → usunięcie schematu.
    // Nic nie trafia do tabel produkcyjnych. Wynik zapisany w app_settings „kopia_test”.
    if (action === "verify") {
      return Response.json(await verifyLatest(base44, me));
    }
    if (action === "verify_last") {
      const [row] = await runSql(base44, `SELECT value FROM public.app_settings WHERE key = 'kopia_test'`, true).catch(() => []);
      return Response.json({ last: row?.value || null });
    }

    return Response.json({ error: "Nieznana akcja" }, { status: 400 });
  } catch (error) {
    if (error && error.message === "FORBIDDEN") {
      return Response.json({ error: "Brak dostępu" }, { status: 403 });
    }
    console.error("backupAdmin:", String((error && error.message) || error).slice(0, 300));
    return Response.json({ error: error.message }, { status: 500 });
  }
}

// === Supabase Edge (wygenerowane przez docs/tech/migruj.mjs) ===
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
    const status = msg === "FORBIDDEN" ? 403 : e && e.isValidation ? 400 : 500;
    console.error("edge:", msg.slice(0, 300));
    return Response.json({ error: msg.slice(0, 300) }, { status, headers: CORS });
  }
});
