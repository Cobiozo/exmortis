import { useEffect, useRef } from "react";

// EXLIVE (17.12.2026): sygnał dla prowadzącego, gdy ktoś nowy czeka w poczekalni.
// Cichy podwójny dźwięk, licznik w tytule karty, a gdy karta jest w tle i przeglądarka ma już zgodę
// na powiadomienia — powiadomienie systemowe. Nie prosimy o zgodę sami i nie pokazujemy imion w powiadomieniu.
function chime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.18].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = i ? 880 : 660;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.4);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1000);
  } catch { /* bez dźwięku */ }
}

export default function useLobbyAlert(lobby, isHost) {
  const seen = useRef(new Set());
  const baseTitle = useRef(typeof document !== "undefined" ? document.title : "");
  const ids = (lobby || []).map((p) => p.user_id);
  const key = ids.join(",");
  useEffect(() => {
    if (!isHost) return;
    const fresh = ids.filter((id) => !seen.current.has(id));
    ids.forEach((id) => seen.current.add(id));
    document.title = ids.length ? `(${ids.length}) Poczekalnia — ${baseTitle.current}` : baseTitle.current;
    if (!fresh.length) return;
    chime();
    try {
      if (document.hidden && "Notification" in window && Notification.permission === "granted") {
        new Notification("EXLIVE — poczekalnia", { body: fresh.length === 1 ? "Ktoś czeka na wpuszczenie." : `${fresh.length} osoby czekają na wpuszczenie.`, tag: "exlive-lobby" });
      }
    } catch { /* bez powiadomienia */ }
  }, [key, isHost]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { document.title = baseTitle.current; }, []);
}
