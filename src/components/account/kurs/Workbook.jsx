import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Lock, Trash2, Printer, Check } from "lucide-react";
import WorkbookCard from "./WorkbookCard";
import WorkbookPrint from "./WorkbookPrint";
import * as store from "./workbookStore";

// „Mój zeszyt” — prywatna przestrzeń pracy. Szablon przychodzi z serwera, odpowiedzi zostają w przeglądarce.
export default function Workbook({ data, uid, pid, cardKey, onCardChange, onOpenLesson }) {
  const wb = data.workbook;
  const cards = wb.cards;
  const lessonsByKey = useMemo(() => new Map(data.lessons.map((l) => [l.key, l])), [data.lessons]);
  const canStore = useMemo(() => store.storageAvailable(), []);
  const [cfg, setCfg] = useState(() => (canStore ? store.readCfg(uid, pid) : { mode: "memory", wipeOnLogout: false }));
  const [state, setState] = useState(() => store.load(uid, pid, wb.key, wb.version, cfg.mode));
  const [savedAt, setSavedAt] = useState(null);
  const [printOpen, setPrintOpen] = useState(false);
  const closePrint = useCallback(() => setPrintOpen(false), []);
  const [wipeAsk, setWipeAsk] = useState(false);
  const [info, setInfo] = useState(false);
  const older = useMemo(() => (canStore ? store.otherVersions(uid, pid, wb.key, wb.version) : []), [canStore, uid, pid, wb.key, wb.version]);
  const timer = useRef(null);

  const current = cards.find((c) => c.key === cardKey) || cards[0];
  const idx = cards.indexOf(current);

  // Zapis: w pamięci od razu, na urządzeniu z opóźnieniem 400 ms (tylko po świadomym włączeniu).
  const persist = useCallback((next) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (store.save(uid, pid, wb.key, wb.version, cfg.mode, next) && cfg.mode === "local") setSavedAt(new Date()); }, 400);
  }, [uid, pid, wb.key, wb.version, cfg.mode]);

  const setAnswer = (key, val) => setState((s) => { const next = { ...s, answers: { ...s.answers, [key]: val } }; persist(next); return next; });
  const clearCard = (card) => setState((s) => {
    const answers = { ...s.answers };
    card.items.forEach((i) => { if (i.key) delete answers[i.key]; });
    const next = { ...s, answers }; store.save(uid, pid, wb.key, wb.version, cfg.mode, next); return next;
  });

  // Ostrzeżenie przy zamykaniu strony, gdy odpowiedzi są tylko w pamięci.
  const hasAnswers = Object.values(state.answers).some((a) => store.answered(a?.v));
  useEffect(() => {
    if (cfg.mode !== "memory" || !hasAnswers) return undefined;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [cfg.mode, hasAnswers]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const setMode = (mode) => {
    store.switchMode(uid, pid, wb.key, wb.version, cfg.mode, mode, state);
    const next = { ...cfg, mode };
    store.writeCfg(uid, pid, next);
    setCfg(next);
    setSavedAt(mode === "local" ? new Date() : null);
  };
  const setWipe = (v) => { const next = { ...cfg, wipeOnLogout: v }; store.writeCfg(uid, pid, next); setCfg(next); };
  const wipeAll = () => { store.wipeCourse(uid, pid); setState({ answers: {}, saved_at: null }); setWipeAsk(false); setSavedAt(null); };

  // Przeniesienie odpowiedzi z poprzedniej wersji: tylko ćwiczenia o tym samym kluczu i niezmienionym znaczeniu
  // (treść, instrukcja, opcje, scena — store.meaningHash). Pozostałe zostają przy starej wersji.
  const migrate = (o) => {
    const items = new Map(cards.flatMap((c) => c.items.filter((i) => i.key).map((i) => [i.key, store.meaningHash(c, i)])));
    const answers = { ...state.answers };
    let moved = 0;
    for (const [k, a] of Object.entries(o.data.answers)) {
      const h = items.get(k);
      if (h && a?.h === h && !store.answered(answers[k]?.v)) { answers[k] = a; moved++; }
    }
    const next = { ...state, answers };
    setState(next); store.save(uid, pid, wb.key, wb.version, cfg.mode, next);
    return moved;
  };
  const [migrated, setMigrated] = useState(null);

  const progress = (c) => { const ins = c.items.filter((i) => i.key); return ins.length ? ins.filter((i) => store.answered(state.answers[i.key]?.v)).length / ins.length : null; };

  return (
    <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="space-y-4 lg:sticky lg:top-24 self-start">
        <div className="border hairline p-4 space-y-3">
          <p className="technical text-[10px] gold-text flex items-center gap-2"><Lock className="h-3.5 w-3.5" aria-hidden="true" /> TWOJE ODPOWIEDZI SĄ PRYWATNE</p>
          <div role="radiogroup" aria-label="Sposób przechowywania odpowiedzi" className="grid grid-cols-2 border hairline">
            {[["memory", "Bez zapisywania"], ["local", "Zapis na tym urządzeniu"]].map(([m, l]) => (
              <button key={m} type="button" role="radio" aria-checked={cfg.mode === m} disabled={m === "local" && !canStore} onClick={() => setMode(m)}
                className={`px-2 py-2.5 min-h-11 text-[12px] leading-tight ${cfg.mode === m ? "bg-[#C9A24A] text-[#0B0B0C]" : "text-foreground/70 hover:gold-text"} disabled:opacity-40`}>{l}</button>
            ))}
          </div>
          <p className="text-[13px] text-foreground/65 leading-relaxed" role="status">
            {cfg.mode === "memory"
              ? "Odpowiedzi są tylko w tej karcie przeglądarki. Zamknięcie lub odświeżenie strony może spowodować ich utratę."
              : <>Zapis automatyczny w pamięci tej przeglądarki{savedAt ? <> · <Check className="inline h-3.5 w-3.5 gold-text" aria-hidden="true" /> zapisano {savedAt.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}</> : null}.</>}
          </p>
          {!canStore && <p className="text-[12px] text-[#E8C547]">Ta przeglądarka nie pozwala zapisywać danych na urządzeniu (np. tryb prywatny).</p>}
          <button type="button" onClick={() => setInfo((v) => !v)} aria-expanded={info} className="text-[12px] gold-text underline underline-offset-4">Jak to działa?</button>
          {info && (
            <ul className="text-[12px] text-foreground/65 space-y-1.5 list-disc pl-4">
              <li>Odpowiedzi nie są wysyłane na serwer, do panelu, analityki ani żadnej usługi zewnętrznej.</li>
              <li>Zapis na urządzeniu trafia do pamięci tej przeglądarki i nie synchronizuje się z innymi urządzeniami.</li>
              <li>Każda osoba z dostępem do tego urządzenia i przeglądarki może go odczytać. Na wspólnym komputerze wybierz „Bez zapisywania” albo usuwanie przy wylogowaniu.</li>
              <li>Wyczyszczenie danych przeglądarki usuwa zapis.</li>
              <li>Nie zapisuj imion ani danych, po których można rozpoznać inne osoby.</li>
            </ul>
          )}
          {cfg.mode === "local" && (
            <label className="flex items-start gap-2 text-[12px] text-foreground/70"><input type="checkbox" checked={cfg.wipeOnLogout} onChange={(e) => setWipe(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#C9A24A]" />Usuwaj moje odpowiedzi z tego urządzenia przy wylogowaniu</label>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={() => setPrintOpen(true)} className="btn-ghost !px-3 !py-2 text-[12px]"><Printer className="h-4 w-4" /> Drukuj / PDF</button>
            {wipeAsk ? (
              <span className="flex flex-wrap gap-2">
                <button type="button" onClick={wipeAll} className="btn-ghost !px-3 !py-2 text-[12px] !border-[#E8C547] text-[#E8C547]">Usuń trwale</button>
                <button type="button" onClick={() => setWipeAsk(false)} className="btn-ghost !px-3 !py-2 text-[12px]">Anuluj</button>
              </span>
            ) : <button type="button" onClick={() => setWipeAsk(true)} className="btn-ghost !px-3 !py-2 text-[12px]"><Trash2 className="h-4 w-4" /> Usuń odpowiedzi</button>}
          </div>
          {wipeAsk && <p className="text-[12px] text-[#E8C547]">Usunie wszystkie odpowiedzi tego kursu z tego urządzenia (każdą wersję zeszytu). Nie da się tego cofnąć.</p>}
        </div>

        {older.length > 0 && !migrated && (
          <div className="border border-[#C9A24A]/50 p-3 text-[12px] text-foreground/75 space-y-2">
            <p>Na tym urządzeniu są odpowiedzi z wcześniejszej wersji zeszytu ({older.map((o) => o.version).join(", ")}). Przeniosę tylko odpowiedzi do pytań, które się nie zmieniły.</p>
            <button type="button" onClick={() => setMigrated(older.reduce((s, o) => s + migrate(o), 0))} className="btn-ghost !px-3 !py-1.5 text-[12px]">Przenieś pasujące odpowiedzi</button>
          </div>
        )}
        {migrated != null && <p className="text-[12px] gold-text" role="status">Przeniesiono odpowiedzi: {migrated}. Pozostałe zostają zapisane przy starej wersji.</p>}

        <nav aria-label="Karty zeszytu" className="border hairline">
          <label className="lg:hidden block p-3"><span className="sr-only">Wybierz kartę</span>
            <select value={current.key} onChange={(e) => onCardChange(e.target.value)} className="w-full bg-[#0A0A0B] border hairline px-3 py-3 text-[15px]">
              {cards.map((c) => <option key={c.key} value={c.key}>{c.label && c.kind === "card" ? `${c.label}. ` : ""}{c.title}</option>)}
            </select>
          </label>
          <ol className="hidden lg:block divide-y divide-[#3D3D3F]/60 max-h-[60vh] overflow-y-auto">
            {cards.map((c) => {
              const p = progress(c);
              return (
                <li key={c.key}>
                  <button type="button" onClick={() => onCardChange(c.key)} aria-current={c.key === current.key ? "true" : undefined}
                    className={`w-full text-left px-3 py-2.5 min-h-11 flex items-center gap-3 text-[13px] hover:bg-[#0F0F10] ${c.key === current.key ? "bg-[#0F0F10] gold-text" : "text-foreground/75"}`}>
                    <span className="w-6 shrink-0 shop-heading text-base text-center">{c.kind === "card" ? c.label : ""}</span>
                    <span className="flex-1">{c.title}</span>
                    {p != null && p > 0 && <span className="text-[11px] text-foreground/50" aria-label={`Uzupełniono ${Math.round(p * 100)}%`}>{p === 1 ? "✓" : "…"}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </aside>

      <WorkbookCard card={current} answers={state.answers} setAnswer={setAnswer} lessonsByKey={lessonsByKey} onOpenLesson={onOpenLesson}
        onPrev={idx > 0 ? () => onCardChange(cards[idx - 1].key) : null}
        onNext={idx < cards.length - 1 ? () => onCardChange(cards[idx + 1].key) : null} nextTitle={cards[idx + 1]?.title}
        onPrint={() => setPrintOpen(true)} onClear={clearCard} />

      {printOpen && <WorkbookPrint cards={cards} current={current.key} answers={state.answers}
        course={{ title: data.course.title, version: wb.version, wbTitle: "" }} onClose={closePrint} />}
    </div>
  );
}
