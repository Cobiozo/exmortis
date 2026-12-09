import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Loader2, MessageCircle, Star, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

// Oceny i komentarze pod odcinkiem (9.12.2026, prośba Dawida): czytać może każdy, oceniać i komentować — tylko z kontem.
// Komentarz z sygnałami kryzysu nie jest publikowany: osoba widzi numery pomocy, Dawid dostaje powiadomienie.
const call = async (action, payload = {}) => {
  try { return (await base44.functions.invoke("podcastSpolecznosc", { action, ...payload })).data; }
  catch (e) { throw new Error(e?.response?.data?.error || "Nie udało się połączyć. Spróbuj ponownie."); }
};
const MAX = 1500;
const when = (iso) => new Date(iso).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" });
const ocen = (n) => (n === 1 ? "ocena" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "oceny" : "ocen");
const kom = (n) => (n === 1 ? "komentarz" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "komentarze" : "komentarzy");
const STAR_LABEL = ["", "Słaby", "Taki sobie", "Dobry", "Bardzo dobry", "Wyjątkowy"];

function Stars({ value, onPick, disabled }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-0.5" role="radiogroup" aria-label="Twoja ocena odcinka" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} z 5 — ${STAR_LABEL[n]}`} disabled={disabled}
          onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} onBlur={() => setHover(0)} onClick={() => onPick(n)}
          className="grid h-11 w-11 place-items-center rounded-full transition-transform hover:scale-110 disabled:cursor-default disabled:hover:scale-100">
          <Star className={`h-7 w-7 ${n <= shown ? "fill-exm-gold text-exm-gold" : "text-exm-line-strong"}`} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

