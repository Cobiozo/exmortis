import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";

const categories = [
  ["/glos", "Start"],
  ["/glos/muzyka", "Muzyka"],
  ["/glos/podcast", "Podcasty"],
  ["/glos/wideo", "Wideo"],
];
const NoteCtx = createContext(() => {});
export const useGlosNote = () => useContext(NoteCtx);

function activeCategory(path) {
  if (path === "/glos") return "/glos";
  if (/^\/glos\/(muzyka|albumy|album|kolekcja)(\/|$)/.test(path)) return "/glos/muzyka";
  if (/^\/glos\/(wideo|wieczory)(\/|$)/.test(path)) return "/glos/wideo";
  if (path === "/glos/podcast" || /^\/glos\/(?!szukaj$|biblioteka$)[^/]+$/.test(path)) return "/glos/podcast";
  return "";
}

export default function GlosShell({ children }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current = activeCategory(pathname);
  const start = pathname === "/glos";
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const timer = useRef(null);
  const show = useCallback((message) => {
    setNote(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(""), 3200);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <NoteCtx.Provider value={show}>
      <div className="container-exm max-w-[1120px] pb-[var(--exm-section-y)] pt-[calc(var(--exm-header-h)+22px)] md:pt-[calc(var(--exm-header-h)+36px)]">
        {start && <header className="mb-5">
          <h1 className="font-exm-serif text-[clamp(2.1rem,7vw,4.7rem)] leading-[1.03] text-exm-ivory">Głos EXMORTIS</h1>
          <p className="mt-2 text-base text-exm-text sm:text-xl">Muzyka, podcasty i nagrania spotkań.</p>
          <form role="search" className="mt-5 flex min-h-12 items-center rounded-xl border border-exm-line-strong bg-exm-surface focus-within:border-exm-gold" onSubmit={(event) => {
            event.preventDefault();
            const term = query.trim();
            navigate(term ? "/glos/szukaj?" + new URLSearchParams({ q: term }) : "/glos/szukaj");
          }}>
            <button type="submit" className="grid min-h-12 w-12 shrink-0 place-items-center rounded-l-xl text-exm-ivory hover:text-exm-gold" aria-label="Wyszukaj"><Search className="h-5 w-5" aria-hidden="true" /></button>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Szukaj w Głosie" aria-label="Szukaj w Głosie" className="min-w-0 flex-1 bg-transparent py-2 pr-3 text-base text-exm-ivory focus:outline-none" />
          </form>
        </header>}
        <nav aria-label="Główne sekcje Głosu" className="mb-6 border-b border-exm-line sm:mb-8">
          <ul className="grid grid-cols-4 sm:flex sm:gap-6">
            {categories.map(([path, label]) => {
              const active = current === path;
              const format = path !== "/glos";
              return (
                <li key={path} className="min-w-0">
                  <Link to={path} aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center justify-center border-b-2 px-1 text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-exm-gold sm:px-5 sm:text-base ${active ? "border-exm-gold text-exm-ivory" : "border-transparent text-exm-text hover:text-exm-gold"}`}>
                    <span className={format ? "font-medium underline decoration-exm-gold/70 decoration-1 underline-offset-[5px]" : undefined}>{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {!start && <div className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-exm-muted">
          <Link to="/glos/szukaj" className="hover:text-exm-gold">Szukaj w Głosie</Link>
          <Link to="/glos/biblioteka" className="hover:text-exm-gold">Moja biblioteka</Link>
        </div>}
        <div className="min-w-0">{children}</div>
      </div>
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--exm-player-h,0px)+1rem)] z-50 flex justify-center px-4">
        {note && <span className="rounded-full bg-exm-ivory px-4 py-2 text-sm font-medium text-exm-bg shadow-lg">{note}</span>}
      </div>
    </NoteCtx.Provider>
  );
}
