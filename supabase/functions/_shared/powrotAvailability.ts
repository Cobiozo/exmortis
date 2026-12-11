// Decyzja właściciela 10.12.2026: program w przygotowaniu. Zmiana tej flagi wymaga osobnego GO.
// Status katalogowy nie wystarcza: POWRÓT ma być publicznie widoczny, ale nie do kupienia.
export const POWROT_SALES_OPEN = false;
export const POWROT_SALES_CLOSED_MESSAGE = "Program POWRÓT jest w przygotowaniu. Sprzedaż nie jest jeszcze otwarta.";
export const isPowrotSaleClosed = (slug: unknown) => !POWROT_SALES_OPEN && slug === "powrot-mentoring";
