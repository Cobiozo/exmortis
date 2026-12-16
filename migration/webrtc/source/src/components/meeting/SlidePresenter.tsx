import { useState, useEffect, useCallback, useRef } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ChevronLeft,
  ChevronRight,
  Upload,
  Trash2,
  Loader2,
  Presentation,
  X,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { toast } from "sonner";
import type { Slide } from "./ViewerMode";
import { SlidePreview } from "./SlideMedia";

interface SlidePresenterProps {
  roomId: string;
  slides: Slide[];
  currentIndex: number;
  isHost: boolean;
  onSlideChange: (index: number) => Promise<void>;
  onSlidesUpdate: (slides: Slide[]) => void;
  className?: string;
}

const convertPdfToImages = async (
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<Blob[]> => {
  const pdfjs = await import("pdfjs-dist");
  const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const blobs: Blob[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress?.(i, pdf.numPages);
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d")!;
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;

    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b!), "image/png", 0.92);
    });
    blobs.push(blob);
  }

  return blobs;
};

export const SlidePresenter = ({
  roomId,
  slides,
  currentIndex,
  isHost,
  onSlideChange,
  onSlidesUpdate,
  className,
}: SlidePresenterProps) => {
  const { t } = useTranslation();
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbStripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = thumbStripRef.current?.querySelector<HTMLElement>(`[data-thumb-index="${currentIndex}"]`);
    el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [currentIndex]);

  const currentSlide = slides[currentIndex];

  // Navigate to previous slide
  const goToPrev = useCallback(async () => {
    if (currentIndex > 0) {
      await onSlideChange(currentIndex - 1);
    }
  }, [currentIndex, onSlideChange]);

  // Navigate to next slide
  const goToNext = useCallback(async () => {
    if (currentIndex < slides.length - 1) {
      await onSlideChange(currentIndex + 1);
    }
  }, [currentIndex, slides.length, onSlideChange]);

  // Keyboard navigation for host
  useEffect(() => {
    if (!isHost) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        goToPrev();
      } else if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") {
        e.preventDefault();
        goToNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isHost, goToPrev, goToNext]);

  // Upload a single image blob as a slide
  const uploadSlideBlob = async (
    blob: Blob,
    fileName: string,
    slideIndex: number,
    mediaType: "image" | "video" = "image"
  ): Promise<Slide | null> => {
    const { error: uploadError } = await supabase.storage
      .from("presentation-slides")
      .upload(fileName, blob);

    if (uploadError) {
      console.error("Upload error:", uploadError);
      toast.error(t("videoRoom.slideUploadFailed", "Błąd podczas uploadu slajdu"));
      return null;
    }

    const { data: urlData } = supabase.storage
      .from("presentation-slides")
      .getPublicUrl(fileName);

    const { data: slideData, error: dbError } = await supabase
      .from("video_room_slides")
      .insert({
        room_id: roomId,
        slide_index: slideIndex,
        image_url: urlData.publicUrl,
        media_type: mediaType,
        media_url: mediaType === "video" ? urlData.publicUrl : null,
      })
      .select()
      .single();

    if (dbError) {
      console.error("DB error:", dbError);
      return null;
    }

    return slideData as Slide;
  };

  // Upload slides
  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !isHost) return;

    setIsUploading(true);
    setUploadProgress(0);
    setUploadStatus(t("videoRoom.uploading", "Przesyłanie..."));
    try {
      const uploadedSlides: Slide[] = [];
      let nextIndex = slides.length > 0
        ? Math.max(...slides.map(s => s.slide_index)) + 1
        : 0;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];

        if (file.type === "application/pdf") {
          // PDF — convert each page to image
          const imageBlobs = await convertPdfToImages(file, (current, total) => {
            setUploadStatus(`Konwertowanie strony ${current} z ${total}...`);
            // Progress: conversion is ~50% of work for this file
            const fileBaseProgress = (i / files.length) * 100;
            const conversionProgress = (current / total) * 50 / files.length;
            setUploadProgress(Math.round(fileBaseProgress + conversionProgress));
          });

          setUploadStatus(t("videoRoom.uploading", "Przesyłanie..."));
          for (let j = 0; j < imageBlobs.length; j++) {
            const fileName = `${roomId}/${Date.now()}_pdf_${i}_page_${j}.png`;
            const slide = await uploadSlideBlob(imageBlobs[j], fileName, nextIndex);
            if (slide) {
              uploadedSlides.push(slide);
              nextIndex++;
            }
            const fileBaseProgress = (i / files.length) * 100;
            const uploadPart = ((j + 1) / imageBlobs.length) * 50 / files.length;
            setUploadProgress(Math.round(fileBaseProgress + 50 / files.length + uploadPart));
          }
        } else if (file.type.startsWith("image/")) {
          // Image — upload directly
          const fileName = `${roomId}/${Date.now()}_${i}_${file.name}`;
          const slide = await uploadSlideBlob(file, fileName, nextIndex);
          if (slide) {
            uploadedSlides.push(slide);
            nextIndex++;
          }
          setUploadProgress(Math.round(((i + 1) / files.length) * 100));
        } else if (file.type.startsWith("video/")) {
          const fileName = `${roomId}/${Date.now()}_${i}_${file.name.replace(/[^\w.\-]/g, "_")}`;
          const slide = await uploadSlideBlob(file, fileName, nextIndex, "video");
          if (slide) {
            uploadedSlides.push(slide);
            nextIndex++;
          }
          setUploadProgress(Math.round(((i + 1) / files.length) * 100));
        } else {
          toast.error(t("videoRoom.slideUploadError", "Dozwolone tylko obrazy, pliki PDF lub filmy"));
        }
      }

      if (uploadedSlides.length > 0) {
        onSlidesUpdate([...slides, ...uploadedSlides]);
        toast.success(t("videoRoom.slidesUploaded", "Slajdy zostały dodane"));
        setIsUploadDialogOpen(false);
      }
    } catch (err) {
      console.error("Upload error:", err);
      toast.error(t("videoRoom.slideUploadFailed", "Błąd podczas uploadu slajdów"));
    } finally {
      setIsUploading(false);
      setUploadStatus("");
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // Delete all slides
  const handleDeleteAllSlides = async () => {
    if (!isHost || slides.length === 0) return;

    try {
      const { error } = await supabase
        .from("video_room_slides")
        .delete()
        .eq("room_id", roomId);

      if (error) throw error;

      const filePaths = slides.map(s => {
        const url = new URL(s.image_url);
        return url.pathname.split("/").slice(-2).join("/");
      });

      await supabase.storage
        .from("presentation-slides")
        .remove(filePaths);

      onSlidesUpdate([]);
      await onSlideChange(0);
      toast.success(t("videoRoom.slidesDeleted", "Slajdy zostały usunięte"));
    } catch (err) {
      console.error("Delete error:", err);
      toast.error(t("videoRoom.slidesDeleteFailed", "Błąd podczas usuwania slajdów"));
    }
  };

  // Go to specific slide
  const goToSlide = async (index: number) => {
    if (isHost && index >= 0 && index < slides.length) {
      await onSlideChange(index);
    }
  };

  const uploadDialogContent = (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("videoRoom.uploadSlides", "Dodaj slajdy")}</DialogTitle>
        <DialogDescription>
          {t("videoRoom.uploadSlidesDesc", "Wybierz obrazy (JPG, PNG, GIF), plik PDF lub film (MP4)")}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <Alert className="bg-muted/50 border-muted-foreground/20">
          <Info className="w-4 h-4" />
          <AlertDescription className="text-xs">
            <strong>PowerPoint:</strong> Plik → Eksportuj → Zmień typ pliku → PDF lub PNG/JPG. Każdy slajd zostanie zapisany jako osobny obraz.
          </AlertDescription>
        </Alert>
        <Input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf,video/*"
          multiple
          onChange={(e) => handleUpload(e.target.files)}
          disabled={isUploading}
        />
        {isUploading && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              {uploadStatus || t("videoRoom.uploading", "Przesyłanie...")}
            </div>
            <Progress value={uploadProgress} className="h-2" />
            <p className="text-xs text-muted-foreground text-right">{uploadProgress}%</p>
          </div>
        )}
      </div>
    </DialogContent>
  );

  if (slides.length === 0) {
    return (
      <div className={cn("flex flex-col items-center justify-center h-full gap-4", className)}>
        <Presentation className="w-16 h-16 text-muted-foreground" />
        <p className="text-muted-foreground text-center">
          {t("videoRoom.noSlides", "Brak slajdów")}
        </p>
        {isHost && (
          <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Upload className="w-4 h-4" />
                {t("videoRoom.uploadSlides", "Dodaj slajdy")}
              </Button>
            </DialogTrigger>
            {uploadDialogContent}
          </Dialog>
        )}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* Main slide view */}
      {isHost && (
        <div className="flex items-center justify-between px-3 py-1.5 text-xs text-muted-foreground border-b">
          <span>{slides[currentIndex + 1] ? `Następny slajd: ${currentIndex + 2} / ${slides.length}` : "Koniec prezentacji"}</span>
          <span className="opacity-70">Widzi tylko prowadzący</span>
        </div>
      )}
      <div className="flex-1 flex items-center justify-center bg-muted/30 relative overflow-hidden">
        {isHost && currentSlide && (
          slides[currentIndex + 1] ? (
            <SlidePreview slide={slides[currentIndex + 1]} alt="Następny slajd" className="w-full h-full object-contain" />
          ) : (
            <span className="text-sm text-muted-foreground">Koniec prezentacji</span>
          )
        )}
        {isHost && currentSlide && (
          <div className="absolute top-2 left-2 w-1/3 max-w-[220px] rounded-md overflow-hidden border-2 border-primary shadow-lg bg-background">
            <SlidePreview slide={currentSlide} alt="Bieżący slajd" className="w-full h-auto object-contain" />
            <span className="absolute bottom-0 left-0 text-[10px] bg-background/80 px-1">Teraz: {currentIndex + 1}</span>
          </div>
        )}
        {!isHost && currentSlide && (
          <SlidePreview
            slide={currentSlide}
            alt={`${t("videoRoom.slide", "Slajd")} ${currentIndex + 1}`}
            className="w-full h-full object-contain"
          />
        )}

        {/* Navigation overlays for host */}
        {isHost && (
          <>
            <button
              onClick={goToPrev}
              disabled={currentIndex === 0}
              className={cn(
                "absolute left-2 top-1/2 -translate-y-1/2 p-3 rounded-full bg-background/80 backdrop-blur-sm shadow-lg transition-opacity",
                currentIndex === 0 ? "opacity-30 cursor-not-allowed" : "opacity-70 hover:opacity-100"
              )}
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              onClick={goToNext}
              disabled={currentIndex === slides.length - 1}
              className={cn(
                "absolute right-2 top-1/2 -translate-y-1/2 p-3 rounded-full bg-background/80 backdrop-blur-sm shadow-lg transition-opacity",
                currentIndex === slides.length - 1 ? "opacity-30 cursor-not-allowed" : "opacity-70 hover:opacity-100"
              )}
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnail strip and controls - only for host */}
      {isHost && (
        <div className="border-t bg-card p-2">
          <div className="flex items-center gap-2">
            {/* Slide counter */}
            <div className="text-sm text-muted-foreground min-w-[80px]">
              {currentIndex + 1} / {slides.length}
            </div>

            {/* Thumbnails */}
            <div
              ref={thumbStripRef}
              className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden overscroll-contain"
              onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}
            >
              <div className="flex gap-2 p-1 w-max">
                {slides.map((slide, index) => (
                  <button
                    key={slide.id}
                    data-thumb-index={index}
                    onClick={() => goToSlide(index)}
                    className={cn(
                      "relative rounded border-2 overflow-hidden flex-shrink-0 transition-all slide-thumbnail",
                      "w-24 h-14 sm:w-28 sm:h-16",
                      index === currentIndex
                        ? "border-primary ring-2 ring-primary/30"
                        : "border-border hover:border-primary/50"
                    )}
                  >
                    <SlidePreview
                      slide={slide}
                      alt={`${t("videoRoom.slide", "Slajd")} ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-0 right-0 text-[10px] bg-background/80 px-1 rounded-tl">
                      {index + 1}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-1">
              <TooltipProvider>
              <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DialogTrigger asChild>
                      <Button variant="outline" size="icon">
                        <Upload className="w-4 h-4" />
                      </Button>
                    </DialogTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t("videoRoom.uploadSlides", "Dodaj slajdy")}</TooltipContent>
                </Tooltip>
                {uploadDialogContent}
              </Dialog>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={handleDeleteAllSlides}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("videoRoom.deleteAllSlides", "Usuń wszystkie slajdy")}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
