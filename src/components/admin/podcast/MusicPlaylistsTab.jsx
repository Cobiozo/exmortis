import React, { useEffect, useRef, useState } from "react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { PL, inp, UT } from "./podAdmin";
import MusicPlaylistCard from "./MusicPlaylistCard";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { EmptyState } from "@/components/admin/ui/kit";

const OPEN_KEY = "exm_admin_pl_open";

// Playlisty muzyczne na /glos (zakładka Muzyka). Tworzy je tylko admin; słuchacz wybiera playlistę nad listą utworów.
export default function MusicPlaylistsTab() {
  const [pls, setPls] = useState(null);
  const [songs, setSongs] = useState([]);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState("");
  const savedT = useRef(null);
  // Rozwinięte playlisty (27.11.2026): domyślnie wszystkie zwinięte; stan pamiętany w tej przeglądarce.
  const [open, setOpenState] = useState(() => { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || "[]"); } catch { return []; } });
  const setOpen = (next) => { setOpenState(next); try { localStorage.setItem(OPEN_KEY, JSON.stringify(next)); } catch { /* bez pamięci */ } };
  const toggleOpen = (id) => setOpen(open.includes(id) ? open.filter((x) => x !== id) : [...open, id]);
  const load = () => PL.filter({}, { sort: "kolejnosc", limit: 100 }).then((r) => setPls((r.items || []).filter((p) => p.typ === "muzyka")));
  useEffect(() => {
    load();
    UT.filter({}, { sort: "kolejnosc", limit: 200 }).then((r) => setSongs(r.items || []));
  }, []);

  const add = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const made = await PL.create({ nazwa: name.trim(), typ: "muzyka", utwory: [], widoczna: true, kolejnosc: pls.length });
    setName("");
    if (made?.id) setOpen([...open, made.id]); // nowa playlista od razu rozwinięta
    load();
  };
  const save = async (p, patch) => {
    // Premiera (etap 6): tylko jedno wyróżnione wydawnictwo — zaznaczenie zdejmuje wyróżnienie z pozostałych.
    const others = patch.wyrozniona ? pls.filter((x) => x.id !== p.id && x.wyrozniona) : [];
    setPls((l) => l.map((x) => (x.id === p.id ? { ...x, ...patch } : others.some((o) => o.id === x.id) ? { ...x, wyrozniona: false } : x)));
    await PL.update(p.id, patch);
    await Promise.all(others.map((o) => PL.update(o.id, { wyrozniona: false })));
  };
  // Kolejność (30.11.2026): zapis w polu „kolejnosc” (0, 1, 2…) — tylko playlisty, którym zmieniło się miejsce.
  const reorder = async (from, to) => {
    if (from === to || to < 0 || to >= pls.length) return;
    const l = [...pls];
    const [m] = l.splice(from, 1);
    l.splice(to, 0, m);
    const next = l.map((x, i) => ({ ...x, kolejnosc: i }));
    const changed = next.filter((x, i) => pls.find((y) => y.id === x.id)?.kolejnosc !== i);
    setPls(next);
    setSaved("Zapisywanie…");
    try {
      await Promise.all(changed.map((x) => PL.update(x.id, { kolejnosc: x.kolejnosc })));
      setSaved("Zapisano kolejność");
    } catch {
      setSaved("Nie udało się zapisać kolejności");
      load();
    }
    clearTimeout(savedT.current);
    savedT.current = setTimeout(() => setSaved(""), 2500);
  };
  const del = async (p) => { if (await confirmDialog(`Usunąć playlistę „${p.nazwa}”? Utwory zostają.`)) { await PL.delete(p.id); load(); } };

  if (!pls) return <p className="text-sm text-foreground/50">Ładowanie…</p>;
  return (
    <div className="space-y-5">
      <form onSubmit={add} className="flex flex-wrap gap-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nazwa, np. Na trudne noce" className={`${inp} max-w-xs`} />
        <button className="btn-relic !py-2 !px-5">Dodaj playlistę</button>
      </form>
      {!pls.length && <EmptyState>Brak playlist muzycznych.</EmptyState>}
      {pls.length > 1 && (
        <div className="flex gap-4 text-xs">
          <button onClick={() => setOpen(pls.map((p) => p.id))} className="text-foreground/60 hover:gold-text">Rozwiń wszystkie</button>
          <button onClick={() => setOpen([])} className="text-foreground/60 hover:gold-text">Zwiń wszystkie</button>
        </div>
      )}
      {pls.length > 1 && (
        <p className="text-xs text-foreground/50" aria-live="polite">
          Przeciągnij za uchwyt albo użyj strzałek, aby ustalić kolejność na stronie /glos. „Wszystkie utwory” są zawsze pierwsze.
          {saved && <span className="ml-2 gold-text">{saved}</span>}
        </p>
      )}
      <DragDropContext onDragEnd={(r) => r.destination && reorder(r.source.index, r.destination.index)}>
        <Droppable droppableId="music-playlists">
          {(dp) => (
            <div ref={dp.innerRef} {...dp.droppableProps} className="space-y-3">
              {pls.map((p, i) => (
                <Draggable key={p.id} draggableId={p.id} index={i}>
                  {(d) => (
                    <div ref={d.innerRef} {...d.draggableProps}>
                      <MusicPlaylistCard p={p} songs={songs} open={open.includes(p.id)} onToggle={() => toggleOpen(p.id)} onSave={(patch) => save(p, patch)} onDelete={() => del(p)}
                        handle={d.dragHandleProps} canUp={i > 0} canDown={i < pls.length - 1} onUp={() => reorder(i, i - 1)} onDown={() => reorder(i, i + 1)} />
                    </div>
                  )}
                </Draggable>
              ))}
              {dp.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
    </div>
  );
}