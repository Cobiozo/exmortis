import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Hourglass, Pause, Play } from "lucide-react";
import { loadPublished } from "@/components/exmortis/podcast/podcastUtils";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { track } from "@/lib/track";
import Section from "@/components/exmortis/ui/Section";
import Container from "@/components/exmortis/ui/Container";

// Polecany materiał (10.12.2026, pierwsza wizyta): jedna rzecz, którą można zrobić od razu, bez konta.
// Wybór w panelu (Treści stron → moduł „Polecany materiał”): najnowszy odcinek podcastu (domyślnie), wskazany odcinek
// albo Chwila ciszy. Tytuł i czas zawsze z prawdziwych danych; gdy odcinka brak — Chwila ciszy.
// Ten sam moduł stoi na górze /zacznij (prop `zrodloStrony` ustawia parametr ?src=).
// Jedno zdanie opisu: pierwsze zdanie krótkiego opisu odcinka (bez akapitów), gdy panel nie podaje własnego tekstu.
const firstSentence = (t) => { const x = String(t || "").replace(/\s+/g, " ").trim(); const m = x.match(/^.{20,220}?[.!?…](?=\s|$)/); return m ? m[0] : x.slice(0, 200); };
const mins = (s) => (s > 0 ? `${Math.max(1, Math.round(s / 60))} min` : "");
// Po pierwszym „Posłuchaj teraz” pojawia się belka odtwarzacza (wysokość w --exm-player-h). Gdy karta stała tuż przy dolnej
// krawędzi ekranu, belka zasłaniałaby jej przyciski — wtedy strona przesuwa się o brakujące piksele (z zapasem na przycisk
// „Nagła pomoc”, który unosi się nad belką). Odtwarzacz bez zmian.
const keepAbovePlayer = (el) => setTimeout(() => {
  if (!el) return;
  const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--exm-player-h")) || 0;
  const gap = el.getBoundingClientRect().bottom - (window.innerHeight - bar - 64);
  if (bar > 0 && gap > 0) window.scrollBy({ top: gap, behavior: "smooth" });
}, 450);
let epsCache = null;
const loadEps = () => (epsCache ||= loadPublished().catch(() => { epsCache = null; return []; }));

export function usePolecany(d = {}) {
  const zrodlo = d.zrodlo || "najnowszy";
  const [ep, setEp] = useState(zrodlo === "cisza" ? null : undefined); // undefined = wczytuję
  useEffect(() => {
    if (zrodlo === "cisza") return undefined;
    let off = false;
    loadEps().then((list) => {
      const withAudio = (list || []).filter((e) => e.audio);
      const pick = zrodlo === "odcinek" ? withAudio.find((e) => e.slug === String(d.odcinek || "").trim()) : withAudio[0];
      if (!off) setEp(pick || null);
    });
    return () => { off = true; };
  }, [zrodlo, d.odcinek]);
  return { zrodlo, ep };
}

export default function Polecany({ d = {}, label, zrodloStrony = "home" }) {
  const { ep } = usePolecany(d);
  const player = usePodcastPlayer();
  const box = useRef(null);
  const src = `${zrodloStrony}-polecany`;
  const eyebrow = d.etykieta || label || "NA POCZĄTEK";

  // Na stronie głównej moduł (blok bez własnej sekcji w edytorze) rysuje sekcję i szerokość treści jak inne moduły;
  // na /zacznij kartę obejmuje już kontener strony.
  const wrap = (node) => (zrodloStrony === "home" ? <Section className="!pt-2 md:!pt-4"><Container>{node}</Container></Section> : node);
  if (ep === undefined) return wrap(<div aria-hidden="true" className="h-40" />);

  const current = !!(ep && player?.ep?.id === ep.id);
  const playing = current && player?.playing;
  const play = () => {
    if (!ep || !player) return;
    if (current) { player.toggle(); return; }
    track("start_material", { material: `podcast:${ep.slug}`, src });
    player.play({ ...ep, href: `/glos/${ep.slug}` });
    keepAbovePlayer(box.current);
  };

  const card = "flex flex-col gap-5 rounded-[var(--exm-r-card)] border border-exm-gold-line bg-gradient-to-br from-exm-surface-2 to-exm-surface p-5 sm:flex-row sm:items-center sm:gap-7 sm:p-7";
  const inne = zrodloStrony === "home" && (
    <p className="mt-3 text-center sm:text-left">
      <Link to={`/zacznij?src=${src}`} className="inline-flex min-h-11 items-center gap-1.5 px-1 text-[14px] text-exm-muted underline-offset-4 hover:text-exm-gold hover:underline">
        Zobacz inne bezpłatne materiały <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </p>
  );
  return wrap(
    <div ref={box}>
      {ep ? (
        <div className={card}>
          {ep.okladka && <img src={ep.okladka} alt="" loading="lazy" className="hidden h-24 w-24 shrink-0 rounded-[var(--exm-r-field)] object-cover sm:block" />}
          <div className="min-w-0 flex-1">
            <p className="exm-eyebrow">{eyebrow}</p>
            <h2 id={`polecany-${zrodloStrony}`} className="mt-2 font-exm-serif text-[24px] leading-snug text-exm-ivory sm:text-[28px]">{ep.tytul}</h2>
            <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-exm-muted">{d.tekst || firstSentence(ep.opis_krotki) || "Rozmowa o powrocie, którą możesz posłuchać od razu na stronie."}</p>
            <p className="technical mt-3 text-[11px] text-exm-muted">PODCAST GŁOS{ep.numer != null ? ` · ODCINEK ${ep.numer}` : ""}{ep.dlugosc_s ? ` · ${mins(ep.dlugosc_s)}` : ""} · BEZ KONTA</p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            <button type="button" onClick={play} className="btn-relic inline-flex !min-h-12 items-center justify-center gap-2 !px-6 text-[15px]" aria-label={`${playing ? "Wstrzymaj" : "Posłuchaj teraz"}: ${ep.tytul}`}>
              {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />} {playing ? "Wstrzymaj" : "Posłuchaj teraz"}
            </button>
            <Link to={`/glos/${ep.slug}?src=${src}`} className="inline-flex min-h-11 items-center justify-center px-2 text-[14px] text-exm-muted hover:text-exm-gold">Opis odcinka</Link>
          </div>
        </div>
      ) : (
        <div className={card}>
          <span className="hidden h-16 w-16 shrink-0 place-items-center rounded-full border border-exm-gold-line sm:grid"><Hourglass className="h-7 w-7 text-exm-gold" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="exm-eyebrow">{eyebrow}</p>
            <h2 id={`polecany-${zrodloStrony}`} className="mt-2 font-exm-serif text-[24px] leading-snug text-exm-ivory sm:text-[28px]">Chwila ciszy</h2>
            <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-exm-muted">{d.tekst || "Kilka minut bez bodźców. Wybierasz czas, siadasz i po prostu jesteś."}</p>
            <p className="technical mt-3 text-[11px] text-exm-muted">OD 3 MINUT · W PRZEGLĄDARCE · BEZ KONTA</p>
          </div>
          <Link to={`/cisza/chwila?src=${src}`} onClick={() => track("start_material", { material: "cisza", src })}
            className="btn-relic inline-flex !min-h-12 shrink-0 items-center justify-center gap-2 !px-6 text-[15px]">Wejdź w ciszę <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </div>
      )}
      {inne}
    </div>
  );
}
