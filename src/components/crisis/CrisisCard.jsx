import React from "react";
import { Phone, X } from "lucide-react";

// Treść okna „Nagła pomoc” — w tym samym stylu co okienka strony (src/components/exmortis/popup/PopupCard.jsx):
// zaokrąglona karta ze złotą linią, etykieta nad tytułem, tytuł EB Garamond, pełnej szerokości przyciski.
// Używana i przez pełne okno (CrisisDialog), i przez widok awaryjny (CrisisContext) — oba wyglądają tak samo.
export const CRISIS_NUMBERS = [
  { tel: "116123", label: "116 123", desc: "telefon zaufania dla dorosłych w kryzysie emocjonalnym, całą dobę" },
  { tel: "800702222", label: "800 70 2222", desc: "Centrum Wsparcia, całą dobę" },
  { tel: "112", label: "112", desc: "zagrożenie życia" },
];

export const CRISIS_REMINDER = "exmortis to mentoring, nie terapia ani pomoc kryzysowa — w nagłej sytuacji zadzwoń pod jeden z tych numerów.";

// Tło i karta: na telefonie od dołu ekranu, na komputerze na środku. Nad dolnym paskiem strony (z-index 200).
export const CRISIS_OVERLAY = "fixed inset-0 z-[200] bg-black/70";
export const CRISIS_BOX = "fixed inset-x-3 bottom-3 z-[201] mx-auto w-auto max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-[#C9A24A]/50 bg-[#0A0A0B] shadow-2xl focus:outline-none sm:inset-x-0 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2";

export default function CrisisCard({ onClose, titleId = "crisis-title", Title = "h2", closeRef = null }) {
  return (
    <>
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Zamknij"
        className="absolute right-2 top-2 z-10 h-10 w-10 inline-flex items-center justify-center rounded-lg bg-[#0A0A0B]/60 text-foreground/60 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24A]/50"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="p-5 sm:p-6 space-y-3">
        <p className="technical text-[10px] tracking-[.14em] gold-text uppercase">Nagła pomoc</p>
        <Title {...(titleId ? { id: titleId } : {})} className="relic-heading normal-case text-2xl sm:text-[1.7rem] leading-tight text-[#F1EDE3] pr-8">
          Jeśli jest Ci teraz bardzo ciężko
        </Title>
        <p className="text-sm text-foreground/75 leading-relaxed">
          Jeśli jest Ci bardzo ciężko albo myślisz o odebraniu sobie życia — nie musisz zostać z tym
          w samotności. Zadzwoń. Te numery są bezpłatne i działają całą dobę.
        </p>
        <div className="space-y-2 pt-1">
          {/* Bez ul/li: globalna reguła „li > a[href^=tel]” (index.css) zmienia link w element liniowy. */}
          {CRISIS_NUMBERS.map((n) => (
            <a
                key={n.tel}
                href={`tel:${n.tel}`}
                className="flex items-center gap-3.5 rounded-xl border border-white/10 bg-[#111113] px-4 py-3 transition-colors hover:border-[#C9A24A]/60 focus:outline-none focus-visible:border-[#C9A24A] focus-visible:ring-2 focus-visible:ring-[#C9A24A]/40"
              >
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-[#C9A24A]/50 text-[#C9A24A]">
                  <Phone className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="relic-heading text-2xl leading-none gold-text">{n.label}</span>
                  <span className="mt-1 text-xs text-foreground/60">{n.desc}</span>
                </span>
                <span className="technical hidden text-[10px] tracking-[.12em] text-foreground/50 sm:inline" aria-hidden="true">ZADZWOŃ</span>
              </a>
          ))}
        </div>
        <p className="text-[11px] text-foreground/50 leading-relaxed text-center pt-1">{CRISIS_REMINDER}</p>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex w-full items-center justify-center min-h-[44px] px-5 rounded-lg border border-white/15 text-sm text-foreground/85 transition-colors hover:border-[#C9A24A]/50 hover:bg-[#C9A24A]/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24A]/40"
        >
          Zamknij
        </button>
      </div>
    </>
  );
}
