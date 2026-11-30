import React from "react";
import SeekBar from "@/components/exmortis/podcast/SeekBar";
import { fmtT } from "@/components/exmortis/podcast/podcastUtils";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";

// Pasek postępu z rzeczywistym stanem wspólnego odtwarzacza (ten sam co belka na dole).
// Utwór jeszcze niewłączony: 0:00 i zapisana długość, pasek nieaktywny.
export default function MusicProgress({ song }) {
  const p = usePodcastPlayer();
  const active = p?.ep?.id === song.id;
  const dur = active ? p.dur || 0 : 0;
  const total = dur || song.dlugosc_s || 0;
  const loading = active && p.buffering && !p.dur;
  return (
    <div className="w-full">
      <SeekBar thick t={active ? p.t : 0} dur={dur} buffered={active ? p.buffered : 0} onSeek={(v) => p.seek(v)} />
      <div className="mt-2 flex justify-between font-mono text-[12px] text-exm-muted digits" aria-hidden="true">
        <span>{fmtT(active ? p.t : 0)}</span>
        <span>{loading ? "Wczytywanie…" : total ? fmtT(total) : "--:--"}</span>
      </div>
    </div>
  );
}