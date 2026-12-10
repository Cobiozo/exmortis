import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Minus, Plus, Settings2 } from "lucide-react";
import { useCisza, rozaniecDzis } from "@/components/exmortis/cisza2/ciszaData";
import { PlayButton } from "@/components/exmortis/cisza2/ui";
import { CZESCI, krokiRozanca, krokiKoronki, etykieta } from "@/components/exmortis/cisza2/modlitwy";
import { modlitwa } from "@/components/exmortis/cisza2/modlitwyDane";
import TrybRozwazan from "@/components/exmortis/cisza2/TrybRozwazan";
import { OBRAZ_JM, OBRAZ_ROZANIEC } from "@/components/exmortis/cisza2/obrazy";

// Modlitwa prowadzona (9.12.2026): /cisza/coram-deo/rozaniec/modlitwa?czesc=… i /cisza/coram-deo/koronka/modlitwa.
// Paciorek po paciorku, wyłącznie ręcznie („Dalej” / „Wstecz”, strzałki, spacja) — nic nie przełącza się samo.
// Miejsce przerwania, rozmiar tekstu i oprawa pamiętane tylko w tej przeglądarce. Nic nie trafia na serwer ani do analityki.
// Gdy treść ma nagranie i wejście jest z ?nagranie=1 — odtwarzanie przez wspólny odtwarzacz (jedno audio), tekst
// prowadzimy ręcznie (synchronizacja dopiero z rzeczywistymi znacznikami czasu).
const ls = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* bez pamięci */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* bez pamięci */ } },
};
const SIZES = ["text-[19px] sm:text-[21px]", "text-[22px] sm:text-[25px]", "text-[26px] sm:text-[30px]"];

function Paciorki({ k, typ }) {
  const dz = k.dz || 0;
  return (
    <div className="space-y-2" aria-hidden="true">
      <div className="flex items-center gap-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full border ${i < dz ? "border-exm-gold bg-exm-gold/60" : i === dz ? "border-exm-gold bg-exm-gold" : "border-white/25"}`} />
        ))}
        <span className="ml-1 text-[12px] text-exm-muted">{typ === "koronka" ? "dziesiątki" : "tajemnice"}</span>
      </div>
      {k.z ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {Array.from({ length: k.z }, (_, i) => i + 1).map((i) => (
            <span key={i} className={`h-2.5 w-2.5 rounded-full ${i <= (k.pac || 0) ? "bg-exm-gold" : "bg-white/15"}`} />
          ))}
        </div>
      ) : <div className="h-2.5" />}
    </div>
  );
}

