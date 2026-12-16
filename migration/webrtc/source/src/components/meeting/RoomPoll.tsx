import { useCallback, useEffect, useRef, useState } from "react";
import { ChartNoAxesColumn, Check, Circle, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { canSeePollResults, cleanPollOptions, pollProblem, validPollShares, POLL_MAX_OPTIONS, type RoomPoll } from "@/lib/roomPoll";
import type { RoomStageChannel } from "./roomStageChannel";

const asPoll = (data: unknown): RoomPoll | null => {
  const row = data as Partial<RoomPoll> | null;
  if (!row || typeof row.id !== "string" || !Array.isArray(row.options)) return null;
  return {
    id: row.id,
    question: String(row.question ?? ""),
    options: row.options.map(String),
    is_active: row.is_active === true,
    my_vote: typeof row.my_vote === "number" ? row.my_vote : null,
    percents: Array.isArray(row.percents) ? row.percents.map(Number) : null,
    counts: Array.isArray(row.counts) ? row.counts.map(Number) : null,
    total: typeof row.total === "number" ? row.total : null,
  };
};

/**
 * The room's current poll. Everything goes through checked database functions;
 * the live channel only says "something changed" and carries the host's running shares.
 */
export const useRoomPoll = (roomId: string, userId: string, isModerator: boolean, stage: RoomStageChannel, enabled = true) => {
  const [poll, setPoll] = useState<RoomPoll | null>(null);
  const pollRef = useRef<RoomPoll | null>(null);
  pollRef.current = poll;

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_room_poll", { p_room_id: roomId, p_user_id: userId });
    if (error) return null;
    const next = asPoll(data);
    setPoll(next);
    return next;
  }, [roomId, userId]);

  useEffect(() => {
    if (!enabled) return;
    void load();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const offReady = stage.on("ready", () => { void load(); });
    const offPoll = stage.on("poll", (payload) => {
      const current = pollRef.current;
      const shares = current ? validPollShares(current, payload) : null;
      if (current && shares) {
        // Running result from the host: shown only to people who may already see results
        if (canSeePollResults(current, isModerator)) setPoll({ ...current, percents: shares });
        return;
      }
      // A poll started or ended: read it, spread over two seconds so a big room does not ask at once
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void load(); }, isModerator ? 0 : Math.random() * 2000);
    });
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      offReady();
      offPoll();
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, isModerator, load, stage]);

  // The host follows the votes and passes the running shares on to people who have voted
  const activeId = poll?.is_active ? poll.id : null;
  useEffect(() => {
    if (!isModerator || !activeId) return;
    const interval = window.setInterval(async () => {
      const next = await load();
      if (next?.percents) stage.send("poll", { id: next.id, percents: next.percents });
    }, 3000);
    return () => window.clearInterval(interval);
  }, [activeId, isModerator, load, stage]);

  const start = useCallback(async (question: string, options: string[]) => {
    const { data, error } = await supabase.rpc("room_poll_start", {
      p_room_id: roomId, p_question: question.trim(), p_options: cleanPollOptions(options),
    });
    if (error) { toast.error("Nie udało się uruchomić ankiety."); return false; }
    setPoll(asPoll(data));
    stage.send("poll", { changed: true });
    return true;
  }, [roomId, stage]);

  const end = useCallback(async () => {
    const current = pollRef.current;
    if (!current) return;
    const { data, error } = await supabase.rpc("room_poll_end", { p_poll_id: current.id });
    if (error) { toast.error("Nie udało się zakończyć ankiety."); return; }
    setPoll(asPoll(data));
    stage.send("poll", { changed: true });
  }, [stage]);

  const vote = useCallback(async (option: number) => {
    const current = pollRef.current;
    if (!current || !current.is_active) return;
    setPoll({ ...current, my_vote: option });
    const { data, error } = await supabase.rpc("room_poll_vote", { p_poll_id: current.id, p_user_id: userId, p_option: option });
    if (error) {
      toast.error("Nie udało się zapisać głosu.");
      void load();
      return;
    }
    setPoll(asPoll(data));
  }, [load, userId]);

  return { poll, start, end, vote };
};

interface RoomPollPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  poll: RoomPoll | null;
  isModerator: boolean;
  onStart: (question: string, options: string[]) => Promise<boolean>;
  onEnd: () => Promise<void>;
  onVote: (option: number) => Promise<void>;
}

