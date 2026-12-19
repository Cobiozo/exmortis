import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { applySpeaker, canPickSpeaker, getMediaPrefs, setMediaPrefs } from "@/lib/mediaPrefs";
import { ui } from "./roomKit";

// Ustawienia urządzeń w trakcie spotkania (19.12.2026): kamera, mikrofon, głośniki — bez wychodzenia z pokoju.
// Przełączenie przez silnik (peer.switchDevice: nowa ścieżka + replaceTrack, bez ponownego łączenia).
// Wybór zapamiętywany jak w poczekalni (mediaPrefs) — następne spotkanie startuje z tymi samymi urządzeniami.
// Lista odświeża się po podłączeniu i odłączeniu urządzenia (np. słuchawek).
const label = (d, i, kind) => d.label || `${kind} ${i + 1}`;

export default function DevicesPanel({ stream, switchDevice, onClose }) {
  const [devices, setDevices] = useState([]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [spk, setSpk] = useState(() => getMediaPrefs().spk || "");

  useEffect(() => {
    const load = () => navigator.mediaDevices?.enumerateDevices?.().then(setDevices).catch(() => setDevices([]));
    load();
    navigator.mediaDevices?.addEventListener?.("devicechange", load);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", load);
  }, []);

  const current = (kind) => (kind === "videoinput" ? stream?.getVideoTracks()[0] : stream?.getAudioTracks()[0])?.getSettings?.().deviceId || "";
  const list = (kind) => devices.filter((d) => d.kind === kind && d.deviceId);

  const pick = async (kind, id) => {
    if (!id || id === current(kind)) return;
    setErr(""); setBusy(kind);
    const ok = await switchDevice(kind === "videoinput" ? { cam: id } : { mic: id });
    if (ok) setMediaPrefs(kind === "videoinput" ? { cam: id } : { mic: id });
    else setErr("Nie udało się przełączyć urządzenia. Sprawdź, czy nie używa go inny program.");
    setBusy("");
  };

  const pickSpeaker = (id) => { setSpk(id); setMediaPrefs({ spk: id }); applySpeaker(document); };
  const sel = "w-full rounded-lg border border-white/15 bg-[#0f0f10] px-3 py-2 text-sm text-[#F5EFE1] disabled:opacity-50";

  return (
    <section className={ui.panel + " p-3 space-y-3"} aria-label="Ustawienia urządzeń">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[#E6C57C]">Kamera, mikrofon i głośniki</h3>
        <button className={ui.small} onClick={onClose} aria-label="Zamknij"><X size={14} /></button>
      </div>
      <label className="block space-y-1 text-xs text-[#F5EFE1]/70">Kamera
        <select className={sel} value={current("videoinput")} disabled={busy === "videoinput" || !list("videoinput").length} onChange={(e) => pick("videoinput", e.target.value)}>
          {!current("videoinput") && <option value="">—</option>}
          {list("videoinput").map((d, i) => <option key={d.deviceId} value={d.deviceId}>{label(d, i, "Kamera")}</option>)}
        </select>
      </label>
      <label className="block space-y-1 text-xs text-[#F5EFE1]/70">Mikrofon
        <select className={sel} value={current("audioinput")} disabled={busy === "audioinput" || !list("audioinput").length} onChange={(e) => pick("audioinput", e.target.value)}>
          {!current("audioinput") && <option value="">—</option>}
          {list("audioinput").map((d, i) => <option key={d.deviceId} value={d.deviceId}>{label(d, i, "Mikrofon")}</option>)}
        </select>
      </label>
      {canPickSpeaker() && list("audiooutput").length > 0 && (
        <label className="block space-y-1 text-xs text-[#F5EFE1]/70">Głośniki / słuchawki
          <select className={sel} value={spk} onChange={(e) => pickSpeaker(e.target.value)}>
            <option value="">Domyślne</option>
            {list("audiooutput").map((d, i) => <option key={d.deviceId} value={d.deviceId}>{label(d, i, "Wyjście")}</option>)}
          </select>
        </label>
      )}
      {busy && <p className="text-xs text-[#F5EFE1]/60">Przełączam…</p>}
      {err && <p role="alert" className="text-xs text-amber-200">{err}</p>}
    </section>
  );
}
