import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Minus, Pause, Play, Plus, Settings2, Square } from "lucide-react";
import { F } from "./modlitwy";
import { RZYM, listaOdtwarzania, moznaCalosc } from "./modlitwyDane";
import { dzisIndex, mmss } from "./ciszaData";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";

// Tryb „Z rozważaniami” (10.12.2026): jeden ekran na tajemnicę — obraz, rozważanie i zwięzły blok modlitwy
// („Ojcze nasz · 10 × Zdrowaś Maryjo · Chwała Ojcu · O mój Jezu”); pełny tekst każdej modlitwy po dotknięciu.
// Ekrany: 0 wstęp, 1–5 tajemnice (dziesiątki Koronki), 6 zakończenie, 7 „Amen.”.
// Koronka: dziesiątek nie przerywamy rozważaniami ani intencjami (wskazanie Zgromadzenia Sióstr MBM, faustyna.pl) —
// na ekranie 0 osoba wybiera jedno z pięciu rozważań albo wszystkie, a potem odmawia Koronkę w niezmienionej formie. Przechodzenie wyłącznie ręczne;
// jedynie „Odtwarzaj całość” (świadomy wybór) przewija ekrany razem z nagraniem. Dźwięk gra w tym oknie (własny element audio),
// wspólny odtwarzacz zostaje zatrzymany, żeby nic nie grało równocześnie. Miejsce przerwania pamiętane tylko w przeglądarce.
const ls = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* bez pamięci */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* bez pamięci */ } },
};
const SIZES = ["text-[18px] sm:text-[20px]", "text-[21px] sm:text-[23px]", "text-[24px] sm:text-[27px]"];
const RODZAJ = { wprowadzenie: "Wprowadzenie", rozwazanie: "Rozważanie", dziesiatka: "Dziesiątka", zakonczenie: "Zakończenie" };

function BlokModlitwy({ items, tytul = "Modlitwa" }) {
  const [open, setOpen] = useState(null);
  return (
    <div className="mt-8 rounded-[var(--exm-r-card)] border border-exm-line bg-white/[0.02] p-4 sm:p-5">
      <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-exm-gold">{tytul}</p>
      <ul className="mt-2 flex flex-wrap items-center gap-y-1 text-[16px] text-exm-ivory sm:text-[17px]">
        {items.map((it, i) => (
          <li key={it.n} className="flex items-center">
            {i > 0 && <span aria-hidden="true" className="mx-1 text-exm-gold">·</span>}
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}
              className={`min-h-11 rounded px-1.5 text-left underline decoration-exm-gold/40 underline-offset-4 transition-colors hover:text-exm-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-exm-gold ${open === i ? "text-exm-gold" : ""}`}>
              {it.n}
            </button>
          </li>
        ))}
      </ul>
      {open !== null && (
        <div className="mt-3 border-t border-exm-line pt-3">
          {items[open].opis && <p className="mb-1 text-[13px] text-exm-muted">{items[open].opis}</p>}
          <p className="font-exm-serif text-[17px] leading-relaxed text-[#efe7d6]">{items[open].t}</p>
        </div>
      )}
      {open === null && <p className="mt-2 text-[12px] text-exm-muted">Dotknij modlitwy, aby zobaczyć jej pełny tekst.</p>}
    </div>
  );
}

