import { useEffect } from "react";

// Odświeżanie publicznej oferty korzysta z czasu serwera. Kasa dodatkowo sprawdza każdą kwotę przed płatnością.
export default function usePriceRefresh(refresh, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    const sync = () => {
      if (document.visibilityState !== "visible" || performance.now() - last < 5000 && last !== 0) return;
      last = performance.now();
      refresh();
    };
    const timer = setInterval(sync, 60000);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [enabled, refresh]);
}