export default function EpisodeCommunity({ ep }) {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const location = useLocation();
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [text, setText] = useState("");
  const [podpis, setPodpis] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState(null); // { kind: "ok" | "pilny" | "err", text }
  const [confirmDel, setConfirmDel] = useState(null);
  const back = encodeURIComponent(`${location.pathname}#komentarze`);

  const load = () => call("get", { episode_id: ep.id }).then((x) => { setD(x); setPodpis((p) => p || x.podpis || ""); }).catch((e) => setErr(e.message));
  useEffect(() => { if (!isLoadingAuth) load(); }, [ep.id, isLoadingAuth, isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps

  const rate = async (n) => {
    if (!isAuthenticated) return;
    const prev = d;
    const unrate = d.moja === n;
    setD({ ...d, moja: unrate ? 0 : n });
    try {
      const r = await call(unrate ? "unrate" : "rate", { episode_id: ep.id, ocena: n });
      setD((x) => ({ ...x, srednia: r.srednia, ile: r.ile, moja: r.moja }));
    } catch (e) { setD(prev); setNote({ kind: "err", text: e.message }); }
  };
  const send = async (e) => {
    e.preventDefault();
    if (text.trim().length < 2) return;
    setBusy("send"); setNote(null);
    try {
      const r = await call("comment", { episode_id: ep.id, tresc: text, podpis });
      setText("");
      setD((x) => ({ ...x, komentarze: [r.komentarz, ...x.komentarze] }));
      setNote(r.pilny
        ? { kind: "pilny", text: "Dziękuję, że napisałeś(-aś). Twój komentarz nie jest publiczny — przeczytam go osobiście." }
        : { kind: "ok", text: "Dziękuję. Komentarz jest widoczny pod odcinkiem." });
    } catch (x) { setNote({ kind: "err", text: x.message }); }
    setBusy("");
  };
  const del = async (id) => {
    setConfirmDel(null);
    try { await call("delete", { id }); setD((x) => ({ ...x, komentarze: x.komentarze.filter((c) => c.id !== id) })); }
    catch (x) { setNote({ kind: "err", text: x.message }); }
  };

  if (err) return null; // sekcja nie blokuje strony odcinka, gdy serwer chwilowo nie odpowiada
  const visible = d ? d.komentarze.filter((c) => c.status === undefined || c.status === "widoczny") : [];
  const count = d ? d.komentarze.filter((c) => !c.mine || c.status === "widoczny").length : 0;

  return (
    <section id="komentarze" aria-labelledby="komentarze-h" className="scroll-mt-[calc(var(--exm-header-h)+16px)] space-y-6 rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="komentarze-h" className="exm-h3">Jak odebrałeś(-aś) ten odcinek?</h2>
          <p className="mt-1 text-[14px] text-exm-muted">
            {!d ? "Wczytywanie…" : d.ile ? <><span className="font-semibold text-exm-gold">{String(d.srednia).replace(".", ",")}</span> / 5 · {d.ile} {ocen(d.ile)}</> : "Nikt jeszcze nie ocenił tego odcinka."}
            {d && count > 0 && <> · {count} {kom(count)}</>}
          </p>
        </div>
        {d && isAuthenticated && (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <Stars value={d.moja} onPick={rate} />
            <p className="text-[12.5px] text-exm-muted" aria-live="polite">{d.moja ? `Twoja ocena: ${STAR_LABEL[d.moja].toLowerCase()} · kliknij ją ponownie, by usunąć` : "Twoja ocena"}</p>
          </div>
        )}
      </div>

      {!isLoadingAuth && !isAuthenticated && (
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--exm-r-card)] border border-exm-line bg-exm-bg p-4">
          <p className="min-w-0 flex-1 text-[14.5px] text-exm-text">Oceniać i komentować mogą osoby z kontem. Konto jest bezpłatne.</p>
          <Link to={`/login?returnTo=${back}`} className="btn-relic !px-4 !py-2 text-[14px]">Zaloguj się</Link>
          <Link to={`/register?returnTo=${back}`} className="btn-ghost !px-4 !py-2 text-[14px]">Załóż konto</Link>
        </div>
      )}

      {d && isAuthenticated && (
        <form onSubmit={send} className="space-y-3">
          <label htmlFor="kom-tresc" className="block text-[14px] text-exm-ivory">Twój komentarz</label>
          <textarea id="kom-tresc" rows={4} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Co z Tobą zostało po tym odcinku?"
            className="w-full rounded-[var(--exm-r-field)] border border-exm-line-strong bg-exm-bg px-4 py-3 text-[16px] text-exm-ivory placeholder:text-exm-muted focus:border-exm-gold-line focus:outline-none" />
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[200px] flex-1 text-[13px] text-exm-muted">Podpis widoczny pod komentarzem
              <input value={podpis} maxLength={40} onChange={(e) => setPodpis(e.target.value)} placeholder="np. imię albo inicjały"
                className="mt-1 block w-full rounded-[var(--exm-r-field)] border border-exm-line-strong bg-exm-bg px-3 py-2 text-[15px] text-exm-ivory focus:border-exm-gold-line focus:outline-none" />
            </label>
            <span className="text-[12.5px] text-exm-muted digits">{text.length}/{MAX}</span>
            <button type="submit" disabled={busy === "send" || text.trim().length < 2} className="btn-relic !px-5 !py-2.5 text-[14px] disabled:opacity-40">
              {busy === "send" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <MessageCircle className="h-4 w-4" aria-hidden="true" />} Dodaj komentarz
            </button>
          </div>
          <p className="text-[12.5px] leading-relaxed text-exm-muted">Komentarz zobaczą wszyscy odwiedzający. Nie podawaj nazwisk, adresów ani numerów telefonu — swoich i cudzych. Komentarze naruszające zasady usuwam.</p>
        </form>
      )}

      {note && (
        <div role="status" className={`rounded-[var(--exm-r-card)] border p-4 text-[14.5px] leading-relaxed ${note.kind === "err" ? "border-[#BC1E22]/50 text-[#E8676A]" : "border-exm-gold-line text-exm-ivory"}`}>
          <p>{note.text}</p>
          {note.kind === "pilny" && <p className="mt-2">Jeśli jest Ci teraz bardzo ciężko, nie czekaj: <a href="tel:116123" className="font-semibold text-exm-gold">116 123</a> · <a href="tel:800702222" className="font-semibold text-exm-gold">800 70 2222</a> (całą dobę, bezpłatnie) · <a href="tel:112" className="font-semibold text-exm-gold">112</a></p>}
        </div>
      )}

      {d && (d.komentarze.length ? (
        <ol className="divide-y divide-exm-line">
          {d.komentarze.map((c) => {
            const hidden = c.mine && c.status && c.status !== "widoczny";
            return (
              <li key={c.id} className="py-4">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-semibold text-exm-ivory">{c.autor}</span>
                  <span className="text-[12.5px] text-exm-muted">{when(c.created_at)}</span>
                  {hidden && <span className="rounded-exm-pill border border-exm-line px-2 py-0.5 text-[11.5px] text-exm-muted">Widzisz go tylko Ty</span>}
                  {c.mine && (confirmDel === c.id ? (
                    <span className="ml-auto flex items-center gap-2 text-[13px]">Usunąć komentarz?
                      <button type="button" onClick={() => del(c.id)} className="text-[#E8676A] underline">Tak, usuń</button>
                      <button type="button" onClick={() => setConfirmDel(null)} className="text-exm-muted underline">Anuluj</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmDel(c.id)} aria-label="Usuń mój komentarz" className="ml-auto grid h-9 w-9 place-items-center rounded-full text-exm-muted hover:text-[#E8676A]"><Trash2 className="h-4 w-4" /></button>
                  ))}
                </div>
                <p className="mt-2 whitespace-pre-line break-words text-[15.5px] leading-relaxed text-exm-text">{c.tresc}</p>
                {c.odpowiedz && (
                  <div className="mt-3 border-l-2 border-exm-gold-line pl-4">
                    <p className="text-[13px] font-semibold text-exm-gold">Dawid · exmortis</p>
                    <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed text-exm-text">{c.odpowiedz}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      ) : <p className="text-[14.5px] text-exm-muted">{isAuthenticated ? "Bądź pierwszą osobą, która podzieli się refleksją." : "Nie ma jeszcze komentarzy."}</p>)}
      {d && visible.length === 0 && d.komentarze.length > 0 && null}
    </section>
  );
}
