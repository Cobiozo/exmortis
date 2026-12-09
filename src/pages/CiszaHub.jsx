import React from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight, BookOpen, Church, Headphones, Hourglass } from "lucide-react";
import { useCisza, TYP, treschPath } from "@/components/exmortis/cisza2/ciszaData";
import { CiszaPage, Hero, oprawa } from "@/components/exmortis/cisza2/ui";
import { usePageMeta } from "@/lib/usePageMeta";

// /cisza — wejście do przestrzeni CISZA (9.12.2026, warstwa wizualna jak w Głosie).
// Baner + 4 kafelki (Chwila ciszy, Coram Deo, Medytacje, Dobre słowo) z grafikami wygenerowanymi w Base44 (4:3, kadr = proporcje grafiki, bez obcinania).
// Kafelek bez opublikowanej treści pokazuje „Wkrótce” i nie prowadzi do pustej strony.
// Stare linki do minutnika (/cisza?min=…) prowadzą wprost do Chwili ciszy.
const IMG = "https://media.base44.com/images/public/6aa08bc6318b0f886cc3b9a3/";
const TILE = {
  chwila: IMG + "fecb4714ac7f462cc0fc7f85b57e0d37_generated_4e19f56f.jpg",
  coram: IMG + "ec2240021df0c301f92bfeb0b3e5e4b3_generated_ba9b3ae7.jpg",
  medytacje: IMG + "f6b07500b51fd648102915009d555ba8_generated_fe38647e.jpg",
  slowo: IMG + "760ca9fa9204b2fcd9c12bd473cf4ec3_generated_38d1bc59.jpg",
};

function Tile({ to, img, icon: Icon, eyebrow, title, children, cta = "Wejdź" }) {
  const body = (
    <>
      <span className="relative block aspect-[4/3] overflow-hidden bg-exm-surface-2">
        <img src={img} alt="" loading="lazy" width="1200" height="896" className={`h-full w-full object-cover transition-transform duration-700 ${to ? "group-hover:scale-[1.03]" : "opacity-60 grayscale-[30%]"}`} />
        <span className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-exm-surface to-transparent" aria-hidden="true" />
      </span>
      <span className="flex flex-1 flex-col p-5 sm:p-6">
        <span className="exm-eyebrow flex items-center gap-2"><Icon className="h-4 w-4" aria-hidden="true" /> {eyebrow}</span>
        <span className="mt-2 block font-exm-serif text-[24px] leading-snug text-exm-ivory">{title}</span>
        <span className="mt-2 line-clamp-3 block text-[15px] leading-relaxed text-exm-muted">{children}</span>
        <span className="mt-auto pt-5">
          {to
            ? <span className="btn-relic inline-flex !min-h-11 items-center gap-2 !px-5 !py-2 text-[14px]">{cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
            : <span className="inline-flex min-h-11 items-center rounded-exm-pill border border-exm-line px-5 text-[14px] text-exm-muted">Wkrótce</span>}
        </span>
      </span>
    </>
  );
  const cls = "group flex h-full flex-col overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface";
  return to
    ? <Link to={to} className={`${cls} transition-colors hover:border-exm-gold-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-exm-gold`}>{body}</Link>
    : <div className={cls} aria-disabled="true">{body}</div>;
}

export default function CiszaHub() {
  const location = useLocation();
  const { data } = useCisza();
  usePageMeta({ canonical: "/cisza" });
  if (new URLSearchParams(location.search).has("min")) return <Navigate to={`/cisza/chwila${location.search}`} replace />;

  const tresci = data?.tresci || [];
  const med = tresci.filter((t) => t.typ === "medytacja" && t.przestrzen !== "coram");
  const slowa = tresci.filter((t) => t.typ === "dobre_slowo" && t.przestrzen !== "coram");
  const pill = "inline-flex min-h-11 items-center rounded-exm-pill border border-exm-line-strong bg-exm-bg/40 px-4 text-[14px] text-exm-ivory backdrop-blur-sm hover:border-exm-gold-line hover:text-exm-gold";

  return (
    <CiszaPage wide>
      <Hero img={oprawa(data, "świec", "swiec")} eyebrow="Cisza" title="Zatrzymaj się na chwilę."
        lead="Bezpłatna przestrzeń, bez konta i bez pośpiechu. Wybierz to, czego teraz potrzebujesz.">
        <Link to="/cisza/chwila" className="btn-relic !min-h-11 !px-5 !py-2 text-[15px]"><Hourglass className="h-4 w-4" aria-hidden="true" /> Zacznij chwilę ciszy</Link>
        <span className="flex gap-2" aria-label="Szybki start">
          {[3, 5, 10].map((m) => <Link key={m} to={`/cisza/chwila?min=${m}&src=cisza`} className={pill} aria-label={`Chwila ciszy, ${m} minut`}>{m} min</Link>)}
        </span>
      </Hero>

      <section aria-label="Przestrzenie Ciszy">
        <ul className="grid gap-5 sm:grid-cols-2">
          <li><Tile to="/cisza/chwila" img={TILE.chwila} icon={Hourglass} eyebrow="Chwila ciszy" title="Kilka minut tylko dla Ciebie">
            Minutnik bez muzyki i bez powiadomień. Wybierz czas, usiądź wygodnie, oddychaj.
          </Tile></li>
          <li><Tile to="/cisza/coram-deo" img={TILE.coram} icon={Church} eyebrow="Coram Deo" title="W obecności Boga">
            Przestrzeń chrześcijańska: liturgia dnia, pieśni AETERNUM w trybie skupienia{tresci.some((t) => t.przestrzen === "coram") ? ", modlitwy i rozważania" : ""}.
          </Tile></li>
          <li><Tile to={med.length ? "/cisza/medytacje" : null} img={TILE.medytacje} icon={Headphones} eyebrow={TYP.medytacja.lista} title="Posłuchaj i odetchnij">
            {med.length ? `${med.length === 1 ? "Jedno nagranie prowadzone" : `${med.length} nagrania prowadzone`} głosem — od kilku do kilkunastu minut.` : "Nagrania prowadzone głosem — od kilku do kilkunastu minut. Pierwsze już wkrótce."}
          </Tile></li>
          <li><Tile to={slowa.length ? (slowa.length > 1 ? "/cisza/dobre-slowo" : treschPath(slowa[0])) : null} img={TILE.slowo} icon={BookOpen} eyebrow={TYP.dobre_slowo.lista} title="Słowo na dziś" cta={slowa.length > 1 ? "Wejdź" : "Czytaj"}>
            {slowa.length ? (slowa[0].opis || "Krótkie słowa na dziś i na później.") : "Krótkie słowa na dziś i na później. Pierwsze już wkrótce."}
          </Tile></li>
        </ul>
      </section>

      <p className="border-t border-exm-line pt-6 text-[13px] text-exm-muted">
        CISZA jest bezpłatna i działa bez konta. Nie zapisujemy, co tu wybierasz.
      </p>
    </CiszaPage>
  );
}
