// Własne słowa w mailach do klientów (28.11.2026): temat, akapit na początku i na końcu — z panelu
// (Ustawienia → Maile do klientów). Treść automatyczna (lista materiałów, przyciski, linki, faktura) zostaje w kodzie.
// Zapis: app_settings „maile_teksty” = { [rodzaj]: { subject?, intro?, outro? } }. Pusty tekst = treść domyślna.
import { runSql, escStr } from "./supabase.ts";

export const EDITABLE: Record<string, { label: string; subject: string; sample: string }> = {
  zamowienie: { label: "Potwierdzenie zamówienia (płatność przyjęta)", subject: "EXMORTIS — płatność przyjęta",
    sample: "Lista zamówionych pozycji, kwota, numer zamówienia, link do pobrania materiałów, zaproszenie do konta, następny krok." },
  zamowienie_link: { label: "Nowy link do materiałów (wysłany ponownie)", subject: "EXMORTIS — nowy link do Twoich materiałów",
    sample: "Numer i data zamówienia, lista materiałów, przycisk pobrania (link ważny 7 dni)." },
  zamowienie_przypomnienie: { label: "Przypomnienie o materiałach (3 dni po zakupie)", subject: "EXMORTIS — Twój e-book czeka",
    sample: "Przypomnienie, że materiały czekają, przycisk pobrania albo aktywacji kursu." },
  zamowienie_dokoncz: { label: "Dokończ zamówienie (przerwana płatność)", subject: "EXMORTIS — Twoje zamówienie czeka na dokończenie",
    sample: "Lista produktów z przerwanego zamówienia i przycisk „Dokończ zamówienie”." },
  powitalny: { label: "Kod 20 zł dla nowego konta", subject: "EXMORTIS · 20 zł na kolejny materiał",
    sample: "Osobisty kod 20 zł, warunki (od 49 zł, 7 dni) i przycisk do Skarbca." },
  karta_ponownie: { label: "Karta podarunkowa wysłana ponownie", subject: "EXMORTIS — Twoja karta podarunkowa",
    sample: "Karta z kwotą, kodem, dedykacją, datą ważności i linkiem do wersji do druku." },
  skrzynka_odpowiedz: { label: "Odpowiedź ze Skrzynki (stopka)", subject: "Odpowiedź na Twoją wiadomość — exmortis",
    sample: "Treść odpowiedzi, którą piszesz w Skrzynce." },
  opinia_prosba: { label: "Prośba o opinię (wysyłana ręcznie ze Skarbca → Opinie)", subject: "EXMORTIS — prośba o opinię",
    sample: "Nazwa materiału, informacja o kodzie 15 zł za opinię (niezależnie od oceny), przycisk „Napisz opinię” prowadzący do konta; osobom bez konta — jak je założyć na ten sam adres." },
  opinia_kod: { label: "Kod 15 zł za opinię (wysyłany po wystawieniu opinii)", subject: "EXMORTIS · Dziękuję za opinię — kod rabatowy 15 zł",
    sample: "Podziękowanie, osobisty kod 15 zł, warunki (od 49 zł, 90 dni, bez programu POWRÓT i Rozmowy na progu) i przycisk do Skarbca." },
  spotkanie_dzien3: { label: "Po spotkaniu — dzień 3 (obecni, z Listami powrotu)", subject: "Trzy dni po wieczorze",
    sample: "Bezpłatny materiał „3 pierwsze ruchy powrotu”, link do testu, link do wypisania z Listów." },
  spotkanie_dzien7: { label: "Po spotkaniu — dzień 7 (obecni, z Listami powrotu)", subject: "Tydzień po wieczorze",
    sample: "Dwie drogi dalej: „Wracam inny” i „Rozmowa na progu”, osobisty kod 15 zł na 7 dni (tylko osoby bez zakupu), najbliższe spotkanie, link do wypisania z Listów." },
};

let CACHE: { at: number; v: Record<string, any> | null } = { at: 0, v: null };
export function resetMailTexts() { CACHE = { at: 0, v: null }; }

export async function mailTexts(base44) {
  if (CACHE.v && Date.now() - CACHE.at < 60000) return CACHE.v;
  const [row] = await runSql(base44, `SELECT value FROM public.app_settings WHERE key = 'maile_teksty'`, true).catch(() => []);
  CACHE = { at: Date.now(), v: row?.value && typeof row.value === "object" ? row.value : {} };
  return CACHE.v;
}

export async function saveMailTexts(base44, value) {
  const clean: Record<string, any> = {};
  for (const k of Object.keys(EDITABLE)) {
    const t = value?.[k] || {};
    const subject = String(t.subject || "").replace(/[\r\n]+/g, " ").trim().slice(0, 150);
    const intro = String(t.intro || "").trim().slice(0, 2000);
    const outro = String(t.outro || "").trim().slice(0, 2000);
    if (subject || intro || outro) clean[k] = { subject, intro, outro };
  }
  await runSql(base44, `INSERT INTO public.app_settings (key, value, updated_date) VALUES ('maile_teksty', ${escStr(JSON.stringify(clean))}::jsonb, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_date = now()`);
  resetMailTexts();
  return clean;
}

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Zwykły tekst → akapity HTML (pusta linia = nowy akapit, pojedyncza = złamanie wiersza). Bez HTML od użytkownika.
export const textToHtml = (t) => String(t || "").trim().split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");

export function applyMailTexts(texts, kind: string, subject: string, html: string) {
  const t = texts?.[kind];
  if (!t || !EDITABLE[kind]) return { subject, html };
  return {
    subject: t.subject || subject,
    html: (t.intro ? textToHtml(t.intro) : "") + html + (t.outro ? textToHtml(t.outro) : ""),
  };
}
