import { useCallback, useEffect, useRef, useState } from "react";

// EXLIVE (17.12.2026): „czyste” nagranie webinaru na komputer prowadzącego — wyłącznie kamery prowadzącego
// i osób na scenie (prelegentów), bez czatu, listy uczestników i przycisków. Obraz składany na płótnie 1920×1080
// (1 osoba — cały kadr, 2 — obok siebie, 3–4 — siatka), dźwięk: mikrofon prowadzącego + głos prelegentów.
// Zapis: w Chrome/Edge na komputerze prosto do wybranego pliku na dysku (kawałki co 2 s — bez zapychania pamięci);
// gdzie indziej plik pobiera się po zakończeniu. Uczestnicy widzą pasek „REC”.
const W = 1920, H = 1080, FPS = 30;

function pickMime() {
  const list = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return list.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
}

const stamp = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};

// Kadr „cover”: wypełnia prostokąt, przycinając nadmiar (bez lustrzanego odbicia — tak jak widzą widzowie).
function drawCover(ctx, video, x, y, w, h) {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return;
  const s = Math.max(w / vw, h / vh), sw = w / s, sh = h / s;
  ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, x, y, w, h);
}

function layout(n) {
  if (n <= 1) return [[0, 0, W, H]];
  if (n === 2) return [[0, 0, W / 2, H], [W / 2, 0, W / 2, H]];
  const cw = W / 2, ch = H / 2;
  return [[0, 0, cw, ch], [cw, 0, cw, ch], [0, ch, cw, ch], [cw, ch, cw, ch]];
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// getSources(): [{ id, stream }] — strumienie z obrazem i dźwiękiem (prowadzący pierwszy).
export default function useCleanRecording(getSources) {
  const [state, setState] = useState({ on: false, mb: 0, note: "", toDisk: false });
  const ref = useRef(null);
  const getRef = useRef(getSources);
  getRef.current = getSources;

  const cleanup = useCallback(() => {
    const r = ref.current;
    if (!r) return;
    clearInterval(r.draw); clearInterval(r.sync); clearInterval(r.tick);
    r.videos.forEach((v) => { v.srcObject = null; });
    r.audioCtx?.close?.().catch(() => {});
    ref.current = null;
  }, []);
  useEffect(() => () => { if (ref.current?.recorder?.state === "recording") ref.current.recorder.stop(); }, []);

  const stop = useCallback(() => {
    const r = ref.current;
    if (r?.recorder?.state === "recording") r.recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (ref.current) return;
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      setState((s) => ({ ...s, note: "Ta przeglądarka nie umie nagrywać. Użyj Chrome lub Edge na komputerze." }));
      return;
    }
    const mime = pickMime();
    const ext = mime.includes("mp4") ? "mp4" : "webm";
    const name = `exmortis-webinar-${stamp()}.${ext}`;

    // Zapis prosto na dysk (Chrome/Edge): okno „Zapisz jako” otwiera się teraz, przed startem nagrania.
    let writable = null;
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "Nagranie wideo", accept: { [ext === "mp4" ? "video/mp4" : "video/webm"]: [`.${ext}`] } }] });
        writable = await handle.createWritable();
      } catch (e) {
        if (e?.name === "AbortError") return; // prowadzący zamknął okno zapisu
        writable = null;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d", { alpha: false });
    const videos = new Map(); // id -> <video>
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const audioCtx = new Ctx();
    const dest = audioCtx.createMediaStreamDestination();
    const audioNodes = new Map(); // trackId -> source node

    // Co sekundę: dopasuj odtwarzacze i miks dźwięku do aktualnych osób na scenie.
    const sync = () => {
      const list = (getRef.current?.() || []).filter((s) => s?.stream).slice(0, 4);
      const ids = new Set(list.map((s) => s.id));
      for (const [id, v] of videos) if (!ids.has(id)) { v.srcObject = null; videos.delete(id); }
      list.forEach((s) => {
        let v = videos.get(s.id);
        if (!v) { v = document.createElement("video"); v.muted = true; v.playsInline = true; videos.set(s.id, v); }
        const vt = s.stream.getVideoTracks();
        if (vt.length && (!v.srcObject || v.srcObject.getVideoTracks()[0] !== vt[0])) { v.srcObject = new MediaStream(vt); v.play().catch(() => {}); }
      });
      const tracks = list.flatMap((s) => s.stream.getAudioTracks().filter((t) => t.readyState === "live"));
      const tIds = new Set(tracks.map((t) => t.id));
      for (const [id, node] of audioNodes) if (!tIds.has(id)) { try { node.disconnect(); } catch { /* */ } audioNodes.delete(id); }
      tracks.forEach((t) => {
        if (audioNodes.has(t.id)) return;
        try { const node = audioCtx.createMediaStreamSource(new MediaStream([t])); node.connect(dest); audioNodes.set(t.id, node); } catch { /* */ }
      });
    };
    sync();

    const draw = () => {
      ctx.fillStyle = "#0A0A0B";
      ctx.fillRect(0, 0, W, H);
      const vs = [...videos.values()];
      const boxes = layout(vs.length);
      vs.forEach((v, i) => { const [x, y, w, h] = boxes[i]; drawCover(ctx, v, x, y, w, h); });
    };

    const out = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const recorder = new MediaRecorder(out, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
    const chunks = [];
    let bytes = 0;
    let writing = Promise.resolve();
    recorder.ondataavailable = (e) => {
      if (!e.data?.size) return;
      bytes += e.data.size;
      if (writable) {
        const piece = e.data;
        writing = writing.then(() => writable.write(piece)).catch(() => { chunks.push(piece); });
      } else chunks.push(e.data);
    };
    recorder.onstop = async () => {
      setState((s) => ({ ...s, on: false, note: "Kończę zapis nagrania…" }));
      await writing;
      const mb = Math.round(bytes / 1048576);
      if (writable) {
        try { await writable.close(); } catch { /* */ }
        if (chunks.length) download(new Blob(chunks, { type: recorder.mimeType }), name.replace(/\.(\w+)$/, "-koncowka.$1"));
        setState({ on: false, mb, toDisk: true, note: `Nagranie zapisane na Twoim komputerze: ${name} (${mb} MB).${chunks.length ? " Część nie zapisała się w pliku — pobrała się osobno jako „-koncowka”." : ""}` });
      } else {
        download(new Blob(chunks, { type: recorder.mimeType }), name);
        setState({ on: false, mb, toDisk: false, note: `Nagranie pobrane na komputer: ${name} (${mb} MB). Sprawdź folder Pobrane.` });
      }
      cleanup();
    };

    ref.current = {
      recorder, videos, audioCtx,
      draw: setInterval(draw, 1000 / FPS),
      sync: setInterval(sync, 1000),
      tick: setInterval(() => setState((s) => ({ ...s, mb: Math.round(bytes / 1048576) })), 3000),
    };
    recorder.start(2000);
    setState({ on: true, mb: 0, toDisk: !!writable, note: "" });
  }, [cleanup]);

  return { ...state, start, stop };
}
