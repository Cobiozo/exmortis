import { useEffect, useRef, useState } from "react";

// Wygody pokoju jak w aplikacjach do wideorozmów (19.12.2026). Bez zmian w silniku połączeń.

// „Mówisz, ale masz wyciszony mikrofon”: przy wyciszeniu analizujemy kopię ścieżki mikrofonu (wyciszona ścieżka
// nie daje dźwięku), lokalnie, bez wysyłania. Podpowiedź po ok. 1,2 s mówienia, znika po 6 s ciszy albo po włączeniu.
export function useMutedSpeechHint(stream, muted, enabled = true) {
  const [hint, setHint] = useState(false);
  useEffect(() => {
    setHint(false);
    const src = stream?.getAudioTracks?.()[0];
    if (!enabled || !muted || !src || src.readyState !== "live") return undefined;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return undefined;
    let copy, ctx, timer, loud = 0, quietSince = 0;
    try {
      copy = src.clone();
      copy.enabled = true;
      ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(new MediaStream([copy])).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      timer = setInterval(() => {
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        const rms = Math.sqrt(sum / buf.length);
        if (rms > 0.045) { loud++; quietSince = 0; if (loud >= 6) setHint(true); }
        else { loud = Math.max(0, loud - 1); if (!quietSince) quietSince = Date.now(); else if (Date.now() - quietSince > 6000) setHint(false); }
      }, 200);
    } catch { /* brak analizy — bez podpowiedzi */ }
    return () => { clearInterval(timer); try { copy?.stop(); } catch { /* */ } ctx?.close?.().catch(() => {}); };
  }, [stream, muted, enabled]);
  return hint;
}

// Skróty klawiszowe: M — mikrofon, V — kamera, spacja przytrzymana przy wyciszeniu — mów (puszczenie wycisza).
// Nie działają, gdy piszesz (pole tekstowe, czat) albo przy otwartym oknie.
const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
export function useRoomShortcuts({ enabled, muted, onMic, onCam }) {
  const ref = useRef({ muted, onMic, onCam, ptt: false });
  ref.current.muted = muted; ref.current.onMic = onMic; ref.current.onCam = onCam;
  useEffect(() => {
    if (!enabled) return undefined;
    const down = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(document.activeElement) || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const k = e.key.toLowerCase();
      if (k === "m" && !e.repeat) { e.preventDefault(); ref.current.onMic(); }
      else if (k === "v" && !e.repeat) { e.preventDefault(); ref.current.onCam(); }
      else if (e.code === "Space" && !e.repeat && ref.current.muted && !ref.current.ptt) {
        if (document.activeElement?.tagName === "BUTTON") return; // spacja „klika” przycisk — nie przechwytujemy
        e.preventDefault(); ref.current.ptt = true; ref.current.onMic();
      }
    };
    const up = (e) => {
      if (e.code === "Space" && ref.current.ptt) { e.preventDefault(); ref.current.ptt = false; ref.current.onMic(); }
    };
    const blur = () => { if (ref.current.ptt) { ref.current.ptt = false; ref.current.onMic(); } };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, [enabled]);
}

// Obraz w obrazie (PiP): rozmówca w małym okienku nad innymi programami (Chrome, Edge, Safari).
export const canPip = () => typeof document !== "undefined" && (!!document.pictureInPictureEnabled || typeof HTMLVideoElement !== "undefined" && "webkitSetPresentationMode" in HTMLVideoElement.prototype);
export async function togglePip(video) {
  if (!video) return;
  try {
    if (document.pictureInPictureElement === video) { await document.exitPictureInPicture(); return; }
    if (video.requestPictureInPicture) await video.requestPictureInPicture();
    else if (video.webkitSetPresentationMode) video.webkitSetPresentationMode(video.webkitPresentationMode === "picture-in-picture" ? "inline" : "picture-in-picture");
  } catch { /* przeglądarka odmówiła — nic nie robimy */ }
}
