import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Download, Music, ExternalLink, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { courseWorkbookReaderPath } from "@/lib/courseWorkbookFile";

const kindLabel = { plik: "Pobierz", utwor: "Otwórz w Głosie", link: "Otwórz link" };

// Materiały pod lekcją (ustawiane w panelu przy lekcji): plik do pobrania, utwór z Głosu, link.
// PDF jest pobierany jako osobista kopia ze znakiem wodnym; inne formaty bez znaku — z komunikatem z serwera.
export default function LessonLinks({ accessId, previewProductId, lesson }) {
  const [busy, setBusy] = useState(-1);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const list = lesson.buttons || [];
  if (!list.length) return null;

  const download = async (b) => {
    setBusy(b.index); setErr(""); setNote("");
    try {
      const r = await base44.functions.invoke(previewProductId ? "courseKit" : "course", {
        action: "file", lesson_id: lesson.id, index: b.index,
        ...(previewProductId ? { preview_product_id: previewProductId } : { access_id: accessId }),
      });
      // Serwer mówi wprost, czy plik dostał znak wodny (PDF) — nie udajemy zabezpieczenia innych formatów.
      if (r.data?.note) setNote(r.data.note);
      const a = document.createElement("a");
      a.href = r.data.url;
      a.download = r.data.name || b.label;
      a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
    } catch { setErr("Nie udało się pobrać pliku. Spróbuj ponownie."); }
    setBusy(-1);
  };

  return (
    <div className="mt-8">
      <p className="technical text-[10px] gold-text mb-3">MATERIAŁY DO TEJ LEKCJI</p>
      <ul className="border hairline divide-y divide-[#3D3D3F]/60">
        {list.map((b) => {
          const Icon = b.kind === "plik" ? Download : b.kind === "utwor" ? Music : ExternalLink;
          const sub = b.kind === "plik"
            ? [b.format, "pobranie na Twoje konto"].filter(Boolean).join(" · ")
            : kindLabel[b.kind] || "Otwórz";
          const inner = (
            <>
              <Icon className="h-4 w-4 shrink-0 gold-text" strokeWidth={1.5} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] text-[#F5EFE1]">{b.label}</span>
                <span className="block text-[12px] text-foreground/55">{sub}</span>
              </span>
              {busy === b.index
                ? <Loader2 className="h-4 w-4 shrink-0 animate-spin gold-text" aria-hidden="true" />
                : <span className="shrink-0 text-[12px] gold-text">{(b.reader ? "Otwórz w czytniku" : kindLabel[b.kind]) || "Otwórz"}</span>}
            </>
          );
          const cls = "w-full min-h-12 px-4 py-3 flex items-center gap-3 text-left hover:bg-[#0F0F10] disabled:opacity-60";
          return (
            <li key={b.index}>
              {b.reader && accessId ? (
                <Link to={courseWorkbookReaderPath(accessId)} className={cls}>{inner}</Link>
              ) : b.kind === "plik" ? (
                <button type="button" onClick={() => download(b)} disabled={busy >= 0} className={cls} aria-busy={busy === b.index}>{inner}</button>
              ) : b.url?.startsWith("/") ? (
                <Link to={b.url} className={cls}>{inner}</Link>
              ) : (
                <a href={b.url} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
              )}
            </li>
          );
        })}
      </ul>
      {err && <p className="mt-3 text-[13px] text-[#E8C547]" role="alert">{err}</p>}
      {note && <p className="mt-3 text-[12px] text-foreground/55">{note}</p>}
    </div>
  );
}