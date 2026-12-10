import React, { useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";

// Strona z linku „Wypisz się” w liście newslettera — działa bez logowania.
// 10.12.2026: wypis dopiero po kliknięciu przycisku. Samo otwarcie linku (np. przez skaner poczty
// sprawdzający linki w wiadomości) niczego nie zmienia.
export default function ListyWypis() {
  const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  // ?d=… — wyłączenie listów prowadzących po zakupie; ?t=… — wypis z Listów powrotu.
  const drip = q.has("d");
  const token = String((drip ? q.get("d") : q.get("t")) || "").trim();
  const [state, setState] = useState(token ? "ask" : "bad");

  const run = () => {
    setState("loading");
    base44.functions.invoke("subscribeNewsletter", drip ? { action: "drip_stop", token } : { action: "unsub", token })
      .then((r) => setState(r.data.ok ? "ok" : "bad"))
      .catch(() => setState("error"));
  };

  return (
    <section className="min-h-[70svh] flex items-center justify-center px-5 py-24 text-center">
      <div className="max-w-lg space-y-6" aria-live="polite">
        <p className="technical text-[10px] gold-text">{drip ? "LISTY PO ZAKUPIE" : "LISTY POWROTU"}</p>
        {state === "ask" && <>
          <h1 className="relic-heading text-3xl md:text-4xl">{drip ? "Wyłączyć listy po zakupie?" : "Wypisać się z Listów powrotu?"}</h1>
          <p className="text-foreground/70">{drip
            ? "Przestanę wysyłać listy prowadzące po zakupie. Materiały, zamówienia i powiadomienia o nich działają bez zmian."
            : "Przestanę wysyłać Listy powrotu na ten adres. Zapisać się możesz ponownie w dowolnym momencie."}</p>
          <button type="button" onClick={run} className="btn-relic !min-h-12 !px-6">
            {drip ? "Wyłączam listy po zakupie" : "Wypisuję się"}
          </button>
          <div><Link to="/" className="btn-ghost">Zostaję — strona główna</Link></div>
        </>}
        {state === "loading" && <div className="mx-auto w-8 h-8 border-4 border-[#3D3D3F] border-t-[#C9A24A] rounded-full animate-spin" role="status" aria-label="Trwa zapisywanie" />}
        {state === "ok" && <>
          <h1 className="relic-heading text-3xl md:text-4xl">{drip ? "Wyłączone" : "Wypisane"}</h1>
          <p className="text-foreground/70">{drip
            ? "Nie wyślę już listów prowadzących po zakupie. Twoje materiały, zamówienia i powiadomienia o nich działają bez zmian."
            : "Nie będziesz już otrzymywać listów. Jeśli zmienisz zdanie, możesz zapisać się ponownie — wystarczy podać adres."}</p>
        </>}
        {state === "bad" && <>
          <h1 className="relic-heading text-3xl md:text-4xl">Link nieaktywny</h1>
          <p className="text-foreground/70">Ten link jest niepełny albo pochodzi ze starej wiadomości. Wypisać się możesz odpowiadając na dowolny list jednym słowem: STOP.</p>
        </>}
        {state === "error" && <>
          <h1 className="relic-heading text-3xl md:text-4xl">Nie udało się</h1>
          <p className="text-foreground/70">Połączenie zostało przerwane. Spróbuj ponownie za chwilę albo odpowiedz na dowolny list jednym słowem: STOP.</p>
          <button type="button" onClick={run} className="btn-relic !min-h-12 !px-6">Spróbuj ponownie</button>
        </>}
        {(state === "ok" || state === "bad") && <Link to="/" className="btn-ghost">Strona główna</Link>}
      </div>
    </section>
  );
}