export const RoomPollPanel = ({ open, onOpenChange, poll, isModerator, onStart, onEnd, onVote }: RoomPollPanelProps) => {
  const [composing, setComposing] = useState(false);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", "", "", ""]);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!open) setComposing(false); }, [open]);
  if (!open) return null;

  const showForm = isModerator && (composing || !poll);
  const problem = pollProblem(question, options);
  const results = poll && canSeePollResults(poll, isModerator) ? poll.percents : null;

  const submit = async () => {
    if (problem || busy) return;
    setBusy(true);
    const ok = await onStart(question, options);
    setBusy(false);
    if (ok) { setComposing(false); setQuestion(""); setOptions(["", "", "", ""]); }
  };

  return (
    <>
      <button type="button" className="eq-poll-backdrop" aria-label="Zamknij ankietę" onClick={() => onOpenChange(false)} />
      <div className="eq-poll" role="dialog" aria-label={showForm ? "Nowa ankieta" : "Ankieta"}>
        <div className="eq-poll-head">
          <b>{showForm ? "Nowa ankieta" : "Ankieta"}</b>
          <button type="button" aria-label="Zamknij" onClick={() => onOpenChange(false)}><X className="h-4 w-4" /></button>
        </div>

        {showForm ? (
          <form className="eq-poll-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <label>
              <span>Pytanie</span>
              <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder="Np. Który temat rozwinąć?" autoFocus />
            </label>
            {options.map((value, index) => (
              <label key={index}>
                <span>Odpowiedź {index + 1}</span>
                <input
                  value={value}
                  maxLength={200}
                  onChange={(e) => setOptions((list) => list.map((item, i) => (i === index ? e.target.value : item)))}
                />
              </label>
            ))}
            {options.length < POLL_MAX_OPTIONS && (
              <button type="button" className="eq-poll-add" onClick={() => setOptions((list) => [...list, ""])}>
                <Plus className="h-4 w-4" /> Dodaj odpowiedź
              </button>
            )}
            <button type="submit" className="eq-poll-primary" disabled={!!problem || busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChartNoAxesColumn className="h-4 w-4" />} Uruchom ankietę
            </button>
            {poll && (
              <button type="button" className="eq-poll-link" onClick={() => setComposing(false)}>
                {poll.is_active ? "Wróć do trwającej ankiety" : "Ostatnie wyniki"}
              </button>
            )}
          </form>
        ) : poll ? (
          <div className="eq-poll-body">
            <h2>{poll.question}</h2>
            <div className="eq-poll-options">
              {poll.options.map((option, index) => {
                const mine = poll.my_vote === index;
                const share = results ? results[index] ?? 0 : null;
                return (
                  <button
                    key={index}
                    type="button"
                    className={cn("eq-poll-option", mine && "picked")}
                    aria-pressed={mine}
                    disabled={isModerator || !poll.is_active}
                    onClick={() => void onVote(index)}
                  >
                    {share !== null && <i style={{ width: `${share}%` }} />}
                    {mine ? <Check className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                    <span>{option}</span>
                    {share !== null && (
                      <em>{share}%{poll.counts ? ` · ${poll.counts[index] ?? 0}` : ""}</em>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="eq-poll-note">
              {!poll.is_active
                ? "Ankieta zakończona."
                : isModerator
                  ? `Ankieta trwa. Oddane głosy: ${poll.total ?? 0}.`
                  : poll.my_vote === null
                    ? "Wybierz jedną odpowiedź. Wyniki zobaczysz po oddaniu głosu."
                    : "Dziękujemy za głos. Do zakończenia ankiety możesz go zmienić."}
            </p>
            {isModerator && poll.is_active && (
              <button type="button" className="eq-poll-primary" onClick={() => void onEnd()}>
                <Check className="h-4 w-4" /> Zakończ ankietę
              </button>
            )}
            {isModerator && !poll.is_active && (
              <button type="button" className="eq-poll-primary" onClick={() => setComposing(true)}>
                <Plus className="h-4 w-4" /> Nowa ankieta
              </button>
            )}
          </div>
        ) : (
          <p className="eq-poll-note">Nie ma teraz żadnej ankiety.</p>
        )}
      </div>
    </>
  );
};

/** Shown on the stage while a poll is running: the way in for participants and a reminder for the host. */
export const RoomPollChip = ({ poll, isModerator, onOpen }: { poll: RoomPoll | null; isModerator: boolean; onOpen: () => void }) => {
  if (!poll?.is_active) return null;
  return (
    <button type="button" className="eq-poll-chip" onClick={onOpen}>
      <ChartNoAxesColumn className="h-4 w-4" />
      {isModerator ? "Wyniki ankiety" : poll.my_vote === null ? "Zagłosuj w ankiecie" : "Zobacz wyniki ankiety"}
    </button>
  );
};
