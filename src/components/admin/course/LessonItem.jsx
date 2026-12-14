import React from "react";
import { ChevronUp, ChevronDown, GripVertical, Pencil } from "lucide-react";

// Wiersz lekcji w panelu kursu: numer, tytuł, stan, przyciski góra/dół i uchwyt do przeciągania.
export default function LessonItem({ n, lesson, onEdit, onUp, onDown, canUp, canDown, handleProps }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-2 border-t hairline ${lesson.published ? "" : "opacity-60"}`}>
      <span {...(handleProps || {})} className="cursor-grab text-foreground/35 hover:text-[#C9A24A] touch-none" aria-label="Przeciągnij, aby zmienić kolejność">
        <GripVertical className="h-4 w-4" />
      </span>
      <span className="technical text-[10px] text-foreground/50 w-6 text-right shrink-0">{n}</span>
      <button type="button" onClick={() => onEdit(lesson.id)} className="flex-1 min-w-0 text-left flex items-center gap-2 py-1">
        <span className="text-sm text-foreground/85 truncate">{lesson.title || "Nowa lekcja"}</span>
        {lesson.duration_min ? <span className="text-xs text-foreground/45 shrink-0">{lesson.duration_min} min</span> : null}
        {!lesson.published && <span className="technical text-[9px] text-foreground/45 shrink-0">SZKIC</span>}
        <Pencil className="h-3.5 w-3.5 text-foreground/30 shrink-0" />
      </button>
      <button type="button" onClick={onUp} disabled={!canUp} className="p-1.5 border hairline disabled:opacity-30" aria-label="W górę"><ChevronUp className="h-4 w-4" /></button>
      <button type="button" onClick={onDown} disabled={!canDown} className="p-1.5 border hairline disabled:opacity-30" aria-label="W dół"><ChevronDown className="h-4 w-4" /></button>
    </div>
  );
}