function Krok({ k, size }) {
  if (k.faza === "tajemnica") {
    return (
      <div className="space-y-4">
        <h2 className="font-exm-serif text-[28px] leading-tight text-exm-ivory sm:text-[34px]">{k.tajemnica}</h2>
        {k.siglum && <p className="text-[14px] italic text-exm-muted">{k.siglum}</p>}
        {k.rozwazanie && <p className={`whitespace-pre-line font-exm-serif leading-relaxed text-[#efe7d6] ${SIZES[size]}`}>{k.rozwazanie}</p>}
        <p className="text-[14px] text-exm-muted">Zatrzymaj się chwilę w ciszy, zanim przejdziesz do dziesiątki.</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-exm-gold">{k.nazwa}{k.opc ? <span className="ml-2 normal-case tracking-normal text-exm-muted">· nieobowiązkowo</span> : null}</h2>
      <p className={`whitespace-pre-line font-exm-serif leading-relaxed text-[#efe7d6] ${SIZES[size]}`}>{k.tekst}</p>
    </div>
  );
}

function TrybPaciorki({ typ, onTryb }) {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const { data, error } = useCisza();
  const czesc = typ === "rozaniec" ? (CZESCI[sp.get("czesc")] ? sp.get("czesc") : rozaniecDzis()) : null;
  const m = useMemo(() => modlitwa(data, czesc || "koronka"), [data, czesc]);
  const row = m?.tresc || null;
  const nagranie = sp.get("nagranie") === "1" && !!row?.audio_url;
  const back = typ === "rozaniec" ? "/cisza/coram-deo/rozaniec" : "/cisza/coram-deo/koronka";
  const backLabel = typ === "rozaniec" ? "Wróć do Różańca" : "Wróć do Koronki";
  const tytul = typ === "rozaniec" ? CZESCI[czesc]?.nazwa : "Koronka do Miłosierdzia Bożego";

  const [dodatki, setDodatki] = useState(() => ls.get("exm_modl_dodatki", true));
  const kroki = useMemo(() => {
    if (!m) return [];
    return typ === "rozaniec" ? krokiRozanca(m, { dodatki }) : krokiKoronki(m);
  }, [m, typ, dodatki]);

  const key = `exm_modl_${typ}_${czesc || "k"}`;
  const [idx, setIdx] = useState(0);
  const [resume, setResume] = useState(null);
  const [size, setSize] = useState(() => ls.get("exm_modl_rozmiar", 0));
  const [licznik, setLicznik] = useState(() => ls.get("exm_modl_licznik", true));
  const [caly, setCaly] = useState(false);
  const [menu, setMenu] = useState(false);
  const [cisza, setCisza] = useState(false);
  const oprawy = useMemo(() => {
    // „Obraz tajemnicy” zmienia się z dziesiątką; na wprowadzeniu i zakończeniu pokazuje obraz główny.
    const own = typ === "koronka"
      ? [{ id: "taj", nazwa: "Obraz dziesiątki", obraz: OBRAZ_JM, fit: "contain", taj: true }, { id: "jm", nazwa: "Jezus Miłosierny", obraz: OBRAZ_JM, fit: "contain" }]
      : [{ id: "taj", nazwa: "Obraz tajemnicy", obraz: OBRAZ_ROZANIEC, fit: "cover", taj: true }, { id: "roz", nazwa: "Różaniec", obraz: OBRAZ_ROZANIEC, fit: "cover" }];
    const rest = (data?.oprawy || []).map((o) => ({ id: o.id, nazwa: o.nazwa, obraz: o.obraz, fit: "cover" }));
    return [...own, ...rest, { id: "brak", nazwa: "Bez obrazu", obraz: "" }];
  }, [data, typ]);
  const [oprawaId, setOprawaId] = useState(() => ls.get(`exm_modl_oprawa_${typ}`, null));
  const oprawa = oprawy.find((o) => o.id === oprawaId) || oprawy[0];
  const root = useRef(null);
  const live = useRef(null);

  // Wznowienie: pytamy, nie przeskakujemy sami.
  useEffect(() => {
    if (!kroki.length) return;
    // Przejście z trybu „Z rozważaniami”: od tej samej tajemnicy (od=1–5), od zakończenia (6) albo od początku (0).
    const od = sp.get("od");
    if (od != null) {
      const n = Number(od);
      const i = n >= 1 && n <= 5 ? kroki.findIndex((x) => x.dz === n) : n >= 6 ? kroki.findIndex((x) => x.faza === "koniec") : 0;
      setResume(null); setIdx(Math.max(0, i)); return;
    }
    const s = ls.get(key, null);
    if (s && s.i > 0 && s.i < kroki.length) setResume(s.i); else setResume(null);
    setIdx(0);
  }, [key, kroki.length]);
  useEffect(() => { if (kroki.length && idx > 0 && idx < kroki.length) ls.set(key, { i: idx }); if (idx >= kroki.length && kroki.length) ls.del(key); }, [idx, key, kroki.length]);
  useEffect(() => { document.title = `${tytul || "Modlitwa"} — modlitwa prowadzona | Coram Deo`; }, [tytul]);

  const done = kroki.length > 0 && idx >= kroki.length;
  const k = kroki[Math.min(idx, kroki.length - 1)];
  const obrazTaj = oprawa.taj && k?.dz ? m?.tajemnice?.[k.dz - 1]?.obraz || null : null;
  const obraz = obrazTaj || oprawa.obraz;
  const fit = obrazTaj ? "cover" : oprawa.fit;
  const next = () => { setResume(null); setIdx((i) => Math.min(kroki.length, i + 1)); root.current?.querySelector("[data-scroll]")?.scrollTo({ top: 0 }); };
  const prev = () => { setResume(null); setIdx((i) => Math.max(0, i - 1)); root.current?.querySelector("[data-scroll]")?.scrollTo({ top: 0 }); };
  const close = () => { if (document.fullscreenElement) document.exitFullscreen?.(); navigate(back, { replace: true }); };

  // Klawiatura: → / spacja / Enter = dalej, ← = wstecz, Esc = wyjście; pętla Tab w nakładce.
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    el.querySelector("[data-autofocus]")?.focus({ preventScroll: true });
    const onKey = (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (e.key === "Escape") { e.preventDefault(); if (menu) setMenu(false); else close(); return; }
      if (["input", "select", "textarea"].includes(tag)) return;
      if (!done && (e.key === "ArrowRight" || (e.key === " " && tag !== "button"))) { e.preventDefault(); next(); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); prev(); return; }
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll('a[href],button:not([disabled]),select,input,[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [kroki.length, done, menu]);

  const shell = (children) => (
    <div ref={root} role="dialog" aria-modal="true" aria-label={`Modlitwa prowadzona: ${tytul || ""}`} className="fixed inset-0 z-[75] flex flex-col bg-[#070707] text-exm-text">{children}</div>
  );
  if (error) return shell(<div className="p-6"><Link to={back} className="text-exm-gold underline">{backLabel}</Link><p className="mt-4 text-exm-muted">Nie udało się wczytać modlitwy. Odśwież stronę za chwilę.</p></div>);
  if (!data) return shell(<div className="grid flex-1 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-exm-gold" aria-label="Wczytywanie" /></div>);
  if (!m || !kroki.length) return shell(<div className="p-6"><Link to={back} className="text-exm-gold underline">{backLabel}</Link><p className="mt-4 text-exm-muted">Ta modlitwa nie jest teraz dostępna.</p></div>);

  const btn = "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-[14px] text-exm-muted hover:text-exm-ivory";
  const setS = (v) => { setSize(v); ls.set("exm_modl_rozmiar", v); };

  return shell(
    <>
      {/* Pasek górny */}
      <div className="flex items-center justify-between gap-2 border-b border-white/5 px-3 pb-2 pt-[calc(8px+env(safe-area-inset-top))] sm:px-6">
        <button type="button" data-autofocus onClick={close} className={btn}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">{backLabel}</span><span className="sm:hidden">Wróć</span></button>
        <p className="min-w-0 truncate text-center text-[13px] text-exm-muted"><span className="text-exm-gold">{typ === "rozaniec" ? "ROSARIUM" : "MISERICORDIA"}</span> · {tytul}</p>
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
              <select value="paciorki" onChange={(e) => { if (e.target.value === "rozwazania") onTryb("rozwazania", done ? 0 : k?.dz || (k?.faza === "koniec" ? 6 : 0)); }} className="min-h-11 rounded-[var(--exm-r-field)] border border-exm-line-strong bg-exm-bg px-3 text-[14px] text-exm-ivory">
                <option value="rozwazania">Z rozważaniami</option>
                <option value="paciorki">Paciorek po paciorku</option>
              </select>
            </label>
            <label className="flex items-center gap-3 text-[14px] text-exm-text"><input type="checkbox" checked={licznik} onChange={(e) => { setLicznik(e.target.checked); ls.set("exm_modl_licznik", e.target.checked); }} className="h-5 w-5 accent-[#C9A24A]" /> Pokaż paciorki</label>
            <label className="flex items-center gap-3 text-[14px] text-exm-text"><input type="checkbox" checked={caly} onChange={(e) => setCaly(e.target.checked)} className="h-5 w-5 accent-[#C9A24A]" /> Cały tekst na jednej stronie</label>
            {typ === "rozaniec" && <label className="flex items-center gap-3 text-[14px] text-exm-text"><input type="checkbox" checked={dodatki} onChange={(e) => { setDodatki(e.target.checked); ls.set("exm_modl_dodatki", e.target.checked); setIdx(0); }} className="h-5 w-5 accent-[#C9A24A]" /> Modlitwa fatimska po dziesiątce</label>}
            <label className="flex items-center gap-3 text-[14px] text-exm-text sm:col-span-3">Obraz
              <select value={oprawa.id} onChange={(e) => { setOprawaId(e.target.value); ls.set(`exm_modl_oprawa_${typ}`, e.target.value); }} className="min-h-11 rounded-[var(--exm-r-field)] border border-exm-line-strong bg-exm-bg px-3 text-[14px] text-exm-ivory">
                {oprawy.map((o) => <option key={o.id} value={o.id}>{o.nazwa}</option>)}
              </select>
            </label>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {obraz && !cisza && (
          <div className="relative h-[22vh] shrink-0 overflow-hidden bg-black lg:h-auto">
            <img src={obraz} alt="" className={`h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"}`} />
          </div>
        )}
        {obraz && cisza && (
          <div className="relative min-h-0 flex-1 overflow-hidden bg-black lg:col-span-2"><img src={obraz} alt="" className={`h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"}`} /></div>
        )}

        {!cisza && (
          <div data-scroll className={`min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-10 sm:py-10 ${!obraz ? "lg:col-span-2" : ""}`}>
            <div className="mx-auto max-w-[640px]">
              {nagranie && <div className="mb-6 flex flex-wrap items-center gap-3"><PlayButton t={row} /><span className="text-[13px] text-exm-muted">Nagranie gra we wspólnym odtwarzaczu. Tekst prowadź samodzielnie.</span></div>}

              {resume != null && !done && !caly && (
                <div className="mb-6 rounded-[var(--exm-r-card)] border border-exm-gold-line p-4 text-[15px]">
                  <p className="text-exm-ivory">Ostatnio przerwano przy: {etykieta(kroki[resume], typ)}.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => { setIdx(resume); setResume(null); }} className="btn-relic !min-h-11 !px-4 !py-2 text-[14px]">Kontynuuj</button>
                    <button type="button" onClick={() => setResume(null)} className="btn-ghost !min-h-11 !px-4 !py-2 text-[14px]">Zacznij od początku</button>
                  </div>
                </div>
              )}

              {caly ? (
                <ol className="space-y-6">
                  {kroki.map((x, i) => (
                    <li key={i} className={i === idx ? "rounded-[var(--exm-r-card)] border border-exm-gold-line p-4" : ""}>
                      <p className="mb-1 text-[12px] text-exm-muted">{etykieta(x, typ)}</p>
                      <Krok k={x} size={size} />
                    </li>
                  ))}
                </ol>
              ) : done ? (
                <div className="space-y-6 py-6 text-center">
                  <p className="font-exm-serif text-[34px] text-exm-ivory">Amen.</p>
                  <p className="text-[15px] text-exm-muted">Możesz jeszcze chwilę pozostać w ciszy.</p>
                  <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                    <button type="button" onClick={() => setCisza(true)} className="btn-relic !min-h-11 !px-5 !py-2 text-[14px]">Zostań w ciszy</button>
                    <Link to="/cisza/coram-deo" className="btn-ghost !min-h-11 !px-5 !py-2 text-[14px]">Wróć do Coram Deo</Link>
                    <Link to="/cisza/coram-deo#medytacje" className="inline-flex min-h-11 items-center px-3 text-[14px] text-exm-gold hover:underline">Przeczytaj rozważanie</Link>
                  </div>
                </div>
              ) : (
                <>
                  {licznik && <Paciorki k={k} typ={typ} />}
                  <p ref={live} aria-live="polite" className="mt-5 text-[13px] text-exm-muted">{etykieta(k, typ)}{k.tajemnica && k.faza !== "tajemnica" ? ` · ${k.tajemnica}` : ""}</p>
                  <div className="mt-3"><Krok k={k} size={size} /></div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Nawigacja dolna */}
      {cisza ? (
        <div className="flex justify-center px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3"><button type="button" onClick={() => setCisza(false)} className={btn}>Pokaż tekst</button></div>
      ) : !caly && !done && (
        <div className="flex items-center gap-3 border-t border-white/5 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 sm:px-10">
          <button type="button" onClick={prev} disabled={idx === 0} className="btn-ghost inline-flex !min-h-12 items-center gap-1 !px-4 text-[15px] disabled:opacity-30"><ChevronLeft className="h-5 w-5" aria-hidden="true" /> Wstecz</button>
          <button type="button" onClick={next} className="btn-relic inline-flex !min-h-12 flex-1 items-center justify-center gap-1 text-[16px]">Dalej <ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
        </div>
      )}
    </>
  );
}

// Wybór trybu (10.12.2026): ?tryb=rozwazania|paciorki, potem ostatni wybór w tej przeglądarce, potem domyślny z panelu.
export default function ModlitwaProwadzona({ typ }) {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const { data, error } = useCisza();
  const czesc = typ === "rozaniec" ? (CZESCI[sp.get("czesc")] ? sp.get("czesc") : rozaniecDzis()) : "koronka";
  const chce = ["rozwazania", "paciorki"].includes(sp.get("tryb")) ? sp.get("tryb") : ls.get("exm_modl_tryb", null);
  const tryb = chce || data?.modlitwy_ust?.tryb || (data || error ? "rozwazania" : null);
  const m = useMemo(() => modlitwa(data, czesc), [data, czesc]);
  const back = typ === "rozaniec" ? "/cisza/coram-deo/rozaniec" : "/cisza/coram-deo/koronka";
  const zmien = (t, od) => {
    ls.set("exm_modl_tryb", t);
    const q = new URLSearchParams(sp);
    q.set("tryb", t); q.set("od", String(od || 0)); q.delete("nagranie");
    navigate(`?${q.toString()}`, { replace: true });
  };
  if (!tryb || (tryb === "rozwazania" && !data && !error)) {
    return <div role="dialog" aria-modal="true" aria-label="Wczytywanie modlitwy" className="fixed inset-0 z-[75] grid place-items-center bg-[#070707]"><Loader2 className="h-6 w-6 animate-spin text-exm-gold" aria-label="Wczytywanie" /></div>;
  }
  if (tryb === "rozwazania" && m) {
    const od = sp.get("od");
    return <TrybRozwazan key={`${czesc}-${od}`} typ={typ} czesc={czesc} m={m} back={back} backLabel={typ === "rozaniec" ? "Wróć do Różańca" : "Wróć do Koronki"}
      od={od != null ? Number(od) || 0 : null} onTryb={zmien} />;
  }
  return <TrybPaciorki key={`${czesc}-${sp.get("od")}`} typ={typ} onTryb={zmien} />;
}
