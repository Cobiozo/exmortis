// Stage extras of a Studio room: the button on the stage, the "Porozmawiajmy"
// invitation and what participants may do. The database repeats every rule.
import type { EventMode } from "./roomMode";

export interface RoomAction { label: string; url: string }
export interface RoomExtras {
  action: RoomAction | null;
  talkInvite: boolean;
  chat: boolean;
  questions: boolean;
  hands: boolean;
  /** Host allows full signatures in the chat; each author still decides for their own messages. */
  chatNames: boolean;
  /** I have asked the host for a talk. */
  myTalk: boolean;
  /** Number of requests — known to the host only. */
  talkCount: number | null;
}

export const DEFAULT_EXTRAS: RoomExtras = { action: null, talkInvite: false, chat: true, questions: true, hands: true, chatNames: false, myTalk: false, talkCount: null };
export const ACTION_LABEL_MAX = 38;

export const asRoomExtras = (data: unknown): RoomExtras => {
  const row = (data ?? {}) as Record<string, unknown>;
  const action = row.action as Partial<RoomAction> | null | undefined;
  return {
    action: action && typeof action.label === "string" && typeof action.url === "string" && cleanActionUrl(action.url) ? { label: action.label, url: action.url } : null,
    talkInvite: row.talk_invite === true,
    chat: row.chat !== false,
    questions: row.questions !== false,
    hands: row.hands !== false,
    chatNames: row.chat_names === true,
    myTalk: row.my_talk === true,
    talkCount: typeof row.talk_count === "number" ? row.talk_count : null,
  };
};

/** The address as it is saved: https only; a bare address gets https:// in front. Null when it is not a web address. */
export const cleanActionUrl = (raw: string | null | undefined): string | null => {
  const text = (raw || "").trim();
  if (!text || /\s/.test(text)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "https:" && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
};

export const actionProblem = (label: string, url: string): string | null => {
  const name = label.trim();
  if (!name) return "Wpisz tekst przycisku.";
  if (name.length > ACTION_LABEL_MAX) return `Tekst przycisku może mieć najwyżej ${ACTION_LABEL_MAX} znaków.`;
  if (!cleanActionUrl(url)) return "Podaj adres strony zaczynający się od https://.";
  return null;
};

export const validEmail = (value: string) => {
  const email = value.trim();
  return email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
};

/**
 * Chat signature in a webinar: the full name is shown only when the author asked for it on that
 * message and the host still allows full signatures; otherwise initials.
 */
export const signedName = (authorName: string | null | undefined, chatNames: boolean): string | null =>
  chatNames && authorName?.trim() ? authorName.trim() : null;

/** A switched-off permission never binds whoever runs the room. */
export const mayUse = (allowed: boolean, isModerator: boolean) => allowed || isModerator;

/** "Prezentacja" replaces the chat with questions; every other event type starts with the chat on. */
export const chatPresetFor = (mode: EventMode) => mode !== "presentation";

export const PAIR_MAX_PEOPLE = 2;
/** "Rozmowa 1:1" can be chosen only while at most two people are in the room. */
export const pairSwitchProblem = (peopleInRoom: number): string | null =>
  peopleInRoom > PAIR_MAX_PEOPLE ? "W pokoju jest więcej niż dwie osoby — rozmowę 1:1 można włączyć, gdy zostaniecie we dwoje." : null;

const ERRORS: Record<string, string> = {
  ACTION_INVALID: "Podaj tekst przycisku i adres zaczynający się od https://.",
  TALK_CLOSED: "Zaproszenie jest już nieaktywne.",
  EMAIL_INVALID: "Podaj poprawny adres e-mail.",
  CHAT_OFF: "Prowadzący wyłączył czat.",
  QUESTIONS_OFF: "Prowadzący wyłączył zadawanie pytań.",
  HANDS_OFF: "Prowadzący wyłączył zgłaszanie się.",
  FORBIDDEN: "Nie masz uprawnień do tej zmiany.",
};
export const extrasErrorText = (message: string | null | undefined, fallback: string) =>
  Object.entries(ERRORS).find(([code]) => (message || "").includes(code))?.[1] ?? fallback;
