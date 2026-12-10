import { track } from "@/lib/track";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";

// Strona z linku „Potwierdź zapis na Listy powrotu”.
export default function ListyPotwierdz() {
  const [state, setState] = useState("ask");
  const [kod, setKod] = useState(false);

  // 10.12.2026: potwierdzenie dopiero po kliknięciu przycisku na stronie. Automatyczne skanery linków w poczcie
  // otwierają adres (czasem z JavaScriptem), ale nie klikają — samo otwarcie linku niczego już nie potwierdza.
  const confirm = () => {
    const token = new URLSearchParams(window.location.search).get("t") || "";
    setState("loading");
    base44.functions.invoke("subscribeNewsletter", { action: "confirm", token })
      .then((r) => {
        setKod(!!r.data.kod); setState(r.data.ok ? (r.data.already ? "already" : "ok") : "bad");
        // Potwierdzony zapis na Listy (10.12.2026) — jedyne miejsce zdarzenia „Lead” dla newslettera.
        if (r.data.ok && !r.data.already) track("Lead", { content_name: "newsletter" });
      })
      .catch(() => setState("bad"));
  };
  useEffect(() => { if (!/^[a-f0-9]{64}$/.test(new URLSearchParams(window.location.search).get("t") || "")) setState("bad"); }, []);

  return (
    <section className="min-h-[70svh] flex items-center justify-center px-5 py-24 text-center">
      <div className="max-w-lg space-y-6">
        <p className="technical text-[10px] gold-text">LISTY POWROTU</p>
        {state === "ask" && <>
          <h1 className="relic-heading text-3xl md:text-4xl">Potwierdź zapis na Listy powrotu</h1>
          <p className="text-foreground/70">Jedno kliknięcie i zaczniesz dostawać Listy. Wypisać się możesz w każdej chwili linkiem w każdym liście.</p>
          <button type="button" onClick={confirm} className="btn-relic !min-h-12 !px-6">Potwierdzam zapis</button>
        </>}
        {state === "loading" && <div className="mx-auto w-8 h-8 border-4 border-[#3D3D3F] border-t-[#C9A24A] rounded-full animate-spin" />}
        {state === "ok" && <>
          <h1 className="relic-heading text-3xl md:text-4xl">Zapis potwierdzony</h1>
          <p className="text-foreground/70">Dziękuję. Wypisać się możesz jednym kliknięciem w każdym liście.</p>
          {kod && <p className="text-foreground/70">Na Twój adres e-mail wysłałem też jednorazowy kod <span className="gold-text">−10 zł</span> na materiał ze Skarbca.</p>}
        </>}
        {state === "already" && <>
          <h1 className="relic-heading text-3xl md:text-4xl">Już potwierdzone</h1>
          <p className="text-foreground/70">Ten adres jest zapisany na Listy powrotu. Nic więcej nie trzeba robić.</p>
        </>}
        {state === "bad" && <>
          <h1 className="relic-heading text-3xl md:text-4xl">Link nieaktywny</h1>
          <p className="text-foreground/70">Ten link wygasł (ważny 7 dni) albo adres został wcześniej wypisany. Możesz zapisać się ponownie — otrzymasz nowy link potwierdzający.</p>
        </>}
        {state !== "loading" && state !== "ask" && (
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            {state === "ok" && kod && <Link to="/skarbiec?src=listy-kod" className="btn-relic">Zobacz Skarbiec</Link>}
            <Link to="/" className="btn-ghost">Strona główna</Link>
          </div>
        )}
      </div>
    </section>
  );
}