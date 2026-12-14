import React, { useState } from "react";
import { Droppable, Draggable } from "@hello-pangea/dnd";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Pencil, Plus } from "lucide-react";
import LessonItem from "./LessonItem";
import LessonRow from "./LessonRow";
import { NONE } from "./courseOrder";

// Jeden moduł kursu: rozwijana sekcja z ponumerowaną listą lekcji, przeciąganiem w obrębie modułu,
// przyciskami góra/dół i „Dodaj lekcję”. Kliknięcie lekcji otwiera jej edycję.
export default function ModuleSection({
  module, lessons, closed, onToggle, onEdit, editingId, onMove, onAdd, busy,
  modules, domains, onAddDomain, onChange, preserveProgress, onRename, onModuleUp, onModuleDown, moduleBusy, orderBusy,
}) {
  const droppableId = module?.id || NONE;
  const title = module ? module.title : "Bez modułu";
  const [newName, setNewName] = useState(null);

  return (
    <section className="border hairline">
      <div className="flex items-center gap-2 px-3 py-2 bg-[#0D0D0E]">
        <button type="button" onClick={onToggle} className="flex-1 min-w-0 flex items-center gap-2 text-left py-1" aria-expanded={!closed}>
          {closed ? <ChevronRight className="h-4 w-4 text-foreground/45 shrink-0" /> : <ChevronDown className="h-4 w-4 text-foreground/45 shrink-0" />}
          <span className={`text-sm truncate ${module ? "text-[#F5EFE1]" : "text-foreground/60"}`}>{title}</span>
          <span className="technical text-[9px] text-foreground/45 shrink-0">{lessons.length}</span>
        </button>
        {onRename && (
          <div className="flex items-center gap-1">
            <button type="button" disabled={!onModuleUp || moduleBusy} onClick={onModuleUp} aria-label={`Przesuń moduł ${title} wyżej`} className="p-2 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
            <button type="button" disabled={!onModuleDown || moduleBusy} onClick={onModuleDown} aria-label={`Przesuń moduł ${title} niżej`} className="p-2 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
            <button type="button" disabled={moduleBusy} onClick={() => setNewName(title)} aria-label={`Zmień nazwę modułu ${title}`} className="p-2 disabled:opacity-30"><Pencil className="h-4 w-4" /></button>
          </div>
        )}
        <button type="button" onClick={onAdd} disabled={!!busy} className="btn-ghost !px-3 !py-1.5 text-[10px]">
          <Plus className="h-3.5 w-3.5" /> {busy ? "DODAJĘ…" : "DODAJ LEKCJĘ"}
        </button>
      </div>

      {newName !== null && onRename && (
        <div className="flex flex-wrap gap-2 p-3 border-t hairline">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Nazwa modułu"
            className="flex-1 min-w-[160px] border hairline bg-[#0A0A0B] px-3 py-2 text-sm" />
          <button type="button" disabled={!newName.trim() || moduleBusy}
            onClick={async () => { if (await onRename(newName)) setNewName(null); }} className="btn-relic !px-3 !py-2 text-[12px]">Zapisz nazwę</button>
          <button type="button" onClick={() => setNewName(null)} className="btn-ghost !px-3 !py-2 text-[12px]">Anuluj</button>
        </div>
      )}
      {!closed && (
        <Droppable droppableId={droppableId} isDropDisabled={!!orderBusy}>
          {(drop) => (
            <div ref={drop.innerRef} {...drop.droppableProps} className="min-h-12">
              {lessons.length === 0 && <p className="px-3 py-3 text-xs text-foreground/45 border-t hairline">Brak lekcji w tym module.</p>}
              {lessons.map((l, i) => (
                <Draggable key={l.id} draggableId={l.id} index={i} isDragDisabled={!!orderBusy || editingId === l.id}>
                  {(p, snap) => (
                    <div ref={p.innerRef} {...p.draggableProps} className={snap.isDragging ? "bg-[#0F0F10]" : ""}>
                      {editingId === l.id ? (
                        <div className="p-3 border-t hairline">
                          <LessonRow lesson={l} modules={modules} domains={domains} onAddDomain={onAddDomain} onChange={onChange} preserveProgress={preserveProgress} />
                        </div>
                      ) : (
                        <LessonItem
                          n={i + 1}
                          lesson={l}
                          onEdit={onEdit}
                          handleProps={p.dragHandleProps}
                          canUp={!orderBusy && i > 0}
                          canDown={!orderBusy && i < lessons.length - 1}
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