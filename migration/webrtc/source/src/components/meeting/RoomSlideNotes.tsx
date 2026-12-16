import { useEffect, useRef, useState } from "react";
import { LockKeyhole, NotepadText, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface RoomSlideNotesProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The slide's picture address: the note stays with the slide in every room. */
  slideKey: string;
  slideNumber: number;
  userId: string;
  /** Desktop: a small button on the stage opens the notes. */
  showTrigger?: boolean;
}

/** Presenter's private note for the slide on stage. Saved per person; nobody else can read it. */
export const RoomSlideNotes = ({ open, onOpenChange, slideKey, slideNumber, userId, showTrigger }: RoomSlideNotesProps) => {
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const pending = useRef<{ key: string; content: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const job = pending.current;
    if (!job) return;
    pending.current = null;
    setState("saving");
    const { error } = job.content.trim()
      ? await supabase.from("video_room_slide_notes").upsert(
          { user_id: userId, slide_key: job.key, content: job.content, updated_at: new Date().toISOString() },
          { onConflict: "user_id,slide_key" },
        )
      : await supabase.from("video_room_slide_notes").delete().eq("user_id", userId).eq("slide_key", job.key);
    setState(error ? "error" : "saved");
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;

  useEffect(() => {
    let cancelled = false;
    setText("");
    setState("idle");
    supabase
      .from("video_room_slide_notes")
      .select("content")
      .eq("user_id", userId)
      .eq("slide_key", slideKey)
      .maybeSingle()
      .then(({ data }) => { if (!cancelled && !pending.current) setText(data?.content ?? ""); });
    return () => {
      cancelled = true;
      // Changing the slide or leaving saves what was typed
      void flushRef.current();
    };
  }, [slideKey, userId]);

  const change = (value: string) => {
    setText(value);
    pending.current = { key: slideKey, content: value };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flushRef.current(); }, 800);
  };

  return (
    <>
      {showTrigger && !open && (
        <button type="button" className="eq-notes-trigger" onClick={() => onOpenChange(true)} aria-label="Notatki prezentera">
          <NotepadText className="h-4 w-4" /> Notatki{text.trim() ? <i aria-hidden="true" /> : null}
        </button>
      )}
      {open && (
        <section className="eq-notes" aria-label="Notatki prezentera">
          <header>
            <NotepadText className="h-4 w-4" />
            <b>Notatki prezentera</b>
            <span><LockKeyhole className="h-3 w-3" /> Tylko Ty</span>
            <button type="button" aria-label="Zamknij notatki" onClick={() => onOpenChange(false)}><X className="h-4 w-4" /></button>
          </header>
          <textarea
            value={text}
            onChange={(e) => change(e.target.value)}
            onBlur={() => { void flush(); }}
            maxLength={8000}
            rows={6}
            placeholder={`Notatka do slajdu ${slideNumber}…`}
            aria-label={`Notatka do slajdu ${slideNumber}`}
          />
          <footer>
            Slajd {slideNumber}
            <em>{state === "saving" ? "Zapisuję…" : state === "saved" ? "Zapisano" : state === "error" ? "Nie zapisano — spróbuj ponownie" : ""}</em>
          </footer>
        </section>
      )}
    </>
  );
};
