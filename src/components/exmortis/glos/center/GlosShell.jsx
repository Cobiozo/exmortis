import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Check, ChevronsLeft, ChevronsRight, Disc3, Heart, History, Home, Library, ListMusic, Mic, Music, Plus, Search, Star, Video } from "lucide-react";
import { openNewPlaylist, useBiblioteka } from "./biblioteka";
import { albumPath } from "../musicUtils";
import { useGlos } from "./glosData";
import { Cover } from "./ui";

// Centrum Głosu (2.12.2026, etap 2): wspólny układ podstron /glos — menu „Odkrywaj” po lewej (zwijane),
// na telefonie przewijany pasek zakładek nad treścią. Globalny nagłówek strony i wspólny odtwarzacz bez zmian.
const NAV = [
  ["/glos", "Strona główna", Home, true],
  ["/glos/muzyka", "Muzyka", Music],
  ["/glos/podcast", "Podcasty", Mic],
  ["/glos/wieczory", "Wieczory", Video],
  ["/glos/albumy", "Albumy", Disc3],
  ["/glos/szukaj", "Szukaj", Search],
  ["/glos/biblioteka", "Moja biblioteka", Library],
];
// Moja biblioteka (etap 5) — skróty w menu bocznym.
const LIB = [
  ["", "Ulubione", Heart],
  ["playlisty", "Playlisty", ListMusic],
  ["zapisane", "Zapisane", Check],
  ["oceny", "Oceny", Star],
  ["historia", "Historia", History],
];
const COL_KEY = "exm_glos_menu_zwiniete";

const NoteCtx = createContext(() => {});
export const useGlosNote = () => useContext(NoteCtx);

