// Seria produktów (2.12.2026): adres zakładki serii w Skarbcu — /skarbiec?seria=<slug>.
export const seriaSlug = (s) => String(s || "").toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export const seriaHref = (s) => `/skarbiec?seria=${seriaSlug(s)}`;
