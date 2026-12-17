import React, { useEffect, useRef, useState } from "react";
import { Camera, Mic, Volume2, Wifi } from "lucide-react";
import { getMediaPrefs, setMediaPrefs, canPickSpeaker } from "@/lib/mediaPrefs";

// EXLIVE (17.12.2026): ekran przygotowania w poczekalni — podgląd kamery, poziom mikrofonu, wybór kamery,
// mikrofonu i głośników, dźwięk testowy, test połączenia, informacja o prywatności i kontakt.
// Test działa tylko po kliknięciu; obraz i dźwięk nigdzie nie są wysyłane. Wybrane urządzenia pokój użyje
// po wpuszczeniu (mediaPrefs). Ścieżki zatrzymujemy przy zamknięciu testu i przy wyjściu z poczekalni.
const STUN = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];

// Krótki dźwięk testowy (WAV w pamięci) — przez element <audio>, żeby dało się wybrać głośniki.
function toneUrl() {
  const rate = 22050, sec = 0.8, n = Math.floor(rate * sec);
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate, f = t < 0.4 ? 660 : 880, env = Math.min(1, t * 20, (sec - t) * 20);
    v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * f * t) * 0.25 * env * 32767, true);
  }
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

// Test połączenia: czy przeglądarka dostaje adres publiczny przez STUN (UDP przechodzi przez sieć).
async function testConnection() {
  if (typeof RTCPeerConnection === "undefined") return { ok: false, text: "Ta przeglądarka nie obsługuje połączeń wideo. Użyj Chrome, Edge, Safari lub Firefox." };
  const pc = new RTCPeerConnection({ iceServers: STUN });
  let public_ = false;
  const done = new Promise((resolve) => {
    const stop = setTimeout(resolve, 5000);
    pc.onicecandidate = (e) => {
      if (!e.candidate) { clearTimeout(stop); resolve(); return; }
      if (/ typ srflx /.test(e.candidate.candidate)) public_ = true;
    };
  });
  pc.createDataChannel("test");
  await pc.setLocalDescription(await pc.createOffer());
  const t0 = performance.now();
  await done;
  const ms = Math.round(performance.now() - t0);
  pc.close();
  return public_
    ? { ok: true, text: `Połączenie wygląda dobrze (odpowiedź sieci w ${ms} ms).` }
    : { ok: false, text: "Sieć może blokować połączenia wideo (np. sieć firmowa lub publiczne Wi-Fi). Jeśli obraz się nie pojawi, spróbuj z innej sieci albo z telefonu na danych komórkowych." };
}

export default function LobbyCheck() {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState("");
  const [level, setLevel] = useState(0);
  const [hasVideo, setHasVideo] = useState(false);
  const [devices, setDevices] = useState({ cam: [], mic: [], spk: [] });
  const [prefs, setPrefs] = useState(getMediaPrefs);
  const [net, setNet] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const ctxRef = useRef(null);
  const rafRef = useRef(0);

  const stopTracks = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try { ctxRef.current?.close(); } catch { /* */ }
    ctxRef.current = null;
  };
  const stop = () => { stopTracks(); setLevel(0); setHasVideo(false); setOn(false); };
  useEffect(() => stopTracks, []);

  const listDevices = async () => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const pick = (kind) => all.filter((d) => d.kind === kind && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || `${kind === "videoinput" ? "Kamera" : kind === "audioinput" ? "Mikrofon" : "Głośniki"} ${i + 1}` }));
      setDevices({ cam: pick("videoinput"), mic: pick("audioinput"), spk: pick("audiooutput") });
    } catch { /* bez listy */ }
  };

  const start = async (p = prefs) => {
    setErr("");
    if (!navigator.mediaDevices?.getUserMedia) { setErr("Ta przeglądarka nie daje dostępu do kamery i mikrofonu. Spróbuj w Chrome, Edge, Safari lub Firefox."); return; }
    stopTracks();
    const v = p.cam ? { deviceId: { ideal: p.cam } } : { facingMode: "user" };
    const a = p.mic ? { deviceId: { ideal: p.mic } } : true;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: v, audio: a }); }
    catch {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: a }); }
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
    listDevices();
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
        for (let i = 0; i < buf.length; i += 1) { const x = (buf[i] - 128) / 128; sum += x * x; }
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch { /* bez wskaźnika poziomu */ }
  };

  const choose = (k) => (e) => {
    const next = setMediaPrefs({ [k]: e.target.value || undefined });
    setPrefs(next);
    if (k !== "spk" && on) start(next);
  };

  const playTone = async () => {
    const url = toneUrl();
    const el = new Audio(url);
    try { if (prefs.spk && canPickSpeaker()) await el.setSinkId(prefs.spk); } catch { /* domyślne wyjście */ }
    el.onended = () => URL.revokeObjectURL(url);
    el.play().catch(() => setErr("Nie udało się odtworzyć dźwięku testowego."));
  };

  const runNet = async () => { setNet({ busy: true }); setNet(await testConnection().catch(() => ({ ok: false, text: "Nie udało się sprawdzić połączenia." }))); };

  const sel = "w-full bg-black border border-white/20 p-2 text-sm text-[#F5EFE1]";
  return (
    <div className="w-full max-w-md mx-auto text-left space-y-4 border border-white/10 p-4">
      {!on ? (
        <button type="button" className="min-h-[44px] w-full border border-[#C9A24A]/60 px-4 text-sm text-[#F5EFE1] hover:bg-[#C9A24A]/10" onClick={() => start()}>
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
          {devices.cam.length > 1 && (
            <label className="block text-xs text-foreground/70">Kamera
              <select className={sel} value={prefs.cam || ""} onChange={choose("cam")}>
                <option value="">Domyślna</option>
                {devices.cam.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
          )}
          {devices.mic.length > 1 && (
            <label className="block text-xs text-foreground/70">Mikrofon
              <select className={sel} value={prefs.mic || ""} onChange={choose("mic")}>
                <option value="">Domyślny</option>
                {devices.mic.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
          )}
          {canPickSpeaker() && devices.spk.length > 1 && (
            <label className="block text-xs text-foreground/70">Głośniki lub słuchawki
              <select className={sel} value={prefs.spk || ""} onChange={choose("spk")}>
                <option value="">Domyślne</option>
                {devices.spk.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
          )}
          <button type="button" className="min-h-[44px] w-full border border-white/20 px-4 text-sm" onClick={stop}>Zakończ test</button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="min-h-[44px] border border-white/20 px-3 text-sm inline-flex items-center justify-center gap-2" onClick={playTone}>
          <Volume2 className="h-4 w-4" aria-hidden="true" /> Dźwięk testowy
        </button>
        <button type="button" className="min-h-[44px] border border-white/20 px-3 text-sm inline-flex items-center justify-center gap-2" onClick={runNet} disabled={net?.busy}>
          <Wifi className="h-4 w-4" aria-hidden="true" /> {net?.busy ? "Sprawdzam…" : "Test połączenia"}
        </button>
      </div>
      {net && !net.busy && <p role="status" className={`text-sm ${net.ok ? "text-[#F5EFE1]/85" : "text-[#E6C57C]"}`}>{net.text}</p>}
      {err && <p role="alert" className="text-sm text-[#E6C57C]">{err}</p>}
      <p className="text-xs text-foreground/55 leading-relaxed">
        Spotkanie nie jest nagrywane bez wcześniejszej informacji. Prowadzący widzi imię, które podajesz przy wejściu.
        Kłopot z wejściem? Napisz: <a className="underline" href="mailto:kontakt@exmortis.pl">kontakt@exmortis.pl</a>.
      </p>
    </div>
  );
}
