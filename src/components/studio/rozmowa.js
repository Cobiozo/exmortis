// EXLIVE: wspólne oznaczenie prośby o rozmowę (strona /porozmawiajmy, Skrzynka, panel EXLIVE).
export const ROZMOWA_TAG = "[Prośba o rozmowę]";
export const rozmowaUrl = (title) => `/porozmawiajmy${title ? `?z=${encodeURIComponent(String(title).slice(0, 120))}` : ""}`;
