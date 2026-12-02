import React, { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { X } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { closeAsk, syncUser, useBiblioteka } from "./biblioteka";

// Zamontowane raz (we wspólnym odtwarzaczu): wczytuje bibliotekę zalogowanej osoby i pokazuje prośbę
// o zalogowanie, gdy gość próbuje coś zapisać, ocenić albo dodać do playlisty.
export default function LibrarySync() {
  const { user, isAuthenticated } = useAuth();
  const { ask } = useBiblioteka();
  const { pathname, search } = useLocation();
  const btn = useRef(null);
  useEffect(() => { syncUser(isAuthenticated ? user?.email : null); }, [isAuthenticated, user?.email]);
  useEffect(() => { if (ask) closeAsk(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ask) return undefined;
    btn.current?.focus();
    const k = (e) => e.key === "Escape" && closeAsk();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [ask]);
  if (!ask) return null;
  const back = encodeURIComponent(pathname + search);
  return (
    <div role="dialog" aria-modal="false" aria-labelledby="exm-lib-ask" className="fixed inset-x-0 bottom-28 z-[95] flex justify-center px-4">
      <div className="relative w-full max-w-[420px] rounded-[var(--exm-r-card)] border border-exm-line-strong bg-exm-surface p-5 pr-12 shadow-[0_18px_48px_rgba(0,0,0,.6)]">
        <button type="button" onClick={closeAsk} aria-label="Zamknij" className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full text-exm-muted hover:bg-white/5 hover:text-exm-ivory">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <p id="exm-lib-ask" className="text-[15px] leading-snug text-exm-ivory">{ask}</p>
        <p className="mt-1 text-[13px] text-exm-muted">Konto jest bezpłatne. Słuchać można bez logowania.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link ref={btn} to={`/login?returnTo=${back}`} onClick={closeAsk} className="btn-relic !px-4 !py-2 text-[14px]">Zaloguj się</Link>
          <Link to={`/register?returnTo=${back}`} onClick={closeAsk} className="btn-ghost !px-4 !py-2 text-[14px]">Załóż konto</Link>
        </div>
      </div>
    </div>
  );
}
