import React, { useEffect, useRef, useState } from "react";
import { Camera, Mic } from "lucide-react";

// EXLIVE (17.12.2026): w poczekalni — sprawdzenie kamery i mikrofonu przed wejściem, informacja o prywatności i kontakt.
// Test działa tylko po kliknięciu; obraz i dźwięk nigdzie nie są wysyłane. Ścieżki zatrzymujemy przy zamknięciu testu
// i przy wyjściu z poczekalni (wtedy kamerę przejmuje pokój).
export default function LobbyCheck() {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState("");
  const [level, setLevel] = useState(0);
  const [hasVideo, setHasVideo] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const ctxRef = useRef(null);
  const rafRef = useRef(0);

  const stop = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try { ctxRef.current?.close(); } catch { /* */ }
    ctxRef.current = null;
    setLevel(0); setHasVideo(false); setOn(false);
  };
  useEffect(() => stop, []);

  const start = async () => {
    setErr("");
    if (!navigator.mediaDevices?.getUserMedia) { setErr("Ta przeglądarka nie daje dostępu do kamery i mikrofonu. Spróbuj w Chrome, Edge, Safari lub Firefox."); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); }
    catch {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) {
        setErr(e?.name === "NotAllowedError"
          ? "Przeglądarka zablokowała dostęp. Kliknij ikonę kłódki obok adresu strony i zezwól na kamerę i mikrofon."
          : "Nie znaleziono kamery ani mikrofonu. Sprawdź, czy są podłączone i czy nie używa ich inny program.");
        return;
      }
    }
    streamRef.current = stream;
    setOn(true);
    setHasVideo(stream.getVideoTracks().length > 0);
    requestAnimationFrame(() => { if (videoRef.current) videoRef.current.srcObject = stream; });
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      ctxRef.current = ctx;
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) { const v = (buf[i] - 128) / 128; sum += v * v; }
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch { /* bez wskaźnika poziomu */ }
  };

  return (
    <div className="w-full max-w-md mx-auto text-left space-y-4 border border-white/10 p-4">
      {!on ? (
        <button type="button" className="min-h-[44px] w-full border border-[#C9A24A]/60 px-4 text-sm text-[#F5EFE1] hover:bg-[#C9A24A]/10" onClick={start}>
          Sprawdź kamerę i mikrofon
        </button>
      ) : (
        <div className="space-y-3">
          {hasVideo
            ? <video ref={videoRef} autoPlay playsInline muted className="w-full aspect-video bg-black object-cover -scale-x-100" aria-label="Podgląd Twojej kamery" />
            : <p className="flex items-center gap-2 text-sm text-foreground/70"><Camera className="h-4 w-4" aria-hidden="true" /> Kamera niedostępna — sprawdź, czy jest podłączona i czy nie używa jej inny program. Mikrofon działa.</p>}
          <div className="flex items-center gap-3">
            <Mic className="h-4 w-4 text-[#C9A24A]" aria-hidden="true" />
            <div className="h-2 flex-1 bg-white/10" role="meter" aria-label="Poziom mikrofonu" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
              <div className="h-2 bg-[#C9A24A] transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
          </div>
          <p className="text-xs text-foreground/60">Powiedz coś — pasek powinien się poruszać. Test widzisz tylko Ty, nic nie jest wysyłane ani nagrywane.</p>
          <button type="button" className="min-h-[44px] w-full border border-white/20 px-4 text-sm" onClick={stop}>Zakończ test</button>
        </div>
      )}
      {err && <p role="alert" className="text-sm text-[#E6C57C]">{err}</p>}
      <p className="text-xs text-foreground/55 leading-relaxed">
        Spotkanie nie jest nagrywane bez wcześniejszej informacji. Prowadzący widzi imię, które podajesz przy wejściu.
        Kłopot z wejściem? Napisz: <a className="underline" href="mailto:kontakt@exmortis.pl">kontakt@exmortis.pl</a>.
      </p>
    </div>
  );
}
