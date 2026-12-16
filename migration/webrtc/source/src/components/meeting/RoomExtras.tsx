import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, CircleCheck, ExternalLink, EyeOff, HandHeart, Loader2, MousePointerClick, Send, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  ACTION_LABEL_MAX, DEFAULT_EXTRAS, actionProblem, asRoomExtras, cleanActionUrl, extrasErrorText, validEmail,
  type RoomAction, type RoomExtras,
} from "@/lib/roomExtras";
import { initialsOf, type RoomHostSettings } from "@/lib/roomMode";
import type { RoomStageChannel } from "./roomStageChannel";

export type ExtrasPatch = Partial<{ action: RoomAction | null; talk_invite: boolean; chat: boolean; questions: boolean; hands: boolean; chat_names: boolean }>;

/**
 * Stage button, "Porozmawiajmy" and participant permissions of a room. Everything goes through
 * checked database functions; the live channel only says "something changed".
 */
export const useRoomExtras = (roomId: string, userId: string, isModerator: boolean, stage: RoomStageChannel, enabled = true) => {
  const [extras, setExtras] = useState<RoomExtras>(DEFAULT_EXTRAS);
  const countRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_room_extras", { p_room_id: roomId, p_user_id: userId });
    if (error) return;
    const next = asRoomExtras(data);
    // The host hears about a new request even with the panel closed
    if (countRef.current !== null && next.talkCount !== null && next.talkCount > countRef.current) {
      toast.info("Nowa prośba o rozmowę — zobacz „Rozmowy”.");
    }
    countRef.current = next.talkCount;
    setExtras(next);
  }, [roomId, userId]);

  useEffect(() => {
    if (!enabled) return;
    void load();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const offReady = stage.on("ready", () => { void load(); });
    // Spread over two seconds so a big room does not ask at once
    const offExtras = stage.on("extras", () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void load(); }, isModerator ? 0 : Math.random() * 2000);
    });
    const offTalk = stage.on("talk", () => { if (isModerator) void load(); });
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      offReady();
      offExtras();
      offTalk();
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, isModerator, load, stage]);

  const update = useCallback(async (patch: ExtrasPatch) => {
    const { data, error } = await supabase.rpc("set_room_extras", { p_room_id: roomId, p_patch: patch as never });
    if (error) { toast.error(extrasErrorText(error.message, "Nie udało się zapisać ustawienia.")); return false; }
    const next = asRoomExtras(data);
    countRef.current = next.talkCount;
    setExtras(next);
    stage.send("extras", { changed: true });
    return true;
  }, [roomId, stage]);

  const requestTalk = useCallback(async (email: string) => {
    const { data, error } = await supabase.rpc("room_talk_request_add", { p_room_id: roomId, p_user_id: userId, p_email: email.trim() });
    if (error) { toast.error(extrasErrorText(error.message, "Nie udało się wysłać prośby.")); void load(); return false; }
    setExtras(asRoomExtras(data));
    stage.send("talk", { changed: true });
    return true;
  }, [load, roomId, stage, userId]);

  const cancelTalk = useCallback(async () => {
    const { data, error } = await supabase.rpc("room_talk_request_cancel", { p_room_id: roomId, p_user_id: userId });
    if (error) { toast.error("Nie udało się wycofać prośby."); return false; }
    setExtras(asRoomExtras(data));
    stage.send("talk", { changed: true });
    return true;
  }, [roomId, stage, userId]);

  return { extras, update, requestTalk, cancelTalk, reload: load };
};

const Panel = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => (
  <>
    <button type="button" className="eq-poll-backdrop" aria-label={`Zamknij: ${title}`} onClick={onClose} />
    <div className="eq-poll eq-extra" role="dialog" aria-label={title}>
      <div className="eq-poll-head">
        <b>{title}</b>
        <button type="button" aria-label="Zamknij" onClick={onClose}><X className="h-4 w-4" /></button>
      </div>
      {children}
    </div>
  </>
);

const Tip = ({ icon, children }: { icon?: ReactNode; children: ReactNode }) => (
  <p className="eq-extra-tip">{icon}<span>{children}</span></p>
);

interface PanelProps { open: boolean; onOpenChange: (open: boolean) => void }

