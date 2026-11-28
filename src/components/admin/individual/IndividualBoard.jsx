import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CalendarClock } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { STATUS_LABEL as POWROT_LABEL } from "@/components/admin/powrot/powrotTemplates";
import { SkeletonList, Notice } from "@/components/admin/ui/kit";

// Tablica „Klienci indywidualni” (28.11.2026): jeden lejek nad POWRÓT i Rozmową na progu.
// Karty prowadzą do modułów, w których robisz kolejny krok — tablica niczego nie zmienia sama.
const PROG_LABEL = { do_platnosci: "Czeka na płatność", oplacone: "Opłacona — bez terminu", termin_wybrany: "Termin wybrany", odbyta: "Rozmowa odbyta", nieobecnosc: "Nieobecność", anulowana: "Anulowana", zamkniete: "Zamknięte" };
const COLS = [
  ["nowe", "Nowe i do decyzji", { powrot: ["nowe", "ankieta_wypelniona", "rozmowa_odbyta"], prog: [] }],
  ["kontakt", "Ankieta i rozmowa", { powrot: ["ankieta_wyslana", "zaproszony", "rozmowa_zaplanowana"], prog: ["oplacone", "termin_wybrany"] }],
  ["oferta", "Oferta i płatność", { powrot: ["oferta", "lista_oczekujacych"], prog: ["do_platnosci"] }],
  ["program", "W programie", { powrot: ["w_programie", "wstrzymany"], prog: [] }],
  ["po", "Po rozmowie / zakończone", { powrot: ["zakonczony"], prog: ["odbyta", "nieobecnosc"] }],
];
const ARCHIVE = { powrot: ["odroczone", "inna_forma", "zamkniete"], prog: ["anulowana", "zamkniete"] };
const days = (d) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86400000));
const when = (d) => new Date(d).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Card({ c }) {
  const stale = days(c.since) >= 7 && c.col !== "program" && c.col !== "po";
  return (
    <Link to={c.kind === "powrot" ? `/admin/powrot?email=${encodeURIComponent(c.email || "")}` : "/admin/rozmowa"}
      className="block border hairline bg-[#0D0D0E] p-3 hover:border-[#C9A24A]/40 transition-colors">
      <span className="flex items-center gap-2">
        <span className="text-sm text-[#F5EFE1] truncate flex-1">{c.name || c.email}</span>
        {c.pilne && <AlertTriangle className="h-3.5 w-3.5 text-[#E8C547] shrink-0" aria-label="Pilne" />}
      </span>
      <span className="block technical text-[8px] text-foreground/45 mt-1">{c.kind === "powrot" ? "POWRÓT" : "ROZMOWA NA PROGU"}</span>
      <span className="block text-xs text-foreground/60 mt-1">{c.label}</span>
      <span className={`block text-[11px] mt-1 ${stale ? "text-[#E8C547]" : "text-foreground/40"}`}>{days(c.since) === 0 ? "dziś" : `${days(c.since)} dni w tym kroku`}</span>
    </Link>
  );
}

export default function IndividualBoard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { base44.functions.invoke("adminDashboard", { action: "individual" }).then((r) => setD(r.data)).catch((e) => setErr(e?.response?.data?.error || "Nie udało się wczytać tablicy.")); }, []);
  if (err) return <Notice tone="error">{err}</Notice>;
  if (!d) return <SkeletonList rows={4} />;
  const cards = [
    ...(d.powrot || []).map((r) => ({ ...r, kind: "powrot", label: POWROT_LABEL[r.status] || r.status })),
    ...(d.prog || []).map((r) => ({ ...r, kind: "prog", label: PROG_LABEL[r.status] || r.status })),
  ];
  const colOf = (c) => (COLS.find(([, , m]) => m[c.kind].includes(c.status)) || [null])[0];
  const placed = cards.map((c) => ({ ...c, col: colOf(c) }));
  const archived = placed.filter((c) => ARCHIVE[c.kind].includes(c.status)).length;
  return (
    <div className="space-y-6">
      <p className="text-sm text-foreground/60 max-w-3xl">
        Wszyscy w drodze do pracy indywidualnej — zgłoszenia POWRÓT i Rozmowy na progu w jednym widoku. Kliknij kartę, żeby zrobić kolejny krok w module.
        Na żółto: ponad 7 dni w tym samym kroku. Archiwum (odroczone, zamknięte, anulowane): {archived}.
      </p>
      {(d.sessions || []).length > 0 && (
        <div className="border hairline p-4">
          <p className="flex items-center gap-2 technical text-[10px] gold-text mb-2"><CalendarClock className="h-3.5 w-3.5" /> NAJBLIŻSZE SESJE</p>
          <ul className="text-sm space-y-1">{d.sessions.map((s, i) => <li key={i} className="text-foreground/75">{when(s.starts_at)} · {s.type || "sesja"}</li>)}</ul>
          <Link to="/admin/rezerwacje" className="inline-block mt-2 text-xs gold-text hover:underline">Rezerwacje →</Link>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {COLS.map(([k, title]) => {
          const list = placed.filter((c) => c.col === k).sort((a, b) => new Date(a.since) - new Date(b.since));
          return (
            <section key={k} className="border hairline bg-[#0A0A0B] min-h-[160px]">
              <p className="flex items-center justify-between px-3 py-2.5 border-b hairline technical text-[10px] text-foreground/70">{title.toUpperCase()} <span className="gold-text">{list.length}</span></p>
              <div className="p-2 space-y-2">
                {list.length ? list.map((c) => <Card key={`${c.kind}-${c.id}`} c={c} />) : <p className="text-xs text-foreground/35 p-2">Pusto.</p>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
