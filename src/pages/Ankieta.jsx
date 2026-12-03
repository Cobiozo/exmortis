import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useNoIndex } from "@/lib/useNoIndex";
import AnkietaForm, { ThankYou } from "@/components/ankiety/AnkietaForm";

// /ankieta/<slug> — ankieta po spotkaniu lub Rozmowie na progu (3.12.2026). Bez logowania, bez indeksowania.
// Idempotencja: identyfikator wysyłki (sid) trzymany do udanego wysłania — ponowienie po błędzie sieci nie dubluje odpowiedzi ani kodu.
const keyDone = (s) => `exm_ankieta_${s}`;
const keySid = (s) => `exm_ankieta_sid_${s}`;
const read = (store, k) => { try { return JSON.parse(store.getItem(k) || "null"); } catch { return null; } };
const write = (store, k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch { /* bez pamięci */ } };
const newSid = () => (crypto?.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);
const plDay = (iso) => (iso ? new Date(iso).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Warsaw" }) : "");

export default function Ankieta() {
  useNoIndex();
  const { slug } = useParams();
  const [a, setA] = useState(undefined);
  const [done, setDone] = useState(() => read(localStorage, keyDone(slug)));

  useEffect(() => {
    document.title = "Ankieta | exmortis";
    base44.functions.invoke("ankiety", { action: "get", slug })
      .then((r) => setA(r.data?.ankieta || null))
      .catch(() => setA(null));
  }, [slug]);

  const send = async (odpowiedzi, kontakt) => {
    let sid = read(sessionStorage, keySid(slug));
    if (!sid) { sid = newSid(); write(sessionStorage, keySid(slug), sid); }
    try {
      const r = await base44.functions.invoke("ankiety", { action: "send", slug, sid, odpowiedzi, kontakt });
      const res = { kod: r.data?.kod || null, at: Date.now() };
      write(localStorage, keyDone(slug), res);
      // Gdy kod się nie wydał (błąd), sid zostaje — ponowne wysłanie dokończy wydanie bez nowej odpowiedzi.
      if (!res.kod?.blad) { try { sessionStorage.removeItem(keySid(slug)); } catch { /* */ } }
      setDone(res);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      throw new Error(e?.response?.data?.error || "Nie udało się wysłać. Sprawdź połączenie i spróbuj ponownie — odpowiedź nie zostanie zdublowana.");
    }
  };

  const shell = (children) => (
    <main className="container-exm max-w-[680px] pb-[var(--exm-section-y)] pt-[calc(var(--exm-header-h)+20px)] md:pt-[calc(var(--exm-header-h)+40px)]">
      {children}
    </main>
  );

  if (a === undefined) return shell(<div className="min-h-[50vh]" aria-hidden="true" />);
  if (!a) return shell(
    <div className="space-y-4 py-10">
      <h1 className="font-serif text-3xl">Nie ma takiej ankiety</h1>
      <p className="text-foreground/70">Sprawdź adres albo zeskanuj kod QR jeszcze raz.</p>
      <Link to="/spotkania" className="btn-ghost">Zobacz spotkania</Link>
    </div>,
  );

  const head = (
    <header className="mb-8 space-y-3">
      <p className="technical text-[10px] gold-text">{a.wydarzenie ? `${a.wydarzenie.tytul}${a.wydarzenie.start ? ` · ${plDay(a.wydarzenie.start)}` : ""}` : "EXMORTIS · ANKIETA"}</p>
      <h1 className="font-serif text-[30px] leading-tight md:text-[40px] text-[#F5EFE1]">{a.tytul}</h1>
      {a.rodzaj !== "temat" && <p className="text-sm text-foreground/55">Około {Math.max(2, Math.round((a.pytania || []).length * 0.4))} minut · wszystkie pytania dobrowolne{(a.pytania || []).some((q) => q.wymagane) ? " oprócz oznaczonych" : ""}</p>}
    </header>
  );

  if (done) return shell(<>{head}<ThankYou text={a.podziekowanie} kod={done.kod} kodInfo={a.kod_info} tryb={a.tryb} rodzaj={a.rodzaj} /></>);
  if (!a.otwarta) return shell(<>{head}<p className="text-foreground/75">Ankieta jest już zamknięta. Dziękuję za chęć udziału.</p><Link to="/spotkania" className="btn-ghost mt-6">Zobacz kolejne spotkania</Link></>);

  return shell(
    <>
      {head}
      {a.wstep && <p className="mb-8 text-[16px] leading-relaxed text-foreground/80 whitespace-pre-line">{a.wstep}</p>}
      <AnkietaForm ankieta={a} onSend={send} />
    </>,
  );
}
