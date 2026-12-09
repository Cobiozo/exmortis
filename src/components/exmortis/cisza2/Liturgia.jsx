import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import useMarketingConsent from "@/lib/useMarketingConsent";
import { openCookieSettings } from "@/components/legal/cookieStore";
import { todayLabel } from "./ciszaData";

// Liturgia dnia (9.12.2026) — oficjalny widget Niedziela.pl, gdy włączony w panelu (po zgodzie Redakcji).
// Ładuje się dopiero po zgodzie na treści zewnętrzne (albo po kliknięciu), w izolowanej ramce
// /liturgia-widget.html (sandbox bez allow-same-origin: brak dostępu do sesji, ciasteczek i strony).
// Gdy widget wyłączony, brak zgody albo dostawca nie odpowiada: data i odnośnik do źródła — bez żadnych czytań z domysłu.
export const sourceUrl = (day) => `https://niezbednik.niedziela.pl/dzien/${day}`;
// Bez allow-top-navigation: skrypt dostawcy nie może przekierować całej strony. Przejście do pełnej liturgii zgłasza ramka
// wiadomością „nd-liturgia-open”, a aplikacja sama otwiera stały, własny adres.
const SANDBOX = "allow-scripts allow-popups allow-popups-to-escape-sandbox";

function Fallback({ day, reason }) {
  return (
    <div className="space-y-3">
      <p className="font-exm-serif text-[20px] text-exm-ivory first-letter:uppercase">{todayLabel()}</p>
      {reason && <p className="text-[14px] text-exm-muted">{reason}</p>}
      <a href={sourceUrl(day)} target="_blank" rel="noopener noreferrer" className="btn-ghost inline-flex max-w-full items-center gap-2 !px-4 !py-2 text-left text-[14px]">
        Przeczytaj dzisiejsze czytania <span className="sr-only">(Niedziela.pl, nowa karta)</span><ExternalLink className="h-4 w-4" aria-hidden="true" />
      </a>
    </div>
  );
}

export default function Liturgia({ day, wersja = "skrot", widget = false }) {
  const consent = useMarketingConsent();
  const [clicked, setClicked] = useState(false);
  const [state, setState] = useState("load"); // load | ok | fail
  const [h, setH] = useState(wersja === "pelny" ? 600 : 120);
  const ref = useRef(null);
  const navigate = useNavigate();
  const show = widget && (consent || clicked);
  const link = "https://exmortis.pl/cisza/coram-deo/liturgia"; // wymagany przez dostawcę odnośnik wersji skróconej

  useEffect(() => {
    if (!show) return undefined;
    setState("load");
    const onMsg = (e) => {
      if (e.source !== ref.current?.contentWindow) return;
      if (e.data?.type === "nd-liturgia-open") { navigate("/cisza/coram-deo/liturgia"); return; }
      if (e.data?.type !== "nd-liturgia") return;
      if (e.data.ok) { setState("ok"); if (e.data.h > 40) setH(Math.min(20000, e.data.h + 8)); } else setState("fail");
    };
    window.addEventListener("message", onMsg);
    const t = setTimeout(() => setState((s) => (s === "load" ? "fail" : s)), 9000);
    return () => { window.removeEventListener("message", onMsg); clearTimeout(t); };
  }, [show, day, wersja]);

  if (!widget) return <Fallback day={day} />;
  if (!show) {
    return (
      <div className="space-y-4">
        <Fallback day={day} />
        <div className="rounded-[var(--exm-r-card)] border border-exm-line bg-exm-bg p-4 text-[13.5px] leading-relaxed text-exm-muted">
          Liturgię dnia możesz też przeczytać tutaj — z serwisu Niedziela.pl. Po kliknięciu Niedziela.pl otrzyma Twój adres IP.{" "}
          <button type="button" onClick={() => setClicked(true)} className="font-medium text-exm-gold underline-offset-4 hover:underline">Pokaż liturgię tutaj</button>
          {" · "}<button type="button" onClick={openCookieSettings} className="underline-offset-4 hover:text-exm-ivory hover:underline">Ustawienia cookies</button>
        </div>
      </div>
    );
  }
  const src = `/liturgia-widget.html?w=${wersja === "pelny" ? "pelny" : "skrot"}&d=${day}&link=${encodeURIComponent(link)}`;
  return (
    <div>
      {state === "fail" ? <Fallback day={day} reason="Liturgia z Niedziela.pl chwilowo się nie wczytała." /> : (
        <iframe key={src} ref={ref} src={src} title={wersja === "pelny" ? "Liturgia dnia — pełna (Niedziela.pl)" : "Liturgia dnia — skrót (Niedziela.pl)"}
          sandbox={SANDBOX} referrerPolicy="origin" loading="lazy"
          className={`w-full border-0 bg-transparent transition-opacity ${state === "ok" ? "opacity-100" : "opacity-0"}`} style={{ height: h }} />
      )}
      {state === "load" && <p className="text-[13px] text-exm-muted" aria-live="polite">Wczytywanie liturgii…</p>}
    </div>
  );
}
