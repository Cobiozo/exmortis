import React, { createContext, useCallback, useContext, useEffect, useRef, useState, Suspense } from "react";
import useDialogA11y from "@/lib/useDialogA11y";
import CrisisCard, { CRISIS_BOX, CRISIS_OVERLAY } from "./CrisisCard";

// Jedno okno kryzysowe dla całej aplikacji — otwierane przyciskiem albo po pilnym zgłoszeniu.
// Plik okna doładowuje się w tle po starcie strony (bez obciążania pierwszego wyświetlenia).
// Gdy pliku nie da się pobrać (brak sieci, świeża publikacja), pokazujemy prosty awaryjny widok
// z tymi samymi numerami i w tym samym wyglądzie (CrisisCard) — okno pomocy nie może nigdy skończyć się ekranem błędu.
function CrisisFallback({ open, onOpenChange }) {
  const boxRef = useRef(null);
  useDialogA11y(open, boxRef, () => onOpenChange(false));
  if (!open) return null;
  return (
    <>
      <div className={CRISIS_OVERLAY} onClick={() => onOpenChange(false)} aria-hidden="true" />
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="crisis-fb-title" className={CRISIS_BOX}>
        <CrisisCard onClose={() => onOpenChange(false)} titleId="crisis-fb-title" />
      </div>
    </>
  );
}

const loadDialog = () => import("./CrisisDialog");
// Dwie próby pobrania, potem widok awaryjny (zawsze działa, nawet offline).
const CrisisDialog = React.lazy(() => loadDialog().catch(() => loadDialog()).catch(() => ({ default: CrisisFallback })));

const Ctx = createContext({ open: () => {}, isOpen: false });

export const useCrisis = () => useContext(Ctx);

export function CrisisProvider({ children }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const openCrisis = useCallback(() => { setMounted(true); setOpen(true); }, []);
  // Dociągnięcie okna w wolnej chwili po starcie — kliknięcie „Nagła pomoc” otwiera je od razu.
  useEffect(() => {
    const go = () => { loadDialog().catch(() => {}); };
    const id = "requestIdleCallback" in window ? window.requestIdleCallback(go, { timeout: 6000 }) : setTimeout(go, 4000);
    return () => { if ("cancelIdleCallback" in window) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, []);
  return (
    <Ctx.Provider value={{ open: openCrisis, isOpen: open }}>
      {children}
      {mounted && (
        <Suspense fallback={<CrisisFallback open={open} onOpenChange={setOpen} />}>
          <CrisisDialog open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </Ctx.Provider>
  );
}
