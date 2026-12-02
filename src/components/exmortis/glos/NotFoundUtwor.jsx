import React, { useEffect } from "react";
import { Link } from "react-router-dom";

// Utwór nie istnieje albo nie jest publiczny: komunikat i kod 404 dla robotów.
export default function NotFoundUtwor() {
  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "prerender-status-code"; m.content = "404";
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
  return (
    <main className="container-exm pb-[var(--exm-section-y)] pt-[calc(var(--exm-header-h)+24px)] md:pt-[calc(var(--exm-header-h)+40px)]">
      <h1 className="exm-h2">Nie znaleziono utworu</h1>
      <p className="mt-3 text-exm-muted">Ten utwór nie jest już dostępny albo link jest niepełny.</p>
      <Link to="/glos/muzyka" className="btn-relic mt-6">Przejdź do biblioteki muzycznej</Link>
    </main>
  );
}