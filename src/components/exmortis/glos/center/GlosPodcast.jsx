import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Mic, Pause, Play } from "lucide-react";
import { usePodcastPlayer, savedPos } from "@/components/exmortis/podcast/PlayerContext";
import { loadSettings, syncPodcast, TEMATY } from "@/components/exmortis/podcast/podcastUtils";
import SubscribeLinks from "@/components/exmortis/podcast/SubscribeLinks";
import { useGlos, datePl, minutes } from "./glosData";
import { Cover, Empty, Skeleton } from "./ui";
import { SaveButton } from "./libUi";
import { useBiblioteka } from "./biblioteka";

// Podcast w centrum Głosu (2.12.2026, etap 4): seria, kontynuacja słuchania, odcinki z postępem i oznaczeniem
// odsłuchanych, sortowanie, filtry (stan słuchania, tematy). Postęp zapisuje odtwarzacz w tej przeglądarce,
// a od etapu 5 także na koncie osoby zalogowanej (wtedy widać go na każdym urządzeniu).
const done = (id) => { try { return localStorage.getItem(`pod_done_${id}`) === "1"; } catch { return false; } };
const plOdc = (n) => `${n} ${n === 1 ? "odcinek" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "odcinki" : "odcinków"}`;
const SORT_KEY = "exm_podcast_sort";

