import React, { useState } from "react";
import { FileText, Headphones, Film, Layers, Download, BookOpen, Loader2, Play } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { kit } from "@/lib/kurs";
import { courseWorkbookReaderPath } from "@/lib/courseWorkbookFile";
import { Image } from "@/components/ui/image";
import AccessLine from "./AccessLine";
import { TYPE_LABEL } from "./accountUtils";

const ICONS = { pdf: FileText, audio: Headphones, wideo: Film, kurs: Layers, zestaw: Layers };
const ico = "h-4 w-4";
const M01_SLUG = "sztuka-s-uchania-dlaczego-ludzie-przestaj-nam-m-wi-wa-ne-rzeczy";

// Kafelek w „Moich produktach”.
export default function ProductTile({ p }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [audio, setAudio] = useState(null);
  const Icon = ICONS[p.type] || FileText;
  const done = p.lessons_done || 0;
  const total = p.lessons_total || 0;
  const complete = total > 0 && done >= total;
  const courseAction = complete ? "Wróć do kursu" : p.course_started || done > 0 ? "Kontynuuj kurs" : "Rozpocznij kurs";
  const { data: hasWorkbookPdf } = useQuery({
    queryKey: ["course-workbook-pdf", p.access_id],
    enabled: Boolean(p.active && p.type === "kurs" && p.slug === M01_SLUG && p.access_id),
    queryFn: async () => {
      const course = await kit("outline", { access_id: p.access_id });
      return course?.spec?.materials?.some((material) => material.reader === true) ?? false;
    },
    staleTime: 60_000,
    retry: false,
  });


  const getUrl = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await base44.functions.invoke("myAccount", { action: "file", access_id: p.access_id });
      return r.data;
    } catch {
      setErr("Plik nie chce się wczytać. Spróbuj jeszcze raz za chwilę.");
      return null;
    } finally {
      setBusy(false);
    }
  };
  // Pobierz — plik zapisuje się na urządzeniu; Czytaj — czytnik na koncie (/konto/czytaj).
  const download = async () => {
    const d = await getUrl();
    if (!d) return;
    const a = document.createElement("a");
    a.href = d.download_url || d.url; a.download = d.name || "plik"; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
  };

  return (
    <div className={`rounded-2xl border hairline bg-[#111113] overflow-hidden grid min-[350px]:grid-cols-[minmax(75px,26%)_minmax(0,1fr)] items-start p-3 gap-3 sm:p-4 sm:gap-4 hover:border-[#C9A24A]/45 transition-colors ${p.active ? "" : "opacity-50"}`}>
      <div className="aspect-video w-full max-w-[180px] overflow-hidden rounded-lg bg-exm-bg relative">
        {p.cover ? <Image src={p.cover} alt="" fittingType="fit" className="h-full w-full" /> : (
          <div className="absolute inset-0 flex items-center justify-center"><Icon className="h-10 w-10 gold-text" strokeWidth={1} /></div>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <p className="flex items-center gap-2 technical text-[9px] gold-text"><Icon className="h-3.5 w-3.5" strokeWidth={1.25} /> {TYPE_LABEL[p.type]}</p>
        <h3 className="shop-heading text-xl text-[#F5EFE1] leading-tight [overflow-wrap:anywhere]">{p.name}</h3>
        <AccessLine p={p} />
        {p.active && total > 0 && (
          <div className="space-y-1">
            <p className="text-xs text-exm-muted">{complete ? `Ukończony · ${total} z ${total} lekcji` : `${done} z ${total} lekcji`}</p>
            <div className="h-1 overflow-hidden rounded-full bg-exm-line" aria-hidden="true">
              <div className="h-full bg-exm-gold" style={{ width: `${Math.min(100, Math.round((done / total) * 100))}%` }} />
            </div>
          </div>
        )}
        <div className="pt-1 space-y-2">
          {!p.active ? null : !p.has_file && (p.type === "pdf" || p.type === "audio") ? (
            <p className="text-xs text-foreground/55">Materiał jest w przygotowaniu. Poinformuję Cię e-mailem, gdy będzie dostępny.</p>
          ) : p.type === "zestaw" ? (
            // Zestaw: e-book (czytnik na koncie + pobranie) i nagrania (tylko w odtwarzaczu konta).
            <div className="flex flex-wrap gap-2">
              {p.has_file && <Link to={`/konto/czytaj/${p.access_id}`} className="btn-relic !min-h-11 !px-3 !py-2"><BookOpen className={ico} strokeWidth={1.25} /> Czytaj</Link>}
              {(p.audio_count > 0 || !(p.video_count > 0)) && <Link to={`/konto/kurs/${p.access_id}${p.video_count > 0 ? "?tryb=audio" : ""}`} className={`${p.has_file ? "btn-ghost" : "btn-relic"} !min-h-11 !px-3 !py-2`}><Headphones className={ico} strokeWidth={1.25} /> Słuchaj</Link>}
              {p.video_count > 0 && <Link to={`/konto/kurs/${p.access_id}${p.audio_count > 0 ? "?tryb=wideo" : ""}`} className="btn-ghost !min-h-11 !px-3 !py-2"><Film className={ico} strokeWidth={1.25} /> Oglądaj</Link>}
              {p.has_file && <button onClick={download} disabled={busy} className="btn-ghost !min-h-11 !px-3 !py-2">{busy ? <Loader2 className={`${ico} animate-spin`} /> : <Download className={ico} strokeWidth={1.25} />} Pobierz PDF</button>}
            </div>
          ) : p.type === "pdf" ? (
            <div className="flex flex-wrap gap-2">
              <Link to={`/konto/czytaj/${p.access_id}`} className="btn-relic !min-h-11 !px-3 !py-2"><BookOpen className={ico} strokeWidth={1.25} /> Czytaj</Link>
              <button onClick={download} disabled={busy} className="btn-ghost !min-h-11 !px-3 !py-2">{busy ? <Loader2 className={`${ico} animate-spin`} /> : <Download className={ico} strokeWidth={1.25} />} Pobierz PDF</button>
            </div>
          ) : p.type === "audio" ? (
            audio ? <audio src={audio} controls autoPlay controlsList="nodownload" className="w-full" /> : (
              <button onClick={async () => setAudio((await getUrl())?.url)} disabled={busy} className="btn-relic !min-h-11 !px-3 !py-2">{busy ? <Loader2 className={`${ico} animate-spin`} /> : <Play className={ico} strokeWidth={1.25} />} Posłuchaj</button>
            )
          ) : (
            <div className="flex flex-wrap gap-2">
              <Link to={`/konto/kurs/${p.access_id}`} className="btn-relic !min-h-11 !px-3 !py-2"><Play className={ico} strokeWidth={1.25} /> {p.type === "kurs" ? courseAction : "Oglądaj"}</Link>
              {p.has_workbook && p.course_started && <Link to={`/konto/kurs/${p.access_id}?widok=zeszyt`} className="btn-ghost !min-h-11 !px-3 !py-2"><BookOpen className={ico} strokeWidth={1.25} /> Mój zeszyt</Link>}
              {hasWorkbookPdf && <Link to={courseWorkbookReaderPath(p.access_id)} className="btn-ghost !min-h-11 !px-3 !py-2"><FileText className={ico} strokeWidth={1.25} /> Zeszyt PDF</Link>}
            </div>
          )}
          {err && <p className="text-xs text-[#E8C547]">{err}</p>}
        </div>
      </div>
    </div>
  );
}