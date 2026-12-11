import { rpc } from "./supabase.ts";
// Prosty limit zgłoszeń z jednego adresu IP (rejestr w SecurityLog), dla publicznych formularzy wysyłających e-mail.
// Chroni przed masowym wysyłaniem wiadomości na cudze adresy i wyczerpaniem dziennego limitu poczty.
// Formularze z listy STRICT mają atomowy limit w bazie i odmawiają przy awarii licznika. Pozostałe zachowują dotychczasowe działanie.
const STRICT = new Set(["powrot","rejestracja","rejestracja_mail","rejestracja_ponow","haslo_reset","haslo_mail","podcast","zapis","przypomnij","listy","prog_zgloszenie","lista","pobierz_link"]);
export async function ipAllowed(base44, ip: string, type: string, max: number, windowMs: number, details = ""): Promise<boolean> {
  if (STRICT.has(type)) {
    if (!ip || ip === "brak") return false;
    try {
      return (await rpc(base44, "exm_rate_limit_strict", { p_ip: ip, p_kind: type, p_max: max, p_window_ms: windowMs, p_details: String(details).slice(0,80) })) === true;
    } catch { return false; }
  }
  if (!ip || ip === "brak") return true;
  try {
    const L = base44.asServiceRole.entities.SecurityLog;
    const since = new Date(Date.now() - windowMs).toISOString();
    const recent = await L.filter({ type, ip, created_date: { $gte: since } }, "-created_date", max + 1);
    if (recent.length >= max) return false;
    await L.create({ type, ip, details: String(details).slice(0, 80) });
  } catch {
    return true;
  }
  return true;
}
export const TOO_MANY = "Zbyt wiele zgłoszeń z tego połączenia. Spróbuj ponownie za godzinę.";
