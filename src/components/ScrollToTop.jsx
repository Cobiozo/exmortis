import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const getHashId = (hash) => {
  const rawId = hash.slice(1);

  try {
    return decodeURIComponent(rawId);
  } catch {
    return rawId;
  }
};

// Pamięć miejsca na stronie (3.12.2026): przy „Wstecz” wracamy dokładnie tam, gdzie lista była przewinięta —
// także gdy treść (katalog Głosu, listy) dorysowuje się chwilę po przejściu. Pozycje tylko w tej karcie przeglądarki.
const KEY = "exm_scroll_pos";
const readAll = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "{}"); } catch { return {}; } };
// Klucz „default” ma każde pierwsze wejście na stronę z adresu — nie jest wpisem historii, więc go nie używamy
// (inaczej wejście na inną stronę przewinęłoby się do pozycji z poprzedniego wejścia).
const save = (k, y) => {
  if (!k || k === "default") return;
  try {
    const all = readAll();
    all[k] = Math.round(y);
    const keys = Object.keys(all);
    if (keys.length > 60) delete all[keys[0]];
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* bez pamięci */ }
};

export default function ScrollToTop() {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();

  // Przywracanie robi strona (przeglądarka przewijałaby za wcześnie, zanim treść się wczyta).
  useEffect(() => { try { if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual"; } catch { /* */ } }, []);

  // Bieżąca pozycja zapisywana przy przewijaniu (z opóźnieniem) — pod kluczem tego wpisu historii.
  useEffect(() => {
    let t = null;
    let last = window.scrollY;
    const onScroll = () => { last = window.scrollY; clearTimeout(t); t = setTimeout(() => save(key, last), 120); };
    window.addEventListener("scroll", onScroll, { passive: true });
    // Przy wyjściu — ostatnia pozycja sprzed zmiany strony (nowa strona mogła już skrócić dokument).
    return () => { clearTimeout(t); save(key, last); window.removeEventListener("scroll", onScroll); };
  }, [key]);

  useEffect(() => {
    // Kotwica (#…): sekcje strony głównej wczytują się chwilę po wejściu — szukamy elementu do 3 s,
    // także przy bezpośrednim wejściu z adresu (np. /#manifest ze stopki na innej stronie).
    if (hash) {
      const id = getHashId(hash);
      let tries = 0;
      let timer;
      const tick = () => {
        const el = document.getElementById(id);
        if (el) { el.scrollIntoView({ behavior: "smooth" }); return; }
        if (++tries < 30) timer = window.setTimeout(tick, 100);
      };
      timer = window.setTimeout(tick, 50);
      return () => window.clearTimeout(timer);
    }

    if (navigationType === "POP") {
      const y = key && key !== "default" ? readAll()[key] : 0;
      if (!y) return undefined;
      // Czekamy, aż strona będzie dość wysoka (dane wczytują się po przejściu), najdłużej ok. 2,5 s.
      let tries = 0;
      let timer;
      const tick = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (max >= y - 2 || ++tries > 25) { window.scrollTo({ top: Math.min(y, Math.max(0, max)), left: 0, behavior: "instant" }); return; }
        timer = window.setTimeout(tick, 100);
      };
      tick();
      return () => window.clearTimeout(timer);
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    return undefined;
  }, [pathname, hash, navigationType, key]);

  return null;
}
