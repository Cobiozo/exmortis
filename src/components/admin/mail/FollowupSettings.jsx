import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Switch } from "@/components/ui/switch";
import { X, Smartphone, Monitor } from "lucide-react";

// Ustawienia → Mail po spotkaniu: przełącznik i podgląd obu wersji (obecni / nieobecni).
export default function FollowupSettings() {
  const [on, setOn] = useState(null);
  const [more, setMore] = useState(false);
  const [pv, setPv] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    base44.functions.invoke("mailAdmin", { action: "followup" }).then((r) => { setOn(!!r.data.wlaczone); setMore(!!r.data.dalsze); }).catch(() => setOn(true));
  }, []);
  const toggle = (v) => { setOn(v); base44.functions.invoke("mailAdmin", { action: "followup", wlaczone: v }).catch(() => setOn(!v)); };
  const toggleMore = (v) => { setMore(v); base44.functions.invoke("mailAdmin", { action: "followup", dalsze: v }).catch(() => setMore(!v)); };
  const show = async (variant) => {
    setBusy(true);
    try {
      const r = await base44.functions.invoke("mailAdmin", { action: "followup_preview", variant });
      setPv({ ...r.data, w: 390 });
    } finally { setBusy(false); }
  };
  if (on === null) return null;
  return (
    <section className="border hairline p-6 md:p-8 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="relic-heading text-xl">Mail po spotkaniu</h2>
          <p className="text-sm text-foreground/60 mt-2 max-w-3xl leading-relaxed">
            Dzień po spotkaniu online, od 9:00, każdy zapisany dostaje jeden list. Po Wieczorach powrotu oba listy mówią, że nagranie pojawi się w zakładce Głos po zalogowaniu. Osoby, które weszły do pokoju przez swój link:
            podziękowanie i pierwszy krok (test, najbliższe spotkanie). Osoby, które nie dołączyły: „Wczoraj Cię zabrakło — i to w porządku”
            i zaproszenie na najbliższe spotkanie. Obecność zapisuje się sama przy wejściu przez stronę dołączenia.
          </p>
        </div>
        <Switch checked={on} onCheckedChange={toggle} aria-label="Mail po spotkaniu" />
      </div>
      <div className="flex flex-wrap gap-3">
        <button onClick={() => show("obecny")} disabled={busy} className="btn-ghost !px-4 !py-2 disabled:opacity-60">Podgląd — byli</button>
        <button onClick={() => show("nieobecny")} disabled={busy} className="btn-ghost !px-4 !py-2 disabled:opacity-60">Podgląd — nie dołączyli</button>
      </div>
      {/* Dalsze listy (28.11.2026): dzień 3 i 7, tylko obecni z aktywną zgodą na Listy powrotu. Domyślnie wyłączone. */}
      <div className="border-t hairline pt-5 flex items-start justify-between gap-4">
        <div>
          <h3 className="relic-heading text-lg">Dalsze listy: dzień 3 i dzień 7</h3>
          <p className="text-sm text-foreground/60 mt-2 max-w-3xl leading-relaxed">
            Tylko dla osób obecnych na spotkaniu, które mają włączone Listy powrotu (zgoda na newsletter). Dzień 3: bezpłatny materiał
            „3 pierwsze ruchy powrotu”. Dzień 7: spokojna propozycja dwóch dróg — „Wracam inny” albo „Rozmowa na progu” — osobisty kod 15 zł na 7 dni (tylko osoby, które jeszcze nic nie kupiły) i najbliższe spotkanie.
            Każdy list ma link do wypisania. Treść zmienisz w Maile do klientów. Wyłączone, dopóki ich nie włączysz.
          </p>
          <div className="flex flex-wrap gap-3 mt-3">
            <button onClick={() => show("dzien3")} disabled={busy} className="btn-ghost !px-4 !py-2 disabled:opacity-60">Podgląd — dzień 3</button>
            <button onClick={() => show("dzien7")} disabled={busy} className="btn-ghost !px-4 !py-2 disabled:opacity-60">Podgląd — dzień 7</button>
          </div>
        </div>
        <Switch checked={more} onCheckedChange={toggleMore} aria-label="Dalsze listy po spotkaniu" />
      </div>
      {pv && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex flex-col items-center p-4 overflow-auto" role="dialog" aria-modal="true" aria-label="Podgląd listu">
          <div className="flex items-center gap-2 mb-3">
            <button onClick={() => setPv({ ...pv, w: 390 })} className={`btn-ghost !px-4 !py-2 ${pv.w === 390 ? "!border-[#C9A24A]" : ""}`}><Smartphone className="h-4 w-4" /> Telefon</button>
            <button onClick={() => setPv({ ...pv, w: 720 })} className={`btn-ghost !px-4 !py-2 ${pv.w === 720 ? "!border-[#C9A24A]" : ""}`}><Monitor className="h-4 w-4" /> Komputer</button>
            <button onClick={() => setPv(null)} className="btn-ghost !px-4 !py-2" aria-label="Zamknij podgląd"><X className="h-4 w-4" /></button>
          </div>
          <p className="text-xs text-foreground/60 mb-2 text-center max-w-md">Temat: <span className="text-foreground">{pv.subject}</span></p>
          <iframe title="Podgląd listu" srcDoc={pv.html} sandbox="" className="bg-[#0A0A0B] border hairline"
            style={{ width: Math.min(pv.w, typeof window !== "undefined" ? window.innerWidth - 32 : pv.w), height: "80vh" }} />
        </div>
      )}
    </section>
  );
}