/** Host: the button shown to everyone on the stage. */
export const RoomActionPanel = ({ open, onOpenChange, action, onSave }: PanelProps & {
  action: RoomAction | null;
  onSave: (action: RoomAction | null) => Promise<boolean>;
}) => {
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) { setLabel(action?.label ?? "Pobierz materiał"); setUrl(action?.url ?? ""); }
  }, [open, action]);
  if (!open) return null;
  const problem = actionProblem(label, url);
  const save = async (next: RoomAction | null) => {
    setBusy(true);
    const ok = await onSave(next);
    setBusy(false);
    if (ok) onOpenChange(false);
  };
  return (
    <Panel title="Przycisk na scenie" onClose={() => onOpenChange(false)}>
      <form className="eq-poll-form" onSubmit={(e) => { e.preventDefault(); if (!problem && !busy) void save({ label: label.trim(), url: cleanActionUrl(url)! }); }}>
        <label>
          <span>Tekst przycisku</span>
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={ACTION_LABEL_MAX} autoFocus />
        </label>
        <label>
          <span>Adres strony lub materiału</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} maxLength={2000} inputMode="url" placeholder="https://" />
        </label>
        {url.trim() && label.trim() && problem && <p className="eq-extra-error">{problem}</p>}
        <button type="submit" className="eq-poll-primary" disabled={!!problem || busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MousePointerClick className="h-4 w-4" />} Pokaż na scenie
        </button>
        {action && (
          <button type="button" className="eq-poll-link" disabled={busy} onClick={() => void save(null)}>
            <X className="h-4 w-4" /> Usuń przycisk
          </button>
        )}
      </form>
      <Tip>Przycisk zobaczą wszyscy w pokoju. Otwiera adres w nowej karcie.</Tip>
    </Panel>
  );
};

interface TalkRequest { id: string; name: string; email: string; created_at: string }

/** Host: the invitation switch and the private list of people who asked for a talk. */
export const RoomTalkInbox = ({ open, onOpenChange, roomId, invite, count, onToggleInvite }: PanelProps & {
  roomId: string;
  invite: boolean;
  count: number | null;
  onToggleInvite: (on: boolean) => Promise<boolean>;
}) => {
  const [requests, setRequests] = useState<TalkRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_room_talk_requests", { p_room_id: roomId });
    if (!error) setRequests((data as TalkRequest[]) ?? []);
  }, [roomId]);
  useEffect(() => { if (open) void load(); }, [open, count, load]);
  if (!open) return null;
  const dismiss = async (id: string) => {
    const { error } = await supabase.rpc("room_talk_request_dismiss", { p_id: id });
    if (error) { toast.error("Nie udało się usunąć zgłoszenia."); return; }
    setRequests((list) => list.filter((item) => item.id !== id));
  };
  return (
    <Panel title="Prośby o rozmowę" onClose={() => onOpenChange(false)}>
      <Tip icon={<HandHeart className="h-4 w-4" />}>
        Zaproś uczestników do rozmowy po spotkaniu. Na scenie pojawi się przycisk „Porozmawiajmy”. Tylko Ty zobaczysz zgłoszenia.
      </Tip>
      <button
        type="button"
        className={cn("eq-poll-primary", invite && "eq-extra-quiet")}
        disabled={busy}
        onClick={async () => { setBusy(true); await onToggleInvite(!invite); setBusy(false); }}
      >
        {invite ? <EyeOff className="h-4 w-4" /> : <HandHeart className="h-4 w-4" />} {invite ? "Ukryj zaproszenie" : "Pokaż zaproszenie"}
      </button>
      <h3 className="eq-extra-section">Prywatne zgłoszenia · {requests.length}</h3>
      {requests.length ? (
        <ul className="eq-extra-list">
          {requests.map((request) => (
            <li key={request.id}>
              <div>
                <strong>{request.name}</strong>
                <a href={`mailto:${request.email}`}>{request.email}</a>
              </div>
              <small>{new Date(request.created_at).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}</small>
              <button type="button" aria-label={`Usuń zgłoszenie: ${request.name}`} onClick={() => void dismiss(request.id)}><X className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="eq-poll-note">Tutaj zobaczysz osoby, które poproszą Cię o kontakt.</p>
      )}
      <Tip>Zgłoszenia zapisują się także w „Moich poleceniach”.</Tip>
    </Panel>
  );
};

/** Participant: asks the host for a talk, or withdraws the request. */
export const RoomTalkForm = ({ open, onOpenChange, extras, hostName, onSubmit, onCancel }: PanelProps & {
  extras: RoomExtras;
  hostName?: string;
  onSubmit: (email: string) => Promise<boolean>;
  onCancel: () => Promise<boolean>;
}) => {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open || extras.myTalk) return;
    let alive = true;
    // A signed-in person gets their own address filled in; it can be changed
    void supabase.auth.getSession().then(({ data }) => {
      const own = data.session?.user?.email;
      if (alive && own) setEmail((current) => current || own);
    });
    return () => { alive = false; };
  }, [open, extras.myTalk]);
  if (!open) return null;
  const close = () => onOpenChange(false);

  if (extras.myTalk) {
    return (
      <Panel title="Prośba o rozmowę" onClose={close}>
        <Tip icon={<CircleCheck className="h-4 w-4" />}>Prośba trafiła do osoby prowadzącej. Możesz ją wycofać do chwili opuszczenia pokoju.</Tip>
        <Tip>Wycofanie usuwa zgłoszenie z pokoju. Prowadzący mógł już zapisać Twój adres.</Tip>
        <button type="button" className="eq-poll-primary" onClick={close}><Check className="h-4 w-4" /> Gotowe</button>
        <button type="button" className="eq-poll-link" disabled={busy} onClick={async () => { setBusy(true); const ok = await onCancel(); setBusy(false); if (ok) { toast.success("Prośba wycofana"); close(); } }}>
          <X className="h-4 w-4" /> Wycofaj prośbę
        </button>
      </Panel>
    );
  }
  if (!extras.talkInvite) {
    return (
      <Panel title="Porozmawiajmy" onClose={close}>
        <p className="eq-poll-note">Zaproszenie jest już nieaktywne.</p>
      </Panel>
    );
  }
  const ok = validEmail(email);
  return (
    <Panel title="Porozmawiajmy" onClose={close}>
      <div className="eq-extra-lead">
        <HandHeart className="h-8 w-8" />
        <div><b>Interesuje Cię współpraca?</b><p>Poproś o indywidualną rozmowę po spotkaniu.</p></div>
      </div>
      <form
        className="eq-poll-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok || busy) return;
          setBusy(true);
          const sent = await onSubmit(email);
          setBusy(false);
          if (sent) toast.success("Prośba wysłana do prowadzącego");
        }}
      >
        <label>
          <span>Twój e-mail do kontaktu</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} inputMode="email" autoComplete="email" placeholder="adres@example.com" required />
        </label>
        <Tip icon={<ShieldCheck className="h-4 w-4" />}>
          Wyślesz swoją nazwę i adres e-mail tylko do prowadzącego{hostName ? ` (${hostName})` : ""}. Prośba nie pojawi się na czacie. Możesz ją wycofać.
        </Tip>
        <button type="submit" className="eq-poll-primary" disabled={!ok || busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Poproś o kontakt
        </button>
        <button type="button" className="eq-poll-link" onClick={close}><X className="h-4 w-4" /> Wróć do spotkania</button>
      </form>
    </Panel>
  );
};

