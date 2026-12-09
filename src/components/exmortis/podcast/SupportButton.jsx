import React from "react";
import { Coffee } from "lucide-react";

export const SUPPORT_URL = "https://buycoffee.to/exmortis";

// „Wesprzyj” (buycoffee.to) — jeden wygląd w całym Głosie (9.12.2026): odcinek, strona utworu, odtwarzacz muzyki, pełny ekran.
// variant: "pill" (złoty, główny), "chip" (ciemny, w rzędzie dodatków muzyki).
const CLS = {
  pill: "inline-flex min-h-10 items-center gap-2 rounded-exm-pill bg-exm-gold px-4 text-[13px] font-semibold text-exm-bg transition-colors hover:bg-exm-gold-hover",
  chip: "inline-flex min-h-10 items-center gap-2 rounded-full bg-exm-surface-2 px-3.5 text-[13px] font-medium text-exm-ivory transition-colors hover:bg-[#1d1d20] hover:text-exm-gold",
};

export default function SupportButton({ variant = "pill", className = "" }) {
  return (
    <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className={`${CLS[variant] || CLS.pill} ${className}`}
      aria-label="Wesprzyj twórczość exmortis (buycoffee.to, nowa karta)">
      <Coffee className={`h-4 w-4 ${variant === "chip" ? "text-exm-gold" : ""}`} aria-hidden="true" />Wesprzyj
    </a>
  );
}

// Udostępnij w tym samym stylu co „Wesprzyj” (obramowana pigułka / ciemny chip).
export const SHARE_PILL = "inline-flex min-h-10 items-center gap-2 rounded-exm-pill border border-exm-line-strong px-4 text-[13px] text-exm-ivory transition-colors hover:border-exm-gold-line hover:text-exm-gold";
export const SHARE_CHIP = CLS.chip;
