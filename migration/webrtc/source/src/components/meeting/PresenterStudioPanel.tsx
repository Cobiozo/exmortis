import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, PanelRightClose, FolderOpen } from "lucide-react";
import type { Slide } from "./ViewerMode";
import { SlidePreview } from "./SlideMedia";

interface PresenterStudioPanelProps {
  slides: Slide[];
  currentIndex: number;
  onSelect: (index: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
  onOpenFiles?: () => void;
  onCollapse?: () => void;
  className?: string;
}

/**
 * Presenter-only side column: one strip of slide thumbnails and a counter.
 * Never rendered for viewers.
 */
export const PresenterStudioPanel = ({
  slides,
  currentIndex,
  onSelect,
  onPrev,
  onNext,
  onOpenFiles,
  onCollapse,
  className,
}: PresenterStudioPanelProps) => {
  return (
    <div
      className={cn(
        "flex-shrink-0 w-40 xl:w-48 flex flex-col bg-slate-900/90 border-l border-slate-700/50",
        className
      )}
    >
      <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-700/50">
        <span className="text-xs font-semibold text-slate-200">Panel prezentera</span>
        {onCollapse && (
          <button
            onClick={onCollapse}
            className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:bg-slate-700/70"
            aria-label="Zwiń panel prezentera"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        )}
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-2 space-y-2">
          {slides.map((s) => (
            <button
              key={s.id ?? s.slide_index}
              onClick={() => onSelect(s.slide_index)}
              className={cn(
                "relative w-full rounded-md overflow-hidden border-2 transition-colors bg-slate-800",
                s.slide_index === currentIndex ? "border-emerald-500" : "border-transparent hover:border-slate-600"
              )}
            >
              <SlidePreview slide={s} alt={`Slajd ${s.slide_index + 1}`} className="w-full h-20 object-contain" />
              <span className="absolute bottom-1 left-1 text-[10px] px-1 rounded bg-black/70 text-white">
                {s.slide_index + 1}
              </span>
            </button>
          ))}
          {slides.length === 0 && (
            <p className="text-[11px] text-slate-400 px-1 py-4 text-center">Brak slajdów</p>
          )}
        </div>
      </ScrollArea>

      <div className="border-t border-slate-700/50 p-2 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <button
            onClick={onPrev}
            disabled={currentIndex <= 0}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-800 text-slate-200 disabled:opacity-40"
            aria-label="Poprzedni slajd"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs text-slate-300">
            {slides.length ? currentIndex + 1 : 0} / {slides.length}
          </span>
          <button
            onClick={onNext}
            disabled={currentIndex >= slides.length - 1}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-800 text-slate-200 disabled:opacity-40"
            aria-label="Następny slajd"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {onOpenFiles && (
          <Button
            size="sm"
            variant="secondary"
            onClick={onOpenFiles}
            className="w-full h-8 gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700"
          >
            <FolderOpen className="w-4 h-4" />
            Moje pliki
          </Button>
        )}
      </div>
    </div>
  );
};

export default PresenterStudioPanel;
