import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BANNER_TEXT, BANNER_TEXT_SHORT } from "@/content/legal/cookies";
import { readConsent, saveConsent } from "./cookieStore";
import { useBottomBar } from "@/lib/bottomBar";
import CookieSettings from "./CookieSettings";

// Pasek zgód na dole strony + panel ustawień. Bez zgody nie ładujemy skryptów analitycznych ani marketingowych.
export default function CookieBanner() {
  const [show, setShow] = useState(() => !readConsent());
  const [settings, setSettings] = useState(false);
  useEffect(() => {
    const open = () => { setShow(true); setSettings(true); };
    window.addEventListener("exm:cookies", open);
    return () => window.removeEventListener("exm:cookies", open);
  }, []);
  const ref = useRef(null);
  useBottomBar(ref, "cookies", show);
  if (!show) return null;
  const done = (a, m, e) => { saveConsent(a, m, e); setShow(false); setSettings(false); };
  const btn = "btn-ghost !px-3 !py-1.5 sm:!px-4 sm:!py-2 text-[10px] flex-1 sm:flex-none";

  return (
    <div ref={ref} role="dialog" aria-label="Ustawienia cookies" style={{ bottom: "var(--exm-control-stack, 0px)" }} className="exm-soft-page fixed inset-x-0 max-h-[50dvh] overflow-y-auto overscroll-contain z-[90] bg-[#0F0F10] border-t border-[#3D3D3F] px-4 pt-2 pb-[max(8px,calc(env(safe-area-inset-bottom)-var(--exm-control-stack,0px)))] md:px-5 md:py-4">
      <div className="mx-auto max-w-[1100px]">
        {settings ? <CookieSettings onSave={done} /> : (
          <div className="no-hyph flex flex-col md:flex-row md:items-center gap-1.5 md:gap-4">
            <p className="text-[11px] md:text-xs text-foreground/70 leading-snug md:leading-relaxed flex-1 no-hyph">
              <span className="md:hidden">{BANNER_TEXT_SHORT} </span>
              <span className="hidden md:inline">{BANNER_TEXT} </span>
              <Link to="/polityka-cookies" className="underline">Szczegóły</Link>
            </p>
            <div className="flex gap-1.5 sm:gap-2 items-center min-w-0">
              <button onClick={() => done(true, true, true)} className={btn}>Akceptuję</button>
              <button onClick={() => done(false, false, false)} className={btn}>Odrzucam</button>
              <button onClick={() => setSettings(true)} className="technical text-[10px] underline text-foreground/70 px-1.5 sm:px-2 py-2 shrink-0">Ustawienia</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}