export default function GlosShell({ children }) {
  const { pathname, search } = useLocation();
  const { data } = useGlos();
  const lib = useBiblioteka();
  const libTab = pathname === "/glos/biblioteka" ? new URLSearchParams(search).get("widok") || "" : null;
  const myPls = lib.status === "ready" ? lib.list("playlista") : [];
  const [col, setCol] = useState(() => { try { return localStorage.getItem(COL_KEY) === "1"; } catch { return false; } });
  const toggle = () => setCol((c) => { try { localStorage.setItem(COL_KEY, c ? "0" : "1"); } catch { /* bez pamięci */ } return !c; });
  const [note, setNote] = useState("");
  const t = useRef(null);
  const show = useCallback((msg) => { setNote(msg); clearTimeout(t.current); t.current = setTimeout(() => setNote(""), 3200); }, []);
  useEffect(() => () => clearTimeout(t.current), []);

  const isOn = (to, end) => (end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`))
    || (to === "/glos/biblioteka" && pathname.startsWith("/glos/biblioteka/"))
    || (to === "/glos/albumy" && /^\/glos\/album\//.test(pathname)) || (to === "/glos/muzyka" && /^\/glos\/(muzyka|kolekcja)\//.test(pathname));
  const link = (cls) => ({ isActive }) => cls(isActive);

  return (
    <NoteCtx.Provider value={show}>
      <div className="container-exm pb-[var(--exm-section-y)] pt-[calc(var(--exm-header-h)+20px)] md:pt-[calc(var(--exm-header-h)+32px)]">
        {/* Telefon i tablet: zakładki nad treścią */}
        <nav aria-label="Głos" className="-mx-[var(--exm-pad)] mb-4 overflow-x-auto sm:mb-6 px-[var(--exm-pad)] lg:hidden">
          <ul className="flex gap-2">
            {NAV.map(([to, label, Icon, end]) => (
              <li key={to} className="shrink-0">
                <NavLink to={to} end={end} aria-current={isOn(to, end) ? "page" : undefined}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 text-[14px] ${isOn(to, end) ? "border-exm-ivory bg-exm-ivory text-exm-bg" : "border-exm-line-strong text-exm-text hover:border-exm-gold-line"}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />{label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className={`grid gap-8 ${col ? "lg:grid-cols-[56px_minmax(0,1fr)]" : "lg:grid-cols-[208px_minmax(0,1fr)]"}`}>
          <aside aria-label="Menu Głosu" className="hidden lg:block">
            <div className="sticky top-[calc(var(--exm-header-h)+16px)] space-y-6">
              <div className={`flex items-center ${col ? "justify-center" : "justify-between pl-3"}`}>
                {!col && <span className="font-exm-wordmark text-[13px] tracking-[0.22em] text-exm-gold">GŁOS</span>}
                <button type="button" onClick={toggle} aria-label={col ? "Rozwiń menu Głosu" : "Zwiń menu Głosu"} title={col ? "Rozwiń menu" : "Zwiń menu"}
                  className="grid h-9 w-9 place-items-center rounded-full text-exm-muted hover:bg-white/5 hover:text-exm-ivory">
                  {col ? <ChevronsRight className="h-4 w-4" aria-hidden="true" /> : <ChevronsLeft className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
              <nav>
                {!col && <p className="px-3 pb-1 text-[11.5px] text-exm-muted">Odkrywaj</p>}
                <ul className="space-y-0.5">
                  {NAV.filter((x) => col || x[0] !== "/glos/biblioteka").map(([to, label, Icon, end]) => (
                    <li key={to}>
                      <NavLink to={to} end={end} title={col ? label : undefined} aria-current={isOn(to, end) ? "page" : undefined}
                        className={link(() => `flex min-h-[40px] items-center gap-3 rounded-[var(--exm-r-field)] px-3 text-[15px] ${col ? "justify-center" : ""} ${isOn(to, end) ? "bg-white/[0.06] text-exm-ivory" : "text-exm-muted hover:bg-white/[0.03] hover:text-exm-ivory"}`)}>
                        <Icon className={`h-[18px] w-[18px] shrink-0 ${isOn(to, end) ? "text-exm-gold" : ""}`} aria-hidden="true" />
                        {!col && <span className="truncate">{label}</span>}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </nav>
              {!col && (
                <nav aria-label="Moja biblioteka">
                  <p className="px-3 pb-1 text-[11.5px] text-exm-muted">Moja biblioteka</p>
                  <ul className="space-y-0.5">
                    {LIB.map(([k, label, Icon]) => {
                      const on = libTab === k;
                      return (
                        <React.Fragment key={label}>
                        <li>
                          <Link to={k ? `/glos/biblioteka?widok=${k}` : "/glos/biblioteka"} aria-current={on ? "page" : undefined}
                            className={`flex min-h-[36px] items-center gap-3 rounded-[var(--exm-r-field)] px-3 text-[14px] ${on ? "bg-white/[0.06] text-exm-ivory" : "text-exm-muted hover:bg-white/[0.03] hover:text-exm-ivory"}`}>
                            <Icon className={`h-4 w-4 shrink-0 ${on ? "text-exm-gold" : ""}`} aria-hidden="true" /><span className="truncate">{label}</span>
                          </Link>
                        </li>
                        {k === "playlisty" && myPls.map((r) => (
                          <li key={r.ref}>
                            <NavLink to={`/glos/biblioteka/playlista/${r.ref}`} className={({ isActive }) => `flex min-h-[32px] items-center rounded-[var(--exm-r-field)] pl-10 pr-3 text-[13.5px] ${isActive ? "bg-white/[0.06] text-exm-ivory" : "text-exm-muted hover:bg-white/[0.03] hover:text-exm-ivory"}`}>
                              <span className="truncate">{r.dane.nazwa}</span>
                            </NavLink>
                          </li>
                        ))}
                        </React.Fragment>
                      );
                    })}
                    <li>
                      <button type="button" onClick={() => openNewPlaylist()} className="flex min-h-[36px] w-full items-center gap-3 rounded-[var(--exm-r-field)] px-3 text-left text-[14px] text-exm-muted hover:bg-white/[0.03] hover:text-exm-ivory">
                        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />Nowa playlista
                      </button>
                    </li>
                  </ul>
                </nav>
              )}
              {!col && data?.albums?.length > 0 && (
                <nav aria-label="Wydawnictwa">
                  <p className="px-3 pb-1 text-[11.5px] text-exm-muted">Wydawnictwa</p>
                  <ul className="space-y-0.5">
                    {data.albums.map((a) => (
                      <li key={a.id}>
                        <NavLink to={albumPath(a)} className={({ isActive }) => `flex items-center gap-3 rounded-[var(--exm-r-field)] px-3 py-1.5 text-[14px] ${isActive ? "bg-white/[0.06] text-exm-ivory" : "text-exm-text hover:bg-white/[0.03]"}`}>
                          <Cover src={a.cover} mosaic={a.mosaic} className="h-8 w-8 shrink-0 rounded" icon={Disc3} />
                          <span className="truncate">{a.nazwa}</span>
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
            </div>
          </aside>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-4">
        {note && <span className="rounded-full bg-exm-ivory px-4 py-2 text-[14px] font-medium text-exm-bg shadow-lg">{note}</span>}
      </div>
    </NoteCtx.Provider>
  );
}