function AudioBtn({ label, a, aktywny, gra, onClick }) {
  if (!a) return null;
  const playing = aktywny && gra?.playing;
  const prog = aktywny && gra?.d ? Math.min(100, (gra.t / gra.d) * 100) : 0;
  return (
    <button type="button" onClick={onClick} aria-pressed={!!playing}
      className="relative inline-flex min-h-11 items-center gap-2 overflow-hidden rounded-full border border-exm-gold-line px-4 text-[14px] text-exm-ivory transition-colors hover:bg-exm-gold/10">
      {aktywny && <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-exm-gold/10" style={{ width: `${prog}%` }} />}
      <span className="relative inline-flex items-center gap-2">
        {playing ? <Pause className="h-4 w-4 text-exm-gold" aria-hidden="true" /> : <Play className="h-4 w-4 text-exm-gold" aria-hidden="true" />}
        {label}{a.s ? <span className="text-exm-muted"> · {mmss(a.s)}</span> : null}
      </span>
    </button>
  );
}

export default function TrybRozwazan({ typ, czesc, m, back, backLabel, od, onTryb }) {
  const navigate = useNavigate();
  const player = usePodcastPlayer();
  const kor = typ === "koronka";
  const key = `exm_modl_r_${czesc}`;
  const [ekran, setEkran] = useState(() => (od != null ? Math.min(6, Math.max(0, od)) : 0));
  const [resume, setResume] = useState(() => { if (od != null) return null; const s = ls.get(key, null); return s && s.e > 0 && s.e < 7 ? s.e : null; });
  const [size, setSize] = useState(() => ls.get("exm_modl_rozmiar", 0));
  const [dodatki, setDodatki] = useState(() => ls.get("exm_modl_dodatki", m.ust.fatimska));
  const [obrazy, setObrazy] = useState(() => ls.get("exm_modl_obrazy", true));
  const [menu, setMenu] = useState(false);
  const rozw = kor ? m.tajemnice.map((x, i) => (x.rozwazanie ? i : -1)).filter((i) => i >= 0) : [];
  const [wybor, setWybor] = useState(() => { const z = ls.get("exm_kor_wybor", null); if (z === "all") return "all"; return rozw.length ? (rozw.includes(z) ? z : rozw[dzisIndex(rozw.length)]) : null; });
  const wybrane = !kor ? [] : wybor === "all" ? rozw : wybor != null ? [wybor] : [];
  const wybierz = (v) => { setWybor(v); ls.set("exm_kor_wybor", v); };
  const [gra, setGra] = useState(null); // { klucz, playing, t, d, rodzaj }
  const [czeka, setCzeka] = useState(false);
  const [blad, setBlad] = useState("");
  const root = useRef(null);
  const audio = useRef(null);
  const lista = useRef(null);
  const H = useRef({});

  useEffect(() => { if (ekran > 0 && ekran < 7) ls.set(key, { e: ekran }); if (ekran === 7) ls.del(key); }, [ekran, key]);
  useEffect(() => { document.title = `${m.nazwa} — z rozważaniami | Coram Deo`; }, [m.nazwa]);
  useEffect(() => { root.current?.querySelector("[data-scroll]")?.scrollTo({ top: 0 }); }, [ekran]);

  // Własny element audio tego okna.
  useEffect(() => {
    const el = new Audio();
    el.preload = "none";
    audio.current = el;
    const upd = () => setGra((g) => (g ? { ...g, t: el.currentTime, d: Number.isFinite(el.duration) && el.duration > 0 ? el.duration : g.d, playing: !el.paused } : g));
    const end = () => { if (lista.current) H.current.nastepny(); else setGra((g) => (g ? { ...g, playing: false, t: 0 } : g)); };
    const err = () => { setBlad("Nie udało się odtworzyć nagrania. Sprawdź połączenie i spróbuj ponownie."); setGra((g) => (g ? { ...g, playing: false } : g)); };
    el.addEventListener("timeupdate", upd); el.addEventListener("play", upd); el.addEventListener("pause", upd);
    el.addEventListener("ended", end); el.addEventListener("error", err);
    return () => {
      el.pause(); el.removeAttribute("src");
      el.removeEventListener("timeupdate", upd); el.removeEventListener("play", upd); el.removeEventListener("pause", upd);
      el.removeEventListener("ended", end); el.removeEventListener("error", err);
    };
  }, []);

  const uruchom = (a, klucz, rodzaj) => {
    const el = audio.current;
    if (!el) return;
    player?.pause?.();
    setBlad("");
    el.src = a.url;
    el.currentTime = 0;
    el.play().catch(() => setBlad("Przeglądarka zablokowała odtwarzanie. Naciśnij przycisk jeszcze raz."));
    setGra({ klucz, playing: true, t: 0, d: a.s || 0, rodzaj });
  };
  const graj = (a, klucz) => {
    const el = audio.current;
    if (!el || !a) return;
    if (gra?.klucz === klucz) { if (el.paused) el.play().catch(() => {}); else el.pause(); return; }
    lista.current = null; setCzeka(false);
    uruchom(a, klucz, null);
  };
  const zatrzymaj = () => { lista.current = null; setCzeka(false); audio.current?.pause(); setGra(null); };
  H.current.nastepny = () => {
    const L = lista.current;
    if (!L) return;
    L.i += 1;
    const it = L.items[L.i];
    if (!it) { lista.current = null; setGra(null); setCzeka(false); setEkran(7); return; }
    setEkran(it.ekran);
    if (it.brak) { audio.current?.pause(); setCzeka(true); setGra({ klucz: "lista", playing: false, t: 0, d: 0, rodzaj: "dziesiatka" }); return; }
    setCzeka(false);
    uruchom(it, "lista", it.rodzaj);
  };
  const calosc = () => {
    const start = ekran >= 7 ? 0 : ekran;
    lista.current = { items: listaOdtwarzania(m, wybrane).filter((x) => x.ekran >= start), i: -1 };
    setResume(null);
    H.current.nastepny();
  };

  const idz = (e) => { zatrzymaj(); setResume(null); setEkran(e); };
  const next = () => idz(Math.min(7, ekran + 1));
  const prev = () => idz(Math.max(0, ekran - 1));
  const close = () => { zatrzymaj(); navigate(back, { replace: true }); };

  // Klawiatura: → / spacja = dalej, ← = wstecz, Esc = wyjście; pętla Tab w oknie.
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    el.querySelector("[data-autofocus]")?.focus({ preventScroll: true });
    const onKey = (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (e.key === "Escape") { e.preventDefault(); if (menu) setMenu(false); else close(); return; }
      if (["input", "select", "textarea"].includes(tag)) return;
      if (ekran < 7 && (e.key === "ArrowRight" || (e.key === " " && tag !== "button"))) { e.preventDefault(); next(); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); prev(); return; }
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll('a[href],button:not([disabled]),select,input,[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const setS = (v) => { setSize(v); ls.set("exm_modl_rozmiar", v); };
  const btn = "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-[14px] text-exm-muted hover:text-exm-ivory";
  const t = ekran >= 1 && ekran <= 5 ? m.tajemnice[ekran - 1] : null;
  const jedno = kor && ekran === 0 && wybrane.length === 1 ? m.tajemnice[wybrane[0]] : null;
  const fot = (x) => ({ src: x.obraz, alt: x.obraz_alt, pos: `${x.fokus?.x ?? 50}% ${x.fokus?.y ?? 50}%`, fit: "cover" });
  const obraz = !obrazy || ekran === 7 ? null : t && !kor ? fot(t) : jedno?.obraz ? fot(jedno)
    : { src: m.obraz, alt: m.obraz_alt, pos: "50% 30%", fit: kor ? "contain" : "cover" };
  const co = kor ? "Dziesiątka" : "Tajemnica";
  const etyk = ekran === 0 ? "Rozpoczęcie" : ekran === 6 ? "Zakończenie" : ekran === 7 ? "Koniec modlitwy" : `${co} ${ekran} z 5`;
  const listaGra = gra?.klucz === "lista";

  const modlitwyStart = kor
    ? [{ n: "Znak krzyża", t: F.znak }, { n: "Ojcze nasz", t: F.ojcze }, { n: "Zdrowaś Maryjo", t: F.zdrowas }, { n: "Wierzę w Boga", t: F.wierze }]
    : [{ n: "Znak krzyża", t: F.znak }, { n: "Wierzę w Boga", t: F.wierze }, { n: "Ojcze nasz", t: F.ojcze },
      { n: "3 × Zdrowaś Maryjo", t: F.zdrowas, opis: "Trzy razy: o wiarę, o nadzieję i o miłość." }, { n: "Chwała Ojcu", t: F.chwala }];
  const modlitwyDz = kor
    ? [{ n: "Ojcze Przedwieczny", t: F.przedwieczny, opis: "Na dużym paciorku." }, { n: "10 × Dla Jego bolesnej męki", t: F.bolesnej, opis: "Na każdym z dziesięciu małych paciorków." }]
    : [{ n: "Ojcze nasz", t: F.ojcze }, { n: "10 × Zdrowaś Maryjo", t: F.zdrowas, opis: "Dziesięć razy." }, { n: "Chwała Ojcu", t: F.chwala },
      ...(dodatki ? [{ n: "O mój Jezu", t: F.fatimska, opis: "Modlitwa fatimska — nieobowiązkowo." }] : [])];
  const modlitwyKoniec = kor
    ? [{ n: "3 × Święty Boże", t: F.swiety, opis: "Trzy razy." }]
    : [{ n: "Witaj, Królowo", t: F.witaj }];

  return (
    <div ref={root} role="dialog" aria-modal="true" aria-label={`Modlitwa z rozważaniami: ${m.nazwa}`} className="fixed inset-0 z-[75] flex flex-col bg-[#070707] text-exm-text">
      {/* Pasek górny */}
      <div className="flex items-center justify-between gap-2 border-b border-white/5 px-3 pb-2 pt-[calc(8px+env(safe-area-inset-top))] sm:px-6">
        <button type="button" data-autofocus onClick={close} className={btn}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">{backLabel}</span><span className="sm:hidden">Wróć</span></button>
        <p className="min-w-0 truncate text-center text-[13px] text-exm-muted"><span className="text-exm-gold">{kor ? "MISERICORDIA" : "ROSARIUM"}</span> · {kor ? "Koronka" : m.nazwa}</p>
        <div className="flex items-center">
          <button type="button" onClick={() => setS(Math.max(0, size - 1))} disabled={size === 0} className={`${btn} disabled:opacity-30`} aria-label="Mniejszy tekst"><Minus className="h-4 w-4" /></button>
          <button type="button" onClick={() => setS(Math.min(2, size + 1))} disabled={size === 2} className={`${btn} disabled:opacity-30`} aria-label="Większy tekst"><Plus className="h-4 w-4" /></button>
          <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} className={btn} aria-label="Ustawienia modlitwy"><Settings2 className="h-4 w-4" /></button>
        </div>
      </div>

      {menu && (
        <div className="border-b border-white/5 bg-[#0d0d0e] px-4 py-4 sm:px-6">
          <div className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-3">
            <label className="flex items-center gap-3 text-[14px] text-exm-text sm:col-span-3">Sposób modlitwy
              <select value="rozwazania" onChange={(e) => { if (e.target.value === "paciorki") { zatrzymaj(); onTryb("paciorki", ekran >= 7 ? 0 : ekran); } }} className="min-h-11 rounded-[var(--exm-r-field)] border border-exm-line-strong bg-exm-bg px-3 text-[14px] text-exm-ivory">
                <option value="rozwazania">Z rozważaniami</option>
                <option value="paciorki">Paciorek po paciorku</option>
              </select>
            </label>
            <label className="flex items-center gap-3 text-[14px] text-exm-text"><input type="checkbox" checked={obrazy} onChange={(e) => { setObrazy(e.target.checked); ls.set("exm_modl_obrazy", e.target.checked); }} className="h-5 w-5 accent-[#C9A24A]" /> Pokaż obrazy</label>
            {!kor && <label className="flex items-center gap-3 text-[14px] text-exm-text sm:col-span-2"><input type="checkbox" checked={dodatki} onChange={(e) => { setDodatki(e.target.checked); ls.set("exm_modl_dodatki", e.target.checked); }} className="h-5 w-5 accent-[#C9A24A]" /> Modlitwa fatimska po dziesiątce</label>}
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {obraz?.src && (
          <div className="relative h-[26vh] shrink-0 overflow-hidden bg-black lg:h-auto">
            <img src={obraz.src} alt={obraz.alt} className={`h-full w-full ${obraz.fit === "contain" ? "object-contain" : "object-cover"}`} style={{ objectPosition: obraz.pos }} />
          </div>
        )}

        <div data-scroll className={`min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-10 sm:py-10 ${!obraz?.src ? "lg:col-span-2" : ""}`}>
          <div className="mx-auto max-w-[640px]">
            {resume != null && ekran === 0 && (
              <div className="mb-6 rounded-[var(--exm-r-card)] border border-exm-gold-line p-4 text-[15px]">
                <p className="text-exm-ivory">Ostatnio przerwano przy: {resume === 6 ? "zakończeniu" : `${kor ? "dziesiątce" : "tajemnicy"} ${resume}`}.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => idz(resume)} className="btn-relic !min-h-11 !px-4 !py-2 text-[14px]">Kontynuuj</button>
                  <button type="button" onClick={() => setResume(null)} className="btn-ghost !min-h-11 !px-4 !py-2 text-[14px]">Zacznij od początku</button>
                </div>
              </div>
            )}

            {ekran < 7 && (
              <div className="flex items-center gap-2" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((i) => <span key={i} className={`h-3 w-3 rounded-full border ${i < ekran ? "border-exm-gold bg-exm-gold/60" : i === ekran ? "border-exm-gold bg-exm-gold" : "border-white/25"}`} />)}
              </div>
            )}
            <p aria-live="polite" className="mt-4 text-[13px] text-exm-muted">{etyk}{!kor && ekran >= 1 && ekran <= 5 ? ` · ${m.nazwa}` : ""}</p>

            {ekran === 0 && (
              <div className="mt-3">
                <h2 className="font-exm-serif text-[28px] leading-tight text-exm-ivory sm:text-[34px]">{m.nazwa}</h2>
                {moznaCalosc(m) && (
                  <div className="mt-5 rounded-[var(--exm-r-card)] border border-exm-gold-line p-4">
                    <button type="button" onClick={calosc} className="btn-relic inline-flex !min-h-11 items-center gap-2 !px-5 text-[15px]"><Play className="h-4 w-4" aria-hidden="true" /> Odtwarzaj całość</button>
                    <p className="mt-2 text-[13px] text-exm-muted">Ekrany będą się zmieniać razem z nagraniem. Możesz w każdej chwili zatrzymać.</p>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <AudioBtn label="Nagranie całej modlitwy" a={m.audio.calosc} aktywny={gra?.klucz === "calosc"} gra={gra} onClick={() => graj(m.audio.calosc, "calosc")} />
                  <AudioBtn label="Posłuchaj wprowadzenia" a={m.audio.wprowadzenie} aktywny={gra?.klucz === "wpr"} gra={gra} onClick={() => graj(m.audio.wprowadzenie, "wpr")} />
                </div>
                {m.wprowadzenie && <p className={`mt-6 whitespace-pre-line font-exm-serif leading-relaxed text-[#efe7d6] ${SIZES[size]}`}>{m.wprowadzenie}</p>}
                {kor && rozw.length > 0 && (
                  <section aria-labelledby="kor-rozw" className="mt-8">
                    <h3 id="kor-rozw" className="text-[12px] font-semibold uppercase tracking-[0.12em] text-exm-gold">Rozważanie przed Koronką</h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-exm-muted">Dziesiątek Koronki nie przerywa się rozważaniami. Wybierz jedno z rozważań albo wszystkie, a potem odmów Koronkę.</p>
                    <div role="radiogroup" aria-label="Wybór rozważania" className="mt-3 flex flex-wrap gap-2">
                      {rozw.map((i) => (
                        <button key={i} type="button" role="radio" aria-checked={wybor === i} onClick={() => wybierz(i)} title={m.tajemnice[i].temat}
                          className={`min-h-11 min-w-11 rounded-full border px-3 text-[14px] ${wybor === i ? "border-exm-gold bg-exm-gold/15 text-exm-ivory" : "border-exm-line-strong text-exm-muted hover:text-exm-ivory"}`}>{RZYM[i]}</button>
                      ))}
                      <button type="button" role="radio" aria-checked={wybor === "all"} onClick={() => wybierz("all")}
                        className={`min-h-11 rounded-full border px-4 text-[14px] ${wybor === "all" ? "border-exm-gold bg-exm-gold/15 text-exm-ivory" : "border-exm-line-strong text-exm-muted hover:text-exm-ivory"}`}>Wszystkie</button>
                    </div>
                    {wybrane.map((i) => { const x = m.tajemnice[i]; return (
                      <article key={i} className="mt-6">
                        <h4 className="font-exm-serif text-[22px] leading-snug text-exm-ivory sm:text-[26px]">{RZYM[i]}. {x.temat}</h4>
                        <div className="mt-3"><AudioBtn label="Posłuchaj rozważania" a={x.audio_rozwazanie} aktywny={gra?.klucz === `r${x.nr}`} gra={gra} onClick={() => graj(x.audio_rozwazanie, `r${x.nr}`)} /></div>
                        <p className={`mt-3 whitespace-pre-line font-exm-serif leading-relaxed text-[#efe7d6] ${SIZES[size]}`}>{x.rozwazanie}</p>
                        {x.siglum && <p className="mt-2 text-[13px] italic text-exm-muted">{x.siglum}</p>}
                      </article>
                    ); })}
                  </section>
                )}
                <BlokModlitwy key="s" tytul="Modlitwy na początek" items={modlitwyStart} />
              </div>
            )}

            {t && (
              <div className="mt-3">
                <h2 className="font-exm-serif text-[28px] leading-tight text-exm-ivory sm:text-[34px]">{kor ? `Dziesiątka ${t.nr}` : t.tytul}</h2>
                {!kor && t.siglum && <p className="mt-2 text-[14px] italic text-exm-muted">{t.siglum}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  {!kor && <AudioBtn label="Posłuchaj rozważania" a={t.audio_rozwazanie} aktywny={gra?.klucz === `r${t.nr}`} gra={gra} onClick={() => graj(t.audio_rozwazanie, `r${t.nr}`)} />}
                  <AudioBtn label="Módl się z nagraniem dziesiątki" a={t.audio_dziesiatka} aktywny={gra?.klucz === `d${t.nr}`} gra={gra} onClick={() => graj(t.audio_dziesiatka, `d${t.nr}`)} />
                </div>
                {!kor && t.rozwazanie && <p className={`mt-5 whitespace-pre-line font-exm-serif leading-relaxed text-[#efe7d6] ${SIZES[size]}`}>{t.rozwazanie}</p>}
                {!kor && t.intencja && <p className="mt-4 font-exm-serif text-[17px] italic text-exm-ivory">{t.intencja}</p>}
                {!kor && t.rozwazanie && <p className="mt-5 text-[14px] text-exm-muted">Zatrzymaj się chwilę w ciszy.</p>}
                <BlokModlitwy key={`d${t.nr}`} tytul={kor ? "Dziesiątka" : "Dziesiątka różańca"} items={modlitwyDz} />
              </div>
            )}

            {ekran === 6 && (
              <div className="mt-3">
                <h2 className="font-exm-serif text-[28px] leading-tight text-exm-ivory sm:text-[34px]">Zakończenie</h2>
                <div className="mt-4 flex flex-wrap gap-2">
                  <AudioBtn label="Posłuchaj zakończenia" a={m.audio.zakonczenie} aktywny={gra?.klucz === "zak"} gra={gra} onClick={() => graj(m.audio.zakonczenie, "zak")} />
                </div>
                <BlokModlitwy key="k" tytul={kor ? "Na zakończenie" : "Na zakończenie"} items={modlitwyKoniec} />
                {m.zakonczenie && <p className={`mt-6 whitespace-pre-line font-exm-serif leading-relaxed text-[#efe7d6] ${SIZES[size]}`}>{m.zakonczenie}</p>}
                <p className="mt-5 font-exm-serif text-[18px] text-exm-ivory">{F.znak}</p>
              </div>
            )}

            {ekran === 7 && (
              <div className="space-y-6 py-6 text-center">
                <p className="font-exm-serif text-[34px] text-exm-ivory">Amen.</p>
                <p className="text-[15px] text-exm-muted">Możesz jeszcze chwilę pozostać w ciszy.</p>
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                  <Link to="/cisza/chwila" className="btn-relic !min-h-11 !px-5 !py-2 text-[14px]">Zostań w ciszy</Link>
                  <Link to="/cisza/coram-deo" className="btn-ghost !min-h-11 !px-5 !py-2 text-[14px]">Wróć do Coram Deo</Link>
                  <button type="button" onClick={() => idz(0)} className="inline-flex min-h-11 items-center px-3 text-[14px] text-exm-gold hover:underline">Wróć na początek</button>
                </div>
              </div>
            )}

            {blad && <p role="alert" className="mt-5 text-[14px] text-[#e9a0a0]">{blad}</p>}
          </div>
        </div>
      </div>

      {/* Odtwarzanie całości */}
      {(listaGra || czeka) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-exm-gold-line bg-[#0d0d0e] px-4 py-2 sm:px-10">
          <p className="mr-auto text-[13px] text-exm-muted">
            {czeka ? <span className="text-exm-ivory">Odmów tę dziesiątkę samodzielnie, potem przejdź dalej.</span>
              : <>Odtwarzanie całości · <span className="text-exm-ivory">{RODZAJ[gra?.rodzaj] || ""}{ekran >= 1 && ekran <= 5 ? ` ${ekran}` : ""}</span>{gra?.d ? ` · ${mmss(gra.t)} / ${mmss(gra.d)}` : ""}</>}
          </p>
          {czeka
            ? <button type="button" onClick={() => H.current.nastepny()} className="btn-relic !min-h-11 !px-4 text-[14px]">Dalej w nagraniu</button>
            : <button type="button" onClick={() => { const el = audio.current; if (el) { if (el.paused) el.play().catch(() => {}); else el.pause(); } }} className={btn} aria-label={gra?.playing ? "Pauza" : "Wznów"}>{gra?.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>}
          <button type="button" onClick={zatrzymaj} className={btn} aria-label="Zakończ odtwarzanie"><Square className="h-4 w-4" /></button>
        </div>
      )}

      {ekran < 7 && (
        <div className="flex items-center gap-3 border-t border-white/5 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 sm:px-10">
          <button type="button" onClick={prev} disabled={ekran === 0} className="btn-ghost inline-flex !min-h-12 items-center gap-1 !px-4 text-[15px] disabled:opacity-30"><ChevronLeft className="h-5 w-5" aria-hidden="true" /> Wstecz</button>
          <button type="button" onClick={next} className="btn-relic inline-flex !min-h-12 flex-1 items-center justify-center gap-1 text-[16px]">{ekran === 0 ? (kor ? "Pierwsza dziesiątka" : "Pierwsza tajemnica") : ekran === 6 ? "Amen" : "Dalej"} <ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
        </div>
      )}
    </div>
  );
}
