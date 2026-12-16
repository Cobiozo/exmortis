import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { Check, Loader2, MessageSquare, Send, ThumbsUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { changeQuestionSupport } from "@/lib/roomInteractions";
import { cn } from "@/lib/utils";

export interface RoomQuestion {
  id: string;
  room_id: string;
  user_id: string;
  author_name: string;
  content: string;
  supporter_ids: string[];
  answer: string | null;
  answered_at: string | null;
  created_at: string;
}

interface ParticipantBasic {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
}

interface RoomQuestionsProps {
  roomId: string;
  userId: string;
  displayName: string;
  avatarUrl?: string;
  hostUserId?: string;
  canModerate: boolean;
  fullNames: boolean;
  participants: ParticipantBasic[];
  isActive: boolean;
  /** Host switched asking off for participants. */
  askingOff?: boolean;
  onUnansweredChange: (count: number) => void;
}

const initialsOf = (name: string) => name
  .split(/[\s@._-]+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part[0]?.toUpperCase() || "")
  .join("") || "??";

export const RoomQuestions = ({
  roomId,
  userId,
  displayName,
  avatarUrl,
  hostUserId,
  canModerate,
  fullNames,
  participants,
  isActive,
  askingOff = false,
  onUnansweredChange,
}: RoomQuestionsProps) => {
  const [questions, setQuestions] = useState<RoomQuestion[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [answerFor, setAnswerFor] = useState<string | null>(null);
  const [answerDraft, setAnswerDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQuestions = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_room_questions", { p_room_id: roomId });
    if (error) {
      console.error("Could not load room questions:", error);
      return;
    }
    const rows = ((data || []) as RoomQuestion[]).map((question) => ({
      ...question,
      supporter_ids: question.supporter_ids || [],
    }));
    setQuestions(rows);
    onUnansweredChange(rows.filter((question) => !question.answered_at).length);
  }, [onUnansweredChange, roomId]);

  useEffect(() => {
    void loadQuestions();
    const channel = supabase
      .channel(`room_questions:${roomId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "video_room_questions",
        filter: `room_id=eq.${roomId}`,
      }, () => { void loadQuestions(); })
      .subscribe();
    // Guests intentionally have no direct table grant; polling is needed only while they view this tab.
    const interval = isActive ? window.setInterval(() => { void loadQuestions(); }, 5000) : null;
    return () => {
      if (interval !== null) window.clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [isActive, loadQuestions, roomId]);

  const personFor = (question: RoomQuestion) => {
    const own = question.user_id === userId;
    const participant = participants.find((person) => person.user_id === question.user_id);
    const name = own ? displayName : participant?.display_name || question.author_name || "Gość";
    const visibleName = question.user_id === hostUserId
      ? "Prowadzący"
      : (canModerate || fullNames || own) ? name : initialsOf(name);
    return {
      own,
      name: visibleName,
      initials: initialsOf(name),
      avatar: own ? avatarUrl : participant?.avatar_url || undefined,
    };
  };

  const addQuestion = async () => {
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    const { error } = await supabase.rpc("room_question_add", {
      p_room_id: roomId,
      p_user_id: userId,
      p_content: content,
    });
    setSending(false);
    if (error) {
      toast.error("Nie udało się wysłać pytania. Spróbuj ponownie.");
      return;
    }
    setDraft("");
    await loadQuestions();
  };

  const support = async (question: RoomQuestion) => {
    const supported = question.supporter_ids.includes(userId);
    const nextSupporters = changeQuestionSupport(question.supporter_ids, userId, !supported);
    setQuestions((current) => current.map((item) => item.id === question.id
      ? { ...item, supporter_ids: nextSupporters }
      : item));
    const { error } = await supabase.rpc("room_question_vote", {
      p_question_id: question.id,
      p_user_id: userId,
      p_on: !supported,
    });
    if (error) {
      toast.error("Nie udało się zapisać poparcia.");
      await loadQuestions();
    }
  };

  const answer = async (questionId: string, withText: boolean) => {
    const content = answerDraft.trim();
    if (withText && !content) return;
    setBusyId(questionId);
    const { error } = await supabase.rpc("room_question_answer", {
      p_question_id: questionId,
      p_answer: withText ? content : null,
    });
    setBusyId(null);
    if (error) {
      toast.error("Nie udało się zapisać odpowiedzi.");
      return;
    }
    setAnswerFor(null);
    setAnswerDraft("");
    await loadQuestions();
  };

  const remove = async (questionId: string) => {
    setBusyId(questionId);
    const { error } = await supabase.rpc("room_question_delete", { p_question_id: questionId });
    setBusyId(null);
    if (error) toast.error("Nie udało się usunąć pytania.");
    else await loadQuestions();
  };

  return (
    <div className="eq-questions flex h-full min-h-0 flex-col">
      <div className="eq-question-list flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
        {questions.length === 0 && (
          <div className="eq-questions-empty">
            <MessageSquare className="h-7 w-7" />
            <b>Brak pytań</b>
            <span>Napisz pierwsze pytanie do prowadzącego.</span>
          </div>
        )}
        {questions.map((question) => {
          const person = personFor(question);
          const supported = question.supporter_ids.includes(userId);
          const answered = !!question.answered_at;
          return (
            <article key={question.id} className="eq-question">
              <div className="flex items-start gap-2">
                <Avatar className="mt-0.5 h-7 w-7 flex-shrink-0">
                  <AvatarImage src={person.avatar} />
                  <AvatarFallback>{person.initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="eq-question-author">{person.name}</span>
                    <time>{format(new Date(question.created_at), "HH:mm")}</time>
                  </div>
                  <p className="eq-question-content">{question.content}</p>
                </div>
                {canModerate && (
                  <button
                    type="button"
                    className="eq-question-delete"
                    aria-label="Usuń pytanie"
                    disabled={busyId === question.id}
                    onClick={() => void remove(question.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="eq-question-actions">
                <button
                  type="button"
                  aria-pressed={supported}
                  aria-label={supported ? "Cofnij poparcie pytania" : "Poprzyj pytanie"}
                  className={cn(supported && "selected")}
                  onClick={() => void support(question)}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  {question.supporter_ids.length}
                </button>
                {answered ? (
                  <span className="eq-answered"><Check className="h-3.5 w-3.5" /> Odpowiedziano</span>
                ) : canModerate ? (
                  <>
                    <button type="button" onClick={() => { setAnswerFor(question.id); setAnswerDraft(""); }}>
                      <MessageSquare className="h-3.5 w-3.5" /> Odpowiedz
                    </button>
                    <button type="button" disabled={busyId === question.id} onClick={() => void answer(question.id, false)}>
                      <Check className="h-3.5 w-3.5" /> Omówione
                    </button>
                  </>
                ) : null}
              </div>
              {question.answer && (
                <div className="eq-question-answer">
                  <b>Prowadzący</b>
                  <p>{question.answer}</p>
                </div>
              )}
              {canModerate && answerFor === question.id && (
                <div className="eq-answer-editor">
                  <textarea
                    value={answerDraft}
                    onChange={(event) => setAnswerDraft(event.target.value)}
                    placeholder="Twoja odpowiedź…"
                    aria-label="Twoja odpowiedź"
                    maxLength={4000}
                    autoFocus
                  />
                  <div>
                    <button type="button" onClick={() => setAnswerFor(null)}>Anuluj</button>
                    <Button
                      size="sm"
                      disabled={!answerDraft.trim() || busyId === question.id}
                      onClick={() => void answer(question.id, true)}
                    >
                      {busyId === question.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Wyślij odpowiedź"}
                    </Button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
      <div className="eq-question-compose p-2 pb-safe">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void addQuestion();
            }
          }}
          className="video-room-input"
          placeholder={askingOff ? "Prowadzący wyłączył zadawanie pytań" : "Zadaj pytanie…"}
          aria-label="Wpisz pytanie"
          rows={1}
          maxLength={1500}
          disabled={sending || askingOff}
        />
        <Button
          size="icon"
          aria-label="Wyślij pytanie"
          disabled={!draft.trim() || sending || askingOff}
          onClick={() => void addQuestion()}
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
};
