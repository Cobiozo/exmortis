import { LAYOUT_DEFAULT as L } from "../blockTypes";
import { HOME_BLOCKS } from "../homeDefault";
import { ABOUT_BLOCKS } from "./aboutDefault";
import { POWROT_BLOCKS, TEST_BLOCKS } from "./powrotDefault";
import { SPOTKANIA_BLOCKS, SKLEP_BLOCKS, SPOTKANIE_TPL, PRODUKT_TPL, ODCINEK_TPL } from "./listingDefaults";

import { LISTOPAD_BLOCKS } from "./listopadDefault";
import { ZAPOWIEDZ_BLOCKS } from "./zapowiedzDefault";

const bare = { ...L, numer: "brak" };
const mod = (id, modul) => ({ id, typ: "modul", widoczny: true, dane: { modul }, uklad: { ...bare } });

// Etap 10 (18.11.2026): jedna sekcja z zakładkami Podcast / Muzyka zamiast dwóch długich modułów,
// dyskretny pas „Wolisz czytać?” z kanałem WhatsApp, karta gościa i zwarte „dalej” z jednym przyciskiem.
export const GLOS_BLOCKS = [
  // 2.12.2026 (Głos — etap 2): baner GŁOS jest teraz w module centrum, duży nagłówek ukryty (można włączyć w panelu).
  { id: "glos-hero", typ: "hero", widoczny: false, uklad: { ...bare }, dane: { wariant: "standard", etykieta: "GŁOS", linia1: "Głos", linia2: "EXMORTIS",
    lead: "Muzyka powrotu i podcasty o drodze tam i z powrotem. Słuchaj tam, gdzie jesteś.", przyciski: [], przyciemnienie: 60 } },
  mod("glos-zakladki", "glos_zakladki"),
  mod("glos-whatsapp", "whatsapp_glos"),
  mod("glos-gosc", "podcast_gosc"),
  // Przegląd lejka 17.11: strona nie kończy się ślepą uliczką, tylko następnym krokiem.
  { id: "glos-dalej", typ: "tekst", widoczny: true, uklad: { ...bare, odstep: "maly" }, dane: { etykieta: "DALEJ", tytul: "Kiedy chcesz posłuchać na żywo",
    tresc: "<p>Prowadzę bezpłatne otwarte spotkania online. Możesz mówić albo po prostu słuchać.</p>" } },
  { id: "glos-dalej-przyciski", typ: "przyciski", widoczny: true, uklad: { ...bare, odstep: "maly" }, dane: { przyciski: [
    { etykieta: "Zobacz najbliższe spotkanie", link: "/spotkania?src=glos", styl: "zloty", strzalka: true },
  ] } },
];

export const KONTAKT_BLOCKS = [
  { id: "kontakt-hero", typ: "hero", widoczny: true, uklad: { ...bare }, dane: { wariant: "standard", etykieta: "KONTAKT", linia1: "Napisz.", linia2: "Odpowiadam osobiście.",
    lead: "", przyciski: [], przyciemnienie: 60 } },
  mod("kontakt-formularz", "kontakt_strona"),
];

// Treść wyjściowa stron przenoszonych do edytora (zanim admin coś opublikuje).
export const PAGE_DEFAULTS = { zapowiedz: ZAPOWIEDZ_BLOCKS, "1-listopada": LISTOPAD_BLOCKS, home: HOME_BLOCKS, "o-mnie": ABOUT_BLOCKS, glos: GLOS_BLOCKS, kontakt: KONTAKT_BLOCKS, powrot: POWROT_BLOCKS, test: TEST_BLOCKS, spotkania: SPOTKANIA_BLOCKS, sklep: SKLEP_BLOCKS, _spotkanie: SPOTKANIE_TPL, _produkt: PRODUKT_TPL, _odcinek: ODCINEK_TPL };