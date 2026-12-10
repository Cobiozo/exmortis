import React, { useMemo, useRef, useState } from "react";
import { Loader2, Upload, Link2, X, RotateCcw, ArrowUp, ArrowDown, CheckCircle2 } from "lucide-react";
import { uploadPrivateWithProgress } from "@/api/exmStorage";
import { kit, errText, matchVideo, readDuration, fmtDuration, VIDEO_EXT, MAX_VIDEO_MB } from "@/lib/kurs";

// Nagrania zbiorczo: przeciągnij pliki albo wklej adresy → dopasowanie po nazwie → podgląd → wgranie i przypisanie.
// Pliki trafiają do prywatnego magazynu na serwerze strony (jak dotąd); odtwarzanie tylko z podpisanym linkiem.
const slotLabel = (s) => `${s.lesson_key} · ${s.video_key}${s.title ? ` — ${s.title}` : ""}`;

export default function KitVideos({ productId, state, onDone }) {
  const lessons = useMemo(() => state.lessons.filter((l) => l.key && !l.archived), [state.lessons]);
  const slots = useMemo(() => lessons.flatMap((l) => (l.videos.length ? l.videos : [{ key: `${l.key}-V01` }]).map((v) => ({ lesson_key: l.key, video_key: v.key, title: l.title }))), [lessons]);
  const [queue, setQueue] = useState([]); // {id, file?, url?, name, size, match, duration_s, status, progress, error}
  const [urls, setUrls] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [drag, setDrag] = useState(false);
  const aborts = useRef({});

  const addFiles = async (files) => {
    setMsg(null);
    const list = [...files].filter((f) => f && f.name);
    const items = await Promise.all(list.map(async (f, i) => {
      const bad = !VIDEO_EXT.test(f.name) ? "Nieobsługiwany format (mp4, m4v, webm, mov)." : f.size > MAX_VIDEO_MB * 1048576 ? `Plik ma ponad ${MAX_VIDEO_MB} MB.` : "";
      return { id: `${Date.now()}-${i}-${f.name}`, file: f, name: f.name, size: f.size, match: bad ? null : matchVideo(f.name, lessons),
        duration_s: bad ? 0 : await readDuration(f), status: bad ? "error" : "ready", progress: 0, error: bad };
    }));
    setQueue((q) => [...q, ...items]);
  };

  const addUrls = () => {
    const lines = urls.split(/\s+/).map((s) => s.trim()).filter(Boolean).slice(0, 100);
    const items = lines.map((u, i) => {
      let bad = "";
      try { if (new URL(u).protocol !== "https:") bad = "Adres musi zaczynać się od https://"; } catch { bad = "To nie jest poprawny adres."; }
      return { id: `${Date.now()}-u${i}`, url: u, name: decodeURIComponent(u.split("?")[0].split("/").pop() || u), size: 0,
        match: bad ? null : matchVideo(u, lessons), duration_s: 0, status: bad ? "error" : "ready", progress: 0, error: bad };
    });
    setQueue((q) => [...q, ...items]); setUrls("");
  };

  const setMatch = (id, val) => setQueue((q) => q.map((x) => (x.id === id ? { ...x, match: val ? { lesson_key: val.split("|")[0], video_key: val.split("|")[1], how: "ręcznie" } : null } : x)));
  const drop = (id) => { aborts.current[id]?.(); setQueue((q) => q.filter((x) => x.id !== id)); };

  // Ten sam slot wskazany dwa razy = niejednoznaczne — nic się nie zapisze, dopóki nie poprawisz.
  const dup = useMemo(() => {
    const c = new Map();
    queue.filter((x) => x.match && x.status !== "done").forEach((x) => { const k = `${x.match.lesson_key}|${x.match.video_key}`; c.set(k, (c.get(k) || 0) + 1); });
    return new Set([...c.entries()].filter(([, n]) => n > 1).map(([k]) => k));
  }, [queue]);
  const ready = queue.filter((x) => x.status === "ready" || x.status === "error" && x.retry);
  const canRun = queue.some((x) => x.status === "ready") && queue.filter((x) => x.status === "ready").every((x) => x.match && !dup.has(`${x.match.lesson_key}|${x.match.video_key}`));

  const run = async () => {
    setBusy(true); setMsg(null);
    const done = [];
    for (const item of queue.filter((x) => x.status === "ready")) {
      try {
        let uri = "";
        if (item.file) {
          setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, status: "uploading", progress: 0, error: "" } : x)));
          const up = uploadPrivateWithProgress(item.file, (p) => setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, progress: p } : x))));
          aborts.current[item.id] = up.abort;
          uri = (await up.promise).file_uri;
        }
        done.push({ id: item.id, lesson_key: item.match.lesson_key, video_key: item.match.video_key, uri, url: item.url || "", name: item.name, duration_s: item.duration_s });
        setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, status: "uploaded", progress: 1 } : x)));
      } catch (e) {
        setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, status: "ready", error: e.message || "Błąd wgrywania" } : x)));
      }
    }
    if (done.length) {
      try {
        const r = await kit("admin_videos_assign", { product_id: productId, items: done });
        setQueue((q) => q.map((x) => (done.some((d) => d.id === x.id) ? { ...x, status: "done" } : x)));
        setMsg(r.problems?.length ? { err: `Przypisano ${done.length - r.problems.length}. Problemy: ${r.problems.join("; ")}` } : { ok: `Przypisano nagrania: ${done.length}.` });
        onDone();
      } catch (e) { setMsg({ err: errText(e) }); }
    }
    setBusy(false);
  };

  const lessonAction = async (payload, label) => {
    setMsg(null);
    try { await kit(payload.action, { product_id: productId, ...payload.args }); onDone(); } catch (e) { setMsg({ err: `${label}: ${errText(e)}` }); }
  };

  if (!lessons.length) return <p className="text-sm text-foreground/60">Najpierw zaimportuj program kursu — nagrania dopasowują się do lekcji z pakietu.</p>;

  const missing = lessons.reduce((s, l) => s + l.videos.filter((v) => !v.has).length + (l.videos.length ? 0 : 1), 0);
  return (
    <div className="space-y-6">
      <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
        className={`border border-dashed p-6 text-center ${drag ? "border-[#C9A24A] bg-[#C9A24A]/5" : "hairline"}`}>
        <p className="text-sm text-foreground/75">Przeciągnij tu pliki nagrań albo</p>
        <label className="btn-ghost cursor-pointer !px-3 !py-2 text-[12px] mt-3 inline-flex"><Upload className="h-4 w-4" /> Wybierz pliki
          <input type="file" multiple accept="video/mp4,video/webm,video/quicktime,.mp4,.m4v,.webm,.mov" className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </label>
        <p className="text-[12px] text-foreground/50 mt-3">Nazwy jak w pakiecie, np. <span className="font-mono">M01-L03.mp4</span>, drugie nagranie lekcji: <span className="font-mono">M01-L03-V02.mp4</span>. Limit {MAX_VIDEO_MB} MB na plik. Wgrywanie plików działa na exmortis.pl (magazyn serwera strony).</p>
      </div>

      <div className="space-y-2">
        <p className="technical text-[10px] text-foreground/55">ADRESY NAGRAŃ (JEDEN W WIERSZU)</p>
        <textarea value={urls} onChange={(e) => setUrls(e.target.value)} rows={3} spellCheck={false} aria-label="Adresy nagrań"
          placeholder="https://… /M01-L01.mp4" className="w-full bg-[#0A0A0B] border hairline px-3 py-2 font-mono text-[12px] focus:border-[#C9A24A] focus:outline-none" />
        <button type="button" onClick={addUrls} disabled={!urls.trim()} className="btn-ghost !px-3 !py-2 text-[12px]"><Link2 className="h-4 w-4" /> Dodaj adresy</button>
      </div>

      {queue.length > 0 && (
        <div className="border hairline">
          <p className="technical text-[10px] gold-text px-3 pt-3">DOPASOWANIE — SPRAWDŹ PRZED ZAPISEM</p>
          <ul className="divide-y divide-[#3D3D3F]/60 mt-2">
            {queue.map((x) => {
              const k = x.match ? `${x.match.lesson_key}|${x.match.video_key}` : "";
              const conflict = k && dup.has(k);
              return (
                <li key={x.id} className="px-3 py-3 grid gap-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_auto] items-center">
                  <div className="min-w-0">
                    <p className="text-[13px] text-foreground/85 truncate" title={x.name}>{x.name}</p>
                    <p className="text-[11px] text-foreground/50">{x.duration_s ? fmtDuration(x.duration_s) : x.url ? "adres" : "czas nieznany"}{x.size ? ` · ${(x.size / 1048576).toFixed(0)} MB` : ""}{x.match?.how ? ` · ${x.match.how}` : ""}</p>
                    {x.error && <p className="text-[11px] text-[#E8C547]">{x.error}</p>}
                  </div>
                  <select value={k} onChange={(e) => setMatch(x.id, e.target.value)} disabled={x.status !== "ready"} aria-label={`Lekcja dla ${x.name}`}
                    className={`bg-[#0A0A0B] border px-2 py-2 text-[12px] ${conflict || (!x.match && x.status === "ready") ? "border-[#E8C547]" : "hairline"}`}>
                    <option value="">— wybierz lekcję i nagranie —</option>
                    {slots.map((s) => <option key={`${s.lesson_key}|${s.video_key}`} value={`${s.lesson_key}|${s.video_key}`}>{slotLabel(s)}</option>)}
                    {x.match && !slots.some((s) => `${s.lesson_key}|${s.video_key}` === k) && <option value={k}>{x.match.lesson_key} · {x.match.video_key} (nowe)</option>}
                  </select>
                  <div className="flex items-center gap-2 justify-end">
                    {x.status === "uploading" && <span className="text-[12px] gold-text w-12 text-right">{Math.round(x.progress * 100)}%</span>}
                    {(x.status === "uploaded" || x.status === "done") && <CheckCircle2 className="h-4 w-4 gold-text" aria-label="Gotowe" />}
                    {x.status !== "done" && <button type="button" onClick={() => drop(x.id)} aria-label={`Usuń ${x.name} z listy`} className="p-2 text-foreground/55 hover:text-[#E8C547]"><X className="h-4 w-4" /></button>}
                  </div>
                  {conflict && <p className="md:col-span-3 text-[11px] text-[#E8C547]">To samo nagranie wskazane dwa razy — popraw jedno z przypisań.</p>}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3 p-3 border-t hairline">
            <button type="button" onClick={run} disabled={!canRun || busy} className="btn-relic !px-5 !py-2.5 text-[12px]">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Wgraj i przypisz ({queue.filter((x) => x.status === "ready").length})
            </button>
            {queue.some((x) => x.status === "done") && <button type="button" onClick={() => setQueue((q) => q.filter((x) => x.status !== "done"))} className="btn-ghost !px-3 !py-2 text-[12px]">Wyczyść gotowe</button>}
            {!canRun && queue.some((x) => x.status === "ready") && <span className="text-[12px] text-[#E8C547]">Każdy plik musi mieć jednoznaczne przypisanie.</span>}
            {ready.length === 0 && null}
          </div>
        </div>
      )}

      {msg?.ok && <p className="text-sm gold-text" role="status">{msg.ok}</p>}
      {msg?.err && <p className="text-sm text-[#E8C547]" role="alert">{msg.err}</p>}

      <div>
        <p className="technical text-[10px] text-foreground/55 mb-2">NAGRANIA W LEKCJACH {missing ? `· BRAKUJE ${missing}` : "· KOMPLET"}</p>
        <ul className="border hairline divide-y divide-[#3D3D3F]/60">
          {lessons.map((l) => (
            <li key={l.key} className="px-3 py-2.5">
              <p className="text-[13px] text-foreground/85"><span className="font-mono text-foreground/50 mr-2">{l.key}</span>{l.title}</p>
              <ul className="mt-1 space-y-1">
                {(l.videos.length ? l.videos : [{ key: `${l.key}-V01`, has: false }]).map((v, i, all) => (
                  <li key={v.key} className="flex flex-wrap items-center gap-2 text-[12px] pl-2">
                    <span className={v.has ? "gold-text" : "text-[#E8C547]"}>{v.has ? "●" : "○"}</span>
                    <span className="font-mono text-foreground/60">{v.key}</span>
                    <span className="text-foreground/55">{v.has ? `${v.name || v.file || (v.source === "adres" ? "adres" : "plik")}${v.duration_s ? ` · ${fmtDuration(v.duration_s)}` : ""}` : `brak${v.file ? ` (oczekiwany plik ${v.file})` : ""}`}</span>
                    {all.length > 1 && i > 0 && <button type="button" aria-label="Przesuń wyżej" onClick={() => lessonAction({ action: "admin_lesson_videos_order", args: { lesson_key: l.key, order: [...all.slice(0, i - 1), v, all[i - 1], ...all.slice(i + 1)].map((x) => x.key) } }, "Kolejność")} className="p-1 text-foreground/50 hover:gold-text"><ArrowUp className="h-3.5 w-3.5" /></button>}
                    {all.length > 1 && i < all.length - 1 && <button type="button" aria-label="Przesuń niżej" onClick={() => lessonAction({ action: "admin_lesson_videos_order", args: { lesson_key: l.key, order: [...all.slice(0, i), all[i + 1], v, ...all.slice(i + 2)].map((x) => x.key) } }, "Kolejność")} className="p-1 text-foreground/50 hover:gold-text"><ArrowDown className="h-3.5 w-3.5" /></button>}
                    {v.has && <button type="button" onClick={() => lessonAction({ action: "admin_videos_assign", args: { items: [{ lesson_key: l.key, video_key: v.key, clear: true }] } }, "Odpięcie")} className="text-foreground/45 hover:text-[#E8C547] inline-flex items-center gap-1"><RotateCcw className="h-3 w-3" /> odepnij</button>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
