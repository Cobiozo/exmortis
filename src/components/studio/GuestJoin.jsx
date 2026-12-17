import React, { useCallback, useEffect, useState } from "react";
import { studioCall } from "@/api/studioRoom";
import StudioRoom from "@/components/studio/StudioRoom";
import { plWhenFull } from "@/components/exmortis/events/time";

// EXLIVE (17.12.2026): wejście gościa — link udostępnienia spotkania (mode="event", ?g=…) albo stały pokój (mode="personal").
// Gość wpisuje imię i trafia do poczekalni; wpuszcza go prowadzący. Bez konta i bez zapisu.
const NAME_KEY = "exm_guest_name";

export default function GuestJoin({ mode, slug, g, z }) {
  const [info, setInfo] = useState(undefined);
  const [error, setError] = useState("");
  const [name, setName] = useState(() => { try { return localStorage.getItem(NAME_KEY) || ""; } catch { return ""; } });
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState(null);
  const isRoom = mode === "personal" || mode === "invite";
  const accessAction = mode === "invite" ? "invite_access" : mode === "personal" ? "personal_access" : "guest_access";
  const joinAction = mode === "invite" ? "invite_join" : mode === "personal" ? "personal_join" : "guest_join";

  const load = useCallback(() => {
    studioCall(accessAction, { slug, g, z }).then((d) => { setInfo(d); setError(""); })
      .catch((e) => { setInfo(null); setError(e.response?.data?.error || e.message); });
  }, [accessAction, slug, g, z]);
  useEffect(() => { load(); }, [load]);
  const open = isRoom ? info?.open : info?.room_open;
  useEffect(() => { if (!info || open || room) return undefined; const id = setInterval(load, 15000); return () => clearInterval(id); }, [info, open, room, load]);

  const join = async (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    try { localStorage.setItem(NAME_KEY, n); } catch { /* */ }
    setBusy(true); setError("");
    try {
      const r = await studioCall(joinAction, { slug, g, z, name: n });
      if (r.session) setRoom(r); else setError(r.error || "Nie udało się wejść.");
    } catch (e2) { setError(e2.response?.data?.error || e2.message); load(); }
    finally { setBusy(false); }
  };

  if (room) return <div className="pt-24 px-2 md:px-5 pb-8"><StudioRoom key={room.session} initial={room} onExit={() => { setRoom(null); load(); }} /></div>;
  return (
    <div className="min-h-[70svh] pt-32 pb-24 px-5">
      <div className="mx-auto max-w-xl">
        <p className="technical text-[10px] gold-text mb-4">{isRoom ? "ROZMOWA ONLINE" : "SPOTKANIE ONLINE"}</p>
        {info === undefined && <p className="technical text-xs gold-text" role="status">ŁĄCZYMY…</p>}
        {info === null && <><h1 className="shop-heading text-3xl text-[#F5EFE1]">Nie można otworzyć</h1><p className="text-foreground/75 mt-4">{error}</p></>}
        {info && (
          <>
            <h1 className="shop-heading text-3xl md:text-4xl text-[#F5EFE1]">{isRoom ? "Rozmowa z Dawidem" : info.title}</h1>
            {info.start_datetime && <p className="font-mono text-sm text-[#F5EFE1]/70 mt-3">{plWhenFull(info.start_datetime)}</p>}
            {info.ended ? <p className="text-foreground/80 mt-8">To spotkanie już się zakończyło.</p> : (
              <form onSubmit={join} className="mt-8 space-y-4">
                <label className="block text-sm text-foreground/80" htmlFor="guest-name">Twoje imię (zobaczy je prowadzący)</label>
                <input id="guest-name" className="w-full bg-black border hairline p-3 text-[#F5EFE1]" maxLength={60} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} required />
                <button className="btn-relic min-h-[44px]" disabled={busy || !name.trim() || !open}>{busy ? "Łączenie…" : "Dołącz"}</button>
                {!open && <p className="text-sm text-foreground/70" role="status">{isRoom ? "Pokój jest teraz zamknięty. Strona sprawdza co 15 sekund, czy prowadzący go otworzył." : "Prowadzący jeszcze nie otworzył pokoju. Strona sprawdza co 15 sekund."}</p>}
                <p className="text-xs text-foreground/55 leading-relaxed">Po kliknięciu poczekasz chwilę w poczekalni, aż prowadzący Cię wpuści. Działa w przeglądarce na komputerze i telefonie, bez instalowania aplikacji.</p>
              </form>
            )}
            {error && <p role="alert" className="text-[#E6C57C] mt-4">{error}</p>}
          </>
        )}
      </div>
    </div>
  );
}
