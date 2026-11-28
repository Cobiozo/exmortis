// Produkty testowe (28.11.2026): „test sprzedazy” i nazwy z „TEST” wielkimi literami (np. „… (wersja TEST)”).
// Darmowy „Test „Która śmierć jest Twoja?”” NIE jest testowy — dlatego „TEST” tylko wielkimi literami.
export const isTestProduct = (p) => {
  const n = String(p?.name || "");
  return /test\s*sprzeda/i.test(n) || /\bTEST\b/.test(n);
};
