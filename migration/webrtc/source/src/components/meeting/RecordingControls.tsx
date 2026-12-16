import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Circle, Square, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { createRecordingUpload, recordingId, type RecordingEventType } from "@/lib/roomRecording";
import { readRecordingPlan, recordingStep, runRecordingStep, RECORDING_STEP_MESSAGE } from "@/lib/recordingPlan";
import { resolveUploadUrl } from "@/lib/imageUtils";
import { getAppUrl } from "@/hooks/useAppUrl";
import { apiBase } from "@/lib/apiBase";

interface RecordingControlsProps {
  roomId: string;
  /** Element whose contents get recorded (presentation area). */
  targetRef: React.RefObject<HTMLElement>;
  /** Extra audio tracks to mix in (local mic + remote streams). */
  getAudioStreams?: () => MediaStream[];
  className?: string;
  /** Event the room belongs to; its recording goes to "Nagrania". */
  eventId?: string;
  eventType?: RecordingEventType;
}

const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};

/** Sends one part of a recording to the hosting, which appends it to the file. */
const sendToHosting = (id: string) => async (part: Blob, offset: number): Promise<string> => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const form = new FormData();
  form.append("id", id);
  form.append("offset", String(offset));
  form.append("chunk", part, "part.webm");
  const res = await fetch(`${apiBase() || ""}/api/recording/chunk`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success || typeof body.url !== "string") throw new Error(body?.error || `HTTP ${res.status}`);
  return body.url;
};

/**
 * REC toggle. Captures the presentation area plus mixed audio via MediaRecorder
 * and sends it to the hosting while recording, so the length is not limited.
 */
