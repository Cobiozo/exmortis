import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { X } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { closeAsk, closeNewPlaylist, lib, libNote, syncUser, useBiblioteka } from "./biblioteka";

// Zamontowane raz (we wspólnym odtwarzaczu): wczytuje bibliotekę zalogowanej osoby, pokazuje prośbę
// o zalogowanie (gdy gość próbuje coś zapisać), okno „Nowa playlista” i krótkie komunikaty.
export default function LibrarySync() {
  const { user, isAuthenticated } = useAuth();
  const { ask, note, newPl } = useBiblioteka();
  const { pathname, search } = useLocation();
  useEffect(() => { syncUser(isAuthenticated ? user?.email : null); }, [isAuthenticated, user?.email]);
  useEffect(() => { closeAsk(); }, [pathname]);
  return (
    <>
      {ask && <LoginAsk text={ask} back={encodeURIComponent(pathname + search)} />}
      {newPl && <NewPlaylist songId={newPl.songId} />}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-[96] flex justify-center px-4">
        {note && <span className="rounded-full bg-exm-ivory px-4 py-2 text-[14px] font-medium text-exm-bg shadow-lg">{note}</span>}
      </div>
    </>
  );
}

function useEsc(onClose, ref) {
  useEffect(() => {
    ref.current?.focus();
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

function LoginAsk({ text, back }) {
  const btn = useRef(null);
  useEsc(closeAsk, btn);
  return (
    <div role="dialog" aria-labelledby="exm-lib-ask" className="fixed inset-x-0 bottom-28 z-[95] flex justify-center px-4">
      <div className="relative w-full max-w-[420px] rounded-[var(--exm-r-card)] border border-exm-line-strong bg-exm-surface p-5 pr-12 shadow-[0_18px_48px_rgba(0,0,0,.6)]">
        <button type="button" onClick={closeAsk} aria-label="Zamknij" className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full text-exm-muted hover:bg-white/5 hover:text-exm-ivory">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <p id="exm-lib-ask" className="text-[15px] leading-snug text-exm-ivory">{text}</p>
        <p className="mt-1 text-[13px] text-exm-muted">Słuchać można bez logowania.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link ref={btn} to={`/login?returnTo=${back}`} onClick={closeAsk} className="btn-relic !px-4 !py-2 text-[14px]">Zaloguj się</Link>
          <Link to={`/register?returnTo=${back}`} onClick={closeAsk} className="btn-ghost !px-4 !py-2 text-[14px]">Załóż konto</Link>
        </div>
      </div>
    </div>
  );
}

function NewPlaylist({ songId }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const inp = useRef(null);
  useEsc(closeNewPlaylist, inp);
  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    const ref = await lib.createPlaylist(name, songId ? [songId] : []);
    setBusy(false);
    if (ref) { closeNewPlaylist(); libNote(songId ? `Utworzono „${name.trim()}” i dodano utwór` : `Utworzono playlistę „${name.trim()}”`); }
  };
  return (
    <div className="fixed inset-0 z-[95] grid place-items-center bg-black/60 px-4" onMouseDown={(e) => e.target === e.currentTarget && closeNewPlaylist()}>
      <form role="dialog" aria-modal="true" aria-labelledby="exm-newpl" onSubmit={submit}
        className="w-full max-w-[400px] rounded-[var(--exm-r-card)] border border-exm-line-strong bg-exm-surface p-6 shadow-[0_18px_48px_rgba(0,0,0,.6)]">
        <h2 id="exm-newpl" className="exm-h3">Nowa playlista</h2>
        <label htmlFor="exm-newpl-name" className="mt-4 block text-[13px] text-exm-muted">Nazwa</label>
        <input id="exm-newpl-name" ref={inp} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Np. Na spokojny wieczór"
          className="mt-1 w-full rounded-[var(--exm-r-field)] border border-exm-line-strong bg-exm-bg px-3 py-2.5 text-[15px] text-exm-ivory placeholder:text-exm-muted focus:border-exm-gold focus:outline-none" />
        <p className="mt-2 text-[12.5px] text-exm-muted">Playlistę widzisz tylko Ty.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={closeNewPlaylist} className="btn-ghost !px-4 !py-2 text-[14px]">Anuluj</button>
          <button type="submit" disabled={!name.trim() || busy} className="btn-relic !px-4 !py-2 text-[14px] disabled:opacity-50">{busy ? "Tworzenie…" : "Utwórz"}</button>
        </div>
      </form>
    </div>
  );
}
