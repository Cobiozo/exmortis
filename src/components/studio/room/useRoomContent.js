import { useCallback, useEffect, useRef, useState } from "react";
import { contentFits } from "./roomKit";

// Treść sceny (slajdy, film YouTube, tablica) — prowadzący zmienia ją u siebie od razu, a do uczestników
// idzie akcją „content” (video_rooms.studio_content). Wysyłki idą po kolei; gdy prowadzący zmienia szybko
// (rysowanie, przewijanie slajdów), wysyłana jest tylko ostatnia wersja.
export default function useRoomContent({ isHost, action, remote }) {
  const [local, setLocal] = useState(undefined);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const busy = useRef(false);
  const actionRef = useRef(action);
  actionRef.current = action;

  // Prowadzący po ponownym wejściu zaczyna od tego, co jest w pokoju.
  useEffect(() => {
    if (isHost && local === undefined && remote !== undefined && remote !== null) setLocal(remote);
  }, [isHost, local, remote]);

  const flush = useCallback(async () => {
    if (busy.current || !pending.current) return;
    busy.current = true;
    const next = pending.current;
    pending.current = null;
    try {
      await actionRef.current("content", { content: next });
      setError("");
    } catch (e) {
      setError(e?.message || "Nie udało się wysłać treści sceny.");
    } finally {
      busy.current = false;
      if (pending.current) flush();
    }
  }, []);

  const publish = useCallback((next) => {
    const value = next || { kind: "none" };
    if (!contentFits(value)) {
      setError(value.kind === "board" ? "Tablica jest pełna — wyczyść ją albo cofnij część rysunku." : "Ta treść jest za duża do przesłania.");
      return false;
    }
    setLocal(value);
    pending.current = value;
    flush();
    return true;
  }, [flush]);

  const content = isHost ? (local === undefined ? remote : local) : remote;
  return { content: content && content.kind && content.kind !== "none" ? content : null, publish, error, setError };
}
