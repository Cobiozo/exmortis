import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { EmptyState, FilterChips, Notice, SkeletonList, Toolbar } from "@/components/admin/ui/kit";
import VideoForm from "./VideoForm";

const call = (payload) => base44.functions.invoke("glosWideo", payload).then((r) => {
  if (r?.data?.error) throw new Error(r.data.error);
  return r?.data;
});
const STATUS = { szkic: "Szkic", opublikowane: "Opublikowane", ukryte: "Ukryte" };
const badge = (s) => (s === "opublikowane" ? "border-[#9FD3A0]/40 text-[#9FD3A0]" : s === "ukryte" ? "border-[#E8C547]/40 text-[#E8C547]" : "border-[#8A8A8C]/40 text-foreground/55");

// Panel → Głos → Wideo → Filmy: lista i formularz. Film nie zależy od spotkania — archiwizacja spotkania go nie usuwa.
export default function WideoAdmin() {
  const [params] = useSearchParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [status, setStatus] = useState("");
  const [form, setForm] = useState(null);
  const spotDone = useRef("");

  const load = () => call({ action: "admin_list" })
    .then((d) => setData({ items: d.items || [], kolekcje: d.kolekcje || [] }))
    .catch((e) => { setErr(e?.response?.data?.error || e?.message || "Nie udało się wczytać filmów."); setData({ items: [], kolekcje: [] }); });
  useEffect(() => { load(); }, []);

  // Przycisk „Dodaj jako wideo w Głosie” ze spotkania: formularz wypełniony danymi spotkania.
  const spot = params.get("z_spotkania");
  useEffect(() => {
    if (!spot || !data || spotDone.current === spot) return;
    spotDone.current = spot;
    call({ action: "z_spotkania", event_id: spot })
      .then((d) => {
        const existing = d.wideo_id ? data.items.find((x) => x.id === d.wideo_id) : null;
        setForm({ id: d.wideo_id || null, dane: { ...(existing || {}), ...(d.dane || {}) } });
      })
      .catch((e) => setErr(e?.response?.data?.error || "Nie udało się wczytać danych spotkania."));
  }, [spot, data]);

  const openNew = () => setForm({ id: null, dane: { status: "szkic", kolekcja_id: "" } });
  const openEdit = (row) => setForm({ id: row.id, dane: { ...row } });
  const done = async () => { setForm(null); await load(); };

  const setStatusOf = async (row, next) => {
    setErr("");
    try { await call({ action: "set_status", id: row.id, status: next }); await load(); }
    catch (e) { setErr(e?.response?.data?.error || e?.message || "Nie udało się zmienić stanu."); }
  };
  const del = async (row) => {
    if (!(await confirmDialog(`Usunąć film „${row.tytul}”? Tej operacji nie da się cofnąć.`))) return;
    try { await call({ action: "delete", id: row.id }); await load(); }
    catch (e) { setErr(e?.response?.data?.error || "Nie udało się usunąć filmu."); }
  };
  const move = async (i, dir) => {
    const list = [...data.items];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setData((d) => ({ ...d, items: list }));
    await call({ action: "kolejnosc", ids: list.map((x) => x.id) }).catch(() => load());
  };

  if (!data) return <SkeletonList rows={4} h="h-16" />;
  const kolName = (id) => data.kolekcje.find((k) => k.id === id)?.tytul || "Bez kolekcji";
  const rows = data.items.filter((x) => !status || x.status === status);

  return (
    <div className="space-y-5">
      <Toolbar>
        <FilterChips label="Stan filmu" value={status} onChange={setStatus}
          items={[["", "Wszystkie", data.items.length], ["opublikowane", "Opublikowane"], ["szkic", "Szkice"], ["ukryte", "Ukryte"]]} />
        <span className="flex-1" />
        <a href="/glos/wideo" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-foreground/55 hover:gold-text"><ExternalLink className="h-3.5 w-3.5" /> Zobacz stronę</a>
        <button type="button" onClick={openNew} className="btn-relic inline-flex items-center gap-2 !px-4 !py-2 text-[13px]"><Plus className="h-4 w-4" />Nowy film</button>
      </Toolbar>

      {err && <Notice tone="error">{err}</Notice>}

      {form && <VideoForm key={form.id || "nowy"} id={form.id} initial={form.dane} kolekcje={data.kolekcje} onDone={done} onCancel={() => setForm(null)} />}

      {!rows.length && !form ? (
        <EmptyState action={<button type="button" onClick={openNew} className="btn-relic !px-4 !py-2 text-[13px]">Dodaj pierwszy film</button>}>
          Nie ma jeszcze żadnego filmu. Dodaj nagranie wieczoru albo własne wideo — publikacja wymaga pliku i potwierdzenia, że na nagraniu nie ma uczestników.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-[#3D3D3F]/60 border hairline">
          {rows.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3 p-3">
              <Link to={`/glos/wideo/${x.slug}`} target="_blank" rel="noreferrer" className="relative h-14 w-24 shrink-0 overflow-hidden bg-[#0F0F10]" aria-label={`Podgląd: ${x.tytul}`}>
                {x.okladka && <img src={x.okladka} alt="" className="h-full w-full object-cover" />}
                <span className="absolute inset-0 grid place-items-center bg-black/25 text-white"><Play className="h-4 w-4" /></span>
              </Link>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-foreground">{x.tytul}</p>
                <p className="flex flex-wrap items-center gap-2 text-xs text-foreground/50">
                  <span className={`border px-1.5 py-0.5 ${badge(x.status)}`}>{STATUS[x.status] || x.status}</span>
                  <span>{kolName(x.kolekcja_id)}</span>
                  <span>· {x.widzowie || 0} widzów</span>
                  {x.event_id && <span>· ze spotkania</span>}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" onClick={() => move(data.items.indexOf(x), -1)} aria-label="W górę" className="grid h-9 w-9 place-items-center text-foreground/50 hover:text-[#C9A24A]"><ArrowUp className="h-4 w-4" /></button>
                <button type="button" onClick={() => move(data.items.indexOf(x), 1)} aria-label="W dół" className="grid h-9 w-9 place-items-center text-foreground/50 hover:text-[#C9A24A]"><ArrowDown className="h-4 w-4" /></button>
                {x.status === "opublikowane" ? (
                  <button type="button" onClick={() => setStatusOf(x, "ukryte")} className="btn-ghost !px-3 !py-1.5 text-[11px]">Ukryj</button>
                ) : (
                  <button type="button" onClick={() => setStatusOf(x, "opublikowane")} className="btn-ghost !px-3 !py-1.5 text-[11px]">Publikuj</button>
                )}
                <button type="button" onClick={() => openEdit(x)} aria-label={`Edytuj ${x.tytul}`} className="grid h-9 w-9 place-items-center text-foreground/60 hover:text-[#C9A24A]"><Pencil className="h-4 w-4" /></button>
                <button type="button" onClick={() => del(x)} aria-label={`Usuń ${x.tytul}`} className="grid h-9 w-9 place-items-center text-foreground/50 hover:text-[#E8676A]"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}