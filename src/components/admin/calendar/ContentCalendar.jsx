import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, CalendarDays, Newspaper, Gem, Mic, CalendarClock } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { SkeletonList, Notice } from "@/components/admin/ui/kit";

// Kalendarz treści (28.11.2026): jeden widok miesiąca — spotkania, kampanie newslettera, premiery produktów,
// odcinki podcastu i rezerwacje pracy indywidualnej. Tylko podgląd; edycja w swoich modułach (link przy wpisie).
const KIND = {
  spotkanie: { label: "Spotkanie", icon: CalendarDays, to: "/admin/spotkania", cls: "text-[#C9A24A]" },
  kampania: { label: "Kampania", icon: Newspaper, to: "/admin/newsletter?widok=kampanie", cls: "text-sky-300" },
  premiera: { label: "Premiera", icon: Gem, to: "/admin/skarbiec", cls: "text-emerald-300" },
  podcast: { label: "Podcast", icon: Mic, to: "/admin/glos?widok=podcast", cls: "text-violet-300" },
  rezerwacja: { label: "Rezerwacja", icon: CalendarClock, to: "/admin/rezerwacje", cls: "text-foreground/70" },
};
const DOW = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"];
const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const warsawDay = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" }).format(new Date(iso));
const hour = (iso) => new Date(iso).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" });

export default function ContentCalendar() {
  const [month, setMonth] = useState(() => ym(new Date()));
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [hide, setHide] = useState({});
  useEffect(() => {
    setData(null); setErr("");
    base44.functions.invoke("adminDashboard", { action: "calendar", month }).then((r) => setData(r.data.items || [])).catch((e) => { setErr(e?.response?.data?.error || "Nie udało się wczytać kalendarza."); setData([]); });
  }, [month]);
  const shift = (n) => { const [y, m] = month.split("-").map(Number); setMonth(ym(new Date(y, m - 1 + n, 1))); };
  const byDay = useMemo(() => {
    const map = new Map();
    for (const it of data || []) { if (hide[it.kind]) continue; const k = warsawDay(it.at); if (!map.has(k)) map.set(k, []); map.get(k).push(it); }
    return map;
  }, [data, hide]);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" }).format(new Date());
  const title = first.toLocaleDateString("pl-PL", { month: "long", year: "numeric" });
  const counts = Object.fromEntries(Object.keys(KIND).map((k) => [k, (data || []).filter((x) => x.kind === k).length]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => shift(-1)} className="btn-ghost !px-2 !py-2" aria-label="Poprzedni miesiąc"><ChevronLeft className="h-4 w-4" /></button>
          <p className="relic-heading text-xl min-w-[200px] text-center capitalize">{title}</p>
          <button type="button" onClick={() => shift(1)} className="btn-ghost !px-2 !py-2" aria-label="Następny miesiąc"><ChevronRight className="h-4 w-4" /></button>
          <button type="button" onClick={() => setMonth(ym(new Date()))} className="btn-ghost !px-3 !py-2 text-[10px]">Dziś</button>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          {Object.entries(KIND).map(([k, v]) => (
            <label key={k} className="flex items-center gap-1.5 cursor-pointer text-foreground/70">
              <input type="checkbox" checked={!hide[k]} onChange={(e) => setHide((h) => ({ ...h, [k]: !e.target.checked }))} className="accent-[#C9A24A]" />
              <v.icon className={`h-3.5 w-3.5 ${v.cls}`} /> {v.label} ({counts[k] || 0})
            </label>
          ))}
        </div>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      {data === null ? <SkeletonList rows={4} /> : (
        <>
          <div className="hidden md:grid grid-cols-7 border-l border-t hairline">
            {DOW.map((d) => <div key={d} className="technical text-[10px] text-foreground/45 px-2 py-1.5 border-r border-b hairline">{d.toUpperCase()}</div>)}
            {cells.map((d, i) => {
              const key = d ? `${month}-${String(d).padStart(2, "0")}` : `x${i}`;
              const list = d ? byDay.get(key) || [] : [];
              return (
                <div key={key} className={`min-h-[96px] border-r border-b hairline p-1.5 ${d ? "" : "bg-white/[0.01]"} ${key === today ? "bg-[#C9A24A]/[0.06]" : ""}`}>
                  {d && <p className={`text-[11px] ${key === today ? "gold-text" : "text-foreground/45"}`}>{d}</p>}
                  {list.slice(0, 4).map((it, j) => { const K = KIND[it.kind]; return (
                    <Link key={j} to={K.to} title={`${K.label}: ${it.title} · ${hour(it.at)}`} className="flex items-center gap-1 text-[11px] leading-tight py-0.5 hover:underline">
                      <K.icon className={`h-3 w-3 shrink-0 ${K.cls}`} /><span className="truncate">{hour(it.at)} {it.title}</span>
                    </Link>
                  ); })}
                  {list.length > 4 && <p className="text-[10px] text-foreground/40">+{list.length - 4} więcej</p>}
                </div>
              );
            })}
          </div>
          {/* Telefon: lista dni z wpisami */}
          <div className="md:hidden space-y-3">
            {[...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, list]) => (
              <div key={k} className="border hairline p-3">
                <p className={`text-xs mb-1 ${k === today ? "gold-text" : "text-foreground/50"}`}>{new Date(k + "T12:00:00").toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" })}</p>
                {list.map((it, j) => { const K = KIND[it.kind]; return (
                  <Link key={j} to={K.to} className="flex items-center gap-2 text-sm py-1"><K.icon className={`h-3.5 w-3.5 ${K.cls}`} /><span className="text-foreground/50 text-xs">{hour(it.at)}</span> {it.title}</Link>
                ); })}
              </div>
            ))}
            {!byDay.size && <p className="text-sm text-foreground/50">W tym miesiącu nic nie jest zaplanowane.</p>}
          </div>
        </>
      )}
      <p className="text-xs text-foreground/45">Kalendarz tylko pokazuje — zmiany robisz w module (kliknij wpis). Rezerwacje bez danych klientów.</p>
    </div>
  );
}
