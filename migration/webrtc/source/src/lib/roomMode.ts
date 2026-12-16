// "Typ wydarzenia" of a meeting room and the rule for who sees whose name.
// Meeting: everyone sees full names. Webinar: a participant sees only initials
// of other participants, and neither the people list nor their number unless
// the host switches it on; the host is always shown with the full name.

export type EventMode = "webinar" | "meeting" | "edu" | "workshop" | "presentation" | "pair";
/** Technical room type used by the room code: "broadcast" = webinar, "webinar" = meeting. */
export type RoomKind = "broadcast" | "webinar";

export const EDU_MAX_PARTICIPANTS = 40;

export const EVENT_MODES: { id: EventMode; label: string; description: string; limits: string; studioOnly?: boolean }[] = [
  { id: "webinar", label: "Webinar", description: "Uczestnicy oglądają i piszą na czacie. Nie widzą nazwisk innych osób.", limits: "Widzowie: bez ustawionego limitu · kamera i mikrofon: tylko prowadzący" },
  { id: "meeting", label: "Spotkanie", description: "Każdy może włączyć kamerę i mikrofon. Wszyscy widzą imiona i nazwiska.", limits: "Osoby: bez ustawionego limitu · kamera i mikrofon: każdy (prowadzący może je zablokować)" },
  { id: "edu", label: "Tryb Edu", description: "Do 40 uczestników. Uczestnicy są wyciszeni i nie widzą siebie nawzajem; partnerzy widzą wszystkich i udzielają głosu każdemu osobno.", limits: `Uczestnicy: do ${EDU_MAX_PARTICIPANTS} · kamery uczestników widzą tylko partnerzy · mikrofon po udzieleniu głosu` },
  { id: "workshop", label: "Warsztaty", description: "Rozmowa, wspólna tablica i ankiety. Wszyscy widzą imiona i nazwiska.", limits: "Osoby: bez ustawionego limitu · kamera i mikrofon: każdy (prowadzący może je zablokować)", studioOnly: true },
  { id: "presentation", label: "Prezentacja", description: "Skupienie na slajdach. Pytania zamiast czatu, uczestnicy nie widzą siebie nawzajem.", limits: "Widzowie: bez ustawionego limitu · kamera i mikrofon: tylko prowadzący · czat wyłączony", studioOnly: true },
  { id: "pair", label: "Rozmowa 1:1", description: "Dwie osoby z kamerami i prywatna rozmowa. Trzecia osoba nie wejdzie do pokoju.", limits: "Osoby: 2 · kamera i mikrofon: obie osoby", studioOnly: true },
];

/** Event types offered to the host: the three newer ones exist only in the Studio look. */
export const eventModesFor = (studio: boolean) => EVENT_MODES.filter((m) => studio || !m.studioOnly);

/** Room type to run: the host's choice when there is one, otherwise the page's default. */
export const roomKindFor = (mode: string | null | undefined, fallback: RoomKind): RoomKind =>
  mode === "webinar" || mode === "presentation" ? "broadcast"
    : mode === "meeting" || mode === "edu" || mode === "workshop" || mode === "pair" ? "webinar" : fallback;

export const modeOfRoomKind = (kind: RoomKind): EventMode => (kind === "broadcast" ? "webinar" : "meeting");

/** Event type shown to the host: the saved choice, otherwise the one the page started with. */
export const eventModeOf = (mode: string | null | undefined, kind: RoomKind): EventMode =>
  EVENT_MODES.some((m) => m.id === mode) ? (mode as EventMode) : modeOfRoomKind(kind);

// ── Tryb Edu ──
// Up to 40 participants; only the partner side (host, moderators, admins,
// leaders, partners) sees everyone; participants do not see each other, are
// muted, and speak only after a partner gives them voice, one by one.
export const STAFF_ROLES = ["admin", "lider", "partner"];
export const isStaffRole = (roles: string[]) => roles.some((r) => STAFF_ROLES.includes(r));

export interface EduPerson { is_host?: boolean | null; is_staff?: boolean | null; is_speaker?: boolean | null }
const onPartnerSide = (p: EduPerson) => !!p.is_host || !!p.is_staff;

/** May the microphone be switched on? Outside Edu always; in Edu partners and people given voice. */
/** A moderator silenced me only when my saved row goes from "unmuted" to "muted"; a row that was saved
 *  muted all along (as it is on entering) is not a moderator's decision. */
export const forcedMute = (savedBefore: boolean | null, savedNow: boolean) => savedBefore === false && savedNow === true;

export const canUnmute = (edu: boolean, staff: boolean, givenVoice: boolean) => !edu || staff || givenVoice;

/** People an Edu viewer may see: a partner sees everyone, a participant only partners and whoever has the voice. */
export const eduVisiblePeople = <T extends EduPerson>(people: T[], viewerIsStaff: boolean): T[] =>
  viewerIsStaff ? people : people.filter((p) => onPartnerSide(p) || !!p.is_speaker);

/**
 * Are two people in an Edu room connected to each other at all? Yes when one
 * of them is on the partner side or has the voice; two silent participants
 * never exchange picture or sound. An unknown person is let through.
 */
