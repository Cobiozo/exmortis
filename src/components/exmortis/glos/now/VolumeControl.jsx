import React, { useRef } from "react";
import { Volume1, Volume2, VolumeX } from "lucide-react";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { canVolume } from "@/components/exmortis/podcast/canVolume";
import TipButton from "./TipButton";

// Głośność wspólnego odtwarzacza: ikona (wycisz / przywróć poprzedni poziom) i suwak. Na iOS ukryta.
export default function VolumeControl() {
  const p = usePodcastPlayer();
  const last = useRef(1);
  if (!canVolume || !p) return null;
  const v = p.volume;
  const Icon = v === 0 ? VolumeX : v < 0.5 ? Volume1 : Volume2;
  const toggle = () => { if (v > 0) { last.current = v; p.setVolume(0); } else p.setVolume(last.current || 1); };
  return (
    <div className="flex items-center gap-1">
      <TipButton label={v === 0 ? "Włącz dźwięk" : "Wycisz"} onClick={toggle} className="!h-10 !w-10"><Icon className="h-[18px] w-[18px]" aria-hidden="true" /></TipButton>
      <input type="range" min={0} max={1} step={0.05} value={v} onChange={(e) => p.setVolume(Number(e.target.value))}
        aria-label="Głośność" aria-valuetext={`${Math.round(v * 100)}%`} className="h-1 w-24 cursor-pointer accent-[#C9A24A]" />
    </div>
  );
}