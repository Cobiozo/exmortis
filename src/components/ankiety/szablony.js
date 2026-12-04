// Szablony startowe ankiet (3.12.2026). Klucze pytań (k) są stałe — po nich porównujemy edycje.
// Skala w całym module: 1–5 z opisanymi końcami.

export const PODPOWIEDZ_TXT = "Nie wpisuj nazwisk ani szczegółów, po których można rozpoznać Ciebie lub inne osoby.";

const Q_WARTOSC = { k: "wartosc", typ: "skala", tresc: "Na ile to spotkanie było dla Ciebie wartościowe?", min_l: "Wcale", max_l: "Bardzo", wymagane: true };
const Q_DALO = {
  k: "dalo", typ: "jeden", tresc: "Co przede wszystkim dało Ci to spotkanie?",
  opcje: ["Pomogło nazwać coś, co trudno było ująć w słowa", "Pozwoliło spojrzeć na sprawę z innej strony", "Skłoniło do refleksji",
    "Dało konkretny pomysł na dalszy krok", "Niewiele mi dało", "Jeszcze trudno powiedzieć"],
  inne: "Coś innego",
};
const Q_POPRAWIC = {
  k: "poprawic", typ: "jeden", tresc: "Co konkretnie warto poprawić przed kolejnym spotkaniem?",
  opcje: ["Tempo", "Długość", "Jasność wyjaśnień", "Więcej przykładów", "Więcej czasu na pytania", "Dźwięk lub obraz", "Nic istotnego"],
  inne: "Coś innego", doprecyzuj: "Możesz doprecyzować (opcjonalnie)",
};
const Q_ZOSTALO = { k: "zostalo", typ: "tekst", tresc: "Co najbardziej zostało z Tobą po spotkaniu?", podpowiedz: PODPOWIEDZ_TXT };
const Q_TEMAT = { k: "temat", typ: "tekst", tresc: "Jaki temat warto podjąć następnym razem?", podpowiedz: PODPOWIEDZ_TXT };
// Zgoda na publikację (4.12.2026): odpowiedzi tekstowe można anonimowo zacytować — albo są tylko do wglądu Dawida.
export const ZGODA_TRESC = "Czy mogę opublikować Twoje odpowiedzi?";
export const ZGODA_OPCJE = {
  anonimowo: "Tak, anonimowo — możesz zacytować moje odpowiedzi (np. w mediach społecznościowych exmortis), bez imienia i bez szczegółów, po których można mnie rozpoznać.",
  nie: "Nie — moje odpowiedzi są tylko do wglądu Dawida.",
};
export const Q_ZGODA = { k: "zgoda", typ: "zgoda", tresc: ZGODA_TRESC }; // nieobowiązkowe: brak odpowiedzi = brak zgody

