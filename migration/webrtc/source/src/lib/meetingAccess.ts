/**
 * Shared meeting visibility + phase helpers.
 * Single source of truth so lists, info page, room and invite pages agree.
 * Mirrors src/lib/webinarAccess.ts.
 */

export const DEFAULT_MEETING_DURATION_MIN = 60;

/** Grace period after the scheduled end during which a meeting is still joinable. */
export const MEETING_END_BUFFER_MIN = 60;

export type MeetingPhase = "upcoming" | "live" | "past";

export interface MeetingLike {
  id?: string;
  scheduled_date: string;
  duration_minutes?: number | null;
  ended_at?: string | null;
  created_by?: string | null;
  meeting_type?: string | null;
  is_open_registration?: boolean | null;
  video_room_status?: string | null;
  target_roles?: string[] | null;
  target_user_ids?: string[] | null;
  target_team_leader_ids?: string[] | null;
  team_leader_id?: string | null;
  is_team_only?: boolean | null;
}

export interface MeetingViewer {
  userId?: string | null;
  roles?: string[];
  teamLeaderId?: string | null;
  registeredIds?: Set<string>;
}

/** Upcoming / live / past — one rule for the whole app (UTC-safe). */
export const getMeetingPhase = (m: MeetingLike, now: Date = new Date()): MeetingPhase => {
  if (m.ended_at) return "past";
  if (m.video_room_status === "live") return "live";

  const start = Date.parse(m.scheduled_date);
  if (!Number.isFinite(start)) return "upcoming";

  const end =
    start +
    ((m.duration_minutes || DEFAULT_MEETING_DURATION_MIN) + MEETING_END_BUFFER_MIN) * 60_000;
  const ts = now.getTime();

  if (ts < start) return "upcoming";
  if (ts < end) return "live";
  return "past";
};

export const isMeetingLive = (m: MeetingLike, now?: Date) => getMeetingPhase(m, now) === "live";
export const isMeetingPast = (m: MeetingLike, now?: Date) => getMeetingPhase(m, now) === "past";

/** Meeting is still joinable (not explicitly ended and not long past). */
export const canJoinMeeting = (m: MeetingLike, now?: Date) => getMeetingPhase(m, now) !== "past";

/** Does this meeting target anybody in particular? */
export const hasMeetingTargeting = (m: MeetingLike) =>
  !!m.team_leader_id ||
  m.is_team_only === true ||
  (Array.isArray(m.target_user_ids) && m.target_user_ids.length > 0) ||
  (Array.isArray(m.target_roles) && m.target_roles.length > 0) ||
  (Array.isArray(m.target_team_leader_ids) && m.target_team_leader_ids.length > 0);

/**
 * Can the viewer see this meeting at all?
 * Admins and the author always can. International meetings are admin-only.
 * Everyone else needs no targeting, being targeted, or an existing registration.
 */
export const canSeeMeeting = (m: MeetingLike, viewer: MeetingViewer): boolean => {
  const roles = viewer.roles || [];
  const isAdmin = roles.includes("admin");
  if (isAdmin) return true;
  if (viewer.userId && m.created_by === viewer.userId) return true;
  if (m.meeting_type === "international") return false;
  if (m.id && viewer.registeredIds?.has(m.id)) return true;

  if (!hasMeetingTargeting(m)) return true;
  if (!viewer.userId) return !!m.is_open_registration;

  if (m.team_leader_id === viewer.userId) return true;
  if (Array.isArray(m.target_user_ids) && m.target_user_ids.includes(viewer.userId)) return true;
  if (Array.isArray(m.target_roles) && m.target_roles.some((r) => roles.includes(r))) return true;
  if (
    Array.isArray(m.target_team_leader_ids) &&
    viewer.teamLeaderId &&
    m.target_team_leader_ids.includes(viewer.teamLeaderId)
  )
    return true;
  if (m.is_team_only && m.team_leader_id && viewer.teamLeaderId === m.team_leader_id) return true;

  return false;
};

/* ---------- Guest access (invite links, no account) ---------- */

const GUEST_KEY = "meeting_guest_registrations";

type GuestEntry = { email: string; name: string };
type GuestMap = Record<string, GuestEntry>;

const readGuestMap = (): GuestMap => {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY) || "{}");
  } catch {
    return {};
  }
};

export const rememberMeetingGuest = (meetingId: string, email: string, name: string) => {
  try {
    const map = readGuestMap();
    map[meetingId] = { email: email.trim().toLowerCase(), name: name.trim() };
    localStorage.setItem(GUEST_KEY, JSON.stringify(map));
  } catch {
    /* storage unavailable — ignore */
  }
};

export const getMeetingGuest = (meetingId: string): GuestEntry | null =>
  readGuestMap()[meetingId] || null;
