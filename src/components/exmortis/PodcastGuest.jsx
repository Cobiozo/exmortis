import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Clock, Mic, ShieldCheck, UserRound } from "lucide-react";
import PodcastGuestForm from "./PodcastGuestForm";
import Container from "@/components/exmortis/ui/Container";

const Box = ({ title, children }) => (
  <div className="border-l border-exm-gold-line pl-5">
    <p className="exm-eyebrow mb-2">{title}</p>
    <p className="text-[15px] leading-relaxed text-exm-muted">{children}</p>
  </div>
);

// Fakty z dotychczasowej treści (bez nowych obietnic) — widoczne od razu, zanim ktoś otworzy formularz.
const FACTS = [
  [Clock, "Online, ok. 60 minut"],
  [UserRound, "Pod imieniem, pseudonimem albo anonimowo"],
  [ShieldCheck, "Nic nie trafi do sieci bez Twojej pisemnej zgody"],
];

// Zostań gościem podcastu — karta na końcu strony Głosu.
// 3.12.2026: wyraźne zaproszenie (złota ramka, mikrofon, trzy fakty, złoty przycisk), formularz rozwijany —
// nie zajmuje kilku ekranów osobom, które przyszły słuchać. Link /glos#gosc-podcastu otwiera go od razu.
export default function PodcastGuest() {
  const [open, setOpen] = useState(() => typeof window !== "undefined" && window.location.hash === "#gosc-podcastu");
  const formRef = useRef(null);
  const first = useRef(true);
  // Po rozwinięciu przyciskiem — przewinięcie do formularza (bez skoku przy wejściu z linku).
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (open) formRef.current?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, [open]);

  return (
    <section id="gosc-podcastu" aria-labelledby="gosc-tytul" className="scroll-mt-[calc(var(--exm-header-h)+16px)] py-[var(--exm-section-y)]">
      <Container>
        <div className="relative overflow-hidden rounded-[var(--exm-r-card)] border border-exm-gold-line bg-gradient-to-br from-[#5C1A1B]/35 via-exm-surface to-exm-surface p-5 shadow-[0_18px_48px_rgba(0,0,0,.45)] md:p-10">
          <div className="flex items-start gap-4">
            <span className="hidden h-12 w-12 shrink-0 place-items-center rounded-full border border-exm-gold-line bg-exm-bg text-exm-gold sm:grid" aria-hidden="true"><Mic className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="exm-eyebrow mb-2">Zostań gościem podcastu</p>
              <h2 id="gosc-tytul" className="exm-h2 max-w-[26ch]">Twoja droga może komuś pomóc wrócić</h2>
            </div>
          </div>

          <p className="mt-5 max-w-[70ch] text-[15.5px] leading-relaxed text-exm-text">
            Szukam ludzi, którzy przeszli przez wypalenie, utratę sensu albo stratę — i wrócili inni. Nie potrzebuję historii z happy endem. Potrzebuję prawdziwej.
          </p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-3">
            {FACTS.map(([Icon, t]) => (
              <li key={t} className="flex items-start gap-2.5 rounded-[var(--exm-r-field)] border border-exm-line bg-exm-bg/60 px-3 py-2.5 text-[14px] leading-snug text-exm-ivory">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-exm-gold" aria-hidden="true" />{t}
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="gosc-formularz" className={open ? "btn-ghost" : "btn-relic"}>
              {open ? "Zwiń zgłoszenie" : "Zgłoś się do podcastu"}<ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            {!open && <span className="text-[13px] text-exm-muted">Każde zgłoszenie czytam sam i odpowiadam w ciągu 14 dni.</span>}
          </div>

          <div id="gosc-formularz" ref={formRef} className={`mt-8 scroll-mt-[calc(var(--exm-header-h)+16px)] gap-8 md:grid-cols-2 md:gap-12 ${open ? "grid" : "hidden"}`}>
            <div className="min-w-0 space-y-8">
              <Box title="ZANIM SIĘ ZGŁOSISZ">
                Ten podcast jest dla historii, które mają już za sobą najostrzejszy moment. Jeśli jesteś teraz w kryzysie — najpierw zadbaj o siebie:{" "}
                <span className="text-exm-ivory">116 123 · 800 70 2222</span> (całą dobę, bezpłatnie) · <span className="text-exm-ivory">112</span>. Twoja historia poczeka.
              </Box>
              <Box title="CO WYDARZY SIĘ DALEJ">
                Każde zgłoszenie czytam sam. Odpowiadam w ciągu 14 dni — także wtedy, gdy rozmowa nie dojdzie do skutku. Przed nagraniem jest krótka rozmowa wstępna (ok. 15 minut). Nic nie trafi do sieci bez Twojej pisemnej zgody, a przed publikacją możesz poprosić o wycięcie fragmentu, który okazał się zbyt osobisty.
              </Box>
            </div>
            <div className="min-w-0">
              <PodcastGuestForm />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
