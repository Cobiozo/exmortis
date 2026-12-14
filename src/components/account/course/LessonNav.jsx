import React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

// Nawigacja pod lekcją: poprzednia (drugorzędna) i następna (główna akcja).
// Na ostatniej lekcji zamiast „następnej” jest jasny stan końcowy.
export default function LessonNav({ onPrev, prevTitle, onNext, nextTitle }) {
  return (
    <div className="mt-6 flex flex-col gap-3 border-t hairline pt-5 sm:flex-row sm:items-center sm:justify-between">
      {onPrev ? (
        <button type="button" onClick={onPrev} className="btn-ghost w-full justify-start sm:w-auto">
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Poprzednia lekcja{prevTitle ? `: ${prevTitle}` : ""}</span>
        </button>
      ) : <span className="hidden sm:block" />}
      {onNext ? (
        <button type="button" onClick={onNext} className="btn-relic w-full justify-center sm:w-auto">
          <span className="truncate">Następna lekcja{nextTitle ? `: ${nextTitle}` : ""}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      ) : (
        <p className="text-[14px] text-foreground/60 sm:text-right">To już ostatnia lekcja na tej liście.</p>
      )}
    </div>
  );
}