export const RecordingControls = ({ roomId, targetRef, getAudioStreams, className, eventId, eventType }: RecordingControlsProps) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const uploadRef = useRef<ReturnType<typeof createRecordingUpload> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number | null>(null);

  const cleanup = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => cleanup, [cleanup]);

  // The event was created with "Nagraj to wydarzenie": remind the host once
  useEffect(() => {
    if (!eventId || !eventType) return;
    let active = true;
    supabase.from(eventType === "meeting" ? "meetings" : "webinars").select("recording_plan").eq("id", eventId).maybeSingle()
      .then(({ data }) => {
        if (active && readRecordingPlan((data as { recording_plan?: unknown } | null)?.recording_plan).record) {
          toast.info("To wydarzenie ma być nagrane — naciśnij „Nagraj”, gdy zaczniesz.", { duration: 10000 });
        }
      });
    return () => { active = false; };
  }, [eventId, eventType]);

  const saveRecording = useCallback(async (durationSeconds: number) => {
    const upload = uploadRef.current;
    uploadRef.current = null;
    if (!upload) return;

    setIsSaving(true);
    try {
      // 1. Hosting: most of the file is already there, only the last pieces are still on the way.
      const result = await upload.finish();
      const hostedUrl = result.url ? resolveUploadUrl(result.url, await getAppUrl()) || result.url : null;
      const incomplete = !!hostedUrl && result.leftover.length > 0;
      const blob = new Blob(result.leftover, { type: "video/webm" });
      if (!hostedUrl && blob.size === 0) return;

      if (hostedUrl) {
        // Where it goes is decided by the plan chosen when the event was created
        let meetingType: string | null = null;
        let title = "";
        let planRaw: unknown = null;
        if (eventId && eventType) {
          const { data } = eventType === "meeting"
            ? await supabase.from("meetings").select("meeting_type, title, recording_plan").eq("id", eventId).maybeSingle()
            : await supabase.from("webinars").select("title, recording_plan").eq("id", eventId).maybeSingle();
          const row = (data || {}) as { meeting_type?: string | null; title?: string | null; recording_plan?: unknown };
          meetingType = row.meeting_type ?? null;
          title = row.title || "";
          planRaw = row.recording_plan;
        }
        const step = recordingStep(readRecordingPlan(planRaw), eventType, eventId, hostedUrl, meetingType, title);
        const published = step.kind !== "private" && (await runRecordingStep(step));
        await supabase
          .from("video_rooms")
          .update({ recording_url: hostedUrl, recording_size_bytes: result.sentBytes, recording_duration_seconds: durationSeconds })
          .eq("id", roomId);
        if (incomplete) toast.warning("Końcówka nagrania nie dotarła na hosting — zapisana jest część do momentu przerwy w połączeniu.");
        if (published) toast.success(RECORDING_STEP_MESSAGE[step.kind as keyof typeof RECORDING_STEP_MESSAGE]);
        else toast.warning("Nagranie zapisane na hostingu, ale nie trafiło do „Nagrania”. Dodaj je ręcznie w panelu.");
        return;
      }

      // 2. Fallback: private storage, as before.
      const path = `${roomId}/${Date.now()}_recording.webm`;
      const { error } = await supabase.storage
        .from("meeting-recordings")
        .upload(path, blob, { contentType: "video/webm" });
      if (error) throw error;

      const { error: updateError } = await supabase
        .from("video_rooms")
        .update({
          recording_url: path,
          recording_size_bytes: blob.size,
          recording_duration_seconds: durationSeconds,
        })
        .eq("id", roomId);
      if (updateError) throw updateError;

      toast.success("Nagranie zapisane (prywatnie)");
    } catch (err) {
      console.error("[Recording] save failed", err);
      toast.error("Nie udało się zapisać nagrania");
    } finally {
      setIsSaving(false);
    }
  }, [roomId, eventId, eventType]);


  const start = useCallback(async () => {
    try {
      // Screen/tab capture is the only reliable way to record arbitrary DOM.
      const display = await (navigator.mediaDevices as any).getDisplayMedia({
        video: { frameRate: 25 },
        audio: true,
      });

      const tracks = [...display.getVideoTracks()];
      const extraAudio = getAudioStreams?.() ?? [];
      const allAudio = [...display.getAudioTracks()];

      if (extraAudio.length > 0) {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const destination = ctx.createMediaStreamDestination();
        [...extraAudio, display].forEach((s) => {
          if (s.getAudioTracks().length > 0) {
            try {
              ctx.createMediaStreamSource(s).connect(destination);
            } catch {
              /* ignore unsupported stream */
            }
          }
        });
        allAudio.length = 0;
        allAudio.push(...destination.stream.getAudioTracks());
      }

      const stream = new MediaStream([...tracks, ...allAudio]);
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : "video/webm";
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
      recorderRef.current = recorder;
      const upload = createRecordingUpload(sendToHosting(recordingId(new Date(), crypto.randomUUID())));
      uploadRef.current = upload;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) upload.push(e.data);
      };
      recorder.onstop = () => {
        const duration = startedAtRef.current
          ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
          : 0;
        startedAtRef.current = null;
        cleanup();
        setIsRecording(false);
        setElapsed(0);
        saveRecording(duration);
      };

      display.getVideoTracks()[0].addEventListener("ended", () => {
        if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      });

      recorder.start(2000);
      startedAtRef.current = Date.now();
      setIsRecording(true);
      setElapsed(0);
      timerRef.current = window.setInterval(() => setElapsed((v) => v + 1), 1000);

      toast.success("Nagrywanie rozpoczęte");
    } catch (err) {
      console.error("[Recording] start failed", err);
      cleanup();
      toast.error("Nie udało się rozpocząć nagrywania");
    }
  }, [cleanup, getAudioStreams, saveRecording]);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    } else {
      cleanup();
      setIsRecording(false);
    }
  }, [cleanup]);

  return (
    <Button
      size="sm"
      variant={isRecording ? "destructive" : "secondary"}
      onClick={isRecording ? stop : start}
      disabled={isSaving}
      className={cn("gap-1.5 h-8", className)}
    >
      {isSaving ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : isRecording ? (
        <Square className="w-3.5 h-3.5 fill-current" />
      ) : (
        <Circle className="w-3.5 h-3.5 fill-red-500 text-red-500" />
      )}
      {isSaving ? "Zapisywanie..." : isRecording ? `REC ${formatTime(elapsed)}` : "REC"}
    </Button>
  );
};

export default RecordingControls;
