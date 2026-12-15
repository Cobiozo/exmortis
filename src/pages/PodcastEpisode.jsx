import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, ExternalLink, Mic } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Image } from "@/components/ui/image";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import ContentWarning from "@/components/exmortis/podcast/ContentWarning";
import EpisodeMedia from "@/components/exmortis/podcast/EpisodeMedia";
import QuietSignup from "@/components/exmortis/podcast/QuietSignup";
import EpisodeSeo from "@/components/exmortis/podcast/EpisodeSeo";
import { usePodcastPlayer } from "@/components/exmortis/podcast/PlayerContext";
import { TEMATY, fmtT, parseT, parseChapters, loadPublished, loadSettings, notesHtml } from "@/components/exmortis/podcast/podcastUtils";
import EpisodeCommunity from "@/components/exmortis/podcast/EpisodeCommunity";
import { SaveButton } from "@/components/exmortis/glos/center/libUi";
import { EpisodeRow } from "@/components/exmortis/glos/center/ui";

// Strona odcinka /glos/<slug> (audyt 9.12.2026 — spójnie ze stroną utworu): „Wróć” przez historię, nagłówek z okładką,
// zapis odcinka, odtwarzacz z rzędem Słuchaj na · Udostępnij · Wesprzyj (bez osobnych bloków udostępniania niżej),
// części jako lista z aktualnie graną, kolejne odcinki w tym samym wierszu co w Głosie.
export default function PodcastEpisode() {
  const { slug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const p = usePodcastPlayer();
  const [ep, setEp] = useState(undefined);
  const [settings, setSettings] = useState(null);
  const [more, setMore] = useState([]);
  const [showTr, setShowTr] = useState(false);
  const startAt = parseT(new URLSearchParams(window.location.search).get("t"));

  useEffect(() => {
    setEp(undefined);
    // Jak na liście: tylko odcinki, których data publikacji już nadeszła —
    // zaplanowany odcinek nie może być dostępny pod bezpośrednim adresem.
    const now = new Date().toISOString();
    base44.entities.PodcastEpisode.filter(
      { slug, status: { $in: ["opublikowany", "zaplanowany"] }, publikacja: { $lte: now } },
      { limit: 1 }
    ).then((r) => setEp(r.items[0] || null));
    loadSettings().then(setSettings);
  }, [slug]);
  useEffect(() => {
    if (!ep) return;
    Promise.all([loadPublished(), base44.entities.PodcastPlaylist.filter({ odcinki: ep.id }, { limit: 1 })]).then(([all, pl]) => {
      const ids = pl.items[0]?.odcinki || all.map((e) => e.id);
      setMore(ids.filter((id) => id !== ep.id).map((id) => all.find((e) => e.id === id)).filter(Boolean).slice(0, 3));
    });
  }, [ep]);

  const shell = "container-exm pb-[var(--exm-section-y)] pt-[calc(var(--exm-header-h)+16px)] md:pt-[calc(var(--exm-header-h)+32px)]";
  if (ep === undefined) return <main className={shell}><div className="min-h-[60vh]" aria-busy="true" aria-label="Wczytywanie odcinka" /></main>;
  if (!ep) {
    return (
      <main className={`${shell} text-center`}>
        <p className="exm-h2 mb-6">Nie ma takiego odcinka</p>
        <Link to="/glos/podcast" className="btn-ghost">Wszystkie odcinki</Link>
      </main>
    );
  }

  const chapters = parseChapters(ep.rozdzialy);
  const mine = p.ep?.id === ep.id;
  const curT = mine ? p.t : -1;
  const activeIdx = mine ? chapters.reduce((acc, c, i) => (c.t <= curT ? i : acc), -1) : -1;
  const jump = (t) => (ep.audio ? (mine ? p.seek(t) : p.play(ep, t)) : null);
  const playMore = (e) => { p.setQueue(more.filter((x) => x.audio)); p.play(e); };
  const inApp = location.key && location.key !== "default";
  const back = "inline-flex min-h-11 items-center gap-2 text-[14px] text-exm-muted hover:text-exm-ivory";
  const meta = [ep.gosc_nazwa, new Date(ep.publikacja).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" }), ep.dlugosc_s && fmtT(ep.dlugosc_s)].filter(Boolean);
  const topics = (ep.tematy || []).map((t) => TEMATY.find((x) => x[0] === t)?.[1] || t);

  return (
    <main className={shell}>
      <EpisodeSeo ep={ep} settings={settings} />
      <div className="mx-auto max-w-3xl space-y-8">
        {inApp
          ? <button type="button" onClick={() => navigate(-1)} className={back}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Wróć do podcastu</button>
          : <Link to="/glos/podcast" className={back}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Wszystkie odcinki</Link>}

        <header className="grid items-end gap-6 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-8">
          {ep.okladka || settings?.okladka
            ? <Image src={ep.okladka || settings?.okladka} alt={`Okładka: ${ep.tytul}`} className="aspect-square w-full max-w-[180px] rounded-[var(--exm-r-card)] bg-exm-surface-2 shadow-[0_10px_28px_rgba(0,0,0,.55)]" />
            : <span className="grid aspect-square w-full max-w-[180px] place-items-center rounded-[var(--exm-r-card)] bg-exm-surface-2"><Mic className="h-10 w-10 text-exm-gold" aria-hidden="true" /></span>}
          <div className="min-w-0">
            <p className="exm-eyebrow">Podcast{ep.numer ? ` · Odcinek #${ep.numer}` : ""}</p>
            <h1 className="exm-h2 mt-3 break-words" style={{ textWrap: "balance" }}>{ep.tytul}</h1>
            <p className="mt-2 text-[15px] text-exm-muted">{meta.join(" · ")}</p>
            {!!topics.length && (
              <ul className="mt-3 flex flex-wrap gap-2">{topics.map((t) => <li key={t} className="rounded-exm-pill border border-exm-line px-3 py-1 text-[12.5px] text-exm-muted">{t}</li>)}</ul>
            )}
            <div className="mt-4"><SaveButton typ="odcinek" id={ep.id} /></div>
          </div>
        </header>

        <ContentWarning topics={ep.ostrzezenia} />
        <EpisodeMedia ep={ep} startAt={startAt} settings={settings} />

        {ep.notatki && (
          <section aria-labelledby="o-odcinku">
            <h2 id="o-odcinku" className="exm-h3 mb-4">O odcinku</h2>
            <div className="rich-content max-w-[68ch] text-[16px] text-exm-text [&_li]:mb-1.5 [&_ol]:mb-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-6"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(notesHtml(ep.notatki)) }} />
          </section>
        )}

        {!!chapters.length && (
          <section aria-labelledby="czesci" className="rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-4">
            <h2 id="czesci" className="exm-h3 mb-2 px-2">Części odcinka</h2>
            <ol className="space-y-0.5">
              {chapters.map((c, i) => (
                <li key={`${c.t}-${c.title}`}>
                  <button type="button" onClick={() => jump(c.t)} disabled={!ep.audio} aria-current={i === activeIdx ? "true" : undefined}
                    className={`grid w-full grid-cols-[64px_minmax(0,1fr)] gap-2 rounded-md px-2 py-2.5 text-left text-[15px] transition-colors hover:bg-white/[0.04] disabled:cursor-default ${i === activeIdx ? "bg-white/[0.04] text-exm-gold" : "text-exm-ivory"}`}>
                    <span className="tabular-nums text-exm-gold">{fmtT(c.t)}</span><span>{c.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}

        {ep.gosc_bio && (
          <section className="border-l-2 border-exm-gold-line pl-5">
            <p className="exm-eyebrow mb-2">Gość{ep.gosc_nazwa ? ` · ${ep.gosc_nazwa}` : ""}</p>
            <p className="text-[15px] leading-relaxed text-exm-text">{ep.gosc_bio}</p>
          </section>
        )}
        {!!ep.materialy?.length && (
          <section>
            <h2 className="exm-h3 mb-3">Materiały</h2>
            <ul className="flex flex-wrap gap-2">
              {ep.materialy.map((m) => (
                <li key={m.url}><a href={m.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-exm-pill border border-exm-line-strong px-4 text-[13px] text-exm-ivory hover:border-exm-gold-line hover:text-exm-gold"><ExternalLink className="h-4 w-4" aria-hidden="true" />{m.nazwa || m.url}</a></li>
              ))}
            </ul>
          </section>
        )}
        {ep.cta_link && <a href={ep.cta_link} className="btn-relic">{ep.cta_etykieta || "Dalej"}</a>}
        {ep.transkrypcja && (
          <section>
            <button type="button" onClick={() => setShowTr(!showTr)} aria-expanded={showTr} aria-controls="transkrypcja" className="btn-ghost">
              {showTr ? "Ukryj transkrypcję" : "Pokaż transkrypcję"}<ChevronDown className={`h-4 w-4 transition-transform ${showTr ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            <div id="transkrypcja" hidden={!showTr} className="mt-6 whitespace-pre-line text-[15px] leading-relaxed text-exm-text">{ep.transkrypcja}</div>
          </section>
        )}

        <EpisodeCommunity ep={ep} />

        {!!more.length && (
          <section>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h2 className="exm-h3">Kolejny odcinek</h2>
              <Link to="/glos/podcast" className="text-[14px] text-exm-muted hover:text-exm-gold">Cały podcast</Link>
            </div>
            <ul className="divide-y divide-exm-line">{more.slice(0, 1).map((e) => <EpisodeRow key={e.id} e={e} onPlay={playMore} />)}</ul>
          </section>
        )}
        <div className="border-t border-exm-line pt-10"><QuietSignup lead="Listy powrotu — o drodze z powrotem, prosto do skrzynki." button="Zapisz się" source={`podcast-${ep.slug}`} /></div>
      </div>
    </main>
  );
}
