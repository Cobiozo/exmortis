import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { FileText, FileVideo, Image as ImageIcon, File, Loader2, Trash2, Upload, Play, Search } from "lucide-react";
import { matchesFileSearch } from "@/lib/roomContent";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { convertPdfToImages } from "@/lib/pdfToImages";
import type { Slide } from "./ViewerMode";
import { roomMaterials } from "@/lib/roomContent";
import { SlidePreview } from "./SlideMedia";

export type PresenterFileCategory = "image" | "presentation" | "video" | "other";

interface PresenterFile {
  id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number | null;
  category: string;
  created_at: string;
}

interface TeamFile {
  id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number | null;
}

interface PresenterFilesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomId: string;
  userId: string;
  slides: Slide[];
  onSlidesUpdate: (slides: Slide[]) => void;
  onSlideChange: (index: number) => Promise<void>;
}

const categoryOf = (type: string, name: string): PresenterFileCategory => {
  if (type.startsWith("image/")) return "image";
  if (type === "application/pdf" || name.toLowerCase().endsWith(".pdf")) return "presentation";
  if (type.startsWith("video/")) return "video";
  return "other";
};

const iconFor = (category: string) => {
  if (category === "image") return ImageIcon;
  if (category === "presentation") return FileText;
  if (category === "video") return FileVideo;
  return File;
};

const formatSize = (bytes?: number | null) => {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
};

const FILTERS: { id: "all" | PresenterFileCategory; label: string }[] = [
  { id: "all", label: "Wszystkie" },
  { id: "image", label: "Zdjęcia" },
  { id: "presentation", label: "Prezentacja" },
  { id: "video", label: "Wideo" },
  { id: "other", label: "Inne" },
];

/**
 * Presenter file library ("Moje pliki") — private reusable files plus the
 * existing team files, with one-click "use in room" (PDF pages become slides).
 */
