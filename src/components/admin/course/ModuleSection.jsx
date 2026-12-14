import React from "react";
import { Droppable, Draggable } from "@hello-pangea/dnd";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import LessonItem from "./LessonItem";
import LessonRow from "./LessonRow";
import { NONE } from "./courseOrder";

// Jeden moduł kursu: rozwijana sekcja z ponumerowaną listą lekcji, przeciąganiem w obrębie modułu,
// przyciskami góra/dół i „Dodaj lekcję”. Kliknięcie lekcji otwiera jej edycję.
export default function ModuleSection({
  module, lessons, closed, onToggle, onEdit, editingId, onMove, onAdd, busy,
  modules, domains, onAddDomain, onChange,
}) {
  const droppableId = module?.id || NONE;
  const title = module ? module.title : "Bez modułu";

  return (
    <section className="border hairline">
      <div className="flex items-center gap-2 px-3 py-2 bg-[#0D0D0E]">
        <button type="button" onClick={onToggle} className="flex-1 min-w-0 flex items-center gap-2 text-left py-1" aria-expanded={!closed}>
          {closed ? <ChevronRight className="h-4 w-4 text-foreground/45 shrink-0" /> : <ChevronDown className="h-4 w-4 text-foreground/45 shrink-0" />}
          <span className={`text-sm truncate ${module ? "text-[#F5EFE1]" : "text-foreground/60"}`}>{title}</span>
          <span className="technical text-[9px] text-foreground/45 shrink-0">{lessons.length}</span>
        </button>
        <button type="button" onClick={onAdd} disabled={!!busy} className="btn-ghost !px-3 !py-1.5 text-[10px]">
          <Plus className="h-3.5 w-3.5" /> {busy ? "DODAJĘ…" : "DODAJ LEKCJĘ"}
        </button>
      </div>

      {!closed && (
        <Droppable droppableId={droppableId}>
          {(drop) => (
            <div ref={drop.innerRef} {...drop.droppableProps}>
              {lessons.length === 0 && <p className="px-3 py-3 text-xs text-foreground/45 border-t hairline">Brak lekcji w tym module.</p>}
              {lessons.map((l, i) => (
                <Draggable key={l.id} draggableId={l.id} index={i}>
                  {(p, snap) => (
                    <div ref={p.innerRef} {...p.draggableProps} className={snap.isDragging ? "bg-[#0F0F10]" : ""}>
                      {editingId === l.id ? (
                        <div className="p-3 border-t hairline">
                          <LessonRow lesson={l} modules={modules} domains={domains} onAddDomain={onAddDomain} onChange={onChange} />
                        </div>
                      ) : (
                        <LessonItem
                          n={i + 1}
                          lesson={l}
                          onEdit={onEdit}
                          handleProps={p.dragHandleProps}
                          canUp={i > 0}
                          canDown={i < lessons.length - 1}
                          onUp={() => onMove(l.id, -1)}
                          onDown={() => onMove(l.id, 1)}
                        />
                      )}
                    </div>
                  )}
                </Draggable>
              ))}
              {drop.placeholder}
            </div>
          )}
        </Droppable>
      )}
    </section>
  );
}