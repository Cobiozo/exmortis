import React, { useEffect, useState } from "react";
import { CheckCircle2, Circle, PlayCircle, Clock, Headphones, ChevronDown } from "lucide-react";

// Spis treści kursu: moduły numerowane z liczbą lekcji, lekcje w kolejności ustalonej w panelu.
// Aktywny moduł jest rozwinięty; aktualna lekcja zaznaczona, ukończone oznaczone.
export default function LessonList({ lessons, current, onPick, flat = false }) {
  const groups = [];
  lessons.forEach((l) => {
    const key = l.module || "";
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(l);
    else groups.push({ key, items: [l] });
  });
  const curKey = lessons.find((l) => l.id === current)?.module || "";
  const [open, setOpen] = useState(() => new Set([curKey]));
  useEffect(() => { setOpen((s) => (s.has(curKey) ? s : new Set([...s, curKey]))); }, [curKey]);

  return (
    <aside aria-label="Spis lekcji kursu" className={`divide-y divide-[#3D3D3F]/60 ${flat ? "" : "border hairline self-start"}`}>
      {groups.map((g, gi) => {
        const isOpen = open.has(g.key);
        const doneCount = g.items.filter((l) => l.completed).length;
        return (
          <div key={`${g.key}-${gi}`}>
            <button type="button" aria-expanded={isOpen}
              onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n; })}
              className="w-full min-h-12 px-4 py-3 flex items-center gap-3 text-left hover:bg-[#0F0F10]">
              <span className="flex-1 min-w-0">
                <span className="technical text-[10px] gold-text block truncate">{g.key ? `MODUŁ ${gi + 1} · ${g.key}` : "LEKCJE"}</span>
                <span className="text-[12px] text-foreground/55">{doneCount}/{g.items.length} ukończone</span>
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-foreground/55 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            {isOpen && (
              <ol>
                {g.items.map((l, i) => {
                  const active = l.id === current;
                  const Icon = active ? (l.kind === "audio" ? Headphones : PlayCircle) : l.completed ? CheckCircle2 : Circle;
                  const dur = l.has_video && l.duration_min ? `${l.duration_min} min` : "";
                  return (
                    <li key={l.id}>
                      <button type="button" onClick={() => onPick(l.id)} aria-current={active ? "true" : undefined}
                        className={`w-full min-h-11 px-4 py-3 flex items-start gap-3 text-left border-l-2 ${active ? "border-[#C9A24A] bg-[#0F0F10]" : "border-transparent hover:bg-[#0F0F10]"}`}>
                        {l.has_video
                          ? <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${l.completed || active ? "gold-text" : "text-foreground/55"}`} strokeWidth={1.25} aria-hidden="true" />
                          : <Clock className="mt-0.5 h-4 w-4 shrink-0 text-foreground/40" strokeWidth={1.25} aria-hidden="true" />}
                        <span className="min-w-0 flex-1">
                          <span className={`block text-[14px] ${active ? "text-[#F5EFE1]" : l.has_video ? "text-foreground/80" : "text-foreground/55"}`}>
                            <span className="mr-2 font-mono text-[12px] text-foreground/45">{i + 1}.</span>{l.title}
                          </span>
                          {!l.has_video && <span className="technical text-[9px] text-foreground/45">WKRÓTCE</span>}
                          {active && <span className="sr-only"> (aktualna lekcja)</span>}
                          {l.completed && <span className="sr-only"> (ukończona)</span>}
                        </span>
                        {dur && <span className="shrink-0 text-[12px] text-foreground/55">{dur}</span>}
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        );
      })}
    </aside>
  );
}