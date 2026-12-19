import { useCallback, useEffect, useRef, useState } from "react";

// EXLIVE (17.12.2026): „czyste” nagranie webinaru na komputer prowadzącego — wyłącznie kamery prowadzącego
// i osób na scenie (prelegentów), bez czatu, listy uczestników i przycisków. Obraz składany na płótnie 1920×1080
// (1 osoba — cały kadr, 2 — obok siebie, 3–4 — siatka), dźwięk: mikrofon prowadzącego + głos prelegentów.
// Zapis (19.12.2026): nic nie gromadzi się w przeglądarce.
//  - Folder nagrań wybrany w EXLIVE → Ustawienia (Chrome/Edge): plik powstaje w tym folderze, kawałki co 2 s idą od razu na dysk.
//  - Bez folderu (albo bez zgody na zapis): nagranie pobiera się w częściach co 5 minut do zwykłych Pobranych
//    („…-czesc-01.mp4”, „…-czesc-02.mp4”) — w pamięci jest najwyżej jedna część.
// Uczestnicy widzą pasek „REC”.
import { ensureWrite, getFolder } from "@/lib/recordingFolder";

const W = 1920, H = 1080, FPS = 30;
const VIDEO_BPS = 5_000_000; // Full HD do obróbki; godzina ≈ 2,3 GB
const SEGMENT_MS = 5 * 60 * 1000;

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
  const [state, setState] = useState({ on: false, mb: 0, note: "", toDisk: false, where: "" });
  const ref = useRef(null);
  const getRef = useRef(getSources);
  getRef.current = getSources;

  const cleanup = useCallback(() => {
    const r = ref.current;
    if (!r) return;
    clearInterval(r.draw); clearInterval(r.sync); clearInterval(r.tick);
    r.videos.forEach((v) => { v.srcObject = null; });
    r.out?.getTracks().forEach((t) => t.stop());
    clearInterval(r.segment);
    r.audioCtx?.close?.().catch(() => {});
    ref.current = null;
  }, []);
  useEffect(() => () => { const r = ref.current; if (r?.recorder?.state === "recording") { r.stopping = true; r.recorder.stop(); } }, []);

  const stop = useCallback(() => {
    const r = ref.current;
    if (r?.recorder?.state === "recording") { r.stopping = true; r.recorder.stop(); }
  }, []);

  const start = useCallback(async () => {
    if (ref.current) return;
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      setState((s) => ({ ...s, note: "Ta przeglądarka nie umie nagrywać. Użyj Chrome lub Edge na komputerze." }));
      return;
    }
    const mime = pickMime();
    const ext = mime.includes("mp4") ? "mp4" : "webm";
    const base = `exmortis-nagranie-${stamp()}`;

    // Folder nagrań (Chrome/Edge): plik powstaje od razu; prośba o dostęp korzysta z tego kliknięcia.
    let writable = null, where = "", warn = "";
    const dir = await getFolder();
    if (dir) {
      if (await ensureWrite(dir)) {
        try { writable = await (await dir.getFileHandle(`${base}.${ext}`, { create: true })).createWritable(); where = dir.name; }
        catch { warn = "Nie udało się utworzyć pliku w folderze nagrań — nagrywam w częściach do Pobranych."; }
      } else warn = "Brak dostępu do folderu nagrań — nagrywam w częściach do Pobranych.";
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
    let bytes = 0, part = 0, chunks = [], writing = Promise.resolve(), failed = false;
    const r = { videos, audioCtx, out, recorder: null, stopping: false };

    const finish = async () => {
      setState((st) => ({ ...st, on: false, note: "Kończę zapis nagrania…" }));
      await writing;
      const mb = Math.round(bytes / 1048576);
      if (writable) {
        try { await writable.close(); } catch { /* */ }
        setState({ on: false, mb, toDisk: true, where, note: failed
          ? `Zapis przerwany (np. brak miejsca na dysku). Zapisana część: ${base}.${ext} w folderze „${where}” (${mb} MB).`
          : `Nagranie zapisane w folderze „${where}”: ${base}.${ext} (${mb} MB).` });
      } else {
        setState({ on: false, mb, toDisk: false, where: "Pobrane", note: `Nagranie zapisane w Pobranych w ${part} ${part === 1 ? "części" : "częściach"} (${mb} MB): ${base}-czesc-01.${ext}${part > 1 ? " i kolejne" : ""}.` });
      }
      cleanup();
    };

    const newRecorder = () => {
      const rec = new MediaRecorder(out, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: VIDEO_BPS, audioBitsPerSecond: 192_000 });
      rec.ondataavailable = (e) => {
        if (!e.data?.size) return;
        bytes += e.data.size;
        if (writable) {
          const piece = e.data;
          writing = writing.then(() => writable.write(piece)).catch(() => {
            if (failed) return;
            failed = true; r.stopping = true;
            if (rec.state === "recording") rec.stop();
          });
        } else chunks.push(e.data);
      };
      rec.onstop = async () => {
        if (!writable && chunks.length) {
          part++;
          const blob = new Blob(chunks, { type: rec.mimeType });
          chunks = [];
          download(blob, `${base}-czesc-${String(part).padStart(2, "0")}.${ext}`);
        }
        if (!r.stopping) { r.recorder = newRecorder(); r.recorder.start(2000); return; } // kolejna część
        finish();
      };
      return rec;
    };

    Object.assign(r, {
      draw: setInterval(draw, 1000 / FPS),
      sync: setInterval(sync, 1000),
      tick: setInterval(() => setState((st) => ({ ...st, mb: Math.round(bytes / 1048576) })), 3000),
      // Bez folderu: co 5 minut zamknięcie części i pobranie jej do Pobranych (pamięć nie rośnie).
      segment: writable ? 0 : setInterval(() => { if (r.recorder?.state === "recording") r.recorder.stop(); }, SEGMENT_MS),
    });
    ref.current = r;
    r.recorder = newRecorder();
    r.recorder.start(2000);
    setState({ on: true, mb: 0, toDisk: !!writable, where: writable ? where : "Pobrane (części co 5 min)", note: warn });
  }, [cleanup]);

  return { ...state, start, stop };
}
