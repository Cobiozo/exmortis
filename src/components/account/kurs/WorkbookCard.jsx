import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, AlertTriangle, LifeBuoy, ArrowLeft, ArrowRight, Printer, Eraser } from "lucide-react";
import { meaningHash } from "./workbookStore";

// Jedna karta zeszytu. Treść szablonu renderowana jako tekst (nigdy jako HTML).
// Odpowiedzi trafiają wyłącznie do stanu rodzica (pamięć / zapis lokalny) — żadnych wywołań sieciowych.

export function AutoText({ id, value, onChange, rows = 3, label, describedBy, single = false }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || single) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, rows * 28)}px`;
  }, [value, rows, single]);
  const cls = "w-full bg-[#0A0A0B] border hairline px-3 py-2.5 text-[16px] leading-relaxed text-[#F5EFE1] focus:border-[#C9A24A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24A]/60";
  return single
    ? <input id={id} ref={ref} value={value || ""} onChange={(e) => onChange(e.target.value)} aria-label={label} aria-describedby={describedBy} className={cls} autoComplete="off" />
    : <textarea id={id} ref={ref} value={value || ""} onChange={(e) => onChange(e.target.value)} rows={rows} aria-label={label} aria-describedby={describedBy} className={`${cls} resize-none overflow-hidden`} autoComplete="off" spellCheck />;
}

const Text = ({ children, className = "" }) => <p className={`whitespace-pre-line leading-relaxed ${className}`}>{children}</p>;

function Disclosure({ title, children, open: openInit = false }) {
  const [open, setOpen] = useState(openInit);
  const id = useId();
  return (
    <div className="border hairline">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
        className="w-full min-h-11 px-4 py-3 flex items-center justify-between gap-3 text-left text-[14px] text-foreground/85 hover:gold-text">
        {title}<ChevronDown className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <div id={id} className="px-4 pb-4 space-y-3">{children}</div>}
    </div>
  );
}

function Choice({ item, value, onChange }) {
  const v = value || {};
  const name = useId();
  const multi = item.type !== "singleChoice";
  const sel = multi ? (Array.isArray(value) ? value : []) : null;
  return (
    <fieldset className="space-y-2">
      <legend className="text-[16px] text-[#F5EFE1] font-medium mb-2">{item.prompt}</legend>
      {item.hint && <p className="text-[14px] text-foreground/60 -mt-1 mb-2">{item.hint}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {item.options.map((o) => {
          const checked = multi ? sel.includes(o.key) : v.choice === o.key;
          return (
            <label key={o.key} className={`flex items-start gap-3 border px-3 py-3 min-h-11 cursor-pointer ${checked ? "border-[#C9A24A] bg-[#C9A24A]/5" : "hairline"}`}>
              <input type={multi ? "checkbox" : "radio"} name={name} checked={checked} className="mt-1 h-4 w-4 accent-[#C9A24A]"
                onChange={() => multi ? onChange(checked ? sel.filter((k) => k !== o.key) : [...sel, o.key]) : onChange({ ...v, choice: o.key })} />
              <span className="text-[15px] text-foreground/85">{o.label ? <b className="mr-1 gold-text">{o.label}:</b> : null}{o.text}</span>
            </label>
          );
        })}
        {!multi && item.allowOwn && (
          <label className={`flex items-start gap-3 border px-3 py-3 min-h-11 cursor-pointer sm:col-span-2 ${v.choice === "own" ? "border-[#C9A24A] bg-[#C9A24A]/5" : "hairline"}`}>
            <input type="radio" name={name} checked={v.choice === "own"} onChange={() => onChange({ ...v, choice: "own" })} className="mt-1 h-4 w-4 accent-[#C9A24A]" />
            <span className="text-[15px] text-foreground/85">Moja własna odpowiedź</span>
          </label>
        )}
      </div>
      {!multi && v.choice === "own" && <AutoText value={v.own} onChange={(t) => onChange({ ...v, own: t })} rows={2} label={`Własna odpowiedź: ${item.prompt}`} />}
      {!multi && item.askWhy && (
        <div className="pt-1">
          <p className="text-[13px] text-foreground/60 mb-1">Dlaczego?</p>
          <AutoText value={v.why} onChange={(t) => onChange({ ...v, why: t })} rows={2} label={`Uzasadnienie: ${item.prompt}`} />
        </div>
      )}
      {item.discussion?.text && (
        <Disclosure title="Zobacz omówienie">
          <Text className="text-[15px] text-foreground/75">{item.discussion.answer ? `Odpowiedź źródłowa: ${item.discussion.answer}. ` : ""}{item.discussion.text}</Text>
        </Disclosure>
      )}
    </fieldset>
  );
}

export function ItemView({ item, card, answers, setAnswer, lessonTitle, onOpenLesson, index }) {
  const val = answers[item.key]?.v;
  const set = (v) => setAnswer(item.key, { v, h: meaningHash(card, item) });
  const hintId = useId();
  const inputId = useId();
  switch (item.type) {
    case "heading": return <h3 className="shop-heading text-xl text-[#F5EFE1] pt-2">{item.text || item.title}</h3>;
    case "info": return <div>{item.title && <p className="text-[15px] font-medium text-foreground/90 mb-1">{item.title}</p>}<Text className="text-[16px] text-foreground/75">{item.text}</Text></div>;
    case "goal": return <Text className="text-[16px] text-foreground/75"><b className="gold-text font-normal">Cel: </b>{item.text}</Text>;
    case "scene": return <div className="bg-[#C9A24A]/[0.07] border-l-2 border-[#C9A24A] px-4 py-3"><p className="technical text-[10px] gold-text mb-1">{(item.label || "Scena fikcyjna").toUpperCase()}</p><Text className="text-[16px] text-[#F5EFE1]">{item.text}</Text></div>;
    case "warning": return <div className="border border-[#5C1A1B] bg-[#5C1A1B]/30 px-4 py-3 flex gap-3"><AlertTriangle className="h-5 w-5 text-[#E8C547] shrink-0 mt-0.5" aria-hidden="true" /><div>{item.title && <p className="font-medium text-[#F5EFE1] mb-1">{item.title}</p>}<Text className="text-[15px] text-foreground/85">{item.text}</Text></div></div>;
    case "helpBox": return <div className="bg-[#5C1A1B] px-4 py-4 flex gap-3" role="note"><LifeBuoy className="h-5 w-5 text-[#E8C547] shrink-0 mt-0.5" aria-hidden="true" /><div><p className="technical text-[10px] text-[#E8C547] mb-1">{(item.title || "Gdzie szukać pomocy").toUpperCase()}</p><Text className="text-[15px] text-[#F5EFE1]">{item.text}</Text></div></div>;
    case "summary": return <div className="bg-black border hairline px-4 py-4">{item.title && <p className="technical text-[10px] gold-text mb-1">{item.title.toUpperCase()}</p>}<Text className="text-[17px] text-[#F5EFE1]">{item.text}</Text></div>;
    case "sources": return (
      <div className="bg-[#C9A24A]/[0.05] border hairline px-4 py-4">
        <p className="shop-heading text-lg text-[#F5EFE1] mb-2">{item.title || "Źródła"}</p>
        <Text className="text-[14px] text-foreground/70">{item.text}</Text>
        {item.links?.length > 0 && <ul className="mt-2 space-y-1">{item.links.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer" className="text-[14px] gold-text underline underline-offset-4 break-words">{l.label || l.url}</a></li>)}</ul>}
      </div>
    );
    case "lessonLink": return lessonTitle ? <button type="button" onClick={() => onOpenLesson(item.lesson)} className="text-[14px] gold-text underline underline-offset-4">{item.text || `Lekcja: ${lessonTitle}`}</button> : null;
    case "singleChoice": case "multiChoice": case "checklist":
      return <div className="flex gap-3"><span className="shop-heading text-2xl text-[#C9A24A]/80 w-8 shrink-0" aria-hidden="true">{String(index).padStart(2, "0")}</span><div className="flex-1 min-w-0"><Choice item={item} value={val} onChange={set} /></div></div>;
    default: return (
      <div className="flex gap-3">
        <span className="shop-heading text-2xl text-[#C9A24A]/80 w-8 shrink-0" aria-hidden="true">{index}.</span>
        <div className="flex-1 min-w-0">
          <label htmlFor={inputId} className="block text-[16px] text-[#F5EFE1] font-medium">{item.prompt}</label>
          {item.hint && <p id={hintId} className="text-[14px] text-foreground/60 mt-1 mb-2">{item.hint}</p>}
          <AutoText id={inputId} value={val} onChange={set} rows={item.rows || 4} single={item.type === "shortText"} describedBy={item.hint ? hintId : undefined} />
        </div>
      </div>
    );
  }
}

export default function WorkbookCard({ card, answers, setAnswer, lessonsByKey, onOpenLesson, onPrev, onNext, nextTitle, onPrint, onClear, autoFocus = true }) {
  const top = useRef(null);
  const headingId = useId();
  useEffect(() => { if (autoFocus) top.current?.focus({ preventScroll: true }); }, [autoFocus, card.key]);
  const [confirmClear, setConfirmClear] = useState(false);
  let n = 0;
  const inputs = card.items.filter((i) => i.key);
  const linked = (card.lessons || []).map((k) => lessonsByKey.get(k)).filter(Boolean);
  return (
    <article aria-labelledby={headingId} className="min-w-0">
      <div ref={top} tabIndex={-1} className="outline-none">
        {card.eyebrow && <p className="technical text-[10px] text-[#C9A24A]">{card.eyebrow.toUpperCase()}</p>}
        <div className="flex items-start justify-between gap-4 mt-2">
          <h2 id={headingId} className="shop-heading text-3xl md:text-4xl text-[#F5EFE1] leading-tight">{card.title}</h2>
          {card.label && card.kind === "card" && <span className="shrink-0 h-14 w-14 rounded-full border border-[#C9A24A] flex items-center justify-center shop-heading text-2xl text-[#C9A24A]" aria-hidden="true">{card.label}</span>}
        </div>
      </div>
      {card.goal && <Text className="mt-3 text-[16px] text-foreground/70">{card.kind === "card" && !/^Cel/i.test(card.goal) ? <><b className="gold-text font-normal">Cel: </b>{card.goal}</> : card.goal}</Text>}
      {card.lead && <Text className="mt-3 text-[16px] text-foreground/70">{card.lead}</Text>}
      {linked.length > 0 && (
        <p className="mt-3 text-[13px] text-foreground/55">Do lekcji: {linked.map((l, i) => <React.Fragment key={l.key}>{i ? ", " : ""}<button type="button" onClick={() => onOpenLesson(l.key)} className="gold-text underline underline-offset-4">{l.title}</button></React.Fragment>)}</p>
      )}
      {card.scene && <div className="mt-6"><ItemView item={{ type: "scene", ...card.scene }} answers={answers} setAnswer={setAnswer} /></div>}
      <div className="mt-6 space-y-6">
        {card.items.map((it, i) => {
          if (it.key) n++;
          return <ItemView key={it.key || `${card.key}-${i}`} item={it} card={card} index={n} answers={answers} setAnswer={setAnswer}
            lessonTitle={it.lesson ? lessonsByKey.get(it.lesson)?.title : ""} onOpenLesson={onOpenLesson} />;
        })}
      </div>
      {card.note && <p className="mt-6 pt-4 border-t hairline text-[14px] italic text-foreground/60 whitespace-pre-line">{card.note}</p>}
      {card.discussion?.length > 0 && (
        <div className="mt-6">
          <Disclosure title="Zobacz przykładowe omówienie">
            <p className="text-[13px] text-foreground/55">Nie jest wzorem jedynego właściwego zdania. Sprawdź, czy Twoja odpowiedź spełnia podobną funkcję.</p>
            {card.discussion.map((d, i) => (
              <div key={i}>{d.label && <p className="technical text-[10px] gold-text mb-1">{d.label.toUpperCase()}</p>}<Text className="text-[15px] text-foreground/80">{d.text}</Text></div>
            ))}
          </Disclosure>
        </div>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-2 border-t hairline pt-5">
        {linked[0] && <button type="button" onClick={() => onOpenLesson(linked[0].key)} className="btn-ghost !px-4 !py-2.5"><ArrowLeft className="h-4 w-4" /> Wróć do lekcji</button>}
        <button type="button" onClick={onPrint} className="btn-ghost !px-4 !py-2.5"><Printer className="h-4 w-4" /> Wydrukuj kartę</button>
        {inputs.length > 0 && (confirmClear ? (
          <span className="inline-flex items-center gap-2">
            <button type="button" onClick={() => { onClear(card); setConfirmClear(false); }} className="btn-ghost !px-4 !py-2.5 !border-[#E8C547] text-[#E8C547]">Tak, wyczyść tę kartę</button>
            <button type="button" onClick={() => setConfirmClear(false)} className="btn-ghost !px-4 !py-2.5">Anuluj</button>
          </span>
        ) : <button type="button" onClick={() => setConfirmClear(true)} className="btn-ghost !px-4 !py-2.5"><Eraser className="h-4 w-4" /> Wyczyść odpowiedzi</button>)}
        <span className="flex-1" />
        {onPrev && <button type="button" onClick={onPrev} className="btn-ghost !px-4 !py-2.5" aria-label="Poprzednia karta"><ArrowLeft className="h-4 w-4" /></button>}
        {onNext && <button type="button" onClick={onNext} className="btn-relic !px-4 !py-2.5 max-w-full"><span className="truncate">Następna karta{nextTitle ? `: ${nextTitle}` : ""}</span> <ArrowRight className="h-4 w-4 shrink-0" /></button>}
      </div>
    </article>
  );
}
