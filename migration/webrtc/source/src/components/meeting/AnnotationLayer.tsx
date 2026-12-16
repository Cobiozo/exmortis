import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { AnnotationTool, RoomAnnotation } from "@/hooks/useSlideAnnotations";
import { arrowHead, fitBox, laserFromPayload, toShare, type Box, type Point } from "@/lib/roomDrawing";
import type { RoomStageChannel } from "./roomStageChannel";

interface AnnotationLayerProps {
  annotations: RoomAnnotation[];
  tool: AnnotationTool;
  color: string;
  width: number;
  /** When false the layer is display-only (viewers, or pointer tool). */
  canDraw: boolean;
  onCommit: (a: {
    tool: AnnotationTool;
    color: string;
    width: number;
    points: { x: number; y: number }[] | null;
    text_value: string | null;
  }) => void;
  /**
   * Live channel of the room: carries the laser pointer (tool "laser") to everyone.
   * The pointer is drawn straight on the canvas and never stored or kept in React state.
   */
  stage?: RoomStageChannel;
  slideIndex?: number;
  /** Studio look: text is typed in a small panel on the slide instead of a browser prompt. */
  studio?: boolean;
  className?: string;
}

const drawShape = (
  ctx: CanvasRenderingContext2D,
  a: Pick<RoomAnnotation, "tool" | "color" | "width" | "points" | "text_value">,
  w: number,
  h: number
) => {
  const pts = (a.points || []).map((p) => ({ x: p.x * w, y: p.y * h }));
  if (pts.length === 0) return;

  // Thickness follows the size of the slide, so a line looks the same on a phone and a monitor
  const unit = Math.max(0.45, w / 900);
  const base = (Number(a.width) || 3) * unit;

  ctx.save();
  ctx.strokeStyle = a.color;
  ctx.fillStyle = a.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = base;

  if (a.tool === "marker") {
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = base * 4;
  }

  if (a.tool === "eraser") {
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineWidth = base * 6;
  }

  if (a.tool === "text") {
    ctx.globalAlpha = 1;
    const size = Math.max(13, (Number(a.width) || 3) * 7 * unit);
    ctx.font = `600 ${size}px "DM Sans", system-ui, sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillText(a.text_value || "", pts[0].x, pts[0].y);
    ctx.restore();
    return;
  }

  if (a.tool === "rect" && pts.length >= 2) {
    const [p1, p2] = [pts[0], pts[pts.length - 1]];
    ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
    ctx.restore();
    return;
  }

  if ((a.tool === "line" || a.tool === "arrow") && pts.length >= 2) {
    const [p1, p2] = [pts[0], pts[pts.length - 1]];
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    if (a.tool === "arrow") {
      for (const end of arrowHead(p1, p2, Math.max(12, base * 4.5))) {
        ctx.moveTo(p2.x, p2.y);
        ctx.lineTo(end.x, end.y);
      }
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.stroke();
  ctx.restore();
};

const drawLaser = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 20);
  glow.addColorStop(0, "rgba(255, 70, 90, 0.75)");
  glow.addColorStop(1, "rgba(255, 70, 90, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff3d55";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

/**
 * Canvas overlay rendering live annotations on top of the presentation area.
 * Coordinates are shares (0..1) of the visible slide, so every participant
 * sees the drawing on the same spot of the slide regardless of screen size.
 */
export const AnnotationLayer = ({
  annotations,
  tool,
  color,
  width,
  canDraw,
  onCommit,
  stage,
  slideIndex = 0,
  studio,
  className,
}: AnnotationLayerProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ x: number; y: number }[] | null>(null);
  const [textAt, setTextAt] = useState<{ point: Point; left: number; top: number } | null>(null);
  const [textValue, setTextValue] = useState("");
  const drawingRef = useRef(false);
  const laserRef = useRef<Point | null>(null);
  const laserSentAt = useRef(0);
  const redrawRef = useRef<() => void>(() => {});

  /** The slide as drawn on screen (viewport coordinates); the whole layer when no slide is found. */
  const slideBox = useCallback((): Box | null => {
    const container = containerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const media = container.parentElement?.querySelector<HTMLImageElement | HTMLVideoElement>("[data-slide-media]");
    if (!media) return rect;
    const natural = media instanceof HTMLVideoElement
      ? [media.videoWidth, media.videoHeight]
      : [media.naturalWidth, media.naturalHeight];
    const box = fitBox(media.getBoundingClientRect(), natural[0], natural[1]);
    return box.width > 0 && box.height > 0 ? box : rect;
  }, []);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const box = slideBox();
    if (!canvas || !container || !box) return;

    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.save();
    ctx.translate(box.left - rect.left, box.top - rect.top);
    ctx.beginPath();
    ctx.rect(0, 0, box.width, box.height);
    ctx.clip();

    annotations.forEach((a) => drawShape(ctx, a, box.width, box.height));
    if (draft && draft.length > 0) {
      drawShape(ctx, { tool, color, width, points: draft, text_value: null }, box.width, box.height);
    }
    const laser = laserRef.current;
    if (laser) drawLaser(ctx, laser.x * box.width, laser.y * box.height);
    ctx.restore();
  }, [annotations, draft, tool, color, width, slideBox]);
  redrawRef.current = redraw;

  useEffect(() => {
    redraw();
  }, [redraw]);

  const pointing = canDraw && tool === "laser";

  // Own laser: shown at once, sent to the room at most 14 times a second
  const moveLaser = useCallback((point: Point | null) => {
    laserRef.current = point;
    redrawRef.current();
    const now = Date.now();
    if (point && now - laserSentAt.current < 70) return;
    laserSentAt.current = now;
    stage?.send("laser", point ? { x: point.x, y: point.y, slide: slideIndex } : { off: true });
  }, [stage, slideIndex]);

  // Putting the laser away or changing the slide hides it for everyone
  useEffect(() => {
    if (!pointing) return;
    return () => {
      laserRef.current = null;
      redrawRef.current();
      stage?.send("laser", { off: true });
    };
  }, [pointing, slideIndex, stage]);

  // Somebody else's laser; it fades out when no position arrives for 2.5 s
  useEffect(() => {
    if (!stage || pointing) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = stage.on("laser", (payload) => {
      if (timer) clearTimeout(timer);
      laserRef.current = laserFromPayload(payload, slideIndex);
      redrawRef.current();
      if (laserRef.current) {
        timer = setTimeout(() => { laserRef.current = null; redrawRef.current(); }, 2500);
      }
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
      laserRef.current = null;
      redrawRef.current();
    };
  }, [stage, pointing, slideIndex]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => redraw());
    ro.observe(container);
    // The slide picture reports its size only after it has loaded
    const media = container.parentElement?.querySelector<HTMLElement>("[data-slide-media]");
    const onLoad = () => redraw();
    media?.addEventListener("load", onLoad);
    media?.addEventListener("loadedmetadata", onLoad);
    if (media) ro.observe(media);
    return () => {
      ro.disconnect();
      media?.removeEventListener("load", onLoad);
      media?.removeEventListener("loadedmetadata", onLoad);
    };
  }, [redraw]);

  const toNormalized = (e: React.PointerEvent) => {
    const box = slideBox();
    return box ? toShare(box, e.clientX, e.clientY) : { x: 0, y: 0 };
  };

  const insideSlide = (e: React.PointerEvent) => {
    const box = slideBox();
    return !!box && e.clientX >= box.left && e.clientX <= box.left + box.width
      && e.clientY >= box.top && e.clientY <= box.top + box.height;
  };

  const commitText = () => {
    const value = textValue.trim();
    if (textAt && value) onCommit({ tool: "text", color, width, points: [textAt.point], text_value: value });
    setTextAt(null);
    setTextValue("");
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!canDraw || tool === "pointer" || tool === "laser") return;
    if (!insideSlide(e)) return;
    const point = toNormalized(e);

    if (tool === "text") {
      if (studio) {
        const rect = containerRef.current!.getBoundingClientRect();
        setTextValue("");
        setTextAt({
          point,
          left: Math.min(Math.max(8, e.clientX - rect.left), Math.max(8, rect.width - 268)),
          top: Math.min(Math.max(8, e.clientY - rect.top + 10), Math.max(8, rect.height - 120)),
        });
        return;
      }
      const value = window.prompt("Tekst na slajdzie:");
      if (value && value.trim()) {
        onCommit({ tool, color, width, points: [point], text_value: value.trim() });
      }
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    setDraft([point]);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (pointing) {
      moveLaser(insideSlide(e) ? toNormalized(e) : null);
      return;
    }
    if (!drawingRef.current) return;
    const point = toNormalized(e);
    setDraft((prev) => (prev ? [...prev, point] : [point]));
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const points = draft;
    setDraft(null);
    if (points && points.length > 1) {
      onCommit({ tool, color, width, points, text_value: null });
    }
  };

  const interactive = canDraw && tool !== "pointer";

  return (
    <div
      ref={containerRef}
      className={cn(
        "absolute inset-0",
        interactive ? (tool === "laser" ? "cursor-none" : "cursor-crosshair") : "pointer-events-none",
        className
      )}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={pointing ? () => moveLaser(null) : undefined}
      style={{ touchAction: interactive ? "none" : undefined }}
    >
      <canvas ref={canvasRef} className="w-full h-full pointer-events-none" />
      {textAt && (
        <form
          className="eq-draw-text"
          style={{ left: textAt.left, top: textAt.top }}
          onPointerDown={(e) => e.stopPropagation()}
          onSubmit={(e) => { e.preventDefault(); commitText(); }}
        >
          <input
            autoFocus
            value={textValue}
            onChange={(e) => setTextValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") { setTextAt(null); setTextValue(""); } }}
            placeholder="Tekst na slajdzie"
            aria-label="Tekst na slajdzie"
            maxLength={120}
          />
          <div>
            <button type="button" onClick={() => { setTextAt(null); setTextValue(""); }}>Anuluj</button>
            <button type="submit" disabled={!textValue.trim()}>Dodaj tekst</button>
          </div>
        </form>
      )}
    </div>
  );
};

export default AnnotationLayer;
