import React from "react";
import { Image } from "@/components/ui/image";
import Logo from "@/components/exmortis/Logo";

// Kwadratowa okładka; cała grafika widoczna (bez kadrowania napisów). Brak okładki → logo EXMORTIS.
export default function MusicCover({ song }) {
  const box = "aspect-square w-full max-w-[280px] shrink-0 overflow-hidden rounded-[14px] bg-gradient-to-br from-exm-surface-2 to-exm-bg shadow-[0_12px_32px_rgba(0,0,0,0.45)] md:w-[220px] lg:w-[240px]";
  if (!song.okladka) {
    return <div className={`${box} grid place-items-center`}><Logo className="h-24 w-24 opacity-80" glow={false} /></div>;
  }
  return <Image src={song.okladka} alt={`Okładka: ${song.tytul}`} fittingType="fit" className={`${box} block`} />;
}