export const SZABLONY = [
  {
    id: "wieczor_krotka", nazwa: "Po Wieczorze powrotu — krótka", opis: "5 pytań, około 2 minut. Pod QR na koniec spotkania.",
    rodzaj: "wydarzenie", tryb: "anonimowa", kod: false,
    tytul: "Co zostało z Tobą po Wieczorze powrotu?",
    wstep: "Dziękuję za udział. Chcę wiedzieć, co było dla Ciebie wartościowe i co mogę zrobić lepiej. Ankieta jest dobrowolna i zajmuje około 2 minut.",
    podziekowanie: "Dziękuję. Twoja opinia pomoże mi lepiej przygotować kolejne spotkanie.",
    pytania: [Q_WARTOSC, Q_DALO, Q_POPRAWIC, Q_ZOSTALO, Q_TEMAT, Q_ZGODA],
  },
  {
    id: "wydarzenie_poglebiona", nazwa: "Po wydarzeniu — pogłębiona", opis: "Krótka + skąd, udział, proporcje i format. Około 4 minut.",
    rodzaj: "wydarzenie", tryb: "anonimowa", kod: false,
    tytul: "Co zostało z Tobą po spotkaniu?",
    wstep: "Dziękuję za udział. Ta ankieta jest trochę dłuższa — pomoże mi zaplanować kolejne spotkania. Wszystkie pytania są dobrowolne.",
    podziekowanie: "Dziękuję. Twoja opinia pomoże mi lepiej przygotować kolejne spotkanie.",
    pytania: [
      Q_WARTOSC, Q_DALO, Q_POPRAWIC,
      { k: "zrodlo", typ: "jeden", tresc: "Skąd wiesz o spotkaniu?", opcje: ["Facebook", "Instagram", "WhatsApp", "E-mail lub newsletter", "Od znajomej osoby", "Strona exmortis.pl", "Nie pamiętam"], inne: "Inne źródło" },
      { k: "udzial", typ: "jeden", tresc: "W jakiej części spotkania udało Ci się uczestniczyć?", opcje: ["Od początku do końca", "W większości", "Tylko we fragmencie"] },
      { k: "proporcje", typ: "skala", tresc: "Jak oceniasz proporcje między historią a praktycznymi wskazówkami?", min_l: "Za dużo historii", max_l: "Za dużo praktyki", opis: "3 oznacza, że proporcje były w sam raz." },
      { k: "format", typ: "wiele", tresc: "Jaki format kolejnych spotkań byłby dla Ciebie najlepszy?", opcje: ["Wykład z pytaniami", "Więcej rozmowy i pytań na żywo", "Krótsze spotkania częściej", "Warsztat z ćwiczeniami", "Spotkanie stacjonarne"] },
      Q_ZOSTALO, Q_TEMAT, Q_ZGODA,
    ],
  },
  {
    id: "prog", nazwa: "Po Rozmowie na progu", opis: "Bez danych kontaktowych, bez kodu. Wyniki zbiorcze od 5 odpowiedzi.",
    rodzaj: "konsultacja", tryb: "anonimowa_kontakt", kod: false,
    tytul: "Jak było na Rozmowie na progu?",
    wstep: "Dziękuję za rozmowę. Jeśli chcesz, napisz, co w sposobie jej prowadzenia było pomocne i co mogę zrobić lepiej. Nie musisz opisywać, o czym rozmawialiśmy.",
    podziekowanie: "Dziękuję. Każdą odpowiedź czytam i wykorzystuję, żeby prowadzić te rozmowy lepiej.",
    pytania: [
      { k: "miejsce", typ: "skala", tresc: "W jakim stopniu w tej rozmowie było miejsce na to, co dla Ciebie ważne?", min_l: "Wcale", max_l: "W pełni" },
      { k: "swoboda", typ: "skala", tresc: "Na ile swobodnie można było zdecydować, o czym mówić?", min_l: "Wcale", max_l: "W pełni", pomin: "Wolę pominąć" },
      { k: "swoboda_wiecej", typ: "tekst", tresc: "Co dałoby Ci więcej swobody w takiej rozmowie?", podpowiedz: PODPOWIEDZ_TXT, warunek: { k: "swoboda", w: ["1", "2"] } },
      { k: "krok", typ: "skala", tresc: "Na ile jasny jest dla Ciebie możliwy następny krok?", min_l: "Wcale", max_l: "Całkowicie", pomin: "Nie potrzebuję teraz kolejnego kroku" },
      { k: "pomocne", typ: "tekst", tresc: "Co w sposobie prowadzenia rozmowy było pomocne?", podpowiedz: PODPOWIEDZ_TXT },
      { k: "inaczej", typ: "tekst", tresc: "Co mogę zrobić inaczej, żeby taka rozmowa była lepiej prowadzona?", podpowiedz: PODPOWIEDZ_TXT },
    ],
  },
  {
    id: "temat", nazwa: "Wybór tematu kolejnego spotkania", opis: "Głosowanie na tematy i własna propozycja.",
    rodzaj: "temat", tryb: "anonimowa", kod: false,
    tytul: "O czym porozmawiamy następnym razem?",
    wstep: "Zaznacz tematy, które są Ci najbliższe. Tematy kolejnych spotkań wybieram sam, ale Twoje głosy biorę pod uwagę.",
    podziekowanie: "Dziękuję. Biorę Twój głos pod uwagę przy wyborze tematu.",
    pytania: [
      { k: "tematy", typ: "wiele", tresc: "Które tematy są Ci teraz najbliższe?", opcje: ["Temat 1", "Temat 2", "Temat 3"], wymagane: true },
      { k: "wlasny", typ: "tekst", tresc: "Twoja propozycja tematu", podpowiedz: PODPOWIEDZ_TXT },
    ],
  },
];

export const TRYBY = {
  anonimowa: { label: "Bez danych osobowych", opis: "Bez konta, e-maila i telefonu. Przy odpowiedzi nie zapisuję adresu IP ani godziny." },
  kontakt: { label: "Z danymi kontaktowymi", opis: "Osoba może podać imię i e-mail. Przed pytaniami widzi, kto ma dostęp i po co." },
  anonimowa_kontakt: { label: "Bez danych + osobny kontakt", opis: "Odpowiedź bez danych; po wysłaniu osobny przycisk „Chcę wrócić do kontaktu” (niepowiązany z odpowiedzią)." },
};
export const STATUSY = { szkic: "Szkic", aktywna: "Aktywna", zamknieta: "Zamknięta", archiwalna: "Archiwalna" };
export const RODZAJE = { wydarzenie: "Po wydarzeniu", konsultacja: "Po konsultacji", temat: "Wybór tematu" };

// Czy pytanie jest widoczne (reguła warunkowa: pokaż, gdy odpowiedź na inne pytanie ∈ w).
export const isVisible = (q, odp) => !q.warunek || q.warunek.w.includes(String(odp?.[q.warunek.k] ?? ""));
export const surveyUrl = (slug) => `https://exmortis.pl/ankieta/${slug}`;
export const copyTemplate = (t) => JSON.parse(JSON.stringify(t));
