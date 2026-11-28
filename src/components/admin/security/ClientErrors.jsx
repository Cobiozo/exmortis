import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

// Dziennik błędów stron (zapisywany przez Error Boundary).
export default function ClientErrors() {
  const { data, isLoading } = useQuery({
    queryKey: ["clientErrors"],
    queryFn: () => base44.entities.ClientError.filter({}, { sort: "-created_date", limit: 80 }).then((p) => p.items),
  });
  // Błędy z testów na komputerze (localhost / 127.0.0.1) i z robotów Google pomijamy (28.11.2026) — to nie problemy odwiedzających.
  const local = (e) => /\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(String(e.url || "")) || /Googlebot/i.test(String(e.browser || ""));
  // „Oznacz wszystkie jako przejrzane” (28.11.2026): domyślnie widać tylko błędy nowsze niż ostatnie przejrzenie.
  const [seenAt, setSeenAt] = useState(undefined);
  const [showSeen, setShowSeen] = useState(false);
  useEffect(() => { base44.functions.invoke("adminDashboard", { action: "errors_seen" }).then((r) => setSeenAt(r.data?.at || null)).catch(() => setSeenAt(null)); }, []);
  const markSeen = () => base44.functions.invoke("adminDashboard", { action: "errors_seen", set: true }).then((r) => setSeenAt(r.data?.at || new Date().toISOString())).catch(() => {});
  const isNew = (e) => !seenAt || new Date(e.at || e.created_date) > new Date(seenAt);
  const all = (data || []).filter((e) => !local(e));
  const fresh = all.filter(isNew);
  const rows = (showSeen ? all : fresh).slice(0, 50);
  const hidden = (data || []).length - all.length;
  const seenCount = all.length - fresh.length;
  return (
    <section className="border hairline p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="technical text-[10px] gold-text">DZIENNIK BŁĘDÓW STRON{fresh.length ? ` · NOWE: ${fresh.length}` : ""}</p>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {seenCount > 0 && <label className="flex items-center gap-2 text-foreground/60 cursor-pointer"><input type="checkbox" checked={showSeen} onChange={(e) => setShowSeen(e.target.checked)} className="accent-[#C9A24A]" /> Pokaż przejrzane ({seenCount})</label>}
          {fresh.length > 0 && <button type="button" onClick={markSeen} className="btn-ghost !px-3 !py-1.5 text-[10px]">Oznacz wszystkie jako przejrzane</button>}
        </div>
      </div>
      {seenAt && !showSeen && <p className="text-[11px] text-foreground/40 mb-3">Przejrzane do {new Date(seenAt).toLocaleString("pl-PL")}.</p>}
      {isLoading ? <p className="technical text-[10px] text-foreground/40">WCZYTUJĘ…</p>
        : !rows.length ? <p className="text-sm text-foreground/50">{seenCount && !showSeen ? "Brak nowych błędów od ostatniego przejrzenia." : "Brak błędów u odwiedzających."}{hidden ? ` Pominięto ${hidden} z testów lokalnych i robotów.` : ""}</p>
        : <ul className="space-y-3">{rows.map((e) => (
          <li key={e.id} className="text-sm border-b hairline pb-3">
            <p className="text-foreground/50 text-xs">{new Date(e.at || e.created_date).toLocaleString("pl-PL")} · <span className="break-all">{e.url}</span></p>
            <p className="blood-text break-words">{e.message}</p>
            <p className="text-foreground/40 text-xs break-words">{e.browser}</p>
          </li>))}</ul>}
    </section>
  );
}