const Switch = ({ label, hint, on, onChange, disabled }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className="eq-switch" onClick={() => onChange(!on)}>
    <span><b>{label}</b>{hint && <small>{hint}</small>}</span>
    <i aria-hidden />
  </button>
);

/** Host: what participants see and may do. Participant: how they are shown to others. */
export const RoomPrivacyPanel = ({ open, onOpenChange, isModerator, extras, onChange, webinar, peopleVisible, onTogglePeopleVisible, hostSettings, countVisible, displayName, signName = false, onSignName }: PanelProps & {
  isModerator: boolean;
  extras: RoomExtras;
  onChange: (patch: ExtrasPatch) => Promise<boolean>;
  /** Webinar-like room: participants see initials and no people list unless switched on. */
  webinar: boolean;
  peopleVisible?: boolean;
  onTogglePeopleVisible?: (value: boolean) => void;
  hostSettings?: RoomHostSettings;
  countVisible?: boolean;
  displayName: string;
  /** Participant: sign my new chat messages with my full name. */
  signName?: boolean;
  onSignName?: (on: boolean) => void;
}) => {
  if (!open) return null;
  const close = () => onOpenChange(false);
  const signing = webinar && extras.chatNames && signName;

  if (!isModerator) {
    return (
      <Panel title="Twoja prywatność" onClose={close}>
        <div className="eq-extra-lead">
          <span className="eq-extra-ava">{initialsOf(displayName)}</span>
          <div><b>{webinar && !signing ? initialsOf(displayName) : displayName}</b><p>Tak podpiszemy Twoje wiadomości</p></div>
        </div>
        {webinar && extras.chatNames && onSignName && (
          <Switch label="Podpisuj mnie imieniem i nazwiskiem" hint="Dotyczy nowych wiadomości." on={signName} onChange={onSignName} />
        )}
        {webinar && !extras.chatNames && (
          <Tip icon={<ShieldCheck className="h-4 w-4" />}>
            Inni uczestnicy widzą tylko inicjały autora. Nie podawaj w treści danych, po których można Cię poznać. Prowadzący widzi listę osób.
          </Tip>
        )}
        <h3 className="eq-extra-section">Widok uczestnika</h3>
        <dl className="eq-extra-facts">
          <dt>Lista osób</dt><dd>{!webinar || peopleVisible ? "Widoczna" : "Ukryta"}</dd>
          <dt>Liczba osób</dt><dd>{!webinar || peopleVisible || countVisible ? "Widoczna" : "Ukryta"}</dd>
          <dt>Czat</dt><dd>{extras.chat ? "Włączony" : "Wyłączony"}</dd>
          <dt>Pytania</dt><dd>{extras.questions ? "Włączone" : "Wyłączone"}</dd>
          <dt>Zgłaszanie się</dt><dd>{extras.hands ? "Włączone" : "Wyłączone"}</dd>
        </dl>
        <button type="button" className="eq-poll-primary" onClick={close}><Check className="h-4 w-4" /> Rozumiem</button>
      </Panel>
    );
  }

  const hidden = webinar && !peopleVisible && !hostSettings?.countVisible && !extras.chatNames;
  return (
    <Panel title="Prywatność i uprawnienia" onClose={close}>
      {webinar && (
        <div className="eq-extra-summary">
          <ShieldCheck className="h-5 w-5" />
          <div>
            <b>{hidden ? "Publiczność jest ukryta" : "Widoczność niestandardowa"}</b>
            <small>{extras.chatNames ? "Pełne dane tylko za zgodą autora." : "Na czacie widać tylko inicjały uczestników."}</small>
          </div>
          {!hidden && (
            <button type="button" onClick={() => { onTogglePeopleVisible?.(false); hostSettings?.onChange("count_visible", false); if (extras.chatNames) void onChange({ chat_names: false }); }}>Ukryj wszystko</button>
          )}
        </div>
      )}
      {webinar && (onTogglePeopleVisible || hostSettings) && (
        <>
          <h3 className="eq-extra-section">Co widzą uczestnicy</h3>
          {onTogglePeopleVisible && (
            <Switch label="Lista uczestników" hint="Lista pozwala policzyć osoby nawet bez licznika." on={!!peopleVisible} onChange={onTogglePeopleVisible} />
          )}
          {hostSettings && (
            <Switch label="Liczba uczestników" on={hostSettings.countVisible} onChange={(on) => hostSettings.onChange("count_visible", on)} />
          )}
          <Switch label="Pełne podpisy na czacie" hint="Autor decyduje osobno. Starsze wpisy zachowują inicjały." on={extras.chatNames} onChange={(on) => void onChange({ chat_names: on })} />
        </>
      )}
      <h3 className="eq-extra-section">Co mogą robić</h3>
      <Switch label="Pisać na czacie" on={extras.chat} onChange={(on) => void onChange({ chat: on })} />
      <Switch label="Zadawać pytania" on={extras.questions} onChange={(on) => void onChange({ questions: on })} />
      <Switch label="Zgłaszać się do głosu" hint="Wyłączenie opuszcza podniesione ręce." on={extras.hands} onChange={(on) => void onChange({ hands: on })} />
      {hostSettings && !webinar && (
        <>
          <Switch label="Samodzielnie włączać mikrofon" on={!hostSettings.micsLocked} onChange={(on) => hostSettings.onChange("mics_locked", !on)} />
          <Switch label="Samodzielnie włączać kamerę" on={!hostSettings.camerasLocked} onChange={(on) => hostSettings.onChange("cameras_locked", !on)} />
        </>
      )}
      <Tip>Te ustawienia nie dotyczą prowadzącego ani współprowadzących.</Tip>
      <button type="button" className="eq-poll-primary" onClick={close}><Check className="h-4 w-4" /> Gotowe</button>
    </Panel>
  );
};

/** On the stage: the host's button and the way in to "Porozmawiajmy". */
export const RoomStageChips = ({ extras, isModerator, live, onOpenTalk, children }: {
  extras: RoomExtras;
  isModerator: boolean;
  /** The invitation is offered only while the event is running. */
  live: boolean;
  onOpenTalk: () => void;
  children?: ReactNode;
}) => {
  const talk = !isModerator && (extras.myTalk || (extras.talkInvite && live));
  return (
    <div className="eq-chips">
      {children}
      {extras.action && (
        <a className="eq-poll-chip" href={extras.action.url} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="h-4 w-4" /> {extras.action.label}
        </a>
      )}
      {talk && (
        <button type="button" className={cn("eq-poll-chip", extras.myTalk && "eq-chip-done")} onClick={onOpenTalk}>
          {extras.myTalk ? <CircleCheck className="h-4 w-4" /> : <HandHeart className="h-4 w-4" />} {extras.myTalk ? "Wysłano prośbę" : "Porozmawiajmy"}
        </button>
      )}
    </div>
  );
};
