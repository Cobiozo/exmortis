import React, { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

// Wspólne elementy panelu Studia 2.0 (3.12.2026).
export const inp = "w-full bg-transparent border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
export const sel = `${inp} bg-[#0A0A0B]`;
export const lbl = "block text-[11px] text-foreground/55 space-y-1";
export const card = "border hairline p-4 space-y-3";
export const btn = "inline-flex items-center justify-center gap-2 min-h-10 px-3 text-xs border hairline hover:border-[#C9A24A]/70 transition-colors disabled:opacity-40 disabled:cursor-not-allowed";
export const btnOn = "!border-[#C9A24A] text-[#C9A24A] bg-[#C9A24A]/10";
export const chip = (on) => `px-3 py-1.5 text-xs border rounded-full ${on ? "border-[#C9A24A] text-[#C9A24A]" : "hairline text-foreground/60 hover:text-foreground"}`;

export const mmss = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, "0")}`;
export const httpsOk = (u) => /^https:\/\/[^\s]+\.[^\s]+/i.test(String(u || "").trim());

export function Field({ label, hint, children }) {
  return <label className={lbl}><span>{label}</span>{children}{hint && <span className="block text-[10px] text-foreground/40">{hint}</span>}</label>;
}

export function Toggle({ label, value, onChange, disabled }) {
  return (
    <label className={`flex items-center gap-2 text-xs text-foreground/75 ${disabled ? "opacity-40" : ""}`}>
      <input type="checkbox" disabled={disabled} checked={!!value} onChange={(e) => onChange(e.target.checked)} className="accent-[#C9A24A]" />{label}
    </label>
  );
}

// Karta ustawień z numerem kroku (kolejność pracy) i opcjonalnym podpisem.
export function Card({ n, title, note, right, children }) {
  return (
    <section className={card}>
      <div className="flex items-start gap-3">
        {n != null && <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-[#C9A24A]/60 text-[10px] text-[#C9A24A]">{n}</span>}
        <div className="min-w-0 flex-1">
          <p className="technical text-[10px] gold-text">{title}</p>
          {note && <p className="mt-0.5 text-[11px] text-foreground/45">{note}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

// Zwijana sekcja „Więcej ustawień”.
export function More({ label = "Więcej ustawień", children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border hairline">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-3 text-xs text-foreground/70 hover:text-foreground">
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}{label}
      </button>
      {open && <div className="space-y-3 border-t hairline p-4">{children}</div>}
    </div>
  );
}

// Lista pozycji (kody QR, ogłoszenia): edycja w miejscu, przesuwanie, usuwanie, limit.
export function ListEditor({ title, items, max, empty, onChange, render, addLabel }) {
  const set = (i, patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i, d) => { const l = [...items]; [l[i], l[i + d]] = [l[i + d], l[i]]; onChange(l); };
  return (
    <div className="space-y-2">
      {title && <p className="text-[11px] text-foreground/55">{title}</p>}
      {items.map((it, i) => (
        <div key={i} className="space-y-2 border hairline p-2">
          {render(it, (p) => set(i, p), i)}
          <div className="flex justify-end gap-3 text-[11px] text-foreground/50">
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="hover:text-[#C9A24A] disabled:opacity-30">Wyżej</button>
            <button type="button" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="hover:text-[#C9A24A] disabled:opacity-30">Niżej</button>
            <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="hover:text-red-400">Usuń</button>
          </div>
        </div>
      ))}
      {items.length < max && addLabel && <button type="button" onClick={() => onChange([...items, { ...empty }])} className={`${btn} w-full`}>+ {addLabel}</button>}
    </div>
  );
}
