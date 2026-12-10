import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Printer } from "lucide-react";

// Wydruk zeszytu przeglądarką (także „Zapisz jako PDF”). Nic nie jest wysyłane do zewnętrznych usług.
// Na czas druku widoczny jest wyłącznie blok .zeszyt-print — bez nawigacji, odtwarzacza i przycisków.
const PRINT_CSS = `
.zeszyt-print { display: none; }
@media print {
  @page { size: A4; margin: 16mm 15mm 18mm; }
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
  /* Blok druku jest bezpośrednim dzieckiem <body> (portal) — reszta strony znika z wydruku, tekst płynie przez strony. */
  body > *:not(.zeszyt-print) { display: none !important; }
  .zeszyt-print { display: block !important; position: static; width: 100%; color: #111; font-family: "Inter", Arial, sans-serif; font-size: 11pt; line-height: 1.5; }
  .zp-card { break-before: page; }
  .zp-card:first-of-type { break-before: auto; }
  .zp-head { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 0.5pt solid #bbb; padding-bottom: 4pt; margin-bottom: 10pt; font-size: 8pt; letter-spacing: .12em; text-transform: uppercase; color: #555; }
  .zp-title { font-family: "EB Garamond", Georgia, serif; font-size: 22pt; margin: 2pt 0 6pt; color: #111; }
  .zp-eyebrow { font-size: 8pt; letter-spacing: .14em; text-transform: uppercase; color: #5C1A1B; }
  .zp-muted { color: #444; }
  .zp-scene { background: #f6f1e6; padding: 6pt 9pt; margin: 8pt 0; }
  .zp-warn { border: 0.75pt solid #5C1A1B; padding: 6pt 9pt; margin: 8pt 0; }
  .zp-q { margin: 10pt 0 4pt; font-weight: 600; break-after: avoid; }
  .zp-hint { color: #555; font-size: 9.5pt; margin-bottom: 4pt; }
  .zp-a { white-space: pre-wrap; border-left: 1.5pt solid #C9A24A; padding: 2pt 8pt; margin: 4pt 0 8pt; }
  .zp-lines div { border-bottom: 0.5pt solid #ccc; height: 18pt; }
  .zp-disc { margin-top: 10pt; padding-top: 6pt; border-top: 0.5pt solid #ccc; }
  .zp-pre { white-space: pre-line; }
  .zp-foot { margin-top: 14pt; font-size: 8pt; color: #777; }
}`;

const blankLines = (n) => <div className="zp-lines">{Array.from({ length: n }, (_, i) => <div key={i} />)}</div>;

function answerText(item, a) {
  const v = a?.v;
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return item.options.filter((o) => v.includes(o.key)).map((o) => `${o.label || o.key}: ${o.text}`).join("\n");
  const opt = item.options?.find((o) => o.key === v.choice);
  return [opt ? `Wybór: ${opt.label || opt.key} — ${opt.text}` : v.choice === "own" ? `Własna odpowiedź: ${v.own || ""}` : "", v.why ? `Dlaczego: ${v.why}` : ""].filter(Boolean).join("\n");
}

function PrintCard({ card, answers, withAnswers, withDisc, course }) {
  let n = 0;
  return (
    <section className="zp-card">
      <div className="zp-head"><span>EXMORTIS / {course.title}</span><span>{course.wbTitle ? `${course.wbTitle} · ` : ""}wersja {course.version}</span></div>
      {card.eyebrow && <div className="zp-eyebrow">{card.eyebrow}</div>}
      <h1 className="zp-title">{card.label && card.kind === "card" ? `${card.label}. ` : ""}{card.title}</h1>
      {card.goal && <p className="zp-muted zp-pre">{card.goal}</p>}
      {card.lead && <p className="zp-muted zp-pre">{card.lead}</p>}
      {card.scene && <div className="zp-scene"><b>{card.scene.label}: </b><span className="zp-pre">{card.scene.text}</span></div>}
      {card.items.map((it, i) => {
        if (it.key) n++;
        if (["shortText", "longText", "singleChoice", "multiChoice", "checklist"].includes(it.type)) {
          const a = withAnswers ? answerText(it, answers[it.key]) : "";
          return (
            <div key={it.key}>
              <p className="zp-q">{n}. {it.prompt}</p>
              {it.hint && <p className="zp-hint">{it.hint}</p>}
              {it.options?.length > 0 && <p className="zp-pre">{it.options.map((o) => `${o.label || o.key}: ${o.text}`).join("\n")}</p>}
              {a ? <div className="zp-a">{a}</div> : blankLines(it.type === "shortText" ? 1 : it.options?.length ? 2 : Math.min(6, it.rows || 3))}
              {withDisc && it.discussion?.text && <p className="zp-muted">Omówienie: {it.discussion.answer ? `${it.discussion.answer}. ` : ""}{it.discussion.text}</p>}
            </div>
          );
        }
        if (it.type === "heading") return <h2 key={i} style={{ fontSize: "13pt", margin: "12pt 0 4pt" }}>{it.text || it.title}</h2>;
        if (it.type === "warning" || it.type === "helpBox") return <div key={i} className="zp-warn">{it.title ? <b>{it.title}: </b> : null}<span className="zp-pre">{it.text}</span></div>;
        if (it.type === "scene") return <div key={i} className="zp-scene"><b>{it.label}: </b><span className="zp-pre">{it.text}</span></div>;
        if (it.type === "sources") return <div key={i} className="zp-disc"><b>{it.title || "Źródła"}</b><p className="zp-pre">{it.text}</p>{(it.links || []).map((l) => <p key={l.url}>{l.label}: {l.url}</p>)}</div>;
        if (it.type === "lessonLink") return null;
        return <p key={i} className="zp-pre">{it.title ? <b>{it.title}: </b> : null}{it.text}</p>;
      })}
      {card.note && <p className="zp-muted zp-pre" style={{ fontStyle: "italic", marginTop: "10pt" }}>{card.note}</p>}
      {withDisc && card.discussion?.length > 0 && (
        <div className="zp-disc"><b>Przykładowe omówienie</b>{card.discussion.map((d, i) => <p key={i} className="zp-pre">{d.label ? <b>{d.label}: </b> : null}{d.text}</p>)}</div>
      )}
      <p className="zp-foot">Materiał edukacyjny i mentorski. Notatki prywatne — nie zapisuj danych identyfikujących inne osoby.</p>
    </section>
  );
}

