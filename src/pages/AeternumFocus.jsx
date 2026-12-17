import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, EyeOff, Loader2, Maximize, Minimize, Pause, Play, RotateCcw } from "lucide-react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import SeekBar from "@/components/exmortis/podcast/SeekBar";
import VolumeControl from "@/components/exmortis/glos/now/VolumeControl";
import { songItem, songPath } from "@/components/exmortis/glos/musicUtils";
import { useCisza } from "@/components/exmortis/cisza2/ciszaData";
import { usePageMeta } from "@/lib/usePageMeta";

// CORAM DEO · AETERNUM — tryb skupienia (9.12.2026). Jeden wspólny odtwarzacz (to samo audio co w Głosie),
// start tylko po kliknięciu, bez przechodzenia do kolejnej pieśni. Obraz wybiera osoba — w każdej chwili, także na
// pełnym ekranie, bez przerywania dźwięku i bez resetu tekstu; wybór nie jest nigdzie zapisywany.
// Tekst: znaczniki LRC z panelu → aktywna linia i delikatne przewijanie (do wyłączenia); bez znaczników — tekst statyczny.
// Po rzeczywistym końcu utworu: modlitwa i pytania z panelu (opublikowane) albo spokojne zakończenie.
const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const parseLrc = (txt) => String(txt || "").split("\n").flatMap((line) => {
  const tags = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
  const text = line.replace(/\[[^\]]*\]/g, "").trim();
  return tags.map((m) => ({ t: Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(`0.${m[3]}`) : 0), text }));
}).filter((l) => l.text).sort((a, b) => a.t - b.t);

