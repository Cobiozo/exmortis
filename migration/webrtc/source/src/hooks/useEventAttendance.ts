import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClientIp } from "./useClientIp";

type EventType = "webinar" | "meeting";

interface UseEventAttendanceProps {
  eventId: string | undefined;
  eventType: EventType;
  userEmail?: string;
  enabled?: boolean;
}

const TABLE_MAP: Record<EventType, "webinar_attendance" | "meeting_attendance"> = {
  webinar: "webinar_attendance",
  meeting: "meeting_attendance",
};

const FK_MAP: Record<EventType, string> = {
  webinar: "webinar_id",
  meeting: "meeting_id",
};

const RPC_MAP: Record<EventType, string> = {
  webinar: "increment_attendance_duration",
  meeting: "increment_meeting_attendance_duration",
};

export const useEventAttendance = ({
  eventId,
  eventType,
  userEmail,
  enabled = true,
}: UseEventAttendanceProps) => {
  const [attendanceId, setAttendanceId] = useState<string | null>(null);
  const { clientIp } = useClientIp();
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const hasTrackedRef = useRef(false);
  const sessionTokenRef = useRef<string | null>(null);

  const table = TABLE_MAP[eventType];
  const fk = FK_MAP[eventType];
  const rpc = RPC_MAP[eventType];

  const trackEntry = useCallback(async () => {
    if (!eventId || hasTrackedRef.current || !enabled) return;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      sessionTokenRef.current = session?.access_token ?? null;
      const userId = session?.user?.id;
      const email = session?.user?.email || userEmail || "unknown";

      // For webinars, use typed API; for meetings use raw query to avoid type errors
      // (meeting_attendance not yet in generated types)
      if (eventType === "webinar") {
        // Jedna funkcja w bazie dla kont i gości: zapisuje obecność, historię udziału i bazę kontaktów.
        const { data: id, error } = await (supabase.rpc as any)("record_webinar_entry", {
          p_webinar_id: eventId,
          p_email: userId ? null : (userEmail || null),
          p_ip: clientIp || null,
        });
        if (error) {
          console.error("Error creating webinar attendance:", error);
          return;
        }
        if (id) {
          setAttendanceId(id as string);
          hasTrackedRef.current = true;
        }
      } else {
        // meeting_attendance — use raw REST calls via supabase.from with type cast
        const sb = supabase as any;

        if (userId) {
          const { data: existing } = await sb
            .from("meeting_attendance")
            .select("id, is_present")
            .eq("meeting_id", eventId)
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (existing) {
            if (!existing.is_present) {
              await sb
                .from("meeting_attendance")
                .update({ is_present: true, joined_at: new Date().toISOString() })
                .eq("id", existing.id);
            }
            setAttendanceId(existing.id);
            hasTrackedRef.current = true;
            return;
          }
        }

        const { data: existingByEmail } = await sb
          .from("meeting_attendance")
          .select("id, is_present")
          .eq("meeting_id", eventId)
          .eq("email", email)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (existingByEmail) {
          if (!existingByEmail.is_present) {
            await sb
              .from("meeting_attendance")
              .update({ is_present: true, joined_at: new Date().toISOString() })
              .eq("id", existingByEmail.id);
          }
          setAttendanceId(existingByEmail.id);
          hasTrackedRef.current = true;
          return;
        }

        const { data: attendance, error } = await sb
          .from("meeting_attendance")
          .insert({
            meeting_id: eventId,
            user_id: userId || null,
            email,
            ip_address: clientIp,
            joined_at: new Date().toISOString(),
            is_present: true,
          })
          .select("id")
          .single();

        if (error) {
          console.error("Error creating meeting attendance:", error);
          return;
        }
        if (attendance) {
          setAttendanceId(attendance.id);
          hasTrackedRef.current = true;
        }
      }
    } catch (error) {
      console.error(`Error tracking ${eventType} attendance:`, error);
    }
  }, [eventId, clientIp, userEmail, enabled, eventType]);

  // Heartbeat
  useEffect(() => {
    if (!attendanceId) return;

    const updateDuration = async () => {
      try {
        await (supabase.rpc as any)(rpc, {
          p_attendance_id: attendanceId,
          p_seconds: 60,
        });
      } catch (error) {
        console.error(`Error updating ${eventType} attendance duration:`, error);
      }
    };

    intervalRef.current = setInterval(updateDuration, 60000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [attendanceId, rpc, eventType]);

  // Track leave
  useEffect(() => {
    if (!attendanceId) return;
    let isActive = true;

    const isWebinar = eventType === "webinar";
    const handleLeave = async () => {
      if (!isActive) return;
      try {
        if (isWebinar) await (supabase.rpc as any)("record_webinar_leave", { p_attendance_id: attendanceId });
        else await (supabase as any)
          .from(table)
          .update({ left_at: new Date().toISOString(), is_present: false })
          .eq("id", attendanceId);
      } catch (error) {
        console.error(`Error updating ${eventType} attendance on leave:`, error);
      }
    };

    const handleBeforeUnload = () => {
      const base = import.meta.env.VITE_SUPABASE_URL;
      const url = isWebinar ? `${base}/rest/v1/rpc/record_webinar_leave` : `${base}/rest/v1/${table}?id=eq.${attendanceId}`;
      try {
        fetch(url, {
          method: isWebinar ? 'POST' : 'PATCH',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            'Prefer': 'return=minimal',
            'Authorization': `Bearer ${sessionTokenRef.current || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify(isWebinar ? { p_attendance_id: attendanceId } : { left_at: new Date().toISOString(), is_present: false }),
        });
      } catch { /* best-effort */ }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    const handleVisibilityChange = () => {
      if (!isActive) return;
      if (document.visibilityState === "hidden") {
        handleLeave();
      } else if (document.visibilityState === "visible") {
        if (isWebinar) {
          (supabase.rpc as any)("record_webinar_entry", { p_webinar_id: eventId, p_email: userEmail || null, p_ip: null, p_resume: true }).then(() => {}, () => {});
        } else {
          (supabase as any)
            .from(table)
            .update({ is_present: true, joined_at: new Date().toISOString() })
            .eq("id", attendanceId)
            .then(() => {}, () => {});
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isActive = false;
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      handleLeave();
    };
  }, [attendanceId, table, eventType, eventId, userEmail]);

  // Auto-track on mount — don't wait for clientIp (it's optional)
  useEffect(() => {
    if (enabled && eventId) {
      trackEntry();
    }
  }, [enabled, eventId, trackEntry]);

  return { attendanceId };
};
