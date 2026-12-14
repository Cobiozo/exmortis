import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Download, Music, ExternalLink, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Przyciski pod lekcją (plik do pobrania, utwór z Głosu, link) — ustawiane w panelu przy lekcji.
export default function LessonLinks({ accessId, lesson }) {
  const [busy, setBusy] = useState(-1);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const list = lesson.buttons || [];
  if (!list.length) return null;
  const cls = "btn-ghost !px-4 !py-2 text-[13px]";

  const download = async (b) => {
    setBusy(b.index); setErr(""); setNote("");
    try {
      const r = await base44.functions.invoke("course", { action: "file", access_id: accessId, lesson_id: lesson.id, index: b.index });
      // Serwer mówi wprost, czy plik dostał znak wodny (PDF) — nie udajemy zabezpieczenia innych formatów.
      if (r.data?.note) setNote(r.data.note);
      window.location.href = r.data.url;
    } catch { setErr("Nie udało się pobrać pliku. Spróbuj ponownie."); }
    setBusy(-1);
  };

  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-2">
        {list.map((b) => {
          if (b.kind === "plik") return (
            <button key={b.index} type="button" onClick={() => download(b)} disabled={busy >= 0} className={cls}>
              {busy === b.index ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {b.label}
            </button>
          );
          const Icon = b.kind === "utwor" ? Music : ExternalLink;
          return b.url.startsWith("/")
            ? <Link key={b.index} to={b.url} className={cls}><Icon className="h-4 w-4" /> {b.label}</Link>
            : <a key={b.index} href={b.url} target="_blank" rel="noopener noreferrer" className={cls}><Icon className="h-4 w-4" /> {b.label}</a>;
        })}
      </div>
      {err && <p className="mt-2 text-xs text-[#E8C547]">{err}</p>}
      {note && <p className="mt-2 text-xs text-foreground/55">{note}</p>}
    </div>
  );
}