export const PresenterFilesDialog = ({
  open,
  onOpenChange,
  roomId,
  userId,
  slides,
  onSlidesUpdate,
  onSlideChange,
}: PresenterFilesDialogProps) => {
  const [files, setFiles] = useState<PresenterFile[]>([]);
  const [teamFiles, setTeamFiles] = useState<TeamFile[]>([]);
  const [filter, setFilter] = useState<"all" | PresenterFileCategory>("all");
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    const [{ data: mine }, { data: team }] = await Promise.all([
      supabase
        .from("presenter_files")
        .select("*")
        .eq("owner_id", userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("shared_files")
        .select("id, file_name, file_path, file_type, file_size")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
    setFiles((mine as PresenterFile[]) || []);
    setTeamFiles((team as TeamFile[]) || []);
  }, [userId]);

  useEffect(() => {
    if (open) loadFiles();
  }, [open, loadFiles]);

  const handleUpload = async (list: FileList | null) => {
    if (!list?.length) return;
    setIsBusy(true);
    setStatus("Przesyłanie...");
    setProgress(0);
    try {
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        const path = `${userId}/${Date.now()}_${file.name.replace(/[^\w.\-]/g, "_")}`;
        const { error } = await supabase.storage.from("presenter-files").upload(path, file);
        if (error) throw error;

        await supabase.from("presenter_files").insert({
          owner_id: userId,
          file_name: file.name,
          file_path: path,
          file_type: file.type || "application/octet-stream",
          file_size: file.size,
          category: categoryOf(file.type || "", file.name),
        });
        setProgress(Math.round(((i + 1) / list.length) * 100));
      }
      toast.success("Pliki dodane do biblioteki");
      await loadFiles();
    } catch (err) {
      console.error("[PresenterFiles] upload failed", err);
      toast.error("Nie udało się wgrać pliku");
    } finally {
      setIsBusy(false);
      setStatus("");
      setProgress(0);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const uploadSlideBlob = async (blob: Blob, name: string, slideIndex: number, mediaType: "image" | "video" = "image", sourceName?: string): Promise<Slide | null> => {
    const { error } = await supabase.storage.from("presentation-slides").upload(name, blob);
    if (error) {
      console.error("[PresenterFiles] slide upload failed", error);
      return null;
    }
    const { data: urlData } = supabase.storage.from("presentation-slides").getPublicUrl(name);
    const { data } = await supabase
      .from("video_room_slides")
      .insert({
        room_id: roomId,
        slide_index: slideIndex,
        image_url: urlData.publicUrl,
        media_type: mediaType,
        media_url: mediaType === "video" ? urlData.publicUrl : null,
        source_name: sourceName || null,
      } as never)
      .select()
      .single();
    return (data as Slide) || null;
  };

  const useInRoom = async (blobPromise: Promise<Blob | null>, fileName: string, category: string) => {
    setIsBusy(true);
    setStatus("Przygotowywanie pliku...");
    setProgress(0);
    try {
      const blob = await blobPromise;
      if (!blob) throw new Error("download failed");

      let nextIndex = slides.length > 0 ? Math.max(...slides.map((s) => s.slide_index)) + 1 : 0;
      const added: Slide[] = [];

      if (category === "presentation") {
        const pages = await convertPdfToImages(blob, (current, total) => {
          setStatus(`Konwertowanie strony ${current} z ${total}...`);
          setProgress(Math.round((current / total) * 60));
        });
        setStatus("Przesyłanie slajdów...");
        for (let i = 0; i < pages.length; i++) {
          const slide = await uploadSlideBlob(pages[i], `${roomId}/${Date.now()}_lib_${i}.png`, nextIndex, "image", fileName);
          if (slide) {
            added.push(slide);
            nextIndex++;
          }
          setProgress(60 + Math.round(((i + 1) / pages.length) * 40));
        }
      } else if (category === "image") {
        const slide = await uploadSlideBlob(blob, `${roomId}/${Date.now()}_${fileName}`, nextIndex, "image", fileName);
        if (slide) added.push(slide);
        setProgress(100);
      } else if (category === "video") {
        setStatus("Przesyłanie filmu...");
        const safe = fileName.replace(/[^\w.\-]/g, "_");
        const typed = blob.type ? blob : new Blob([blob], { type: "video/mp4" });
        const slide = await uploadSlideBlob(typed, `${roomId}/${Date.now()}_${safe}`, nextIndex, "video", fileName);
        if (slide) added.push(slide);
        setProgress(100);
      } else {
        toast.info("Ten typ pliku można pobrać, ale nie da się go zamienić na slajdy");
        return;
      }

      if (added.length > 0) {
        onSlidesUpdate([...slides, ...added]);
        await onSlideChange(added[0].slide_index);
        toast.success(`Dodano ${added.length} slajd(ów) do pokoju`);
        onOpenChange(false);
      }
    } catch (err) {
      console.error("[PresenterFiles] use in room failed", err);
      toast.error("Nie udało się użyć pliku w pokoju");
    } finally {
      setIsBusy(false);
      setStatus("");
      setProgress(0);
    }
  };

  const downloadPresenterFile = async (path: string) => {
    const { data } = await supabase.storage.from("presenter-files").download(path);
    return data ?? null;
  };

  const downloadTeamFile = async (path: string) => {
    const { data } = await supabase.storage.from("team-files").download(path);
    return data ?? null;
  };

  const deleteFile = async (file: PresenterFile) => {
    await supabase.storage.from("presenter-files").remove([file.file_path]);
    await supabase.from("presenter_files").delete().eq("id", file.id);
    toast.success("Plik usunięty");
    loadFiles();
  };

  const materials = roomMaterials(slides);
  const [tab, setTab] = useState("mine");
  // Opening the panel during an event starts on what is already prepared for it
  useEffect(() => {
    if (open) setTab(slides.length > 0 ? "room" : "mine");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const showMaterial = async (firstIndex: number) => {
    await onSlideChange(firstIndex);
    onOpenChange(false);
  };

  const [query, setQuery] = useState("");
  useEffect(() => { if (!open) setQuery(""); }, [open]);
  const visibleFiles = files.filter((f) => (filter === "all" || f.category === filter) && matchesFileSearch(f.file_name, query));
  const visibleTeamFiles = teamFiles.filter((f) => matchesFileSearch(f.file_name, query));
  const visibleMaterials = materials.filter((m) => matchesFileSearch(m.name, query));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Materiały spotkania</DialogTitle>
          <DialogDescription>
            Przygotuj prezentacje i filmy przed wydarzeniem i przełączaj się między nimi w trakcie.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Szukaj w materiałach…" aria-label="Szukaj w materiałach" className="pl-9" />
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full">
            <TabsTrigger value="room" className="flex-1">W tym spotkaniu ({materials.length})</TabsTrigger>
            <TabsTrigger value="mine" className="flex-1">Moje pliki</TabsTrigger>
            <TabsTrigger value="team" className="flex-1">Pliki zespołu</TabsTrigger>
          </TabsList>

          <TabsContent value="room">
            <ScrollArea className="h-[380px] pr-2">
              {visibleMaterials.length === 0 && materials.length > 0 ? (
                <p className="text-sm text-muted-foreground py-10 text-center">Brak materiałów pasujących do wyszukiwania</p>
              ) : materials.length === 0 ? (
                <p className="text-sm text-muted-foreground py-10 text-center">
                  Nic jeszcze nie przygotowano. Wybierz plik w zakładce „Moje pliki” i naciśnij „Użyj”.
                </p>
              ) : (
                <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3" data-testid="room-materials">
                  {visibleMaterials.map((m) => (
                    <li key={m.key}>
                      <button
                        type="button"
                        onClick={() => showMaterial(m.firstIndex)}
                        className="w-full text-left rounded-lg border overflow-hidden hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <SlidePreview slide={m.cover} alt={m.name} className="w-full aspect-video object-cover bg-muted" />
                        <span className="block px-2 pt-1.5 text-sm font-medium truncate" title={m.name}>{m.name}</span>
                        <span className="block px-2 pb-2 text-xs text-muted-foreground">
                          {m.kind === "presentation" || m.kind === "image" ? `${m.count} ${m.count === 1 ? "slajd" : "slajdy/slajdów"}` : m.kind === "whiteboard" ? "Tablica" : "Film"} · Pokaż
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="mine" className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs border transition-colors",
                    filter === f.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-muted-foreground hover:bg-muted"
                  )}
                >
                  {f.label}
                </button>
              ))}
              <div className="ml-auto">
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => inputRef.current?.click()} disabled={isBusy}>
                  <Upload className="w-4 h-4" />
                  Wgraj plik
                </Button>
              </div>
            </div>

            <Input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              accept="image/*,application/pdf,video/*"
              onChange={(e) => handleUpload(e.target.files)}
            />

            {isBusy && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {status}
                </div>
                <Progress value={progress} className="h-2" />
              </div>
            )}

            <ScrollArea className="h-[320px] pr-2">
              <div className="space-y-1.5">
                {visibleFiles.length === 0 && (
                  <p className="text-sm text-muted-foreground py-8 text-center">{query.trim() ? "Brak plików pasujących do wyszukiwania" : "Brak plików w tej kategorii"}</p>
                )}
                {visibleFiles.map((file) => {
                  const Icon = iconFor(file.category);
                  return (
                    <div key={file.id} className="flex items-center gap-3 rounded-lg border p-2">
                      <Icon className="w-5 h-5 text-muted-foreground flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm truncate">{file.file_name}</p>
                        <p className="text-xs text-muted-foreground">
                          <Badge variant="secondary" className="mr-1.5 text-[10px]">{file.category}</Badge>
                          {formatSize(file.file_size)}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="gap-1.5"
                        disabled={isBusy || file.category === "video" || file.category === "other"}
                        onClick={() => useInRoom(downloadPresenterFile(file.file_path), file.file_name, file.category)}
                      >
                        <Play className="w-3.5 h-3.5" />
                        Użyj
                      </Button>
                      <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteFile(file)} disabled={isBusy}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="team">
            <ScrollArea className="h-[360px] pr-2">
              <div className="space-y-1.5">
                {visibleTeamFiles.length === 0 && (
                  <p className="text-sm text-muted-foreground py-8 text-center">{query.trim() ? "Brak plików pasujących do wyszukiwania" : "Brak plików zespołu"}</p>
                )}
                {visibleTeamFiles.map((file) => {
                  const category = categoryOf(file.file_type || "", file.file_name);
                  const Icon = iconFor(category);
                  return (
                    <div key={file.id} className="flex items-center gap-3 rounded-lg border p-2">
                      <Icon className="w-5 h-5 text-muted-foreground flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm truncate">{file.file_name}</p>
                        <p className="text-xs text-muted-foreground">{formatSize(file.file_size)}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="gap-1.5"
                        disabled={isBusy || (category !== "image" && category !== "presentation")}
                        onClick={() => useInRoom(downloadTeamFile(file.file_path), file.file_name, category)}
                      >
                        <Play className="w-3.5 h-3.5" />
                        Użyj
                      </Button>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};

export default PresenterFilesDialog;
