import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { courseWorkbookReaderPath, downloadCourseWorkbook } from "@/lib/courseWorkbookFile";
import { ArrowLeft, Loader2, ChevronDown, CheckCircle2, Circle, PlayCircle, Clock, NotebookPen, FileText, Download, ExternalLink } from "lucide-react";
import LessonPlayer from "@/components/account/course/LessonPlayer";
import AudioLessonPlayer from "@/components/account/course/AudioLessonPlayer";
import LicenseConsent from "@/components/account/course/LicenseConsent";
import Workbook from "./Workbook";
import { kit, errText, fmtDuration, fmtSize } from "@/lib/kurs";

// Ekran kursu z pakietu (10.12.2026): trzy obszary — Lekcje · Mój zeszyt · Materiały.
// Odtwarzacz zostaje zamontowany przy przejściu do zeszytu (pauza, ta sama pozycja po powrocie).
const TABS = [["lekcje", "Lekcje"], ["zeszyt", "Mój zeszyt"], ["materialy", "Materiały"]];

function ModuleNav({ modules, lessons, current, onPick }) {
  const byMod = useMemo(() => {
    const m = new Map(modules.map((x) => [x.key, []]));
    lessons.forEach((l) => { if (!m.has(l.module_key)) m.set(l.module_key, []); m.get(l.module_key).push(l); });
    return m;
  }, [modules, lessons]);
  const curMod = lessons.find((l) => l.id === current)?.module_key;
  const [open, setOpen] = useState(() => new Set([curMod]));
  useEffect(() => { if (curMod) setOpen((s) => new Set([...s, curMod])); }, [curMod]);
  const list = [...byMod.entries()].map(([k, ls]) => ({ key: k, title: modules.find((m) => m.key === k)?.title || "Lekcje", lessons: ls })).filter((m) => m.lessons.length);
  return (
    <nav aria-label="Moduły i lekcje" className="border hairline divide-y divide-[#3D3D3F]/60 self-start">
      {list.map((m) => {
        const isOpen = open.has(m.key);
        const done = m.lessons.filter((l) => l.completed).length;
        return (
          <div key={m.key}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen((s) => { const n = new Set(s); n.has(m.key) ? n.delete(m.key) : n.add(m.key); return n; })}
              className="w-full min-h-12 px-4 py-3 flex items-center gap-3 text-left hover:bg-[#0F0F10]">
              <span className="flex-1"><span className="technical text-[10px] gold-text block">{m.title.toUpperCase()}</span><span className="text-[12px] text-foreground/50">{done}/{m.lessons.length} ukończone</span></span>
              <ChevronDown className={`h-4 w-4 text-foreground/55 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            {isOpen && (
              <ol>
                {m.lessons.map((l) => {
                  const Icon = l.id === current ? PlayCircle : l.completed ? CheckCircle2 : Circle;
                  const total = l.videos.reduce((s, v) => s + v.duration_s, 0);
                  return (
                    <li key={l.id}>
                      <button type="button" onClick={() => onPick(l.id)} aria-current={l.id === current ? "true" : undefined}
                        className={`w-full text-left px-4 py-3 min-h-11 flex gap-3 items-start hover:bg-[#0F0F10] ${l.id === current ? "bg-[#0F0F10]" : ""}`}>
                        {l.has_video ? <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${l.completed || l.id === current ? "gold-text" : "text-foreground/55"}`} strokeWidth={1.25} aria-hidden="true" />
                          : <Clock className="h-4 w-4 mt-0.5 shrink-0 text-foreground/40" strokeWidth={1.25} aria-hidden="true" />}
                        <span className={`text-[14px] flex-1 ${l.id === current ? "text-[#F5EFE1]" : "text-foreground/80"}`}>{l.title}{l.completed ? <span className="sr-only"> (ukończona)</span> : null}</span>
                        <span className="text-[12px] text-foreground/50 shrink-0">{l.has_video ? fmtDuration(total) || (l.duration_min ? `${l.duration_min} min` : "") : "wkrótce"}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function Materials({ items, call, accessId, workbook = null }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const open = async (m, download) => {
    setBusy(m.key + download); setErr(""); setNote("");
    try {
      if (m.reader) {
        await downloadCourseWorkbook(accessId);
        return;
      }
      const r = await call("material", { key: m.key });
      // Serwer mówi wprost, czy plik dostał znak wodny (PDF) — inne formaty bez zabezpieczenia.
      if (r.note) setNote(r.note);
      const a = document.createElement("a");
      a.href = r.url; a.rel = "noopener"; if (download) a.download = r.name || `${m.title}.pdf`; else a.target = "_blank";
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { setErr(errText(e, (m.reader && e.message) || "Nie udało się otworzyć pliku.")); } finally { setBusy(""); }
  };
  const readerPath = accessId ? courseWorkbookReaderPath(accessId) : "";
  if (workbook?.reader && readerPath) return (
    <Link to={readerPath} className="mt-6 btn-ghost !px-4 !py-2.5">Otwórz zeszyt PDF w czytniku</Link>
  );
  if (workbook) return (
    <div className="mt-6 space-y-2">
      <button type="button" disabled={!!busy} onClick={() => open(workbook, true)} className="btn-ghost !px-4 !py-2.5">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Pobierz zeszyt PDF
      </button>
      {err && <p className="text-sm text-[#E8C547]" role="alert">{err}</p>}
    </div>
  );
  if (!items.length) return <p className="text-foreground/60">Materiały do tego kursu są w przygotowaniu.</p>;
  return (
    <div className="space-y-3 max-w-2xl">
      {note && <p className="text-[12px] text-foreground/55">{note}</p>}
      {items.map((m) => (
        <div key={m.key} className="border hairline p-4 flex flex-wrap items-center gap-4">
          <FileText className="h-6 w-6 gold-text shrink-0" strokeWidth={1.25} aria-hidden="true" />
          <div className="flex-1 min-w-[200px]">
            <p className="text-[15px] text-[#F5EFE1]">{m.title}</p>
            <p className="text-[12px] text-foreground/55">{[m.file_name, m.version ? `wersja ${m.version}` : "", fmtSize(m.size)].filter(Boolean).join(" · ")}</p>
            {m.description && <p className="text-[13px] text-foreground/65 mt-1">{m.description}</p>}
          </div>
          <div className="flex gap-2">
            {m.reader && readerPath
              ? <Link to={readerPath} className="btn-ghost !px-3 !py-2.5">Otwórz w czytniku</Link>
              : <button type="button" onClick={() => open(m, false)} disabled={!!busy} className="btn-ghost !px-3 !py-2.5">{busy === m.key + false ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />} Otwórz</button>}
            <button type="button" onClick={() => open(m, true)} disabled={!!busy} className="btn-relic !px-3 !py-2.5">{busy === m.key + true ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {m.reader ? "Pobierz PDF" : "Pobierz"}</button>
          </div>
        </div>
      ))}
      <p className="text-[13px] text-foreground/55">Pusty zeszyt PDF możesz wydrukować i wypełniać ręcznie, niezależnie od platformy.</p>
      {err && <p className="text-sm text-[#E8C547]" role="alert">{err}</p>}
    </div>
  );
}

export default function KursView({ data: initial, accessId, previewProductId, uid, consented, onAccept }) {
  const [data, setData] = useState(initial);
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get("widok")) ? params.get("widok") : "lekcje";
  const lessons = data.lessons;
  const [current, setCurrent] = useState(() => {
    const q = params.get("lekcja");
    if (q && lessons.some((l) => l.id === q)) return q;
    if (data.last_lesson_id && lessons.some((l) => l.id === data.last_lesson_id && !l.completed)) return data.last_lesson_id;
    return (lessons.find((l) => !l.completed) || lessons[0])?.id || null;
  });
  const lesson = lessons.find((l) => l.id === current);
  const [videoKey, setVideoKey] = useState(() => (lesson?.videos.some((v) => v.key === lesson.video_key) ? lesson.video_key : lesson?.videos[0]?.key || ""));
  const [wb, setWb] = useState(null);
  const [inlineCard, setInlineCard] = useState("");
  const [inlineTarget, setInlineTarget] = useState(null);
  const [workbookRequest, setWorkbookRequest] = useState(0);
  const [wbErr, setWbErr] = useState("");
  const cardKey = params.get("karta") || "";

  const call = (action, extra = {}) => kit(action, { ...(previewProductId ? { preview_product_id: previewProductId } : { access_id: accessId }), ...extra });
  const go = (patch) => {
    const p = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p, { replace: true });
  };

  // Jeden szablon i jeden stan odpowiedzi dla kart pod lekcją i pełnego zeszytu.
  const needsWorkbook = tab === "zeszyt" || !!inlineCard;
  useEffect(() => {
    if (!needsWorkbook || wb || !data.spec.workbook) return;
    let active = true;
    setWbErr("");
    call("workbook").then((value) => { if (active) setWb(value); })
      .catch((e) => { if (active) setWbErr(errText(e, "Nie udało się wczytać zeszytu.")); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsWorkbook, workbookRequest]);

  const pick = (id) => {
    setCurrent(id);
    setInlineCard("");
    const l = lessons.find((x) => x.id === id);
    setVideoKey(l?.videos.some((v) => v.key === l.video_key) ? l.video_key : l?.videos[0]?.key || "");
    go({ widok: "", lekcja: id, karta: "" });
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const openCard = (key) => { go({ widok: "zeszyt", karta: key }); window.scrollTo({ top: 0 }); };
  const openLessonByKey = (key) => { const l = lessons.find((x) => x.key === key); if (l) pick(l.id); };
  const markDone = (id) => setData((d) => ({ ...d, lessons: d.lessons.map((l) => (l.id === id ? { ...l, completed: true } : l)) }));

  const done = lessons.filter((l) => l.completed).length;
  const pct = lessons.length ? Math.round((done / lessons.length) * 100) : 0;
  const idx = lessons.findIndex((l) => l.id === current);
  const next = idx >= 0 ? lessons[idx + 1] : null;
  const cardsMeta = new Map((data.spec.workbook?.cards || []).map((c) => [c.key, c]));
  const lessonCards = (lesson?.cards || []).map((k) => cardsMeta.get(k)).filter(Boolean);
  const vIdx = lesson ? lesson.videos.findIndex((v) => v.key === videoKey) : -1;
  const materials = data.spec.materials || [];
  const hasWorkbookLink = data.spec.workbook_pdf?.lesson_id === lesson?.id || lesson?.buttons?.some((button) => button.reader);
  const printable = idx === 0 && consented && !hasWorkbookLink
    ? materials.find((m) => m.key === data.spec.workbook_pdf?.key) : null;
  const workbookWait = wbErr ? <div role="alert" className="space-y-2 p-3 text-[#E8C547]">
    <p>{wbErr}</p><button type="button" onClick={() => setWorkbookRequest((n) => n + 1)} className="underline">Spróbuj ponownie</button>
  </div> : <p className="p-3 text-sm text-foreground/65" role="status">Wczytuję ćwiczenia…</p>;

  return (
    <div className="pt-28 pb-24 px-5 md:px-10 mx-auto max-w-[1300px]">
      {data.preview && <p className="mb-6 border border-[#C9A24A]/60 px-4 py-3 text-[13px] text-foreground/80" role="status">Podgląd administratora: widzisz kurs jak uczestnik (także szkic). Postęp nie jest zapisywany.</p>}
      <Link to={data.preview ? "/admin/skarbiec" : "/konto"} className="inline-flex items-center gap-2 technical text-[10px] text-foreground/55 hover:gold-text min-h-11"><ArrowLeft className="h-4 w-4" /> {data.preview ? "PANEL" : "MOJE PRODUKTY"}</Link>
      <h1 className="shop-heading text-3xl md:text-4xl text-[#F5EFE1] mt-4">{data.spec.course?.title || data.name}</h1>
      {data.spec.course?.subtitle && <p className="mt-2 text-foreground/65 text-[16px]">{data.spec.course.subtitle}</p>}
      <div className="mt-4 max-w-md">
        <div className="flex justify-between technical text-[10px] text-foreground/55"><span>UKOŃCZONE {done} / {lessons.length}</span><span>{pct}%</span></div>
        <div className="mt-2 h-1 bg-[#26262A]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Postęp kursu">
          <div className="h-full bg-[#C9A24A]" style={{ width: `${pct}%` }} />
        </div>
        {data.valid_until && <p className="text-xs text-foreground/55 mt-2">Dostęp do {new Date(`${data.valid_until}T12:00:00Z`).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" })}</p>}
      </div>

      <div className="mt-8 flex border-b hairline overflow-x-auto" role="tablist" aria-label="Kurs">
        {TABS.filter(([k]) => k !== "zeszyt" || data.spec.workbook).map(([k, label]) => (
          <button key={k} type="button" role="tab" id={`tab-${k}`} aria-selected={tab === k} aria-controls={`panel-${k}`} onClick={() => go({ widok: k === "lekcje" ? "" : k })}
            className={`px-4 sm:px-6 min-h-12 text-[14px] whitespace-nowrap border-b-2 -mb-px ${tab === k ? "border-[#C9A24A] text-[#F5EFE1]" : "border-transparent text-foreground/60 hover:gold-text"}`}>
            {label}{k === "materialy" && materials.length ? ` (${materials.length})` : ""}
          </button>
        ))}
      </div>

      <div id="panel-lekcje" role="tabpanel" aria-labelledby="tab-lekcje" hidden={tab !== "lekcje"} className="mt-8">
        {lessons.length === 0 ? <p className="text-foreground/55">Lekcje są w przygotowaniu.</p> : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-8 lg:gap-10">
            <div className="min-w-0">
              {lesson && lesson.videos.length > 1 && (
                <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Nagrania tej lekcji">
                  {lesson.videos.map((v, i) => (
                    <button key={v.key} type="button" onClick={() => setVideoKey(v.key)} aria-pressed={v.key === videoKey}
                      className={`px-3 py-2 min-h-11 text-[13px] border ${v.key === videoKey ? "border-[#C9A24A] gold-text" : "hairline text-foreground/70"}`}>
                      {v.title || `Nagranie ${i + 1}`}{v.duration_s ? ` · ${fmtDuration(v.duration_s)}` : ""}
                    </button>
                  ))}
                </div>
              )}
              {lesson && (!consented ? <LicenseConsent onAccept={onAccept} /> : lesson.kind === "audio" && !previewProductId ? (
                <AudioLessonPlayer key={lesson.id} accessId={accessId} courseName={data.name}
                  lesson={lesson} paused={tab !== "lekcje"} onDone={markDone} />
              ) : (
                <LessonPlayer key={`${lesson.id}:${videoKey}`} api="courseKit" accessId={accessId} previewProductId={previewProductId}
                  lesson={{ ...lesson, has_video: !!lesson.videos.find((v) => v.key === videoKey)?.has }} videoKey={videoKey}
                  resumeFrom={lesson.video_key === videoKey || (!lesson.video_key && vIdx === 0) ? lesson.position_s : 0}
                  autoComplete={vIdx === lesson.videos.length - 1} paused={tab !== "lekcje"} onDone={markDone}
                  onNext={vIdx >= 0 && vIdx < lesson.videos.length - 1 ? () => setVideoKey(lesson.videos[vIdx + 1].key) : next ? () => pick(next.id) : null}
                  nextTitle={vIdx >= 0 && vIdx < lesson.videos.length - 1 ? (lesson.videos[vIdx + 1].title || `nagranie ${vIdx + 2}`) : next?.title} />
              ))}
              {printable && <Materials items={materials} call={call} accessId={accessId} workbook={printable} />}
              {lessonCards.length > 0 && (
                <div className="mt-8 border hairline p-4">
                  <p className="technical text-[10px] gold-text mb-3">ĆWICZENIA DO TEJ LEKCJI · DOBROWOLNE</p>
                  <ul className="space-y-2">
                    {lessonCards.map((c) => (
                      <li key={c.key}>
                        <button type="button" aria-expanded={inlineCard === c.key} onClick={() => setInlineCard((key) => key === c.key ? "" : c.key)} className="w-full text-left flex items-center gap-3 min-h-11 px-3 py-2 border hairline hover:border-[#C9A24A]">
                          <NotebookPen className="h-4 w-4 gold-text shrink-0" strokeWidth={1.5} aria-hidden="true" />
                          <span className="flex-1 text-[15px] text-foreground/85">{c.label && c.kind === "card" ? `Karta ${c.label} — ` : ""}{c.title}</span>
                          <span className="text-[12px] gold-text">{inlineCard === c.key ? "Zwiń" : "Otwórz"}</span>
                        </button>
                        {inlineCard === c.key && <div ref={setInlineTarget} className="border border-t-0 hairline">{!wb && workbookWait}</div>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {lesson?.slides && <p className="mt-4 text-[12px] text-foreground/45">Slajdy {lesson.slides}</p>}
            </div>
            <ModuleNav modules={data.spec.modules} lessons={lessons} current={current} onPick={pick} />
          </div>
        )}
      </div>

      {data.spec.workbook && (
        <div id="panel-zeszyt" role="tabpanel" aria-labelledby="tab-zeszyt" hidden={tab !== "zeszyt"} className="mt-8">
          {wb ? (
            <Workbook key={JSON.stringify([uid, data.product_id || previewProductId || accessId, wb.workbook.key, wb.workbook.version])} data={wb} uid={uid} pid={data.product_id || previewProductId || accessId} cardKey={cardKey}
              showFull={tab === "zeszyt"} inlineTarget={tab === "lekcje" ? inlineTarget : null} inlineKey={inlineCard} onOpenWorkbook={openCard}
              onCardChange={(k) => { go({ widok: "zeszyt", karta: k }); window.scrollTo({ top: 0 }); }} onOpenLesson={openLessonByKey} />
          ) : tab === "zeszyt" && workbookWait}
        </div>
      )}

      <div id="panel-materialy" role="tabpanel" aria-labelledby="tab-materialy" hidden={tab !== "materialy"} className="mt-8">
        {tab === "materialy" && <Materials items={materials} call={call} accessId={accessId} />}
      </div>
    </div>
  );
}