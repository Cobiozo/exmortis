// Attendance list a host downloads from the room (people list → settings).
import { supabase } from "@/integrations/supabase/client";

export interface AttendanceRow {
  person_name: string;
  is_guest: boolean;
  joined_at: string | null;
  left_at: string | null;
  duration_seconds: number | null;
}

const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" }) : "";

/** Whole minutes of presence, at least 1 for anyone who was there at all. */
export const attendanceMinutes = (seconds: number | null) => (seconds && seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0);

/** A person who came back keeps the exit of the earlier visit in the saved row: an exit before the entry means "still here". */
export const exitTime = (r: Pick<AttendanceRow, "joined_at" | "left_at">) =>
  r.left_at && r.joined_at && new Date(r.left_at) <= new Date(r.joined_at) ? null : r.left_at;

/** CSV readable by Excel in Polish settings: semicolons and a BOM. */
export const attendanceCsv = (rows: AttendanceRow[]) =>
  "\uFEFF" +
  [
    ["Lp.", "Imię i nazwisko", "Rodzaj", "Wejście", "Wyjście", "Minuty"].map(cell).join(";"),
    ...rows.map((r, i) =>
      [String(i + 1), r.person_name, r.is_guest ? "Gość" : "Konto", time(r.joined_at), time(exitTime(r)), String(attendanceMinutes(r.duration_seconds))]
        .map(cell)
        .join(";"),
    ),
  ].join("\r\n");

export const attendanceFileName = (roomName: string, now = new Date()) =>
  `lista-obecnosci-${(roomName || "pokoj").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "pokoj"}-${now.toISOString().slice(0, 10)}.csv`;

/** Fetches the list and starts the download in the browser. */
export const downloadAttendance = async (roomId: string, roomName: string): Promise<"ok" | "empty" | "error"> => {
  const { data, error } = await (supabase.rpc as any)("get_room_attendance", { _room_id: roomId });
  if (error) { console.error("[room] attendance list failed", error); return "error"; }
  const rows = (data || []) as AttendanceRow[];
  if (rows.length === 0) return "empty";
  const url = URL.createObjectURL(new Blob([attendanceCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = attendanceFileName(roomName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "ok";
};
