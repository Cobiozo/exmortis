import React, { useState } from "react";
import { ChevronDown, List } from "lucide-react";
import LessonList from "./LessonList";

// Telefon i tablet: spis lekcji zwinięty nad odtwarzaczem — dostęp bez przewijania do końca strony.
export default function MobileToc({ lessons, current, onPick }) {
  const [open, setOpen] = useState(false);
  const cur = lessons.find((l) => l.id === current);
  const done = lessons.filter((l) => l.completed).length;
  return (
    <div className="mb-6 border hairline lg:hidden">
      <button type="button" aria-expanded={open} aria-controls="spis-lekcji" onClick={() => setOpen((o) => !o)}
        className="w-full min-h-14 px-4 py-3 flex items-center gap-3 text-left">
        <List className="h-5 w-5 shrink-0 gold-text" strokeWidth={1.25} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="technical text-[10px] gold-text block">SPIS LEKCJI · {done}/{lessons.length}</span>
          <span className="block truncate text-[15px] text-[#F5EFE1]">{cur?.title || "Wybierz lekcję"}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-foreground/55 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div id="spis-lekcji" className="max-h-[60vh] overflow-y-auto border-t hairline">
          <LessonList flat lessons={lessons} current={current} onPick={(id) => { onPick(id); setOpen(false); }} />
        </div>
      )}
    </div>
  );
}