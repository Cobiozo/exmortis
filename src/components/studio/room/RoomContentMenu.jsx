import React, { useRef, useState } from "react";
import { FileUp, PenLine, Square, Youtube } from "lucide-react";
import { UploadPublicFile } from "@/api/exmStorage";
import { slidePath, ytId, ui } from "./roomKit";

const MAX_PAGES = 60;

// Strony PDF jako obrazy WebP (1600 px szerokości) — uczestnicy dostają gotowe obrazy, telefon nie musi rysować PDF-a.
async function pdfToImages(file, onStep) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { default: workerUrl } = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, standardFontDataUrl: "/pdfjs/standard_fonts/" }).promise;
  const count = Math.min(doc.numPages, MAX_PAGES);
  const out = [];
  for (let n = 1; n <= count; n++) {
    onStep(`Przygotowanie strony ${n} z ${count}…`);
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 1600 / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    const blob = await new Promise((res) => canvas.toBlob(res, "image/webp", 0.85));
    if (!blob) throw new Error("Przeglądarka nie umie zapisać strony jako obrazu.");
    out.push(new File([blob], `slajd-${n}.webp`, { type: "image/webp" }));
    page.cleanup();
  }
  await doc.destroy();
  return { files: out, cut: doc.numPages > MAX_PAGES };
}

// Menu prowadzącego: co pokazać na scenie (jak RoomHostMenu / PresenterFilesDialog w noweeqq).
export default function RoomContentMenu({ content, publish, onDone }) {
  const input = useRef(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [decks, setDecks] = useState([]); // prezentacje przygotowane w tej sesji — do ponownego pokazania

  const showDeck = (deck) => { publish({ kind: "slides", name: deck.name, pages: deck.pages, index: 0 }); onDone?.(); };

  const onFiles = async (list) => {
    const files = Array.from(list || []);
    if (!files.length) return;
    setError("");
    try {
      let images = [];
      let note = "";
      const pdf = files.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
      if (pdf) {
        const r = await pdfToImages(pdf, setBusy);
        images = r.files;
        if (r.cut) note = ` Pokazuję pierwsze ${MAX_PAGES} stron.`;
      } else {
        images = files.filter((f) => /^image\//.test(f.type)).slice(0, MAX_PAGES);
      }
      if (!images.length) throw new Error("Wybierz plik PDF albo obrazy (JPG, PNG, WebP).");
      const pages = [];
      for (let i = 0; i < images.length; i++) {
        setBusy(`Wysyłanie slajdu ${i + 1} z ${images.length}…`);
        const { file_url } = await UploadPublicFile({ file: images[i] });
        const path = slidePath(file_url);
        if (path) pages.push(path);
      }
      const deck = { name: (pdf?.name || images[0]?.name || "Prezentacja").replace(/\.[a-z0-9]+$/i, "").slice(0, 80), pages };
      setDecks((d) => [deck, ...d]);
      showDeck(deck);
      if (note) setError(note.trim());
    } catch (e) {
      setError(e?.message || "Nie udało się przygotować prezentacji.");
    } finally {
      setBusy("");
      if (input.current) input.current.value = "";
    }
  };

  const showYoutube = (e) => {
    e.preventDefault();
    const id = ytId(link);
    if (!id) { setError("To nie wygląda na link do filmu YouTube."); return; }
    publish({ kind: "youtube", id, playing: false, t: 0, at: Date.now() });
    setLink("");
    setError("");
    onDone?.();
  };

  return (
    <section className="space-y-3" aria-label="Pokaż na scenie">
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className={ui.control} disabled={!!busy} onClick={() => input.current?.click()}>
          <FileUp size={16} /> Prezentacja (PDF lub obrazy)
        </button>
        <button type="button" className={ui.control} disabled={!!busy}
          onClick={() => { publish({ kind: "board", strokes: content?.kind === "board" ? content.strokes : [], at: Date.now() }); onDone?.(); }}>
          <PenLine size={16} /> Tablica
        </button>
      </div>
      <input ref={input} hidden type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => onFiles(e.target.files)} />
      <form className="flex gap-2" onSubmit={showYoutube}>
        <label className="sr-only" htmlFor="room-yt">Link do filmu YouTube</label>
        <input id="room-yt" className={ui.input} placeholder="Link do filmu YouTube" value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" />
        <button className={ui.control} disabled={!link.trim() || !!busy}><Youtube size={16} /> Pokaż</button>
      </form>
      {decks.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-wider text-[#C9A24A]">Prezentacje z tej sesji</p>
          {decks.map((d, i) => (
            <button key={i} type="button" className={ui.small + " w-full justify-between"} onClick={() => showDeck(d)}>
              <span className="truncate">{d.name}</span><span>{d.pages.length} sl.</span>
            </button>
          ))}
        </div>
      )}
      {content && (
        <button type="button" className={ui.danger} onClick={() => { publish({ kind: "none" }); onDone?.(); }}>
          <Square size={14} /> Zakończ pokazywanie
        </button>
      )}
      {busy && <p className="text-sm text-[#E6C57C]" role="status">{busy}</p>}
      {error && <p className="text-sm text-amber-200" role="alert">{error}</p>}
    </section>
  );
}
