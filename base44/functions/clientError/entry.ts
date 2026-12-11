import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { clientIp } from "../../shared/supabase.ts";

// Publiczny zapis błędów przeglądarki (ClientError) z limitem: 10 zgłoszeń na godzinę z jednego IP.
// Limit liczebny w samej encji ClientError (pole ip) — bez rejestru SecurityLog.
// Zapis idzie przez tę funkcję (rola serwisowa); bezpośredni zapis SDK jest zablokowany regułą RLS.
const MAX_GODZINA = 10;
const cut = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    // Do not store arbitrary client-supplied error text, stack traces or URL secrets.
    const message = cut(body.message, 500).trim();
    if (!message) return Response.json({ error: "Brak treści błędu" }, { status: 400 });
    let url = "/[unknown]";
    try {
      const u = new URL(cut(body.url, 500), "https://exmortis.pl");
      // Only a static route classification is retained, no identifiers or URL parameters.
      const first = u.pathname.split("/")[1];
      url = ["", "skarbiec", "glos", "spotkania", "zacznij", "o-mnie", "kontakt"].includes(first) ? "/" + first : "/[private]";
    } catch { /* no raw URL */ }
    const stack = "";
    const browser = cut(body.browser, 300);
    const at = typeof body.at === "string" && body.at.length < 40 ? body.at : new Date().toISOString();

    const ip = clientIp(req);
    if (ip && ip !== "brak") {
      const since = new Date(Date.now() - 3600000).toISOString();
      const recent = await base44.asServiceRole.entities.ClientError
        .filter({ ip, created_date: { $gte: since } }, "-created_date", MAX_GODZINA).catch(() => []);
      const n = Array.isArray(recent) ? recent.length : (recent?.items || []).length;
      if (n >= MAX_GODZINA) {
        // Cicho odrzucamy — klient nie ma z tego powodu przestać działać.
        return Response.json({ ok: true, odrzucone: true });
      }
    }

    await base44.asServiceRole.entities.ClientError.create({ url, message: "Błąd aplikacji (treść pominięta)", stack, browser, at, ip });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("clientError", error?.message);
    return Response.json({ error: "Nie udało się zapisać błędu" }, { status: 500 });
  }
}