export default function WorkbookPrint({ cards, current, answers, course, onClose }) {
  const [scope, setScope] = useState("current");
  const [picked, setPicked] = useState(() => new Set(current ? [current] : []));
  const [withAnswers, setWithAnswers] = useState(true);
  const [withDisc, setWithDisc] = useState(false);
  const [printing, setPrinting] = useState(false);
  const chosen = scope === "all" ? cards : scope === "current" ? cards.filter((c) => c.key === current) : cards.filter((c) => picked.has(c.key));

  useEffect(() => {
    if (!printing) return undefined;
    const done = () => { setPrinting(false); onClose(); };
    window.addEventListener("afterprint", done, { once: true });
    const t = setTimeout(() => window.print(), 50);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); };
  }, [printing, onClose]);

  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  return createPortal(
    <>
      <style>{PRINT_CSS}</style>
      <div className="fixed inset-0 z-[120] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-6 print:hidden" role="dialog" aria-modal="true" aria-labelledby="zp-dlg">
        <div className="bg-[#0F0F10] border hairline w-full sm:max-w-lg max-h-[90svh] overflow-y-auto p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 id="zp-dlg" className="shop-heading text-2xl text-[#F5EFE1]">Drukuj zeszyt</h2>
            <button type="button" onClick={onClose} aria-label="Zamknij" className="p-2 text-foreground/60 hover:text-white"><X className="h-5 w-5" /></button>
          </div>
          <fieldset className="space-y-2"><legend className="technical text-[10px] text-foreground/55 mb-2">ZAKRES</legend>
            {[["current", "Aktualna karta"], ["all", "Cały zeszyt"], ["picked", "Wybrane karty"]].map(([k, l]) => (
              <label key={k} className="flex items-center gap-3 min-h-11 text-[15px] text-foreground/85"><input type="radio" name="zp-scope" checked={scope === k} onChange={() => setScope(k)} disabled={k === "current" && !current} className="h-4 w-4 accent-[#C9A24A]" />{l}</label>
            ))}
            {scope === "picked" && (
              <div className="border hairline max-h-48 overflow-y-auto p-2">
                {cards.map((c) => (
                  <label key={c.key} className="flex items-center gap-3 min-h-10 text-[14px] text-foreground/80">
                    <input type="checkbox" checked={picked.has(c.key)} onChange={() => setPicked((s) => { const n = new Set(s); n.has(c.key) ? n.delete(c.key) : n.add(c.key); return n; })} className="h-4 w-4 accent-[#C9A24A]" />
                    {c.label && c.kind === "card" ? `${c.label}. ` : ""}{c.title}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <fieldset className="space-y-1"><legend className="technical text-[10px] text-foreground/55 mb-2">ZAWARTOŚĆ</legend>
            <label className="flex items-center gap-3 min-h-11 text-[15px] text-foreground/85"><input type="checkbox" checked={withAnswers} onChange={(e) => setWithAnswers(e.target.checked)} className="h-4 w-4 accent-[#C9A24A]" />Z moimi odpowiedziami</label>
            <label className="flex items-center gap-3 min-h-11 text-[15px] text-foreground/85"><input type="checkbox" checked={withDisc} onChange={(e) => setWithDisc(e.target.checked)} className="h-4 w-4 accent-[#C9A24A]" />Z przykładowymi omówieniami</label>
          </fieldset>
          <p className="text-[13px] text-foreground/55">Drukujesz z przeglądarki. Aby zapisać plik, wybierz w oknie drukowania „Zapisz jako PDF”. Odpowiedzi nie są nigdzie wysyłane.</p>
          <button type="button" onClick={() => setPrinting(true)} disabled={!chosen.length} className="btn-relic w-full !py-3"><Printer className="h-4 w-4" /> Drukuj ({chosen.length})</button>
        </div>
      </div>
      <div className="zeszyt-print" aria-hidden="true">
        {chosen.map((c) => <PrintCard key={c.key} card={c} answers={answers} withAnswers={withAnswers} withDisc={withDisc} course={course} />)}
      </div>
    </>,
    document.body,
  );
}