export const eduPeerAllowed = (me: { staff: boolean; givenVoice: boolean }, peer: EduPerson | undefined): boolean =>
  me.staff || me.givenVoice || !peer || onPartnerSide(peer) || !!peer.is_speaker;

/** Names of other participants are limited to initials only in a webinar. */
export const namesLimited = (kind: RoomKind) => kind === "broadcast";

export const initialsOf = (name: string | null | undefined): string =>
  (name || "")
    .replace(/[&\-_#@.!?'"()]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "??";

export interface ViewerPerson { id: string; label: string; isHost: boolean }

/**
 * People list a webinar participant may see: nothing unless the host switched
 * the list on; then initials of participants and the full name of the host.
 */
export const peopleForViewer = (
  people: { user_id: string; display_name: string | null; is_host?: boolean | null }[],
  listVisible: boolean,
): ViewerPerson[] =>
  listVisible
    ? people.map((p) => ({
        id: p.user_id,
        label: p.is_host ? p.display_name || "Prowadzący" : initialsOf(p.display_name),
        isHost: !!p.is_host,
      }))
    : [];


// ── Tryb prywatny ──
// The host is alone in the room (room status "waiting"); participants wait
// outside and are neither connected nor shown anything until the host resumes.
export const PRIVATE_MODE = {
  label: "Tryb prywatny",
  description: "Uczestnicy czekają w poczekalni. Nie widzą i nie słyszą prowadzącego, dopóki nie wznowi wydarzenia.",
};

/** A participant must stay outside the room while the host keeps it private. */
export const heldOutside = (isHost: boolean, roomStatus: string | null | undefined) => !isHost && roomStatus === "waiting";


// ── Blokady prowadzącego (każdy typ wydarzenia) ──
// The host may lock microphones and cameras of participants. The host,
// moderators and admins are never locked; a person given the voice may unmute.
export const micLockedFor = (locked: boolean, moderator: boolean, givenVoice: boolean) => locked && !moderator && !givenVoice;
export const cameraLockedFor = (locked: boolean, moderator: boolean) => locked && !moderator;

/** Number of people a webinar participant may see: nothing unless the host switched the count on. */
export const countForViewer = (count: number, visible: boolean): number | null => (visible ? count : null);

export type RoomSettingKey = "count_visible" | "mics_locked" | "cameras_locked";
/** Host panel in the people list: switches and one-click actions. */
export interface RoomHostSettings {
  countVisible: boolean;
  micsLocked: boolean;
  camerasLocked: boolean;
  /** Count switch is offered only where participants do not see people anyway (webinar). */
  showCountSwitch: boolean;
  onChange: (key: RoomSettingKey, value: boolean) => void;
  onCamerasOffAll: () => void;
  onDownloadAttendance: () => void;
  /** People holding the co-host role in this room. */
  cohostIds?: string[];
  /** Present only for whoever may appoint co-hosts (the host). */
  onSetCohost?: (userId: string, on: boolean) => void;
}


// ── Współprowadzący ──
// The host appoints co-hosts (video_rooms.moderator_ids, RPC set_room_cohost).
// A co-host presents and manages people; ending the event, its type, private
// mode, recording and appointing others stay with the host. The database
// repeats these limits (video_rooms_cohost_guard, slide policies).
export const isCohostOf = (cohostIds: string[] | null | undefined, userId: string | null | undefined, hostId: string | null | undefined) =>
  !!userId && userId !== hostId && !!cohostIds?.includes(userId);

export interface RoomPowers {
  canPresent: boolean; canManagePeople: boolean; canEndEvent: boolean;
  canChangeMode: boolean; canAppointCohost: boolean; canRecord: boolean;
}
export const roomPowers = (o: { isHost: boolean; isCohost: boolean }): RoomPowers => {
  const manages = o.isHost || o.isCohost;
  return { canPresent: manages, canManagePeople: manages, canEndEvent: o.isHost, canChangeMode: o.isHost, canAppointCohost: o.isHost, canRecord: o.isHost };
};

/** Whose shared screen everyone watches: the host's first, then a co-host's. */
export const screenSharerId = (
  people: { user_id: string; is_screen_sharing?: boolean | null }[],
  hostId: string | null | undefined,
  cohostIds: string[],
): string | null => {
  const sharing = (id: string) => !!people.find((p) => p.user_id === id)?.is_screen_sharing;
  if (hostId && sharing(hostId)) return hostId;
  return cohostIds.find(sharing) ?? null;
};

export const COHOST_ERRORS: Record<string, string> = {
  COHOST_NEEDS_ACCOUNT: "Współprowadzącym może zostać tylko osoba z kontem.",
  COHOST_NOT_IN_ROOM: "Ta osoba nie jest już w pokoju.",
  FORBIDDEN: "Współprowadzących ustawia tylko prowadzący.",
};
export const cohostErrorText = (message: string | null | undefined) =>
  Object.entries(COHOST_ERRORS).find(([code]) => (message || "").includes(code))?.[1] ?? "Nie udało się zmienić roli współprowadzącego.";
