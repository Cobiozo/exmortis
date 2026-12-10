import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ExternalLink, Loader2, Monitor, Smartphone } from "lucide-react";
import { Notice } from "@/components/admin/ui/kit";
import { OBRAZ_JM, OBRAZ_ROZANIEC } from "@/components/exmortis/cisza2/obrazy";
import { RZYM } from "@/components/exmortis/cisza2/modlitwyDane";
import { cisza, inp, lbl } from "../api";
import { SlotAudio, SlotObraz } from "./Pola";
import { NAZWY, ROZ_ZALECANE, altSerii, fmt, obrazSerii, sameJson, stan, znaki } from "./mUtils";

// Edytor części Różańca / Koronki (10.12.2026). Kroki w kolejności modlitwy, podgląd na żywo, autozapis szkicu co 20 s,
// publikacja z potwierdzeniem. Szkic nie zmienia strony — dopiero „Opublikuj zmiany”.
// Koronka: pięć rozważań PRZED Koronką (dziesiątek nie przerywamy), nagrania dziesiątek w kroku „Nagrania dziesiątek”.
const PUSTY = { wprowadzenie: "", przebieg: "", zakonczenie: "", obraz: "", obraz_alt: "", audio: {}, tajemnice: [] };
const dt = (v) => (v ? new Intl.DateTimeFormat("pl-PL", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Warsaw" }).format(new Date(v)) : "");

function Podglad({ czesc, f, krok, widok }) {
  const kor = czesc === "koronka";
  const t = typeof krok === "number" ? f.tajemnice[krok - 1] || {} : null;
  const src = t ? t.obraz || obrazSerii(czesc, krok) : f.obraz || (kor ? OBRAZ_JM : OBRAZ_ROZANIEC);
  const pos = t ? `${t.fokus?.x ?? 50}% ${t.fokus?.y ?? 50}%` : "50% 30%";
  const tel = widok === "tel";
  return (
    <div className={`mx-auto overflow-hidden border hairline bg-[#070707] ${tel ? "w-[300px]" : "w-full"}`}>
      <div className={tel ? "" : "grid grid-cols-[5fr_7fr]"}>
        {src && <img src={src} alt="" className={`${tel ? "h-28" : "h-full min-h-[260px]"} w-full ${kor && !t ? "object-contain" : "object-cover"}`} style={{ objectPosition: pos }} />}
        <div className="p-4 text-[#efe7d6]">
          <p className="text-[11px] text-foreground/50">{t ? (kor ? "Rozważanie przed Koronką" : `Tajemnica ${krok} z 5`) : krok === "zak" ? "Zakończenie" : "Rozpoczęcie"}</p>
          {t ? (
            <>
              <p className="mt-1 font-exm-serif text-xl leading-tight text-[#F5EFE1]">{kor ? `${RZYM[krok - 1]}. ${t.temat || "Tytuł rozważania"}` : t.tytul || "Tytuł tajemnicy"}</p>
              {!kor && t.siglum && <p className="mt-1 text-[11px] italic text-foreground/55">{t.siglum}</p>}
              {t.rozwazanie && <p className="mt-2 line-clamp-[10] whitespace-pre-line font-exm-serif text-[13px] leading-relaxed">{t.rozwazanie}</p>}
              {kor && t.siglum && <p className="mt-1 text-[11px] italic text-foreground/55">{t.siglum}</p>}
              {!kor && t.intencja && <p className="mt-2 font-exm-serif text-[13px] italic">{t.intencja}</p>}
              {!kor && <p className="mt-3 border hairline px-2 py-1.5 text-[11px] text-[#F5EFE1]">Ojcze nasz · 10 × Zdrowaś Maryjo · Chwała Ojcu · O mój Jezu</p>}
            </>
          ) : (
            <p className="mt-2 line-clamp-[10] whitespace-pre-line font-exm-serif text-[13px] leading-relaxed">{(krok === "zak" ? f.zakonczenie : f.wprowadzenie) || "—"}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Edytor({ c, ust, onBack, onReload }) {
  const kor = c.czesc === "koronka";
  const start = { ...PUSTY, ...(c.szkic || c.dane || {}) };
  const [f, setF] = useState(start);
  const zapisane = useRef(start);
  const [maSzkic, setMaSzkic] = useState(!!c.szkic);
  const [krok, setKrok] = useState(1);
  const [widok, setWidok] = useState("tel");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [potw, setPotw] = useState("");
  const dirty = !sameJson(f, zapisane.current);
  const s = stan(c.czesc, f, ust);
  const co = kor ? "Dziesiątka" : "Tajemnica";

  const setT = (i, p) => setF((x) => ({ ...x, tajemnice: [0, 1, 2, 3, 4].map((j) => (j === i ? { ...(x.tajemnice[j] || {}), ...p } : x.tajemnice[j] || {})) }));
  const setA = (k, v) => setF((x) => ({ ...x, audio: { ...(x.audio || {}), [k]: v } }));

  const zapisz = async (cicho = false) => {
    const snap = f;
    if (!cicho) setBusy("szkic");
    setErr("");
    try {
      await cisza("modlitwa_szkic", { czesc: c.czesc, dane: snap });
      zapisane.current = snap; setMaSzkic(true);
      setMsg(`Szkic zapisany ${dt(new Date())}.`);
    } catch (e) { setErr(e.message); }
    if (!cicho) setBusy("");
  };
  const publikuj = async () => {
    setBusy("pub"); setErr(""); setPotw("");
    try {
      await cisza("modlitwa_szkic", { czesc: c.czesc, dane: f });
      zapisane.current = f;
      await cisza("modlitwa_publikuj", { czesc: c.czesc });
      setMaSzkic(false); setMsg("Opublikowano. Strona modlitwy i tekst są już zaktualizowane.");
      onReload();
    } catch (e) { setErr(e.message); setMaSzkic(true); }
    setBusy("");
  };
  const odrzuc = async () => {
    setBusy("odrz"); setErr(""); setPotw("");
    try { await cisza("modlitwa_odrzuc", { czesc: c.czesc }); onReload(true); } catch (e) { setErr(e.message); setBusy(""); }
  };

  // Autozapis szkicu co 20 s, gdy są zmiany; ostrzeżenie przy zamykaniu karty.
  const H = useRef({}); H.current = { dirty, zapisz, busy };
  useEffect(() => {
    const id = setInterval(() => { if (H.current.dirty && !H.current.busy) H.current.zapisz(true); }, 20000);
    const bu = (e) => { if (H.current.dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", bu);
    return () => { clearInterval(id); window.removeEventListener("beforeunload", bu); };
  }, []);

  const podgladUrl = kor ? "/cisza/coram-deo/koronka/modlitwa?tryb=rozwazania" : `/cisza/coram-deo/rozaniec/modlitwa?czesc=${c.czesc}&tryb=rozwazania`;
  const kroki = [["wpr", "Wprowadzenie"], ...[1, 2, 3, 4, 5].map((n) => [n, kor ? `Rozważanie ${RZYM[n - 1]}` : `${co} ${n}`]), ["zak", "Zakończenie"], ["nagr", kor ? "Nagrania dziesiątek" : "Nagrania całości"]];
  const okKrok = (k) => {
    if (k === "wpr") return !!f.wprowadzenie;
    if (k === "zak") return !!f.zakonczenie;
    if (k === "nagr") return !!(f.audio?.calosc || f.audio?.dziesiatki || (kor && f.tajemnice.some((x) => x?.audio_dziesiatka)));
    const t = f.tajemnice[k - 1] || {};
    return kor ? !!t.rozwazanie : !!(t.tytul && t.rozwazanie);
  };
  const t = typeof krok === "number" ? f.tajemnice[krok - 1] || {} : null;
  const ta = (props) => <textarea {...props} className={`${inp} min-h-[9rem] font-exm-serif text-[15px] leading-relaxed`} />;

  return (
    <div className="space-y-5">
      {/* Pasek: powrót, nazwa, stan, działania */}
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-2 border-b hairline bg-[#0A0A0B]/95 px-1 py-3 backdrop-blur">
        <button type="button" onClick={() => { if (!dirty || window.confirm("Masz niezapisane zmiany. Wyjść bez zapisu?")) onBack(); }} className="inline-flex min-h-10 items-center gap-1.5 px-2 text-sm text-foreground/70 hover:text-[#C9A24A]"><ArrowLeft className="h-4 w-4" /> Wszystkie części</button>
        <h3 className="relic-heading mr-auto text-xl">{NAZWY[c.czesc]}</h3>
        <span className="text-xs text-foreground/55">{dirty ? "Niezapisane zmiany" : maSzkic ? "Szkic — nieopublikowany" : c.nowa ? "Jeszcze nie publikowano z panelu" : `Opublikowano ${dt(c.opublikowano_at)}`}</span>
        <a href={podgladUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 border hairline px-3 text-xs hover:border-[#C9A24A]"><ExternalLink className="h-3.5 w-3.5" /> Strona (opublikowana)</a>
        <button type="button" onClick={() => zapisz(false)} disabled={!!busy || !dirty} className="inline-flex min-h-10 items-center gap-1.5 border hairline px-3 text-sm hover:border-[#C9A24A] disabled:opacity-40">{busy === "szkic" && <Loader2 className="h-4 w-4 animate-spin" />} Zapisz szkic</button>
        <button type="button" onClick={() => setPotw("pub")} disabled={!!busy || (!dirty && !maSzkic && !c.nowa)} className="btn-relic inline-flex !min-h-10 items-center gap-1.5 !px-4 !py-2 text-sm disabled:opacity-40">{busy === "pub" && <Loader2 className="h-4 w-4 animate-spin" />} Opublikuj zmiany</button>
      </div>

      {potw === "pub" && (
        <div className="border border-[#C9A24A]/50 bg-[#C9A24A]/5 p-4 text-sm">
          <p className="text-[#F5EFE1]">Opublikować {NAZWY[c.czesc].toLowerCase()}? Strona modlitwy i strona z tekstem zmienią się od razu.</p>
          {s.uwagi.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-foreground/65">{s.uwagi.slice(0, 6).map((u) => <li key={u}>{u}</li>)}</ul>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={publikuj} className="btn-relic !min-h-10 !px-4 !py-2 text-sm">Tak, opublikuj</button>
            <button type="button" onClick={() => setPotw("")} className="btn-ghost !min-h-10 !px-4 !py-2 text-sm">Anuluj</button>
          </div>
        </div>
      )}
      {potw === "odrz" && (
        <div className="border border-red-400/40 bg-red-500/5 p-4 text-sm">
          <p className="text-[#F5EFE1]">Odrzucić szkic i wrócić do wersji opublikowanej? Zmian ze szkicu nie da się przywrócić.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={odrzuc} className="border border-red-400/60 px-4 py-2 text-sm text-red-200 hover:bg-red-500/10">Odrzuć szkic</button>
            <button type="button" onClick={() => setPotw("")} className="btn-ghost !min-h-10 !px-4 !py-2 text-sm">Anuluj</button>
          </div>
        </div>
      )}
      {err && <Notice tone="error">{err}</Notice>}
      {msg && !err && <p className="text-xs text-foreground/55" role="status">{msg}{maSzkic && !c.nowa && <> · <button type="button" onClick={() => setPotw("odrz")} className="underline hover:text-[#C9A24A]">Odrzuć szkic</button></>}</p>}
      {!msg && maSzkic && !c.nowa && <p className="text-xs text-foreground/55">Masz nieopublikowany szkic{c.updated_at ? ` z ${dt(c.updated_at)}` : ""}{c.zmienil ? ` (${c.zmienil})` : ""}. <button type="button" onClick={() => setPotw("odrz")} className="underline hover:text-[#C9A24A]">Odrzuć szkic</button></p>}

      <div className="grid gap-6 xl:grid-cols-[200px_minmax(0,1fr)_340px]">
        {/* Kroki */}
        <nav aria-label="Kroki modlitwy" className="flex gap-1 overflow-x-auto xl:flex-col">
          {kroki.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setKrok(k)} aria-current={krok === k ? "step" : undefined}
              className={`flex min-h-10 shrink-0 items-center gap-2 border px-3 text-left text-sm ${krok === k ? "border-[#C9A24A] text-[#F5EFE1]" : "hairline text-foreground/65 hover:text-[#F5EFE1]"}`}>
              <span className={`grid h-4 w-4 place-items-center rounded-full ${okKrok(k) ? "bg-[#C9A24A]/80 text-[#0A0A0B]" : "border border-foreground/30"}`}>{okKrok(k) && <Check className="h-3 w-3" />}</span>{l}
            </button>
          ))}
        </nav>

        {/* Formularz kroku */}
        <div className="min-w-0 space-y-4">
          {krok === "wpr" && (
            <>
              <label className={lbl}><span>Wprowadzenie (modlitwa na początek; znak krzyża dodaje się sam)</span>{ta({ value: f.wprowadzenie, maxLength: 4000, onChange: (e) => setF({ ...f, wprowadzenie: e.target.value }) })}</label>
              {!kor && <label className={lbl}><span>Informacja o przebiegu (widoczna tylko na stronie z pełnym tekstem) — nieobowiązkowo</span><textarea className={`${inp} min-h-[5rem]`} value={f.przebieg} maxLength={2000} onChange={(e) => setF({ ...f, przebieg: e.target.value })} /></label>}
              <SlotAudio label="Nagranie wprowadzenia" value={f.audio?.wprowadzenie} onChange={(v) => setA("wprowadzenie", v)} hint={kor ? "Wprowadzenie i modlitwy wstępne." : "Wprowadzenie z modlitwami początkowymi (Wierzę, Ojcze nasz, 3 × Zdrowaś, Chwała Ojcu)."} />
              <SlotObraz seria={kor ? OBRAZ_JM : OBRAZ_ROZANIEC} seriaAlt={kor ? "Obraz Jezusa Miłosiernego" : "Różaniec"} obraz={f.obraz} alt={f.obraz_alt} fokus={{ x: 50, y: 30 }} onChange={(p) => setF({ ...f, ...(p.obraz !== undefined ? { obraz: p.obraz } : {}), ...(p.obraz_alt !== undefined ? { obraz_alt: p.obraz_alt } : {}) })} />
            </>
          )}

          {t && (
            <>
              {kor ? (
                <>
                  <Notice>Rozważania Koronki pokazujemy przed modlitwą — osoba wybiera jedno albo wszystkie. Dziesiątek nie przerywamy rozważaniami (wskazanie Zgromadzenia Sióstr Matki Bożej Miłosierdzia).</Notice>
                  <label className={lbl}><span>Tytuł rozważania {RZYM[krok - 1]}</span><input className={inp} value={t.temat || ""} maxLength={160} onChange={(e) => setT(krok - 1, { temat: e.target.value })} /></label>
                </>
              ) : (
                <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <label className={lbl}><span>Tytuł tajemnicy</span><input className={inp} value={t.tytul || ""} maxLength={200} onChange={(e) => setT(krok - 1, { tytul: e.target.value })} /></label>
                  <label className={lbl}><span>Siglum (np. J 2,1–11)</span><input className={inp} value={t.siglum || ""} maxLength={120} onChange={(e) => setT(krok - 1, { siglum: e.target.value })} /></label>
                </div>
              )}
              <label className={lbl}>
                <span>Rozważanie{kor ? " — nieobowiązkowo" : ""}</span>
                {ta({ value: t.rozwazanie || "", maxLength: 4000, onChange: (e) => setT(krok - 1, { rozwazanie: e.target.value }) })}
                <span className={`block text-right ${znaki(t.rozwazanie) > ROZ_ZALECANE ? "gold-text" : "text-foreground/45"}`}>{znaki(t.rozwazanie)} znaków · ok. {Math.max(1, Math.round(String(t.rozwazanie || "").split(/\s+/).filter(Boolean).length / 150))} min czytania · zalecane do {ROZ_ZALECANE}</span>
              </label>
              {kor && <label className={lbl}><span>Źródła (np. Łk 15,11–32; KKK 1428)</span><input className={inp} value={t.siglum || ""} maxLength={120} onChange={(e) => setT(krok - 1, { siglum: e.target.value })} /></label>}
              {!kor && <label className={lbl}><span>Intencja jednym zdaniem — nieobowiązkowo</span><input className={inp} value={t.intencja || ""} maxLength={300} onChange={(e) => setT(krok - 1, { intencja: e.target.value })} placeholder="Np. Prośmy o zaufanie słowu Jezusa." /></label>}
              <SlotObraz seria={obrazSerii(c.czesc, krok)} seriaAlt={altSerii(c.czesc, krok)} obraz={t.obraz} alt={t.obraz_alt} fokus={t.fokus} onChange={(p) => setT(krok - 1, p)} />
              <SlotAudio label="Nagranie rozważania" value={t.audio_rozwazanie} onChange={(v) => setT(krok - 1, { audio_rozwazanie: v })} hint="Zapowiedź tajemnicy, siglum i rozważanie (zwykle 1–3 min)." />
              {!kor && <SlotAudio label={`Nagranie dziesiątki ${krok}`} value={t.audio_dziesiatka} onChange={(v) => setT(krok - 1, { audio_dziesiatka: v })}
                hint={kor ? "Ojcze Przedwieczny i 10 × Dla Jego bolesnej męki." : "Ojcze nasz, 10 × Zdrowaś Maryjo, Chwała Ojcu (i modlitwa fatimska)."}
                dziedziczy={f.audio?.dziesiatki ? "Bez własnego pliku zagra wspólne nagranie dziesiątki tej części." : !kor && ust?.dziesiatka ? "Bez własnego pliku zagra wspólne nagranie dziesiątki dla całego Różańca (Ustawienia)." : "Bez nagrania osoba odmawia dziesiątkę samodzielnie."} />}
            </>
          )}

          {krok === "zak" && (
            <>
              <label className={lbl}><span>Modlitwa na zakończenie ({kor ? "po 3 × Święty Boże" : "po Witaj, Królowo"}; znak krzyża dodaje się sam)</span>{ta({ value: f.zakonczenie, maxLength: 3000, onChange: (e) => setF({ ...f, zakonczenie: e.target.value }) })}</label>
              <SlotAudio label="Nagranie zakończenia" value={f.audio?.zakonczenie} onChange={(v) => setA("zakonczenie", v)} />
            </>
          )}

          {krok === "nagr" && (
            <>
              {kor && [1, 2, 3, 4, 5].map((n) => (
                <SlotAudio key={n} label={`Nagranie dziesiątki ${n}`} rodzaj="dziesiatka" value={f.tajemnice[n - 1]?.audio_dziesiatka} onChange={(v) => setT(n - 1, { audio_dziesiatka: v })}
                  hint={n === 1 ? "Ojcze Przedwieczny i 10 × Dla Jego bolesnej męki." : undefined} dziedziczy={f.audio?.dziesiatki ? "Bez własnego pliku zagra wspólne nagranie dziesiątki." : "Bez nagrania osoba odmawia dziesiątkę samodzielnie."} />
              ))}
              {!kor && <p className="text-sm leading-relaxed text-foreground/70">Nagrania możesz dodawać na trzech poziomach. Strona wybiera najdokładniejsze: <span className="text-[#F5EFE1]">dziesiątka tej tajemnicy → wspólna dziesiątka tej części → wspólna dziesiątka całego Różańca</span> (w Ustawieniach).</p>}
              <SlotAudio label="Wspólne nagranie dziesiątki tej części" rodzaj="dziesiatka" value={f.audio?.dziesiatki} onChange={(v) => setA("dziesiatki", v)} hint="Jeden plik z dziesiątką, używany przy każdej tajemnicy bez własnego nagrania." />
              <SlotAudio label="Nagranie całej modlitwy (jeden plik)" rodzaj="calosc" value={f.audio?.calosc} onChange={(v) => setA("calosc", v)} hint="Cała część od znaku krzyża do zakończenia. Pojawi się jako „Nagranie całej modlitwy” i na stronie z tekstem." />
            </>
          )}
        </div>

        {/* Podgląd */}
        <aside className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.12em] text-foreground/50">Podgląd</p>
            <div className="flex gap-1">
              <button type="button" onClick={() => setWidok("tel")} aria-pressed={widok === "tel"} className={`grid h-9 w-9 place-items-center border ${widok === "tel" ? "border-[#C9A24A] gold-text" : "hairline text-foreground/50"}`} aria-label="Podgląd: telefon"><Smartphone className="h-4 w-4" /></button>
              <button type="button" onClick={() => setWidok("pc")} aria-pressed={widok === "pc"} className={`grid h-9 w-9 place-items-center border ${widok === "pc" ? "border-[#C9A24A] gold-text" : "hairline text-foreground/50"}`} aria-label="Podgląd: komputer"><Monitor className="h-4 w-4" /></button>
            </div>
          </div>
          {krok !== "nagr" ? <Podglad czesc={c.czesc} f={f} krok={krok} widok={widok} /> : <p className="text-xs text-foreground/50">Nagrania całości nie mają osobnego ekranu.</p>}
          <div className="border hairline p-3 text-xs text-foreground/65">
            <p>Rozważania: {s.rozwazania}/5 · Obrazy: {s.obrazy}/5</p>
            <p className="mt-1">Nagrania rozważań: {s.nagraniaRoz}/{s.nagraniaRozMax} · Dziesiątek: {s.nagraniaDz}/5</p>
            {f.audio?.calosc?.s ? <p className="mt-1">Całość: {fmt(f.audio.calosc.s)}</p> : null}
            {s.uwagi.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-4 gold-text">{s.uwagi.map((u) => <li key={u}>{u}</li>)}</ul>}
          </div>
        </aside>
      </div>
    </div>
  );
}
