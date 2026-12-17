import React, { useEffect, useRef, useState } from "react";
import { Check, Crown, Hand, MessageSquare, Mic, MicOff, Pin, PinOff, Send, ThumbsUp, Trash2, Video, VideoOff } from "lucide-react";
import { hhmm, initials, raisedHandsFirst, ui } from "./roomKit";

function Avatar({ name, host }) {
  return (
    <span className={`grid h-8 w-8 shrink-0 place-content-center rounded-full text-xs font-semibold ${host ? "bg-[#C9A24A] text-[#0C0C0D]" : "bg-[#292420] text-[#E6C57C]"}`}>
      {initials(name)}
    </span>
  );
}

// ---- Osoby (ParticipantsList w noweeqq): poczekalnia, ręce w górze na początku, moderacja prowadzącego ----------
export function PeoplePanel({ snap, userId, isHost, run }) {
  const people = raisedHandsFirst(snap.participants || []);
  const lobby = snap.lobby || [];
  return (
    <div className="space-y-4">
      {isHost && lobby.length > 0 && (
        <section className="space-y-2 rounded-lg border border-[#C9A24A]/40 bg-[#C9A24A]/5 p-3" aria-label="Poczekalnia">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-[#E6C57C]">Poczekalnia ({lobby.length})</h3>
            {lobby.length > 1 && <button type="button" className={ui.small} onClick={() => lobby.forEach((p) => run("admit", { target: p.user_id }))}>Wpuść wszystkich</button>}
          </div>
          {lobby.map((p) => (
            <div key={p.user_id} className="flex flex-wrap items-center gap-2 text-sm">
              <Avatar name={p.display_name} />
              <span className="min-w-0 flex-1 truncate">{p.display_name}</span>
              <button type="button" className={ui.small} onClick={() => run("admit", { target: p.user_id })}>Wpuść</button>
              <button type="button" className={ui.small + " text-red-300"} onClick={() => run("kick", { target: p.user_id })}>Odrzuć</button>
            </div>
          ))}
        </section>
      )}
      <ul className="space-y-1" aria-label="Uczestnicy">
        {people.map((p) => (
          <li key={p.user_id} className="rounded-lg px-2 py-2 hover:bg-white/5">
            <div className="flex items-center gap-2 text-sm">
              <Avatar name={p.display_name} host={p.is_host} />
              <span className="min-w-0 flex-1 truncate">
                {p.display_name}{p.user_id === userId ? " (Ty)" : ""}
                {p.is_host && <span className="ml-1 text-xs text-[#C9A24A]">prowadzący</span>}
                {!p.is_host && p.is_speaker && <span className="ml-1 text-xs text-[#C9A24A]">na scenie</span>}
              </span>
              {p.is_host && <Crown size={14} className="text-[#C9A24A]" aria-hidden="true" />}
              {p.hand_raised && <Hand size={15} className="text-[#E6C57C]" aria-label="Podniesiona ręka" />}
              {p.is_video_off ? <VideoOff size={14} className="text-white/40" aria-label="Kamera wyłączona" /> : <Video size={14} aria-label="Kamera włączona" />}
              {p.is_muted ? <MicOff size={14} className="text-white/40" aria-label="Mikrofon wyłączony" /> : <Mic size={14} aria-label="Mikrofon włączony" />}
            </div>
            {isHost && p.user_id !== userId && (
              <div className="mt-2 flex flex-wrap gap-1 pl-10">
                <button type="button" className={ui.small} onClick={() => run("speaker", { target: p.user_id, value: !p.is_speaker })}>{p.is_speaker ? "Odbierz głos" : "Udziel głosu"}</button>
                <button type="button" className={ui.small} onClick={() => run("force_mute", { target: p.user_id, value: !p.force_muted })}>{p.force_muted ? "Zezwól na mikrofon" : "Wycisz"}</button>
                <button type="button" className={ui.small} onClick={() => run("chat_mute", { target: p.user_id, value: !p.chat_muted })}>{p.chat_muted ? "Odblokuj czat" : "Wycisz czat"}</button>
                <button type="button" className={ui.small + " text-red-300"} onClick={() => { if (window.confirm(`Usunąć ${p.display_name} z pokoju?`)) run("kick", { target: p.user_id }); }}>Usuń</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {snap.mode === "broadcast" && !isHost && <p className="text-xs text-white/50">W webinarze widzisz prowadzącego i osoby na scenie.</p>}
    </div>
  );
}

// ---- Czat (RoomChat w noweeqq) ---------------------------------------------------------------------------------
export function ChatPanel({ messages, userId, isHost, muted, sendChat, run }) {
  const [text, setText] = useState("");
  const list = useRef(null);
  const chat = (messages || []).filter((m) => !m.message_type || m.message_type === "chat");
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [chat.length]);
  const submit = (e) => { e.preventDefault(); if (!text.trim()) return; sendChat(text); setText(""); };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={list} className="min-h-40 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {chat.length === 0 && <p className="py-8 text-center text-sm text-white/50">Brak wiadomości. Napisz pierwszą.</p>}
        {chat.map((m) => (
          <div key={m.id} className={`group flex gap-2 ${m.user_id === userId ? "flex-row-reverse text-right" : ""}`}>
            <Avatar name={m.display_name} />
            <div className="min-w-0 max-w-[85%]">
              <div className="text-xs text-white/50"><span className="text-[#C9A24A]">{m.user_id === userId ? "Ty" : m.display_name}</span> · {hhmm(m.created_at)}</div>
              <p className={`mt-1 inline-block break-words rounded-lg px-3 py-2 text-sm ${m.user_id === userId ? "bg-[#C9A24A]/15" : "bg-white/5"}`}>{m.content}</p>
            </div>
            {isHost && (
              <button type="button" className="self-center opacity-0 group-hover:opacity-100 focus:opacity-100 text-white/50 hover:text-red-300" aria-label="Usuń wiadomość"
                onClick={() => run("message_delete", { target: m.id })}><Trash2 size={14} /></button>
            )}
          </div>
        ))}
      </div>
      <form className="mt-3 flex gap-2" onSubmit={submit}>
        <label className="sr-only" htmlFor="room-chat">Wiadomość</label>
        <input id="room-chat" className={ui.input} placeholder={muted ? "Prowadzący wyłączył Ci czat" : "Napisz wiadomość"} value={text} disabled={muted}
          onChange={(e) => setText(e.target.value)} maxLength={2000} autoComplete="off" />
        <button className={ui.primary} aria-label="Wyślij" disabled={muted || !text.trim()}><Send size={16} /></button>
      </form>
    </div>
  );
}

// ---- Pytania (RoomQuestions w noweeqq): poparcie, odpowiedź, „Omówione”, pokazanie wszystkim -------------------
export function QuestionsPanel({ questions, pinned, userId, isHost, mode, muted, sendChat, run }) {
  const [draft, setDraft] = useState("");
  const [answerFor, setAnswerFor] = useState(null);
  const [answer, setAnswer] = useState("");
  const list = [...(questions || [])].sort((a, b) => (!!a.answered_at - !!b.answered_at) || ((b.votes || 0) - (a.votes || 0)) || String(a.created_at).localeCompare(String(b.created_at)));
  const canVote = mode !== "broadcast";
  const ask = (e) => { e.preventDefault(); if (!draft.trim()) return; sendChat(draft, "question"); setDraft(""); };
  const sendAnswer = (id, withText) => { run("question_answer", { target: id, answer: withText ? answer : "" }); setAnswerFor(null); setAnswer(""); };
  return (
    <div className="flex h-full min-h-0 flex-col">
      {mode === "broadcast" && !isHost && <p className="mb-2 text-xs text-white/55">Twoje pytania widzi tylko prowadzący.</p>}
      <div className="min-h-40 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {list.length === 0 && (
          <div className="grid place-items-center gap-2 py-8 text-center text-sm text-white/55">
            <MessageSquare className="text-[#C9A24A]" />
            <b className="text-[#F5EFE1]">Brak pytań</b>
            {!isHost && <span>Napisz pierwsze pytanie do prowadzącego.</span>}
          </div>
        )}
        {list.map((q) => {
          const own = q.user_id === userId;
          const isPinned = pinned?.id === q.id;
          return (
            <article key={q.id} className={`rounded-lg border p-3 ${isPinned ? "border-[#C9A24A]" : "border-white/10"} ${q.answered_at ? "opacity-75" : ""}`}>
              <div className="flex items-start gap-2">
                <Avatar name={q.display_name} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-white/50"><span className="text-[#C9A24A]">{own ? "Ty" : q.display_name}</span> · {hhmm(q.created_at)}</div>
                  <p className="mt-1 break-words text-sm">{q.content}</p>
                </div>
                {isHost && <button type="button" className="text-white/50 hover:text-red-300" aria-label="Usuń pytanie" onClick={() => run("message_delete", { target: q.id })}><Trash2 size={14} /></button>}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 pl-10">
                {canVote && (
                  <button type="button" className={ui.small + (q.voted ? " border-[#C9A24A] text-[#E6C57C]" : "")} disabled={own}
                    aria-pressed={!!q.voted} aria-label={q.voted ? "Cofnij poparcie pytania" : "Poprzyj pytanie"}
                    onClick={() => run("question_vote", { target: q.id })}>
                    <ThumbsUp size={13} /> {q.votes || 0}
                  </button>
                )}
                {!canVote && isHost && (q.votes || 0) > 0 && <span className="text-xs text-white/55">{q.votes} popiera</span>}
                {q.answered_at ? (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-300"><Check size={13} /> Omówione</span>
                ) : isHost ? (
                  <>
                    <button type="button" className={ui.small} onClick={() => { setAnswerFor(q.id); setAnswer(""); }}><MessageSquare size={13} /> Odpowiedz</button>
                    <button type="button" className={ui.small} onClick={() => sendAnswer(q.id, false)}><Check size={13} /> Omówione</button>
                  </>
                ) : null}
                {isHost && (
                  <button type="button" className={ui.small} onClick={() => run("question_pin", { target: q.id, value: !isPinned })}>
                    {isPinned ? <><PinOff size={13} /> Ukryj ze sceny</> : <><Pin size={13} /> Pokaż wszystkim</>}
                  </button>
                )}
              </div>
              {q.answer && (
                <div className="mt-2 ml-10 rounded-md border-l-2 border-[#C9A24A] bg-white/5 px-3 py-2 text-sm">
                  <b className="block text-xs text-[#C9A24A]">Prowadzący</b>{q.answer}
                </div>
              )}
              {isHost && answerFor === q.id && (
                <div className="mt-2 ml-10 space-y-2">
                  <textarea className={ui.input + " min-h-20"} value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={4000} placeholder="Twoja odpowiedź…" aria-label="Twoja odpowiedź" autoFocus />
                  <div className="flex gap-2">
                    <button type="button" className={ui.small} onClick={() => setAnswerFor(null)}>Anuluj</button>
                    <button type="button" className={ui.primary} disabled={!answer.trim()} onClick={() => sendAnswer(q.id, true)}>Wyślij odpowiedź</button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {!isHost && (
        <form className="mt-3 flex gap-2" onSubmit={ask}>
          <label className="sr-only" htmlFor="room-question">Pytanie do prowadzącego</label>
          <textarea id="room-question" rows={2} className={ui.input + " resize-none"} placeholder={muted ? "Prowadzący wyłączył Ci czat" : "Zadaj pytanie prowadzącemu"} value={draft} disabled={muted}
            onChange={(e) => setDraft(e.target.value)} maxLength={2000}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) ask(e); }} />
          <button className={ui.primary} aria-label="Wyślij pytanie" disabled={muted || !draft.trim()}><Send size={16} /></button>
        </form>
      )}
    </div>
  );
}

// Pytanie pokazane przez prowadzącego wszystkim — pasek na scenie.
export function PinnedQuestion({ pinned }) {
  if (!pinned) return null;
  return (
    <div className="rounded-xl border border-[#C9A24A]/60 bg-[#14110c] p-3 text-sm" role="status">
      <div className="text-xs uppercase tracking-wider text-[#C9A24A]">Pytanie{pinned.display_name ? ` · ${pinned.display_name}` : ""}</div>
      <p className="mt-1 text-base">{pinned.content}</p>
      {pinned.answer && <p className="mt-2 border-l-2 border-[#C9A24A] pl-3 text-[#F5EFE1]/85">{pinned.answer}</p>}
    </div>
  );
}
