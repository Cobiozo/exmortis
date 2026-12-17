import { useCallback, useRef, useState } from "react";
import { supaBearer } from "@/api/exmAuth";
import { CreateFileSignedUrl } from "@/api/exmStorage";

// Nagrywanie pokoju na hosting (jak roomRecording w noweeqq): MediaRecorder oddaje kawałek co 4 s, kawałki idą
// od razu na serwer (POST /api/studio/recording/chunk) pod swoim przesunięciem i znikają z pamięci przeglądarki.
// Nieudana wysyłka zostaje w kolejce i jest ponawiana. Gdy nic nie dotarło na serwer — plik zapisuje się lokalnie.

export const RECORDING_BATCH_BYTES = 5 * 1024 * 1024;

export const recordingId = (when, random) => {
  const p = (n) => String(n).padStart(2, "0");
  const tail = String(random || "").toLowerCase().replace(/[^0-9a-z]/g, "").slice(0, 8) || "0";
  return `${when.getFullYear()}-${p(when.getMonth() + 1)}-${p(when.getDate())}-${p(when.getHours())}${p(when.getMinutes())}-${tail}`;
};

export const batchCount = (sizes, maxBytes = RECORDING_BATCH_BYTES) => {
  let total = 0;
  let count = 0;
  for (const size of sizes) {
    if (count > 0 && total + size > maxBytes) break;
    total += size;
    count++;
  }
  return count;
};

export function createRecordingUpload(send, { retryMs = 5000, finishAttempts = 4 } = {}) {
  let queue = [];
  let sentBytes = 0;
  let fileUri = null;
  let retryAt = 0;
  let running = null;
  const drain = async (force) => {
    while (queue.length > 0) {
      if (!force && Date.now() < retryAt) return;
      const count = batchCount(queue.map((b) => b.size));
      const part = new Blob(queue.slice(0, count));
      try {
        const r = await send(part, sentBytes);
        fileUri = r.file_uri;
        sentBytes = r.size;
        queue = queue.slice(count);
        retryAt = 0;
      } catch {
        retryAt = Date.now() + retryMs;
        return;
      }
    }
  };
  const pump = (force = false) => {
    if (!running) running = drain(force).finally(() => { running = null; });
    return running;
  };
  return {
    push(piece) { if (piece && piece.size) { queue.push(piece); pump(); } },
    get sentBytes() { return sentBytes; },
    async finish() {
      if (running) await running;
      for (let i = 0; i < finishAttempts && queue.length > 0; i++) {
        if (i > 0) await new Promise((r) => setTimeout(r, retryMs));
        await pump(true);
      }
      return { fileUri, sentBytes, leftover: queue };
    },
  };
}

function pickMime() {
  const list = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"];
  return list.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// micStream: strumień prowadzącego — jego głos jest domiksowany do dźwięku karty (karta nie słyszy własnego mikrofonu).
export default function useRoomRecording({ micStream }) {
  const [state, setState] = useState({ on: false, sent: 0, note: "", link: "" });
  const ref = useRef(null);

  const stop = useCallback(() => {
    const r = ref.current;
    if (r?.recorder?.state === "recording") r.recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (ref.current) return;
    if (!window.MediaRecorder || !navigator.mediaDevices?.getDisplayMedia) {
      setState((s) => ({ ...s, note: "Ta przeglądarka nie umie nagrywać. Użyj Chrome lub Edge na komputerze." }));
      return;
    }
    let display;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true, preferCurrentTab: true, selfBrowserSurface: "include" });
    } catch {
      return; // prowadzący zamknął okno wyboru
    }
    const tracks = [...display.getVideoTracks()];
    let audioCtx = null;
    const sources = [display, micStream].filter((s) => s?.getAudioTracks?.().some((t) => t.readyState === "live"));
    if (sources.length) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
      const dest = audioCtx.createMediaStreamDestination();
      sources.forEach((s) => audioCtx.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(dest));
      tracks.push(...dest.stream.getAudioTracks());
    }
    const mime = pickMime();
    const ext = mime.includes("mp4") ? "mp4" : "webm";
    const id = recordingId(new Date(), crypto.randomUUID());
    const upload = createRecordingUpload(async (part, offset) => {
      const token = await supaBearer().catch(() => null);
      if (!token) throw new Error("Brak sesji");
      const res = await fetch(`/api/studio/recording/chunk?id=${id}&ext=${ext}&offset=${offset}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" },
        body: part,
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 409 && Number.isFinite(j.size)) throw new Error("Rozjazd przesunięcia");
      if (!res.ok) throw new Error(j.error || `błąd ${res.status}`);
      return j;
    });
    const recorder = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime } : undefined);
    const tick = setInterval(() => setState((s) => ({ ...s, sent: upload.sentBytes })), 3000);
    recorder.ondataavailable = (e) => upload.push(e.data);
    recorder.onstop = async () => {
      clearInterval(tick);
      display.getTracks().forEach((t) => t.stop());
      audioCtx?.close?.();
      setState((s) => ({ ...s, on: false, note: "Kończę wysyłanie nagrania…" }));
      const r = await upload.finish();
      ref.current = null;
      if (!r.fileUri) {
        download(new Blob(r.leftover, { type: recorder.mimeType }), `exmortis-nagranie-${id}.${ext}`);
        setState({ on: false, sent: 0, link: "", note: "Serwer nie przyjął nagrania — plik zapisał się na tym komputerze." });
        return;
      }
      if (r.leftover.length) download(new Blob(r.leftover, { type: recorder.mimeType }), `exmortis-nagranie-${id}-koncowka.${ext}`);
      let link = "";
      try { link = (await CreateFileSignedUrl({ file_uri: r.fileUri, expires_in: 604800 })).signed_url; } catch { link = ""; }
      const mb = Math.round(r.sentBytes / 1048576);
      setState({
        on: false,
        sent: r.sentBytes,
        link,
        note: `Nagranie zapisane na serwerze (${mb} MB, plik ${r.fileUri}).${r.leftover.length ? " Końcówka nie dotarła — zapisała się na tym komputerze." : ""}`,
      });
    };
    display.getVideoTracks()[0]?.addEventListener("ended", () => { if (recorder.state === "recording") recorder.stop(); });
    ref.current = { recorder };
    recorder.start(4000);
    setState({ on: true, sent: 0, note: "", link: "" });
  }, [micStream]);

  return { ...state, start, stop };
}
