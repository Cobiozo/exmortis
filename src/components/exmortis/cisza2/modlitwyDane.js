// Różaniec i Koronka (10.12.2026): jedna, znormalizowana postać części modlitwy dla obu trybów i stron.
// Źródło: opublikowane dane z panelu (cisza_modlitwy). Gdy części jeszcze nie opublikowano w panelu —
// rozkład dotychczasowego tekstu (cisza_tresci). Obrazy: z panelu, a bez nich symboliczna seria z obrazyTajemnic.js.
import { CZESCI, KORONKA_SLUG, parseCzesc, parseKoronka } from "./modlitwy";
import { OBRAZY_TAJEMNIC } from "./obrazyTajemnic";
import { OBRAZ_JM, OBRAZ_ROZANIEC } from "./obrazy";

export const UST_DEF = { tryb: "rozwazania", fatimska: true, dziesiatka: null, calosc_komplet: true };
export const CZESCI_ALL = ["radosne", "swiatla", "bolesne", "chwalebne", "koronka"];
export const nazwaCzesci = (c) => (c === "koronka" ? "Koronka do Miłosierdzia Bożego" : CZESCI[c]?.nazwa || "");
export const klucz = (czesc, nr) => `${czesc}-${nr}`;
export const RZYM = ["I", "II", "III", "IV", "V"];

// Opisy alternatywne serii symbolicznej (obrazy bez wizerunków osób).
export const ALT_TAJEMNIC = {
  "radosne-1": "Biała lilia w glinianym wazonie w snopie światła z okna",
  "radosne-2": "Otwarte drzwi kamiennego domu na wzgórzu w porannym świetle",
  "radosne-3": "Drewniany żłób ze słomą w półmroku groty, w oddali jasna gwiazda",
  "radosne-4": "Dwie białe synogarlice na kamiennym stopniu świątyni",
  "radosne-5": "Otwarty zwój Pisma na pulpicie obok zapalonej lampki oliwnej",
  "swiatla-1": "Muszla z wodą na brzegu rzeki, nad wodą promień światła i gołębica",
  "swiatla-2": "Kamienne stągwie, z jednej przelewa się wino",
  "swiatla-3": "Rybacka łódź na brzegu jeziora o świcie, złożone sieci",
  "swiatla-4": "Szczyt góry w jasnym świetle i jasny obłok",
  "swiatla-5": "Kielich i łamany chleb na drewnianym stole przy świecy",
  "bolesne-1": "Kielich na skale w nocnym ogrodzie oliwnym",
  "bolesne-2": "Kamienna kolumna ze sznurem u podstawy",
  "bolesne-3": "Korona cierniowa na purpurowym płaszczu",
  "bolesne-4": "Drewniana belka krzyża oparta o mur na brukowanej drodze",
  "bolesne-5": "Pusty krzyż na wzgórzu pod ciemnym niebem, promień światła",
  "chwalebne-1": "Pusty grób w skale, odsunięty kamień i białe płótna o świcie",
  "chwalebne-2": "Jasny obłok unoszący się nad szczytem góry",
  "chwalebne-3": "Języki ognia nad stołem w izbie Wieczernika",
  "chwalebne-4": "Kamienny sarkofag pełen białych lilii i róż",
  "chwalebne-5": "Złota korona wśród dwunastu gwiazd na granatowym niebie",
  "koronka-1": "Uchylone drzwi, przez które do ciemnej sieni wpada światło",
  "koronka-2": "Dwa promienie światła, blady i czerwony, na posadzce kaplicy",
  "koronka-3": "Zielony pęd wyrastający ze spękanej ziemi",
  "koronka-4": "Misa z wodą, lniane płótno i dzbanek oliwy",
  "koronka-5": "Dopalająca się świeca na parapecie, za oknem świt",
};

