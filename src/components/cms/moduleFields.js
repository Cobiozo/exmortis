// Pola treści dla modułów dynamicznych (blok „Moduł dynamiczny”).
// Moduł bez wpisu tutaj ma w panelu tylko wybór modułu; moduł z wpisem pokazuje swoje pola,
// żeby teksty sekcji dały się zmieniać w „Treści stron” bez ruszania kodu.
// Wartości zawsze mają bezpieczne domyślne w komponencie modułu.

const ETYKIETA = { k: "etykieta", label: "Etykieta nad nagłówkiem", typ: "text", max: 40 };
const TYTUL = { k: "tytul", label: "Nagłówek sekcji", typ: "textarea", max: 80 };
const LEAD = { k: "tekst", label: "Wstęp pod nagłówkiem (zwykły tekst)", typ: "textarea", max: 260 };

export const MODULE_FIELDS = {
  // Polecany materiał (10.12.2026): co pokazać pod pierwszym ekranem i na górze /zacznij.
  polecany: [
    ETYKIETA,
    { k: "zrodlo", label: "Co polecić", typ: "select", opcje: [["najnowszy", "Najnowszy odcinek podcastu (domyślnie)"], ["odcinek", "Wybrany odcinek podcastu"], ["cisza", "Chwila ciszy"]] },
    { k: "odcinek", label: "Wybrany odcinek — adres (np. 01-po-drugiej-stronie); tylko przy „Wybrany odcinek”", typ: "text", max: 90 },
    { k: "tekst", label: "Jedno zdanie o wartości (puste = krótki opis odcinka)", typ: "textarea", max: 200 },
  ],
  krotka_historia: [
    ETYKIETA,
    { k: "zdjecie", label: "Portret (kadr 4:5, kadrowanie wybierasz przy zdjęciu)", typ: "image" },
  ],
  droga_powrotu: [
    ETYKIETA,
    TYTUL,
    { k: "tlo", label: "Zdjęcie tła sekcji (mocno przyciemnione; puste = brak zdjęcia)", typ: "image", noAlt: true },
  ],
  od_czego_zaczac: [ETYKIETA, TYTUL, LEAD],
  ksiazka: [ETYKIETA, TYTUL, LEAD, { k: "produkt", label: "Produkt (slug, domyślnie wracam-inny)", typ: "text", max: 60 }, { k: "przycisk", label: "Napis na przycisku", typ: "text", max: 40 }],
  spotkania: [ETYKIETA, TYTUL],
  wspolpraca: [ETYKIETA, TYTUL, LEAD],
  zostan_dluzej: [ETYKIETA, TYTUL],
  newsletter: [ETYKIETA],
  kontakt: [ETYKIETA],
  instagram: [ETYKIETA],
  rozdroza: [ETYKIETA],
};