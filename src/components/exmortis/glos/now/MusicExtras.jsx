import React from "react";
import { ChevronDown, FileText, Youtube } from "lucide-react";
import ShareButton from "@/components/exmortis/podcast/ShareButton";
import { songPath } from "../musicUtils";
import VolumeControl from "./VolumeControl";
import SupportButton, { SHARE_CHIP } from "@/components/exmortis/podcast/SupportButton";

// Dodatki: YouTube, udostępnianie, wsparcie (9.12.2026), głośność (tylko własne audio), tekst utworu.
export default function MusicExtras({ song, audio, vid, lyricsOpen, onLyrics }) {
  const chip = "inline-flex min-h-10 items-center gap-2 rounded-full bg-exm-surface-2 px-3.5 text-[13px] font-medium text-exm-ivory transition-colors hover:bg-[#1d1d20]";
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
      {audio && vid && (
        <a href={`https://www.youtube.com/watch?v=${vid}`} target="_blank" rel="noreferrer" className={chip} aria-label={`Obejrzyj „${song.tytul}” na YouTube (nowa karta)`} title="Obejrzyj na YouTube">
          <Youtube className="h-[18px] w-[18px] text-[#FF0033]" aria-hidden="true" /> YouTube
        </a>
      )}
      <ShareButton path={songPath(song)} title={`${song.tytul} — ${song.autor || "EXMORTIS"}`} what="utwór" btnClass={SHARE_CHIP} />
      <SupportButton variant="chip" />
      {song.tekst?.trim() && (
        <button type="button" onClick={onLyrics} aria-expanded={lyricsOpen} aria-controls="glos-tekst" className={`${chip} ${lyricsOpen ? "!text-exm-gold" : ""}`}>
          <FileText className="h-4 w-4" aria-hidden="true" /> Tekst
          <ChevronDown className={`h-4 w-4 transition-transform ${lyricsOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      )}
      {audio && <div className="md:ml-auto"><VolumeControl /></div>}
    </div>
  );
}