import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { X, MousePointer2, Pencil, Highlighter, Type, Square, Minus, Undo2, Redo2, Eraser, FolderOpen, MoveUpRight, Trash2, Crosshair } from "lucide-react";
import type { AnnotationTool } from "@/hooks/useSlideAnnotations";

const TOOLS: { id: AnnotationTool; icon: typeof Pencil; label: string }[] = [
  { id: "pointer", icon: MousePointer2, label: "Wskaźnik" },
  { id: "marker", icon: Highlighter, label: "Marker" },
  { id: "pen", icon: Pencil, label: "Ołówek" },
  { id: "text", icon: Type, label: "Tekst" },
  { id: "rect", icon: Square, label: "Prostokąt" },
  { id: "line", icon: Minus, label: "Linia" },
];

/** Studio look: the set of tools from the Studio package, with the laser pointer. */
const STUDIO_TOOLS: { id: AnnotationTool; icon: typeof Pencil; label: string }[] = [
  { id: "pen", icon: Pencil, label: "Pióro" },
  { id: "marker", icon: Highlighter, label: "Zakreślacz" },
  { id: "text", icon: Type, label: "Tekst" },
  { id: "rect", icon: Square, label: "Prostokąt" },
  { id: "arrow", icon: MoveUpRight, label: "Strzałka" },
  { id: "eraser", icon: Eraser, label: "Gumka" },
];

const COLORS = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ffffff"];

interface AnnotationToolbarProps {
  tool: AnnotationTool;
  onToolChange: (tool: AnnotationTool) => void;
  color: string;
  onColorChange: (color: string) => void;
  width: number;
  onWidthChange: (width: number) => void;
  onUndo: () => void;
  onClear: () => void;
  /** Studio look only: "Ponów" and the extended set of tools. */
  onRedo?: () => void;
  canRedo?: boolean;
  studio?: boolean;
  onOpenFiles?: () => void;
  className?: string;
}

/** Presenter-only drawing toolbar shown under the presentation area. */
export const AnnotationToolbar = ({
  tool,
  onToolChange,
  color,
  onColorChange,
  width,
  onWidthChange,
  onUndo,
  onClear,
  onRedo,
  canRedo,
  studio,
  onOpenFiles,
  className,
}: AnnotationToolbarProps) => {
  const ClearIcon = studio ? Trash2 : Eraser;
  const drawing = tool !== "pointer" && tool !== "laser";

  // Studio look, tools put away: two buttons under the slide, as in the Studio package
  if (studio && !drawing) {
    return (
      <div className={cn("eq-drawbar eq-drawbar-closed flex items-center gap-1 rounded-xl px-1.5 py-1.5", className)}>
        <button type="button" onClick={() => onToolChange("pen")} aria-label="Rysuj i pisz" title="Rysuj i pisz">
          <Pencil className="w-4 h-4" /><span>Rysuj</span>
        </button>
        <button
          type="button"
          onClick={() => onToolChange(tool === "laser" ? "pointer" : "laser")}
          aria-pressed={tool === "laser"}
          aria-label="Wskaźnik laserowy"
          title="Wskaźnik laserowy"
          className={cn(tool === "laser" && "on")}
        >
          <Crosshair className="w-4 h-4" /><span>Wskaźnik</span>
        </button>
      </div>
    );
  }
  return (
    <TooltipProvider>
      <div
        className={cn(
          "flex items-center gap-1 flex-wrap rounded-xl bg-slate-900/85 backdrop-blur-sm border border-slate-700/60 px-2 py-1.5 shadow-lg",
          studio && "eq-drawbar md:flex-nowrap",
          className
        )}
      >
        {(studio ? STUDIO_TOOLS : TOOLS).map(({ id, icon: Icon, label }) => (
          <Tooltip key={id}>
            <TooltipTrigger asChild>
              <button
                onClick={() => onToolChange(id)}
                aria-pressed={tool === id}
                className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center transition-colors",
                  tool === id ? "bg-emerald-600 text-white" : "text-slate-300 hover:bg-slate-700/70"
                )}
                aria-label={label}
              >
                <Icon className="w-4 h-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">{label}</TooltipContent>
          </Tooltip>
        ))}

        <div className="w-px h-6 bg-slate-700 mx-1" />

        {COLORS.map((c) => (
          <button
            key={c}
            onClick={() => onColorChange(c)}
            className={cn(
              "w-5 h-5 rounded-full border-2 transition-transform",
              color === c ? "border-white scale-110" : "border-transparent"
            )}
            style={{ backgroundColor: c }}
            aria-label={`Kolor ${c}`}
          />
        ))}

        <div className="w-px h-6 bg-slate-700 mx-1" />

        <input
          type="range"
          min={1}
          max={10}
          value={width}
          onChange={(e) => onWidthChange(Number(e.target.value))}
          className="w-16 accent-emerald-500"
          aria-label="Grubość"
        />

        <div className="w-px h-6 bg-slate-700 mx-1" />

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={onUndo}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:bg-slate-700/70"
              aria-label="Cofnij"
            >
              <Undo2 className="w-4 h-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">Cofnij</TooltipContent>
        </Tooltip>

        {studio && onRedo && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={onRedo}
                disabled={!canRedo}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:bg-slate-700/70 disabled:opacity-40"
                aria-label="Ponów"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">Ponów</TooltipContent>
          </Tooltip>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={onClear}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-red-400 hover:bg-slate-700/70"
              aria-label={studio ? "Wyczyść rysunek" : "Wyczyść"}
            >
              <ClearIcon className="w-4 h-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">{studio ? "Wyczyść rysunek" : "Wyczyść wszystkie adnotacje"}</TooltipContent>
        </Tooltip>

        {studio && (
          <button
            onClick={() => onToolChange("pointer")}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:bg-slate-700/70"
            aria-label="Zamknij narzędzia"
            title="Zamknij narzędzia"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {onOpenFiles && !studio && (
          <Button
            size="sm"
            variant="secondary"
            onClick={onOpenFiles}
            className="h-8 gap-1.5 ml-1 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700"
          >
            <FolderOpen className="w-4 h-4" />
            Moje pliki
          </Button>
        )}
      </div>
    </TooltipProvider>
  );
};

export default AnnotationToolbar;
