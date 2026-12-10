import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

// Listy powrotu — potwierdzenia (10.12.2026). Wyłącznie zagregowane liczby z funkcji eventsAdmin („listyMetryki”):
// nic tu nie zapisuje danych osobowych, a usunięte (wygasłe) zapisy są liczone bez przechowywania adresów.
const fmtPct = (v) => (v == null ? "—" : `${String(v).replace(".", ",")}%`);

function Kafel({ label, value, note }) {
  return (
    <div className="border hairline bg-[#0F0F10] p-4">
      <p className="technical text-[10px] text-foreground/55">{label}</p>
      <p className="mt-2 font-mono text-2xl text-[#F5EFE1]">{value}</p>
      {note && <p className="mt-1 text-[11px] text-foreground/45">{note}</p>}
    </div>
  );
}

export default function ListyPanel({ range }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    setErr(false);
    base44.functions.invoke("eventsAdmin", { action: "listyMetryki", dni: range })
      .then((r) => setD(r.data)).catch(() => setErr(true));
  }, [range]);

  return (
    <section className="mb-10">
      <p className="technical text-[11px] gold-text mb-2">LISTY POWROTU · POTWIERDZENIA</p>
      {err && <p className="text-sm text-foreground/60">Nie udało się wczytać wskaźników Listów.</p>}
      {!err && !d && <div className="h-28 border hairline bg-[#0F0F10] animate-pulse" />}
      {d?.spotkania && (
        <>
          <p className="text-sm text-foreground/70 mb-3">Zgody zaznaczone przy zapisie na spotkania (ostatnie {range} dni).</p>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Kafel label="ZGODY" value={d.spotkania.zgody} />
            <Kafel label="POTWIERDZONE" value={d.spotkania.potwierdzone} />
            <Kafel label="OCZEKUJĄCE" value={d.spotkania.oczekujace} note="do 7 dni na kliknięcie" />
            <Kafel label="WYGASŁE" value={d.spotkania.wygasle} note="niepotwierdzone, usunięte po 7 dniach" />
            <Kafel label="WSPÓŁCZYNNIK POTWIERDZENIA" value={fmtPct(d.spotkania.wspolczynnik)} />
          </div>
          <p className="text-sm text-foreground/70 mt-6 mb-3">Wszystkie zapisy na Listy — formularze i spotkania (liczniki od {d.wszystkie.liczniki_od}).</p>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Kafel label="ZGODY (NOWE ZAPISY)" value={d.wszystkie.zgody} />
            <Kafel label="POTWIERDZONE" value={d.wszystkie.potwierdzone} note={`aktywnych łącznie: ${d.wszystkie.aktywni}`} />
            <Kafel label="OCZEKUJĄCE TERAZ" value={d.wszystkie.oczekujace} />
            <Kafel label="WYGASŁE" value={d.wszystkie.wygasle} />
            <Kafel label="WSPÓŁCZYNNIK POTWIERDZENIA" value={fmtPct(d.wszystkie.wspolczynnik)} note="potwierdzone ÷ nowe zapisy w okresie" />
          </div>
          <p className="text-xs text-foreground/50 mt-3">Tylko liczby — bez adresów e-mail. Wygasłe zapisy nie są przechowywane; liczy je dzienny licznik usunięć albo brak rekordu przy zachowanym zapisie na spotkanie.</p>
        </>
      )}
    </section>
  );
}