export default function GlosPodcast() {
  const { data, error } = useGlos();
  const p = usePodcastPlayer();
  const [settings, setSettings] = useState(null);
  const [sort, setSort] = useState(() => { try { return localStorage.getItem(SORT_KEY) === "stare" ? "stare" : "nowe"; } catch { return "nowe"; } });
  const [state, setState] = useState("wszystkie");
  const [topic, setTopic] = useState("");
  const { status: libStatus } = useBiblioteka(); // po wczytaniu konta odczyt postępu z innych urządzeń
  useEffect(() => { loadSettings().then(setSettings).catch(() => {}); syncPodcast(); }, []);
  const pickSort = (v) => { setSort(v); try { localStorage.setItem(SORT_KEY, v); } catch { /* */ } };

  const eps = data?.eps || [];
  // Postęp liczony przy każdym odświeżeniu odtwarzacza (p.t zmienia się co sekundę podczas słuchania).
  const prog = (e) => {
    const live = p?.ep?.id === e.id;
    const pos = live ? p.t : savedPos(e.id);
    const dur = e.dlugosc_s || (live ? p.dur : 0);
    return { pos, dur, done: done(e.id) && !(live && p.playing), pct: dur ? Math.min(100, Math.round((pos / dur) * 100)) : 0 };
  };
  const inProgress = eps.filter((e) => { const g = prog(e); return g.pos > 15 && !g.done; });
  const topics = TEMATY.filter(([k]) => eps.some((e) => e.tematy?.includes(k)));

  const list = useMemo(() => {
    let l = [...eps];
    if (topic) l = l.filter((e) => e.tematy?.includes(topic));
    if (state === "nowe") l = l.filter((e) => !done(e.id));
    if (state === "trwa") l = l.filter((e) => savedPos(e.id) > 15 && !done(e.id));
    const at = (e) => Date.parse(e.publikacja || 0) || 0;
    return l.sort((a, b) => (sort === "stare" ? at(a) - at(b) : at(b) - at(a)));
  }, [eps, topic, state, sort, p?.ep?.id, libStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const playable = eps.filter((e) => e.audio);
  const play = (e, from) => {
    if (p.ep?.id === e.id && from == null) { p.toggle(); return; }
    const q = [...list].filter((x) => x.audio);
    p.setQueue(q.length ? q : playable);
    p.play(e, from ?? (savedPos(e.id) > 15 && !done(e.id) ? savedPos(e.id) : 0));
  };
  const name = settings?.nazwa || "Podcast Głos EXMORTIS";
  const cover = settings?.okladka || eps[0]?.okladka || "";
  const latest = eps[0];

  if (error) return <Empty title="Nie udało się wczytać podcastu">Sprawdź połączenie z internetem i odśwież stronę.</Empty>;

  return (
    <div className="space-y-10">
      <header className="grid items-end gap-6 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)] md:gap-8">
        <Cover src={cover} className="w-full max-w-[200px] rounded-[var(--exm-r-card)] shadow-[0_18px_44px_rgba(0,0,0,.6)]" icon={Mic} />
        <div className="min-w-0">
          <p className="exm-eyebrow">Podcast{eps.length ? ` · ${plOdc(eps.length)}` : ""}</p>
          <h1 className="exm-h2 mt-3">{name}</h1>
          <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-exm-text">{settings?.opis || "Rozmowy o powrotach ze śmierci mentalnej, duchowej i życiowej — bez poradnikowych haseł, z szacunkiem dla tempa każdej osoby."}</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {latest?.audio && (
              <button type="button" className="btn-relic" onClick={() => play(latest)}>
                {p.ep?.id === latest.id && p.playing ? <><Pause className="h-4 w-4" aria-hidden="true" /> Wstrzymaj</> : <><Play className="h-4 w-4" aria-hidden="true" /> Najnowszy odcinek</>}
              </button>
            )}
            <SubscribeLinks settings={settings} />
          </div>
        </div>
      </header>

      {!data && <Skeleton rows={4} />}
      {data && !eps.length && <Empty title="Pierwszy odcinek wkrótce">{settings?.zwiastun_tekst || "Odcinki pojawią się tutaj zaraz po publikacji."}</Empty>}

      {inProgress.length > 0 && (
        <section>
          <h2 className="exm-h3 mb-4">Kontynuuj słuchanie</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {inProgress.slice(0, 4).map((e) => {
              const g = prog(e);
              return (
                <button key={e.id} type="button" onClick={() => play(e, g.pos)} className="flex items-center gap-3 rounded-[var(--exm-r-field)] border border-exm-line bg-exm-surface p-3 text-left hover:border-exm-gold-line">
                  <Cover src={e.okladka} className="h-14 w-14 shrink-0 rounded-md" icon={Mic} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-exm-serif text-[17px] text-exm-ivory">{e.tytul}</span>
                    <span className="block text-[12.5px] text-exm-muted">Zostało {minutes(Math.max(0, g.dur - g.pos))}</span>
                    <span className="mt-2 block h-[3px] overflow-hidden rounded bg-white/10"><span className="block h-full bg-exm-gold" style={{ width: `${g.pct}%` }} /></span>
                  </span>
                  <span className="btn-ghost !px-3 !py-1.5 text-[13px]"><Play className="h-4 w-4" aria-hidden="true" /> Wznów</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {eps.length > 0 && (
        <section>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="exm-h3 mr-auto">Odcinki</h2>
            <div role="group" aria-label="Pokaż" className="flex flex-wrap gap-2">
              {[["wszystkie", "Wszystkie"], ["nowe", "Nieodsłuchane"], ["trwa", "W trakcie"]].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={state === k} onClick={() => setState(k)}
                  className={`min-h-[36px] rounded-full border px-3.5 text-[13.5px] ${state === k ? "border-exm-ivory bg-exm-ivory text-exm-bg" : "border-exm-line-strong text-exm-text hover:border-exm-gold-line"}`}>{l}</button>
              ))}
            </div>
            <select value={sort} onChange={(e) => pickSort(e.target.value)} aria-label="Kolejność" className="h-9 rounded-full border border-exm-line bg-exm-surface px-3 text-[14px] text-exm-ivory">
              <option value="nowe">Od najnowszego</option><option value="stare">Od najstarszego</option>
            </select>
          </div>
          {topics.length > 1 && (
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Temat">
              <button type="button" aria-pressed={!topic} onClick={() => setTopic("")} className={`min-h-[32px] rounded-full border px-3 text-[13px] ${!topic ? "border-exm-gold text-exm-gold" : "border-exm-line text-exm-muted"}`}>Wszystkie tematy</button>
              {topics.map(([k, l]) => <button key={k} type="button" aria-pressed={topic === k} onClick={() => setTopic(topic === k ? "" : k)} className={`min-h-[32px] rounded-full border px-3 text-[13px] ${topic === k ? "border-exm-gold text-exm-gold" : "border-exm-line text-exm-muted"}`}>{l}</button>)}
            </div>
          )}
          {!list.length ? <Empty title="Brak odcinków w tym widoku">Zmień filtr, aby zobaczyć wszystkie odcinki.</Empty> : (
            <ol className="divide-y divide-exm-line overflow-hidden rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface">
              {list.map((e) => {
                const g = prog(e);
                const on = p?.ep?.id === e.id;
                const live = on && p.playing;
                const resume = g.pos > 15 && !g.done;
                return (
                  <li key={e.id} className={`grid grid-cols-[64px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 p-3 sm:grid-cols-[72px_minmax(0,1fr)_auto] sm:p-4 ${on ? "bg-[#C9A24A]/10" : ""}`}>
                    <Link to={`/glos/${e.slug}`} tabIndex={-1} aria-hidden="true"><Cover src={e.okladka} className="w-full rounded-md" icon={Mic} /></Link>
                    <div className="min-w-0">
                      <p className="text-[12.5px] text-exm-muted">{datePl(e.publikacja)}{e.dlugosc_s ? ` · ${minutes(e.dlugosc_s)}` : ""}{e.gosc_nazwa ? ` · gość: ${e.gosc_nazwa}` : ""}
                        {g.done && <span className="ml-2 inline-flex items-center gap-1 text-exm-gold"><Check className="h-3.5 w-3.5" aria-hidden="true" />Odsłuchany</span>}</p>
                      <Link to={`/glos/${e.slug}`} className={`mt-0.5 block font-exm-serif text-[19px] leading-snug hover:text-exm-gold ${on ? "text-exm-gold" : "text-exm-ivory"}`}>{e.tytul}</Link>
                      {e.opis_krotki && <p className="mt-1 line-clamp-2 text-[14px] text-exm-muted">{e.opis_krotki}</p>}
                      {resume && <span className="mt-2 block h-[3px] max-w-[260px] overflow-hidden rounded bg-white/10"><span className="block h-full bg-exm-gold" style={{ width: `${g.pct}%` }} /></span>}
                    </div>
                    <div className="col-start-2 flex items-center gap-1 sm:col-start-auto">
                      <SaveButton typ="odcinek" id={e.id} compact />
                      {e.audio ? (
                        <button type="button" onClick={() => play(e)} className={`${on ? "btn-relic" : "btn-ghost"} !px-4 !py-2 text-[13.5px]`} aria-label={`${live ? "Wstrzymaj" : resume ? "Wznów" : "Odtwórz"}: ${e.tytul}`}>
                          {live ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />} {live ? "Pauza" : resume ? `Wznów (zostało ${minutes(Math.max(0, g.dur - g.pos))})` : "Odtwórz"}
                        </button>
                      ) : <Link to={`/glos/${e.slug}`} className="btn-ghost !px-4 !py-2 text-[13.5px]">Posłuchaj</Link>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}

      {/* Zaproszenie dla gości (3.12.2026) — prowadzi do karty zgłoszenia na stronie Głosu (otwiera formularz). */}
      <aside aria-label="Zostań gościem podcastu" className="flex flex-wrap items-center gap-4 rounded-[var(--exm-r-card)] border border-exm-gold-line bg-gradient-to-r from-[#5C1A1B]/30 to-exm-surface px-5 py-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-exm-gold-line text-exm-gold" aria-hidden="true"><Mic className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-exm-serif text-[19px] text-exm-ivory">Masz za sobą swój powrót?</p>
          <p className="text-[14px] text-exm-muted">Opowiedz o nim w podcaście — pod imieniem, pseudonimem albo anonimowo.</p>
        </div>
        <Link to="/glos#gosc-podcastu" className="btn-relic !px-5 !py-2 text-[14px]">Zgłoś się do podcastu</Link>
      </aside>
    </div>
  );
}
