import React, { useCallback, useEffect, useRef, useState } from "react";
import { SmilePlus } from "lucide-react";
import { isReaction, REACTIONS, ui } from "./roomKit";

// Latające reakcje (RoomReactions w noweeqq). Reakcje idą tą samą drogą co czat (typ „reaction”),
// serwer oddaje tylko te z ostatnich sekund i bez nazwisk; własne widać od razu, bez czekania na serwer.
export function useRoomReactions({ incoming, sendChat }) {
  const [flying, setFlying] = useState([]);
  const seen = useRef(new Set());
  const first = useRef(true);
  const timers = useRef([]);

  const show = useCallback((emoji) => {
    const id = crypto.randomUUID();
    const left = 8 + Math.floor(Math.random() * 76);
    setFlying((cur) => [...cur.slice(-14), { id, emoji, left }]);
    timers.current.push(setTimeout(() => setFlying((cur) => cur.filter((r) => r.id !== id)), 2600));
  }, []);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    const list = incoming || [];
    // Po wejściu do pokoju nie odtwarzamy reakcji sprzed chwili.
    if (first.current) { list.forEach((r) => seen.current.add(r.id)); first.current = false; return; }
    for (const r of list) {
      if (seen.current.has(r.id)) continue;
      seen.current.add(r.id);
      if (isReaction(r.content)) show(r.content);
    }
    if (seen.current.size > 2000) seen.current = new Set(list.map((r) => r.id));
  }, [incoming, show]);

  const send = useCallback((emoji) => {
    if (!isReaction(emoji)) return;
    const id = sendChat(emoji, "reaction");
    if (id) seen.current.add(id);
    show(emoji);
  }, [sendChat, show]);

  return { flying, send };
}

export function ReactionsOverlay({ flying }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden="true">
      {flying.map((r) => (
        <span key={r.id} className="exlive-float absolute bottom-6 text-3xl sm:text-4xl" style={{ left: `${r.left}%` }}>{r.emoji}</span>
      ))}
      <style>{`@keyframes exliveFloat{0%{transform:translateY(0) scale(.8);opacity:0}10%{opacity:1}100%{transform:translateY(-260px) scale(1.15);opacity:0}}
.exlive-float{animation:exliveFloat 2.5s ease-out forwards}
@media (prefers-reduced-motion:reduce){.exlive-float{animation-duration:1.2s}}`}</style>
    </div>
  );
}

export function ReactionPicker({ onPick, disabled }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" className={ui.round} disabled={disabled} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((v) => !v)}>
        <span className={open ? ui.discOn : ui.disc}><SmilePlus size={20} /></span>Reakcja
      </button>
      {open && (
        <div role="menu" className="absolute bottom-full left-1/2 z-30 mb-2 flex -translate-x-1/2 gap-1 rounded-full border border-white/15 bg-[#1a1a1b] p-1 shadow-xl">
          {REACTIONS.map((e) => (
            <button key={e} type="button" role="menuitem" className="grid h-10 w-10 place-content-center rounded-full text-2xl hover:bg-white/10"
              onClick={() => { onPick(e); setOpen(false); }} aria-label={`Reakcja ${e}`}>{e}</button>
          ))}
        </div>
      )}
    </div>
  );
}