// Część modlitwy gotowa do wyświetlenia albo null, gdy nie ma treści.
export function modlitwa(data, czesc) {
  if (!data || !CZESCI_ALL.includes(czesc)) return null;
  const slug = czesc === "koronka" ? KORONKA_SLUG : CZESCI[czesc]?.slug;
  const tresc = data.tresci?.find((t) => t.slug === slug) || null;
  const pub = data.modlitwy?.find((x) => x.czesc === czesc)?.dane || null;
  let base = pub;
  if (!base) {
    if (!tresc) return null;
    base = czesc === "koronka" ? { ...parseKoronka(tresc), tajemnice: [] } : parseCzesc(tresc);
  }
  const ust = { ...UST_DEF, ...(data.modlitwy_ust || {}) };
  const a = base.audio || {};
  const tajemnice = [0, 1, 2, 3, 4].map((i) => {
    const x = base.tajemnice?.[i] || {};
    const k = klucz(czesc, i + 1);
    return {
      nr: i + 1, tytul: x.tytul || "", siglum: x.siglum || "", temat: x.temat || "", rozwazanie: x.rozwazanie || "", intencja: x.intencja || "",
      obraz: x.obraz || OBRAZY_TAJEMNIC[k] || "", obraz_alt: x.obraz ? x.obraz_alt || "" : ALT_TAJEMNIC[k] || "",
      fokus: x.fokus || { x: 50, y: 50 },
      audio_rozwazanie: x.audio_rozwazanie || null,
      // Nagranie dziesiątki: własne tej tajemnicy → wspólne dla części → wspólne dla wszystkich części Różańca (nie Koronki).
      audio_dziesiatka: x.audio_dziesiatka || a.dziesiatki || (czesc !== "koronka" ? ust.dziesiatka : null) || null,
    };
  });
  const calosc = a.calosc || (tresc?.audio_url ? { url: tresc.audio_url, s: tresc.dlugosc_s || 0 } : null);
  return {
    czesc, slug, tresc, ust,
    nazwa: nazwaCzesci(czesc),
    wprowadzenie: base.wprowadzenie || "", zakonczenie: base.zakonczenie || "",
    obraz: base.obraz || (czesc === "koronka" ? OBRAZ_JM : OBRAZ_ROZANIEC),
    obraz_alt: base.obraz ? base.obraz_alt || "" : czesc === "koronka" ? "Obraz Jezusa Miłosiernego" : "Różaniec",
    audio: { wprowadzenie: a.wprowadzenie || null, zakonczenie: a.zakonczenie || null, calosc },
    tajemnice,
  };
}

// Lista odtwarzania „Odtwarzaj całość”: ekran 0 = wstęp, 1–5 = tajemnice / dziesiątki, 6 = zakończenie.
// Koronka: wybrane rozważania (przed Koronką) grają na ekranie 0, potem same dziesiątki — bez przerywania rozważaniami.
export function listaOdtwarzania(m, wybrane = []) {
  if (!m) return [];
  const out = [];
  if (m.audio.wprowadzenie) out.push({ ekran: 0, rodzaj: "wprowadzenie", ...m.audio.wprowadzenie });
  if (m.czesc === "koronka") {
    wybrane.forEach((i) => { const t = m.tajemnice[i]; if (t?.audio_rozwazanie) out.push({ ekran: 0, rodzaj: "rozwazanie", ...t.audio_rozwazanie }); });
    m.tajemnice.forEach((t) => out.push(t.audio_dziesiatka ? { ekran: t.nr, rodzaj: "dziesiatka", ...t.audio_dziesiatka } : { ekran: t.nr, rodzaj: "dziesiatka", brak: true }));
    if (m.audio.zakonczenie) out.push({ ekran: 6, rodzaj: "zakonczenie", ...m.audio.zakonczenie });
    return out;
  }
  m.tajemnice.forEach((t) => {
    if (t.audio_rozwazanie) out.push({ ekran: t.nr, rodzaj: "rozwazanie", ...t.audio_rozwazanie });
    out.push(t.audio_dziesiatka ? { ekran: t.nr, rodzaj: "dziesiatka", ...t.audio_dziesiatka } : { ekran: t.nr, rodzaj: "dziesiatka", brak: true });
  });
  if (m.audio.zakonczenie) out.push({ ekran: 6, rodzaj: "zakonczenie", ...m.audio.zakonczenie });
  return out;
}

// Czy pokazać „Odtwarzaj całość”: przy komplecie nagrań rozważań (ustawienie domyślne) albo przy dowolnym nagraniu.
export function moznaCalosc(m) {
  if (!m) return false;
  const roz = m.tajemnice.filter((t) => t.audio_rozwazanie).length;
  const dz = m.tajemnice.filter((t) => t.audio_dziesiatka).length;
  if (m.czesc === "koronka") return m.ust.calosc_komplet ? dz === 5 : dz > 0 || !!m.audio.wprowadzenie;
  if (m.ust.calosc_komplet) {
    // Komplet = nagranie każdego rozważania, które ma tekst.
    const zTekstem = m.tajemnice.filter((t) => t.rozwazanie);
    return zTekstem.length > 0 && zTekstem.every((t) => t.audio_rozwazanie);
  }
  return roz + dz + (m.audio.wprowadzenie ? 1 : 0) + (m.audio.zakonczenie ? 1 : 0) > 0;
}