export default function AeternumFocus() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { data, error } = useCisza();
  const p = usePodcastPlayer();
  const root = useRef(null);
  const lyricsBox = useRef(null);
  const focusContent = useRef(null);
  const [full, setFull] = useState(false);
  const [hideImg, setHideImg] = useState(false);
  const [follow, setFollow] = useState(true);
  const [choice, setChoice] = useState(null);
  const [imgFailed, setImgFailed] = useState({});
  const [ended, setEnded] = useState(false);

  const ae = data?.aeternum;
  const idx = ae ? ae.songs.findIndex((s) => s.slug === slug) : -1;
  const song = idx >= 0 ? ae.songs[idx] : null;
  const refl = song?.refleksja || null;
  const lrc = useMemo(() => parseLrc(refl?.lrc), [refl?.lrc]);
  const item = song ? songItem(song) : null;
  const mine = !!song && p?.ep?.id === song.id;
  const playing = mine && p.playing;
  const dur = (mine && p.dur) || song?.dlugosc_s || 0;
  const t = mine ? (dur ? Math.min(p.t, dur) : p.t) : 0;

  usePageMeta({ canonical: song ? `/cisza/coram-deo/aeternum/${song.slug}` : undefined, ogImage: song?.okladka || undefined });
  useEffect(() => { if (song) document.title = `${song.tytul} — tryb skupienia | Coram Deo`; }, [song]);
  useEffect(() => { setEnded(false); setChoice(null); if (focusContent.current) focusContent.current.scrollTop = 0; }, [slug]);
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    const h = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", h);
    return () => { document.body.style.overflow = prev; document.removeEventListener("fullscreenchange", h); };
  }, []);
  // Koniec utworu — tylko faktyczne zakończenie (zatrzymanie przy samym końcu), nie pauza.
  useEffect(() => { if (mine && !p.playing && dur > 0 && p.t >= dur - 1.2) setEnded(true); if (playing) setEnded(false); }, [mine, p?.playing, p?.t, dur, playing]);

  // Obrazy: wybrane w panelu oprawy (z prawami) + okładka pieśni. Domyślna: oprawa przypisana pieśni, potem krzyż.
  const options = useMemo(() => {
    const list = (data?.oprawy || []).map((o) => ({ id: o.id, nazwa: o.nazwa, obraz: o.obraz, alt: o.alt }));
    if (song?.okladka) list.push({ id: "okladka", nazwa: "Okładka pieśni", obraz: song.okladka, alt: `Okładka: ${song.tytul}` });
    return list.filter((o) => !imgFailed[o.id]);
  }, [data, song, imgFailed]);
  const defId = (refl?.oprawa_id && options.some((o) => o.id === refl.oprawa_id) && refl.oprawa_id) || options[0]?.id || null;
  const img = options.find((o) => o.id === (choice || defId)) || options[0] || null;

  const activeLine = lrc.length && mine ? lrc.reduce((a, l, i) => (l.t <= t + 0.25 ? i : a), -1) : -1;
  useEffect(() => {
    if (!follow || activeLine < 0) return;
    const el = lyricsBox.current?.querySelector(`[data-l="${activeLine}"]`);
    const scroller = window.matchMedia("(min-width: 1024px)").matches ? lyricsBox.current : focusContent.current;
    if (!el || !scroller) return;
    const rect = el.getBoundingClientRect();
    const frame = scroller.getBoundingClientRect();
    const top = scroller.scrollTop + rect.top - frame.top - (frame.height - rect.height) / 2;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (scroller.scrollTo) scroller.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
    else scroller.scrollTop = top;
  }, [activeLine, follow]);

  const start = (from = null) => {
    setEnded(false);
    p.setQueue([item], { focus: true });
    if (mine && from === null) p.toggle();
    else p.play(item, from || 0);
  };
  const toggleFull = () => { if (!document.fullscreenElement) root.current?.requestFullscreen?.().catch(() => {}); else document.exitFullscreen?.(); };
  // Powrót zawsze do sekcji AETERNUM w Coram Deo, z zastąpieniem wpisu historii (bez pętli „Wróć” → pieśń).
  const close = () => { if (document.fullscreenElement) document.exitFullscreen?.(); navigate("/cisza/coram-deo#aeternum", { replace: true }); };
  // Okno trybu skupienia: fokus na początku, pętla Tab wewnątrz nakładki, Esc = powrót (poza pełnym ekranem — tam Esc zamyka pełny ekran).
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const first = el.querySelector("[data-autofocus]");
    first?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === "Escape" && !document.fullscreenElement) { e.preventDefault(); close(); return; }
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [slug, !!song]);

  if (error) return <Shell close={close}><p className="p-8 text-exm-muted">Nie udało się wczytać pieśni. Odśwież stronę za chwilę.</p></Shell>;
  if (!data) return <Shell close={close}><div className="grid min-h-[60vh] place-items-center"><Loader2 className="h-6 w-6 animate-spin text-exm-gold" /></div></Shell>;
  if (!song) return <Shell close={close}><p className="p-8 text-exm-muted">Tej pieśni nie ma w AETERNUM. <Link to="/cisza/coram-deo#aeternum" className="text-exm-gold underline">Wybierz inną</Link>.</p></Shell>;

  const prevS = idx > 0 ? ae.songs[idx - 1] : null;
  const nextS = idx < ae.songs.length - 1 ? ae.songs[idx + 1] : null;
  const lyrics = String(song.tekst || "").trim();
  const thumb = (o) => `relative h-11 w-11 shrink-0 lg:h-16 lg:w-12 overflow-hidden rounded-md border-2 transition lg:h-20 lg:w-16 ${o.id === img?.id ? "border-exm-gold" : "border-transparent opacity-70 hover:opacity-100"}`;

  return (
    <TooltipProvider delayDuration={300}>
      <div ref={root} role="dialog" aria-modal="true" aria-label={`Tryb skupienia: ${song.tytul}`} className="fixed inset-0 z-[75] overflow-hidden bg-[#070707] text-exm-text lg:overflow-y-auto">
        <div className="mx-auto flex h-full min-h-0 max-w-[1280px] flex-col px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-[calc(10px+env(safe-area-inset-top))] sm:px-8 lg:h-auto lg:min-h-full">
          {/* Górny pasek */}
          <div className="flex shrink-0 items-center justify-between gap-2">
            <button type="button" data-autofocus onClick={close} className="inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-[14px] text-exm-muted hover:text-exm-ivory"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Wróć do Coram Deo</button>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setHideImg((v) => !v)} aria-pressed={hideImg} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[13px] text-exm-muted hover:text-exm-ivory lg:hidden">
                {hideImg ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}{hideImg ? "Pokaż obraz" : "Ukryj obraz"}
              </button>
              <button type="button" onClick={toggleFull} aria-label={full ? "Zamknij pełny ekran" : "Pełny ekran"} title={full ? "Zamknij pełny ekran" : "Pełny ekran"} className="grid h-11 w-11 place-items-center rounded-full text-exm-muted hover:text-exm-ivory">
                {full ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
            {/* Obraz + „Wybierz obraz” */}
            <div className={`${hideImg ? "hidden lg:block" : ""} shrink-0 lg:sticky lg:top-4`}>
              <div className="relative mx-auto aspect-[3/4] w-full max-w-[min(100%,22vh)] overflow-hidden rounded-xl bg-[#0d0d0e] shadow-[0_30px_80px_rgba(0,0,0,.8)] lg:max-w-[min(100%,52vh)]">
                {img ? <img key={img.id} src={img.obraz} alt={img.alt} onError={() => setImgFailed((f) => ({ ...f, [img.id]: true }))}
                  className="h-full w-full object-cover motion-safe:animate-[fadeIn_.6s_ease]" /> : <span className="absolute inset-0 bg-gradient-to-b from-[#141416] to-[#070707]" aria-hidden="true" />}
              </div>
              {options.length > 1 && (
                <div className="mx-auto mt-2 max-w-[min(100%,52vh)] lg:mt-3">
                  <p id="wybierz-obraz" className="mb-2 text-[13px] text-exm-muted">Wybierz obraz</p>
                  <div role="radiogroup" aria-labelledby="wybierz-obraz" className="flex gap-2 overflow-x-auto pb-1">
                    {options.map((o) => (
                      <button key={o.id} type="button" role="radio" aria-checked={o.id === img?.id} aria-label={o.nazwa} title={o.nazwa} onClick={() => setChoice(o.id)} className={thumb(o)}>
                        <img src={o.obraz} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setImgFailed((f) => ({ ...f, [o.id]: true }))} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Tytuł, tekst, sterowanie */}
            <div ref={focusContent} className="flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain pb-2 lg:overflow-visible" tabIndex={0} aria-label="Odtwarzanie i tekst pieśni">
              <div>
                <p className="exm-eyebrow">AETERNUM · {String(idx + 1).padStart(2, "0")}/{String(ae.songs.length).padStart(2, "0")}</p>
                <h1 className="mt-2 font-exm-serif text-[32px] leading-tight text-exm-ivory sm:text-[40px]">{song.tytul}</h1>
                <p className="text-[15px] text-exm-muted">{song.autor || "EXMORTIS"}</p>
              </div>

              <div className="rounded-[var(--exm-r-card)] border border-white/10 bg-black/40 p-4">
                <SeekBar t={t} dur={dur} buffered={mine ? p.buffered : 0} onSeek={(s) => (mine ? p.seek(s) : (start(s)))} thick />
                <div className="mt-1.5 flex justify-between text-[12px] text-exm-muted digits"><span>{fmt(t)}</span><span>{dur ? fmt(dur) : "--:--"}</span></div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  {prevS ? <Link to={`/cisza/coram-deo/aeternum/${prevS.slug}`} aria-label={`Poprzednia pieśń: ${prevS.tytul}`} title={prevS.tytul} className="grid h-11 w-11 place-items-center rounded-full text-exm-ivory hover:text-exm-gold"><ChevronLeft className="h-6 w-6" /></Link> : <span className="w-11" />}
                  <button type="button" onClick={() => start()} aria-label={playing ? "Wstrzymaj" : mine ? "Wznów" : "Odtwórz"}
                    className="grid h-16 w-16 place-items-center rounded-full bg-exm-gold text-exm-bg shadow-[0_8px_30px_rgba(201,162,74,0.25)] hover:bg-exm-gold-hover">
                    {mine && p.buffering ? <Loader2 className="h-7 w-7 animate-spin" /> : playing ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="ml-1 h-7 w-7" fill="currentColor" />}
                  </button>
                  {nextS ? <Link to={`/cisza/coram-deo/aeternum/${nextS.slug}`} aria-label={`Następna pieśń: ${nextS.tytul}`} title={nextS.tytul} className="grid h-11 w-11 place-items-center rounded-full text-exm-ivory hover:text-exm-gold"><ChevronRight className="h-6 w-6" /></Link> : <span className="w-11" />}
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <VolumeControl />
                  <Link to={songPath(song)} className="text-[13px] text-exm-muted hover:text-exm-ivory">Otwórz w Głosie</Link>
                </div>
              </div>

              {ended && (
                <section aria-labelledby="na-koniec" className="rounded-[var(--exm-r-card)] border border-exm-gold-line bg-exm-surface p-5" role="status">
                  <h2 id="na-koniec" className="exm-eyebrow">Na koniec</h2>
                  {refl?.modlitwa ? <p className="mt-3 whitespace-pre-line font-exm-serif text-[19px] leading-relaxed text-[#efe7d6]">{refl.modlitwa}</p>
                    : <p className="mt-3 font-exm-serif text-[19px] leading-relaxed text-[#efe7d6]">Zostań jeszcze chwilę w ciszy.</p>}
                  {!!refl?.pytania?.length && (
                    <ul className="mt-4 space-y-2 text-[15.5px] leading-relaxed text-exm-text">{refl.pytania.map((q) => <li key={q} className="border-l-2 border-exm-gold-line pl-3">{q}</li>)}</ul>
                  )}
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setEnded(false)} className="btn-ghost !px-4 !py-2 text-[14px]">Pozostań w ciszy</button>
                    <button type="button" onClick={() => start(0)} className="btn-ghost inline-flex items-center gap-2 !px-4 !py-2 text-[14px]"><RotateCcw className="h-4 w-4" aria-hidden="true" /> Posłuchaj jeszcze raz</button>
                    {nextS && <Link to={`/cisza/coram-deo/aeternum/${nextS.slug}`} className="btn-relic !px-4 !py-2 text-[14px]">Kolejna pieśń: {nextS.tytul}</Link>}
                  </div>
                </section>
              )}

              <section aria-labelledby="tekst-h" className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 id="tekst-h" className="text-[14px] font-semibold text-exm-ivory">Tekst</h2>
                  {lrc.length > 0 && (
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-[13px] text-exm-muted">
                      <input type="checkbox" className="h-4 w-4 accent-[#C9A24A]" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Przewijaj za śpiewem
                    </label>
                  )}
                </div>
                <div ref={lyricsBox} className="rounded-[var(--exm-r-card)] border border-white/5 bg-black/30 px-4 py-5 lg:max-h-[52vh] lg:overflow-y-auto" tabIndex={0} aria-label="Tekst pieśni">
                  {lrc.length ? (
                    <ol className="space-y-2">
                      {lrc.map((l, i) => (
                        <li key={`${l.t}-${i}`} data-l={i}>
                          <button type="button" onClick={() => (mine ? p.seek(l.t) : (start(l.t)))}
                            className={`w-full text-left font-exm-serif text-[19px] leading-relaxed transition-colors sm:text-[21px] ${i === activeLine ? "text-exm-gold" : i < activeLine ? "text-exm-muted" : "text-[#efe7d6]"}`}>{l.text}</button>
                        </li>
                      ))}
                    </ol>
                  ) : lyrics ? (
                    <>
                      <p className="whitespace-pre-line font-exm-serif text-[19px] leading-[1.75] text-[#efe7d6] sm:text-[21px]">{lyrics}</p>
                      <p className="mt-5 text-[12px] text-exm-muted">Tekst bez synchronizacji z nagraniem — czytaj we własnym tempie.</p>
                    </>
                  ) : <p className="text-[15px] text-exm-muted">Tekst tej pieśni nie został jeszcze dodany.</p>}
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}

function Shell({ children, close }) {
  return (
    <div className="fixed inset-0 z-[75] overflow-y-auto bg-[#070707] text-exm-text">
      <div className="mx-auto max-w-3xl px-4 pt-4">
        <button type="button" onClick={close} className="inline-flex min-h-11 items-center gap-2 text-[14px] text-exm-muted hover:text-exm-ivory"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Wróć do Coram Deo</button>
        {children}
      </div>
    </div>
  );
}
