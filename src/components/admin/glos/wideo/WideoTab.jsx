import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, Film, Pencil, Trash2, X } from "lucide-react";
import { EmptyState, Notice } from "@/components/admin/ui/kit";
import WideoForm from "./WideoForm";
import { STATUS, durText, isScheduled, wideo } from "./wideoApi";

// Głos → Wideo → Filmy (6.12.2026). ?spotkanie=<id> (przycisk w edycji spotkania) otwiera formularz wypełniony danymi spotkania,
// a jeśli film z tego spotkania już jest — jego edycję.
export default function WideoTab() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState("");
  const [confirmId, setConfirmId] = useState(null);
  const [filter, setFilter] = useState("");

  const load = () => wideo("admin_list").then((d) => { setData(d); return d; }).catch((e) => setErr(e.message));
  useEffect(() => {
    const ev = params.get("spotkanie");
    load().then(async (d) => {
      if (!ev || !d) return;
      const next = new URLSearchParams(params); next.delete("spotkanie"); setParams(next, { replace: true });
      try {
        const r = await wideo("z_spotkania", { event_id: ev });
        const existing = r.wideo_id && d.items.find((x) => x.id === r.wideo_id);
        setEdit(existing || { ...r.dane, status: "szkic" });
      } catch (e) { setErr(e.message); }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (err && !data) return <Notice tone="error">{err}</Notice>;
  if (!data) return <p className="text-sm text-foreground/50">Ładowanie…</p>;
  if (edit) return <WideoForm item={edit === "new" ? null : edit} kolekcje={data.kolekcje} onDone={() => { setEdit(null); load(); }} onCancel={() => setEdit(null)} />;

  const kolName = (id) => data.kolekcje.find((k) => k.id === id)?.tytul;
  const items = data.items.filter((w) => !filter || (filter === "bez" ? !w.kolekcja_id : filter.startsWith("k:") ? w.kolekcja_id === filter.slice(2) : w.status === filter));
  const act = async (fn) => { setErr(""); try { await fn(); await load(); } catch (e) { setErr(e.message); } };
  const move = (i, dir) => {
    const list = [...items];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    act(() => wideo("kolejnosc", { ids: list.map((x) => x.id) }));
  };
  const statusLabel = (w) => (isScheduled(w) ? `Zaplanowane na ${new Date(w.publikacja_od).toLocaleString("pl-PL", { dateStyle: "medium", timeStyle: "short" })}` : STATUS[w.status]);
  const tone = (w) => (w.status === "opublikowane" && !isScheduled(w) ? "text-[#9FD3A0]" : w.status === "ukryte" ? "text-foreground/45" : "text-[#E8C547]");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setEdit("new")} className="btn-relic !py-3 !px-5">Dodaj film</button>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="bg-black border hairline px-3 py-2 text-sm" aria-label="Filtr">
          <option value="">Wszystkie filmy ({data.items.length})</option>
          {Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          <option value="bez">Bez kolekcji</option>
          {data.kolekcje.map((k) => <option key={k.id} value={`k:${k.id}`}>Kolekcja: {k.tytul}</option>)}
        </select>
        <a href="/glos/wideo" target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1.5 text-xs text-foreground/60 hover:gold-text"><ExternalLink className="h-3.5 w-3.5" /> Głos → Wideo na stronie</a>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      {!items.length && (
        <EmptyState action={<button type="button" onClick={() => setEdit("new")} className="btn-ghost">Dodaj pierwszy film</button>}>
          {data.items.length ? "Żaden film nie pasuje do filtra." : "Nie ma jeszcze filmów. Dodaj nagranie Wieczoru powrotu albo inny film — pojawi się w Głosie → Wideo."}
        </EmptyState>
      )}
      {items.map((w, i) => (
        <div key={w.id} className="border hairline p-3 sm:p-4 flex flex-wrap items-center gap-4 text-sm">
          <div className="w-28 aspect-video shrink-0 bg-black/50 border hairline overflow-hidden grid place-items-center">
            {w.okladka || w.ev_cover ? <img src={w.okladka || w.ev_cover} alt="" className="h-full w-full object-cover" /> : <Film className="h-5 w-5 text-foreground/30" />}
          </div>
          <div className="flex-1 min-w-[200px]">
            <p className="text-foreground">{w.tytul}</p>
            <p className="text-xs text-foreground/45">
              <span className={tone(w)}>{statusLabel(w)}</span>
              {[w.data_nagrania && new Date(w.data_nagrania).toLocaleDateString("pl-PL"), durText(w.dlugosc_s), kolName(w.kolekcja_id) || "bez kolekcji", `${w.widzowie || 0} widzów`, !w.plik_uri && !w.zrodlo_url && "brak pliku"].filter(Boolean).map((x) => ` · ${x}`).join("")}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {!filter && <>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Wyżej" className="p-1.5 text-foreground/50 hover:text-[#C9A24A] disabled:opacity-20"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Niżej" className="p-1.5 text-foreground/50 hover:text-[#C9A24A] disabled:opacity-20"><ArrowDown className="h-4 w-4" /></button>
            </>}
            {w.status === "opublikowane"
              ? <button type="button" onClick={() => act(() => wideo("set_status", { id: w.id, status: "ukryte" }))} aria-label="Ukryj" title="Ukryj w Głosie" className="p-1.5 text-foreground/50 hover:text-[#C9A24A]"><EyeOff className="h-4 w-4" /></button>
              : <button type="button" onClick={() => act(() => wideo("set_status", { id: w.id, status: "opublikowane" }))} aria-label="Opublikuj" title="Opublikuj" className="p-1.5 text-foreground/50 hover:text-[#C9A24A]"><Eye className="h-4 w-4" /></button>}
            <button type="button" onClick={() => setEdit(w)} aria-label="Edytuj" className="p-1.5 text-foreground/50 hover:text-[#C9A24A]"><Pencil className="h-4 w-4" /></button>
            {confirmId === w.id ? (
              <>
                <span className="text-xs text-[#E8676A] mx-1">Usunąć film na stałe?</span>
                <button type="button" onClick={() => { setConfirmId(null); act(() => wideo("delete", { id: w.id })); }} aria-label="Potwierdź usunięcie" className="p-1.5 border border-[#BC1E22]/60 text-[#BC1E22] hover:bg-[#BC1E22]/10"><Trash2 className="h-4 w-4" /></button>
                <button type="button" onClick={() => setConfirmId(null)} aria-label="Anuluj" className="p-1.5 text-foreground/50 hover:text-foreground"><X className="h-4 w-4" /></button>
              </>
            ) : <button type="button" onClick={() => setConfirmId(w.id)} aria-label="Usuń" className="p-1.5 text-foreground/50 hover:text-[#BC1E22]"><Trash2 className="h-4 w-4" /></button>}
          </div>
        </div>
      ))}
      {data.items.length > 1 && !filter && <p className="text-xs text-foreground/45">Na stronie filmy są ułożone od najnowszej daty nagrania; strzałki ustalają kolejność filmów z tą samą datą i w kolekcjach.</p>}
    </div>
  );
}
