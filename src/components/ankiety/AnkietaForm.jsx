import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Copy, Loader2 } from "lucide-react";
import { isVisible, ZGODA_OPCJE } from "./szablony";

// Formularz ankiety (strona publiczna i podgląd w panelu). Telefon najpierw: pola dotyku ≥ 44 px, skala 1–5 jako przyciski.
const plDate = (ymd) => (ymd ? new Date(`${String(ymd).slice(0, 10)}T12:00:00Z`).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" }) : "");
const choice = (on) => `min-h-11 w-full text-left px-4 py-2.5 border text-[15px] leading-snug transition-colors ${on ? "border-[#C9A24A] bg-[#C9A24A]/10 text-[#F5EFE1]" : "border-[#2A2A2C] text-foreground/80 hover:border-[#C9A24A]/60"}`;
const inputCls = "w-full bg-transparent border border-[#2A2A2C] px-3 py-2.5 text-[15px] focus:border-[#C9A24A] focus:outline-none";

function Question({ q, n, odp, set }) {
  const v = odp[q.k];
  const id = `q-${q.k}`;
  return (
    <fieldset id={id} className="space-y-3 scroll-mt-28" aria-describedby={q.opis ? `${id}-o` : undefined}>
      <legend className="text-[17px] leading-snug text-[#F5EFE1] mb-3">
        <span className="gold-text mr-2 text-sm">{n}.</span>{q.tresc}{q.wymagane && <span className="text-foreground/50 text-sm"> (wymagane)</span>}
      </legend>
      {q.opis && <p id={`${id}-o`} className="text-sm text-foreground/60">{q.opis}</p>}

      {q.typ === "skala" && (
        <div>
          <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={q.tresc}>
            {[1, 2, 3, 4, 5].map((s) => (
              <button key={s} type="button" role="radio" aria-checked={v === s} onClick={() => set(q.k, v === s ? undefined : s)}
                className={`min-h-12 border text-lg tabular-nums transition-colors ${v === s ? "border-[#C9A24A] bg-[#C9A24A] text-[#0A0A0A]" : "border-[#2A2A2C] hover:border-[#C9A24A]/60"}`}>
                {s}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-[13px] text-foreground/55"><span>1 — {q.min_l}</span><span>5 — {q.max_l}</span></div>
          {q.pomin && (
            <button type="button" onClick={() => set(q.k, v === "pomin" ? undefined : "pomin")} aria-pressed={v === "pomin"} className={`${choice(v === "pomin")} mt-2 !w-auto`}>{q.pomin}</button>
          )}
        </div>
      )}

      {(q.typ === "jeden" || q.typ === "wiele") && (
        <div className="space-y-2" role={q.typ === "jeden" ? "radiogroup" : "group"} aria-label={q.tresc}>
          {[...(q.opcje || []), ...(q.inne ? ["inne"] : [])].map((o) => {
            const on = q.typ === "jeden" ? v === o : Array.isArray(v) && v.includes(o);
            const toggle = () => {
              if (q.typ === "jeden") set(q.k, on ? undefined : o);
              else { const arr = Array.isArray(v) ? v : []; const next = on ? arr.filter((x) => x !== o) : [...arr, o]; set(q.k, next.length ? next : undefined); }
            };
            return (
              <button key={o} type="button" role={q.typ === "jeden" ? "radio" : "checkbox"} aria-checked={on} onClick={toggle} className={choice(on)}>
                <span className="inline-flex items-start gap-3">
                  <span aria-hidden="true" className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center border ${q.typ === "jeden" ? "rounded-full" : ""} ${on ? "border-[#C9A24A] bg-[#C9A24A] text-[#0A0A0A]" : "border-[#4A4A4C]"}`}>{on && <Check className="h-3.5 w-3.5" />}</span>
                  {o === "inne" ? q.inne : o}
                </span>
              </button>
            );
          })}
          {(q.doprecyzuj || (q.inne && (v === "inne" || (Array.isArray(v) && v.includes("inne"))))) && v != null && (
            <label className="block pt-1">
              <span className="text-sm text-foreground/60">{v === "inne" || (Array.isArray(v) && v.includes("inne")) ? "Napisz krótko, co (opcjonalnie)" : q.doprecyzuj}</span>
              <input className={`${inputCls} mt-1.5`} maxLength={300} value={odp[`${q.k}__txt`] || ""} onChange={(e) => set(`${q.k}__txt`, e.target.value)} />
            </label>
          )}
        </div>
      )}

      {q.typ === "zgoda" && (
        <div className="space-y-2" role="radiogroup" aria-label={q.tresc}>
          {Object.entries(ZGODA_OPCJE).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={v === k} onClick={() => set(q.k, v === k ? undefined : k)} className={choice(v === k)}>
              <span className="inline-flex items-start gap-3">
                <span aria-hidden="true" className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${v === k ? "border-[#C9A24A] bg-[#C9A24A] text-[#0A0A0A]" : "border-[#4A4A4C]"}`}>{v === k && <Check className="h-3.5 w-3.5" />}</span>
                {l}
              </span>
            </button>
          ))}
        </div>
      )}

      {q.typ === "tekst" && (
        <div>
          <textarea id={`${id}-t`} rows={q.dlugi ? 8 : 3} maxLength={q.dlugi ? 2000 : 300} className={inputCls} value={v || ""} onChange={(e) => set(q.k, e.target.value)} aria-label={q.tresc} />
          <div className="mt-1 flex justify-between gap-3 text-[13px] text-foreground/50">
            <span>{q.podpowiedz || ""}</span><span className="tabular-nums shrink-0">{String(v || "").length}/{q.dlugi ? 2000 : 300}</span>
          </div>
        </div>
      )}
    </fieldset>
  );
}

export function ThankYou({ text, kod, kodInfo, tryb, rodzaj, preview }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(kod.kod); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); }
  };
  return (
    <div className="space-y-6" role="status">
      <h2 className="font-serif text-2xl md:text-3xl text-[#F5EFE1]">{text || "Dziękuję."}</h2>
      {kod?.kod && (
        <div className="border border-[#C9A24A]/70 bg-[#C9A24A]/[0.06] p-5 space-y-3">
          <p className="technical text-[10px] gold-text">TWÓJ KOD DO SKARBCA</p>
          <p className="text-[15px] text-foreground/85">Twój kod do Skarbca daje {kodInfo?.wartosc || 15} zł rabatu. Ważny do {plDate(kod.wazny_do)}.</p>
          <p className="font-mono text-2xl tracking-[0.18em] text-[#C9A24A] select-all break-all">{kod.kod}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className="btn-relic !min-h-11"><Copy className="h-4 w-4" /> {copied ? "Skopiowano" : "Kopiuj kod"}</button>
            {preview ? <span className="btn-ghost !min-h-11 opacity-60">Przejdź do Skarbca</span> : <Link to="/skarbiec" className="btn-ghost !min-h-11">Przejdź do Skarbca <ArrowRight className="h-4 w-4" /></Link>}
          </div>
          <p className="text-[13px] text-foreground/55">Kod jednorazowy, przy zamówieniu od {kodInfo?.min || 49} zł. Nie obejmuje programu POWRÓT ani Rozmowy na progu. Zapisz go — po zamknięciu strony zobaczysz go ponownie tylko na tym urządzeniu.</p>
          <span className="sr-only" aria-live="polite">{copied ? "Kod skopiowany do schowka" : ""}</span>
        </div>
      )}
      {kod?.limit && <p className="text-sm text-foreground/65">Pula kodów do tej ankiety już się wyczerpała. Twoja odpowiedź została zapisana — dziękuję.</p>}
      {kod?.blad && <p className="text-sm text-foreground/65">Odpowiedź jest zapisana, ale kodu nie udało się teraz wydać. Odśwież stronę za chwilę i wyślij ponownie — dostaniesz kod bez dublowania odpowiedzi.</p>}
      {tryb === "anonimowa_kontakt" && (
        <div className="border-t border-[#2A2A2C] pt-5 space-y-2">
          <p className="text-sm text-foreground/70">{rodzaj === "konsultacja" ? "Chcesz porozmawiać dalej? Napisz osobno — ta wiadomość nie jest połączona z ankietą." : "Chcesz dostawać informacje o kolejnych spotkaniach? Zapis jest osobny i niepowiązany z ankietą."}</p>
          {preview ? <span className="btn-ghost !min-h-11 opacity-60">{rodzaj === "konsultacja" ? "Chcę wrócić do kontaktu" : "Zobacz spotkania"}</span>
            : <Link to={rodzaj === "konsultacja" ? "/kontakt" : "/spotkania"} className="btn-ghost !min-h-11">{rodzaj === "konsultacja" ? "Chcę wrócić do kontaktu" : "Zobacz spotkania"} <ArrowRight className="h-4 w-4" /></Link>}
        </div>
      )}
    </div>
  );
}

// ankieta: widok publiczny z funkcji (lub szkic w podglądzie); onSend(odp, kontakt) → Promise<{kod}> | throws Error(msg)
export default function AnkietaForm({ ankieta, onSend, preview = false }) {
  const [odp, setOdp] = useState({});
  const [kontakt, setKontakt] = useState({ imie: "", email: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => setOdp((o) => { const n = { ...o }; if (v === undefined || v === "") delete n[k]; else n[k] = v; return n; });
  const visibleQs = useMemo(() => (ankieta.pytania || []).filter((q) => isVisible(q, odp)), [ankieta.pytania, odp]);
  const done = visibleQs.filter((q) => odp[q.k] != null).length;
  const pct = visibleQs.length ? Math.round((done / visibleQs.length) * 100) : 0;

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    const miss = visibleQs.find((q) => q.wymagane && odp[q.k] == null);
    if (miss) { setErr(`Odpowiedz na pytanie: „${miss.tresc}”`); document.getElementById(`q-${miss.k}`)?.scrollIntoView?.({ block: "center" }); return; }
    if (!Object.keys(odp).length) { setErr("Zaznacz przynajmniej jedną odpowiedź."); return; }
    setBusy(true);
    try { await onSend(odp, ankieta.tryb === "kontakt" ? kontakt : null); } catch (x) { setErr(x?.message || "Nie udało się wysłać. Spróbuj ponownie."); }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="space-y-9" noValidate>
      <div className="sticky top-[var(--exm-header-h,64px)] z-10 -mx-4 bg-[#0A0A0A]/95 px-4 py-2 backdrop-blur" aria-hidden="true">
        <div className="h-1 bg-white/10"><div className="h-full bg-[#C9A24A] transition-all" style={{ width: `${pct}%` }} /></div>
      </div>
      {ankieta.tryb === "kontakt" && (
        <div className="border border-[#2A2A2C] p-4 space-y-3">
          <p className="text-sm text-foreground/75">Imię i e-mail są dobrowolne. Odpowiedzi i dane kontaktowe widzi tylko Dawid (administrator exmortis.pl). Podajesz je, żebym mógł odpowiedzieć na Twoją opinię. Przechowuję je do 24 miesięcy.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-foreground/60">Imię<input className={`${inputCls} mt-1`} maxLength={60} value={kontakt.imie} onChange={(e) => setKontakt({ ...kontakt, imie: e.target.value })} autoComplete="given-name" /></label>
            <label className="block text-sm text-foreground/60">E-mail<input type="email" className={`${inputCls} mt-1`} maxLength={120} value={kontakt.email} onChange={(e) => setKontakt({ ...kontakt, email: e.target.value })} autoComplete="email" /></label>
          </div>
        </div>
      )}
      {visibleQs.map((q, i) => <Question key={q.k} q={q} n={i + 1} odp={odp} set={set} />)}
      <div className="space-y-3 border-t border-[#2A2A2C] pt-6">
        <p className="text-[13px] text-foreground/55">
          {ankieta.tryb === "kontakt" ? "Odpowiedzi widzi tylko Dawid." : ankieta.rodzaj === "konsultacja"
            ? "Bez podawania danych kontaktowych. Odpowiedzi widzi tylko Dawid — w zestawieniu zbiorczym, bez dat."
            : "Ankieta bez danych osobowych: nie zapisuję adresu IP ani godziny wysłania. Odpowiedzi widzi tylko Dawid."}
          {ankieta.kod ? ` Po wysłaniu dostaniesz kod ${ankieta.kod_info?.wartosc || 15} zł do Skarbca — niezależnie od odpowiedzi.` : ""}
        </p>
        {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
        <button type="submit" disabled={busy} className="btn-relic w-full sm:w-auto !min-h-12">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {busy ? "Wysyłam…" : preview ? "Wyślij (podgląd — bez zapisu)" : "Wyślij ankietę"}
        </button>
      </div>
    </form>
  );
}
