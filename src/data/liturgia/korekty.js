// Korekty redakcji kalendarza liturgicznego (CISZA / CORAM DEO, 16.12.2026).
// Plik NIE jest nadpisywany przez generator (scripts/liturgia/generuj.mjs) — korekta zawsze wygrywa z danymi wygenerowanymi.
// Format wpisu: "RRRR-MM-DD": { n?, r?, k?, ewangelia?, notatka?, kto, kiedy }
//   n — nazwa obchodu, r — stopień (U/N/S/W/P), k — kolory (b z c f r k), ewangelia — sigla Ewangelii (np. "Łk 1, 26-38"),
//   notatka — krótka informacja dla odwiedzających. Wpis z korektą ma status „poprawione przez redakcję”.
export const KOREKTY = {};

// Dni sprawdzone ręcznie z kalendarzem Opoka.org.pl (nazwa, stopień, kolor, okres, cykle) — 16.12.2026.
export const SPRAWDZONE = {
  data: "2026-12-16",
  zrodlo: "opoka.org.pl/liturgia",
  dni: [
    "2026-05-03", "2026-08-26", "2026-10-16", "2026-11-29", "2026-12-08", "2026-12-16", "2026-12-24", "2026-12-25", "2026-12-26",
    "2027-01-01", "2027-01-06", "2027-02-10", "2027-03-28", "2027-05-03", "2027-06-24", "2027-11-28",
  ],
};
