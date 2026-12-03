import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, Loader2, Moon, Pause, Play, Repeat, Repeat1, RotateCcw, RotateCw, Share2, Shuffle, SkipBack, SkipForward, Volume2, VolumeX, Youtube } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePodcastPlayer, subtitleOf } from "./PlayerContext";
import { isMusic, kindOf } from "./playerStore";
import { fmtT } from "./podcastUtils";
import SeekBar from "./SeekBar";
import PlayerQueue from "./PlayerQueue";
import { canVolume } from "./canVolume";
import { songPath } from "@/components/exmortis/glos/musicUtils";
import { loadGlos } from "@/components/exmortis/glos/center/glosData";
import { FavButton, PlaylistMenu, SaveButton, Stars } from "@/components/exmortis/glos/center/libUi";

const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
const pl = (r) => `${String(r).replace(".", ",")}×`;

// Timer uśpienia — wspólne menu (belka i pełny ekran).
export function SleepMenu({ className = "" }) {
  const p = usePodcastPlayer();
  const [, tick] = useState(0);
  useEffect(() => { if (typeof p.sleep !== "number" || !p.sleep) return undefined; const i = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, [p.sleep]);
  const left = typeof p.sleep === "number" && p.sleep ? Math.max(0, Math.round((p.sleep - Date.now()) / 1000)) : 0;
  const label = p.sleep === "end" ? "po tym nagraniu" : left ? fmtT(left) : "";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={label ? `Timer uśpienia: ${label}` : "Timer uśpienia"} title="Timer uśpienia"
        className={`inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full px-2 text-[12px] hover:bg-white/5 ${p.sleep ? "text-exm-gold" : "text-exm-muted hover:text-exm-ivory"} ${className}`}>
        <Moon className="h-5 w-5" aria-hidden="true" />{label && <span className="tabular-nums">{label}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="z-[80] min-w-[200px]">
        <DropdownMenuLabel>Zatrzymaj odtwarzanie</DropdownMenuLabel>
        {[15, 30, 45, 60].map((m) => <DropdownMenuItem key={m} onSelect={() => p.setSleep(m)}>Za {m} min</DropdownMenuItem>)}
        <DropdownMenuItem onSelect={() => p.setSleep("end")}>Po tym nagraniu</DropdownMenuItem>
        {p.sleep ? <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => p.setSleep(0)}>Wyłącz timer</DropdownMenuItem></> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

async function share(path, title) {
  const url = `${window.location.origin}${path}`;
  try {
    if (navigator.share && window.matchMedia?.("(pointer: coarse)").matches) await navigator.share({ title, url });
    else await navigator.clipboard.writeText(url);
    return true;
  } catch { return false; }
}

// Pełnoekranowy tryb słuchania (2.12.2026, Głos — etap 3): duża okładka, spokojne tło z okładki,
// pełne sterowanie (muzyka / podcast), tekst utworu albo opis odcinka i kolejka. Esc albo „Zwiń” zamyka.
export default function FullPlayer({ onClose }) {
  const p = usePodcastPlayer();
  const navigate = useNavigate();
  const ep = p.ep;
  const music = isMusic(ep);
  const [tab, setTab] = useState("tekst");
  const [info, setInfo] = useState(null);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  // Tekst i opis utworu z biblioteki Głosu (nie są przechowywane w pamięci odtwarzacza).
  useEffect(() => {
    setInfo(null);
    if (!ep || !music) return;
    let off = false;
    loadGlos().then((d) => { if (!off) setInfo(d.byId.get(ep.id) || {}); }).catch(() => !off && setInfo({}));
    return () => { off = true; };
  }, [ep?.id, music]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ep) return null;
  const href = ep.href || (kindOf(ep) === "utwor" ? songPath(ep) : `/glos/${ep.slug}`);
  const btn = "grid h-12 w-12 place-items-center rounded-full text-exm-ivory hover:bg-white/5 hover:text-exm-gold disabled:opacity-30";
  const RepeatIcon = p.repeat === "one" ? Repeat1 : Repeat;
  const tabs = [["tekst", music ? "Tekst" : "Opis"], ["info", "Informacje"], ["kolejka", "Kolejka"]];
  const doShare = async () => { if (await share(href, `${ep.tytul} — ${subtitleOf(ep)}`)) { setCopied(true); setTimeout(() => setCopied(false), 2500); } };

  return (
    <div role="dialog" aria-modal="true" aria-label={`Odtwarzacz: ${ep.tytul}`} className="fixed inset-0 z-[70] overflow-y-auto bg-[#070707] text-exm-text">
      {ep.okladka && <img src={ep.okladka} alt="" aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full scale-125 object-cover opacity-40 blur-3xl motion-safe:animate-[pulse_14s_ease-in-out_infinite]" />}
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/40 via-black/55 to-black/80" aria-hidden="true" />
      <div className="relative mx-auto flex min-h-full max-w-[1200px] flex-col px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(12px+env(safe-area-inset-top))] sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <button ref={closeRef} type="button" onClick={onClose} className="btn-ghost !min-h-[40px] !px-4 text-[14px]"><ChevronDown className="h-4 w-4" aria-hidden="true" /> Zwiń</button>
          {/* Źródło (3.12.2026): „Z: Nieodwracalne ›” — zwija odtwarzacz i otwiera listę z granym utworem. */}
          <button type="button" onClick={() => { onClose(); navigate(p.source.path, { state: { focusPlay: ep.id } }); }}
            className="inline-flex min-h-[40px] min-w-0 items-center gap-1 truncate rounded-full px-3 text-[13px] text-exm-muted hover:text-exm-gold"
            aria-label={`Przejdź do listy: ${p.source.label}`}>
            <span className="truncate">Z: {p.source.label}</span><ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
          <SleepMenu />
        </div>

        <div className="mt-6 grid flex-1 items-start gap-8 lg:grid-cols-2 lg:gap-14">
          <div className="mx-auto w-full max-w-[460px] lg:sticky lg:top-6">
            <div className="mx-auto aspect-square w-full max-w-[min(100%,46vh)] overflow-hidden rounded-xl bg-exm-surface-2 shadow-[0_30px_80px_rgba(0,0,0,.8)]">
              {ep.okladka && <img src={ep.okladka} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="mt-6 flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Link to={href} onClick={onClose} className="block truncate font-exm-serif text-[28px] leading-tight text-exm-ivory hover:text-exm-gold sm:text-[34px]">{ep.tytul}</Link>
                <p className="truncate text-[15px] text-exm-muted">{subtitleOf(ep)}</p>
              </div>
              {music ? <FavButton id={ep.id} title={ep.tytul} size="h-6 w-6" /> : kindOf(ep) === "podcast" ? <SaveButton typ="odcinek" id={ep.id} compact /> : null}
            </div>
            <div className="mt-5">
              <SeekBar t={p.t} dur={p.dur} buffered={p.buffered} onSeek={p.seek} thick />
              <div className="mt-2 flex justify-between font-mono text-[12px] text-exm-muted digits"><span>{fmtT(p.t)}</span><span>{p.dur ? fmtT(p.dur) : "--:--"}</span></div>
            </div>
            <div className="mt-3 flex items-center justify-center gap-1 sm:gap-2">
              {music ? (
                <button type="button" onClick={() => p.setShuffle(!p.shuffle)} aria-pressed={p.shuffle} aria-label="Losowo" className={`${btn} ${p.shuffle ? "!text-exm-gold" : "text-exm-muted"}`}><Shuffle className="h-5 w-5" /></button>
              ) : (
                <button type="button" onClick={() => p.setRate(RATES[(RATES.indexOf(p.rate) + 1) % RATES.length] || 1)} aria-label={`Prędkość: ${pl(p.rate)}`} className="h-10 min-w-[52px] rounded-full border border-exm-line-strong px-2 text-[13px] font-semibold">{pl(p.rate)}</button>
              )}
              {music
                ? <button type="button" onClick={p.prev} disabled={!p.hasPrev && !p.t} aria-label="Poprzedni utwór" className={btn}><SkipBack className="h-6 w-6" /></button>
                : <button type="button" onClick={() => p.skip(-15)} aria-label="Cofnij 15 sekund" className={btn}><RotateCcw className="h-6 w-6" /></button>}
              {p.error ? <button type="button" onClick={p.retry} className="btn-ghost">Spróbuj ponownie</button> : (
                <button type="button" onClick={p.toggle} aria-label={p.playing ? "Wstrzymaj" : "Odtwórz"} className="grid h-16 w-16 place-items-center rounded-full bg-exm-ivory text-exm-bg hover:bg-white">
                  {p.buffering && !p.restored ? <Loader2 className="h-7 w-7 animate-spin" /> : p.playing ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="ml-1 h-7 w-7" fill="currentColor" />}
                </button>
              )}
              {music
                ? <button type="button" onClick={p.next} disabled={!p.hasNext} aria-label="Następny utwór" className={btn}><SkipForward className="h-6 w-6" /></button>
                : <button type="button" onClick={() => p.skip(30)} aria-label="Przewiń 30 sekund" className={btn}><RotateCw className="h-6 w-6" /></button>}
              {music
                ? <button type="button" onClick={p.cycleRepeat} aria-pressed={p.repeat !== "off"} aria-label={`Powtarzanie: ${{ off: "wyłączone", all: "cała kolejka", one: "ten utwór" }[p.repeat]}`} className={`${btn} ${p.repeat !== "off" ? "!text-exm-gold" : "text-exm-muted"}`}><RepeatIcon className="h-5 w-5" /></button>
                : <button type="button" onClick={p.next} disabled={!p.hasNext} aria-label="Następny odcinek" className={btn}><SkipForward className="h-5 w-5" /></button>}
            </div>
            {music && <Stars id={ep.id} className="mt-3 justify-center" />}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {music && <PlaylistMenu songId={ep.id} />}
              {ep.youtube_url && <a href={ep.youtube_url} target="_blank" rel="noreferrer" className="btn-ghost !min-h-[40px] !px-4 text-[13px]"><Youtube className="h-4 w-4" aria-hidden="true" /> YouTube</a>}
              <button type="button" onClick={doShare} className="btn-ghost !min-h-[40px] !px-4 text-[13px]"><Share2 className="h-4 w-4" aria-hidden="true" /> {copied ? "Link skopiowany" : "Udostępnij"}</button>
              {canVolume && (
                <span className="flex items-center gap-2 text-exm-muted">
                  <button type="button" onClick={() => p.setVolume(p.volume > 0 ? 0 : 1)} aria-label={p.volume > 0 ? "Wycisz" : "Włącz dźwięk"} className="grid h-10 w-10 place-items-center rounded-full hover:text-exm-ivory">{p.volume > 0 ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
                  <input type="range" min={0} max={1} step={0.05} value={p.volume} onChange={(e) => p.setVolume(Number(e.target.value))} aria-label="Głośność" className="w-28 accent-[#C9A24A]" />
                </span>
              )}
            </div>
          </div>

          <div className="min-w-0 rounded-[var(--exm-r-card)] border border-white/10 bg-black/30 p-4 backdrop-blur sm:p-6">
            <div role="tablist" aria-label="Szczegóły nagrania" className="mb-4 flex gap-1">
              {tabs.map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`min-h-[36px] rounded-full px-4 text-[14px] ${tab === k ? "bg-white/10 text-exm-ivory" : "text-exm-muted hover:text-exm-ivory"}`}>{l}</button>
              ))}
            </div>
            {tab === "tekst" && (music
              ? (info === null ? <p className="text-exm-muted">Wczytywanie…</p>
                : info.tekst ? <><p className="whitespace-pre-line font-exm-serif text-[20px] leading-[1.6] text-[#efe7d6]">{info.tekst}</p><p className="mt-4 text-[12px] text-exm-muted">Tekst wyświetlany jako całość — bez synchronizacji z nagraniem.</p></>
                : <p className="text-exm-muted">Tekst tego utworu nie został jeszcze dodany.</p>)
              : <p className="whitespace-pre-line text-[16px] leading-relaxed text-exm-text">{ep.opis_krotki || "Opis odcinka znajdziesz na jego stronie."}</p>)}
            {tab === "info" && (
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-[15px]">
                <dt className="text-exm-muted">{music ? "Wykonawca" : "Seria"}</dt><dd className="text-exm-ivory">{subtitleOf(ep)}</dd>
                {p.dur > 0 && <><dt className="text-exm-muted">Czas</dt><dd className="text-exm-ivory">{fmtT(p.dur)}</dd></>}
                {music && info?.opis && <><dt className="text-exm-muted">O utworze</dt><dd className="whitespace-pre-line text-exm-text">{info.opis}</dd></>}
                <dt className="text-exm-muted">Strona</dt><dd><Link to={href} onClick={onClose} className="text-exm-ivory underline hover:text-exm-gold">{music ? "Tekst i udostępnianie" : "Strona odcinka"}</Link></dd>
              </dl>
            )}
            {tab === "kolejka" && <PlayerQueue title={false} />}
          </div>
        </div>
      </div>
    </div>
  );
}
