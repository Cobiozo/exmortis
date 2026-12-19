import { useEffect } from "react";
import { applySpeaker, canPickSpeaker, getMediaPrefs } from "@/lib/mediaPrefs";

// EXLIVE (17.12.2026): głośniki wybrane w poczekalni — przestawia wyjście dźwięku wszystkich odtwarzaczy w pokoju
// (nowe kafelki pojawiają się w trakcie, więc sprawdzamy co 2 s). Bez wyboru albo bez setSinkId — nic nie robi.
export default function useSpeakerSink() {
  useEffect(() => {
    // 19.12.2026: działa też, gdy głośniki zostaną wybrane dopiero w pokoju (Urządzenia) — nowe kafelki dostają to samo wyjście.
    if (!canPickSpeaker()) return undefined;
    const run = () => { if (getMediaPrefs().spk) applySpeaker(document); };
    run();
    const id = setInterval(run, 2000);
    return () => clearInterval(id);
  }, []);
}
