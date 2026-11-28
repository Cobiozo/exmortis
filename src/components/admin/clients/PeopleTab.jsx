import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Download, Mail, Newspaper, Save, X, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ClientDetail from "./ClientDetail";
import { isTestProduct } from "@/components/admin/ui/testProducts";
import MessageForm from "@/components/admin/library/MessageForm";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";
import { FilterChips, SearchField, Toggle, SkeletonList, EmptyState, Notice } from "@/components/admin/ui/kit";

// Osoby (28.11.2026): jedna lista wszystkich ludzi, z którymi exmortis ma kontakt — konto, zakupy, newsletter,
// spotkania, POWRÓT, Rozmowa na progu, wiadomości, dostępy. Gotowe segmenty, własne zapisane widoki, tagi,
// filtr „ma produkt / nie ma produktu” i działania na wyniku: CSV, grupa newslettera, wiadomość w koncie.
const zl = (n) => `${Number(n || 0).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
// Odmiana liczebników (28.11.2026): 1 / 2–4 / 5+ (z wyjątkiem 12–14).
const few = (n) => n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
const osoby = (n) => (n === 1 ? "osoba" : few(n) ? "osoby" : "osób");
const osobyAcc = (n) => (n === 1 ? "1 osobę" : few(n) ? `${n} osoby` : `${n} osób`);
const day = (s) => (s ? new Date(s).toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" }) : "—");
const in14 = (s) => s && new Date(s) - Date.now() < 14 * 86400000;
const PRESETS = [
  ["wszyscy", "Wszyscy", () => true],
  ["klienci", "Klienci", (p) => p.zakupy > 0],
  ["raz", "Kupili raz", (p) => p.zakupy === 1],
  ["wracajacy", "Wracający (2+)", (p) => p.zakupy >= 2],
  ["bez_zakupu", "Bez zakupu", (p) => !p.zakupy],
  ["sub_bez", "Subskrybenci bez zakupu", (p) => p.newsletter === "active" && !p.zakupy],
  ["spotkania_bez", "Ze spotkań bez zakupu", (p) => p.spotkania > 0 && !p.zakupy],
  ["wygasa", "Dostęp wygasa (14 dni)", (p) => in14(p.dostep_do)],
];
const EMPTY = { seg: "wszyscy", q: "", tag: "", ma: "", nie_ma: "", testy: false };
const qs = () => { try { return new URLSearchParams(window.location.search); } catch { return new URLSearchParams(); } };

function Badges({ p }) {
  const b = [];
  if (p.zakupy) b.push(["KLIENT", "border-[#C9A24A]/60 gold-text"]);
  if (p.konto) b.push(["KONTO", ""]);
  if (p.newsletter === "active") b.push(["NEWSLETTER", ""]);
  if (p.spotkania) b.push([`SPOTKANIA ${p.spotkania}`, ""]);
  if (p.powrot) b.push(["POWRÓT", ""]);
  if (p.rozmowa) b.push(["ROZMOWA", ""]);
  if (p.wiadomosc) b.push(["WIADOMOŚĆ", ""]);
  if (p.test) b.push(["TEST", "text-foreground/40"]);
  return <span className="flex flex-wrap gap-1">{b.map(([t, c]) => <span key={t} className={`technical text-[8px] border px-1.5 py-0.5 ${c || "hairline text-foreground/55"}`}>{t}</span>)}</span>;
}

export default function PeopleTab() {
  const [people, setPeople] = useState(null);
  const [products, setProducts] = useState([]);
  const [segments, setSegments] = useState([]);
  const [groups, setGroups] = useState(null);
  const [f, setF] = useState(() => ({ ...EMPTY, q: qs().get("q") || "" }));
  const [picked, setPicked] = useState(() => qs().get("email") || null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [lastGroup, setLastGroup] = useState("");
  const [saveName, setSaveName] = useState(null);
  const [toGroup, setToGroup] = useState(null); // { group_id, new_name }
  const [busy, setBusy] = useState(false);
  const [write, setWrite] = useState(false);
  const call = (body) => base44.functions.invoke("adminClients", body).then((r) => r.data);
  const load = () => call({ action: "people" }).then((d) => setPeople(d.people || [])).catch((e) => setErr(e?.response?.data?.error || "Nie udało się wczytać osób."));
  useEffect(() => {
    load();
    call({ action: "segments_list" }).then((d) => setSegments(d.segments || [])).catch(() => {});
    base44.functions.invoke("adminProducts", { action: "list" }).then((r) => setProducts((r.data.products || []).filter((p) => (!p.archiwum || p.holders) && !isTestProduct(p)))).catch(() => {});
  }, []);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const base = useMemo(() => (people || []).filter((p) => f.testy || !p.test), [people, f.testy]);
  const tags = useMemo(() => [...new Set(base.flatMap((p) => p.tagi || []))].sort((a, b) => a.localeCompare(b, "pl")), [base]);
  const matchRest = (p) => {
    const q = f.q.trim().toLowerCase();
    if (q && !`${p.email} ${p.name || ""}`.toLowerCase().includes(q)) return false;
    if (f.tag && !(p.tagi || []).includes(f.tag)) return false;
    if (f.ma && !(p.produkty || []).includes(f.ma)) return false;
    if (f.nie_ma && (p.produkty || []).includes(f.nie_ma)) return false;
    return true;
  };
  const counts = useMemo(() => Object.fromEntries(PRESETS.map(([k, , fn]) => [k, base.filter((p) => fn(p) && matchRest(p)).length])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, f.q, f.tag, f.ma, f.nie_ma]);
  const preset = PRESETS.find(([k]) => k === f.seg) || PRESETS[0];
  const shown = base.filter((p) => preset[2](p) && matchRest(p));
  const custom = f.tag || f.ma || f.nie_ma || f.q;

  const csv = () => {
    const name = (id) => products.find((p) => String(p.id) === id)?.name || id;
    const lines = [["email", "imie", "zakupy", "wydal", "newsletter", "konto", "spotkania", "tagi", "produkty", "od", "ostatnio"],
      ...shown.map((p) => [p.email, p.name || "", p.zakupy, p.wydal, p.newsletter || "", p.konto ? "tak" : "", p.spotkania, (p.tagi || []).join(", "),
        (p.produkty || []).map(name).join(", "), p.od || "", p.ostatnio || ""])];
    const blob = new Blob(["﻿" + lines.map((l) => l.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `osoby-${f.seg}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const saveSegment = async () => {
    const name = String(saveName || "").trim();
    if (!name) return;
    try { const d = await call({ action: "segment_save", name, filters: { ...f, q: "" } }); setSegments(d.segments || []); setSaveName(null); setMsg(`Zapisano segment „${name}”.`); }
    catch (e) { setMsg(e?.response?.data?.error || "Nie udało się zapisać."); }
  };
  const delSegment = async (s) => {
    if (!(await confirmDialog(`Usunąć zapisany segment „${s.name}”? Osoby zostają bez zmian.`, "Usuń"))) return;
    const d = await call({ action: "segment_delete", id: s.id }).catch(() => null);
    if (d) setSegments(d.segments || []);
  };
  const openGroup = () => {
    setToGroup({ group_id: "", new_name: "" });
    if (!groups) base44.functions.invoke("adminNewsletter", { action: "groups.list" }).then((r) => setGroups(r.data.groups || [])).catch(() => setGroups([]));
  };
  const subsInShown = shown.filter((p) => p.newsletter === "active").length;
  const sendGroup = async () => {
    if (!toGroup.group_id && !toGroup.new_name.trim()) return;
    setBusy(true);
    try {
      const d = await call({ action: "segment_to_group", emails: shown.map((p) => p.email), group_id: toGroup.group_id, new_name: toGroup.new_name });
      setMsg(`Grupa newslettera: dodano ${osobyAcc(d.added)} (z ${d.subscribers} aktywnych subskrybentów w segmencie; pozostali nie mają zgody na newsletter).`);
      setLastGroup(d.group_id || "");
      setToGroup(null);
    } catch (e) { setMsg(e?.response?.data?.error || "Nie udało się dodać do grupy."); }
    setBusy(false);
  };
  const withAccount = shown.filter((p) => p.konto).map((p) => p.email);

  if (picked) {
    return (
      <div className="space-y-6">
        <button type="button" onClick={() => setPicked(null)} className="inline-flex items-center gap-2 text-sm text-foreground/60 hover:gold-text"><ArrowLeft className="h-4 w-4" /> Wszystkie osoby</button>
        <ClientDetail key={picked} email={picked} name={(people || []).find((p) => p.email === picked)?.name || ""} onChange={load} />
      </div>
    );
  }
  if (err) return <Notice tone="error">{err}</Notice>;
  if (!people) return <SkeletonList rows={6} h="h-12" />;

  const sel = "bg-[#0F0F10] border hairline px-3 py-2.5 text-sm text-foreground/80 focus:border-[#C9A24A]/60 focus:outline-none max-w-[240px]";
  return (
    <div className="space-y-5">
      <p className="text-sm text-foreground/60 max-w-3xl">
        Wszyscy, z którymi exmortis ma kontakt — z kontem i bez: kupujący, czytelnicy Listów, uczestnicy spotkań, zgłoszenia i wiadomości.
        Kliknij osobę, żeby otworzyć jej kartę z historią, zgodami i notatką.
      </p>
      <FilterChips items={PRESETS.map(([k, l]) => [k, l, counts[k]])} value={f.seg} onChange={(v) => set("seg", v)} label="Segment" />
      <div className="flex flex-wrap items-center gap-3">
        <SearchField value={f.q} onChange={(v) => set("q", v)} placeholder="Imię albo e-mail" className="flex-1" />
        <select value={f.ma} onChange={(e) => set("ma", e.target.value)} className={sel} aria-label="Ma produkt">
          <option value="">Ma produkt: dowolny</option>
          {products.map((p) => <option key={p.id} value={String(p.id)}>Ma: {p.name}</option>)}
        </select>
        <select value={f.nie_ma} onChange={(e) => set("nie_ma", e.target.value)} className={sel} aria-label="Nie ma produktu">
          <option value="">Nie ma: —</option>
          {products.map((p) => <option key={p.id} value={String(p.id)}>Nie ma: {p.name}</option>)}
        </select>
        <select value={f.tag} onChange={(e) => set("tag", e.target.value)} className={sel} aria-label="Tag">
          <option value="">Tag: dowolny</option>
          {tags.map((t) => <option key={t} value={t}>Tag: {t}</option>)}
        </select>
        <Toggle checked={f.testy} onChange={(v) => set("testy", v)}>Pokaż testowe</Toggle>
      </div>

      {(segments.length > 0 || custom || f.seg !== "wszyscy") && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {segments.length > 0 && <span className="text-foreground/45">Zapisane:</span>}
          {segments.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1 border hairline px-2 py-1">
              <button type="button" onClick={() => setF({ ...EMPTY, ...s.filters })} className="hover:gold-text">{s.name}</button>
              <button type="button" onClick={() => delSegment(s)} aria-label={`Usuń segment ${s.name}`} className="text-foreground/40 hover:blood-text"><X className="h-3 w-3" /></button>
            </span>
          ))}
          {(custom || f.seg !== "wszyscy") && (saveName === null ? (
            <button type="button" onClick={() => setSaveName("")} className="inline-flex items-center gap-1 text-foreground/60 hover:gold-text"><Save className="h-3.5 w-3.5" /> Zapisz ten widok</button>
          ) : (
            <span className="inline-flex items-center gap-2">
              <input autoFocus value={saveName} onChange={(e) => setSaveName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveSegment()} placeholder="Nazwa segmentu"
                className="bg-transparent border hairline px-2 py-1 text-xs w-44 focus:border-[#C9A24A] focus:outline-none" />
              <button type="button" onClick={saveSegment} className="gold-text">Zapisz</button>
              <button type="button" onClick={() => setSaveName(null)} className="text-foreground/50">Anuluj</button>
            </span>
          ))}
          {(custom || f.seg !== "wszyscy") && <button type="button" onClick={() => setF(EMPTY)} className="text-foreground/50 hover:text-foreground underline">Wyczyść filtry</button>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-y hairline py-3">
        <span className="text-sm text-foreground/70">Wynik: <span className="gold-text">{shown.length}</span> {osoby(shown.length)} · łączne zakupy: {zl(shown.reduce((s, p) => s + Number(p.wydal || 0), 0))}</span>
        <span className="flex-1" />
        <button type="button" onClick={csv} disabled={!shown.length} className="btn-ghost !px-3 !py-2 text-[10px] disabled:opacity-40"><Download className="h-3.5 w-3.5" /> CSV</button>
        <button type="button" onClick={openGroup} disabled={!subsInShown} className="btn-ghost !px-3 !py-2 text-[10px] disabled:opacity-40" title="Tylko osoby z aktywną zgodą na newsletter">
          <Newspaper className="h-3.5 w-3.5" /> Do grupy newslettera ({subsInShown})
        </button>
        <button type="button" onClick={() => setWrite(true)} disabled={!withAccount.length} className="btn-ghost !px-3 !py-2 text-[10px] disabled:opacity-40" title="Wiadomość w Moim koncie — tylko osoby z kontem">
          <Mail className="h-3.5 w-3.5" /> Napisz w koncie ({withAccount.length})
        </button>
      </div>
      {toGroup && (
        <div className="border border-[#C9A24A]/30 p-4 space-y-3">
          <p className="text-sm text-foreground/70">Dodaj {subsInShown} {subsInShown === 1 ? "subskrybenta" : "subskrybentów"} z tego wyniku do grupy newslettera. Osoby bez zgody na newsletter nie zostaną dodane.</p>
          <div className="flex flex-wrap items-center gap-3">
            <select value={toGroup.group_id} onChange={(e) => setToGroup((x) => ({ ...x, group_id: e.target.value, new_name: "" }))} className={sel} aria-label="Grupa">
              <option value="">{groups === null ? "Wczytuję grupy…" : "Nowa grupa…"}</option>
              {(groups || []).map((g) => <option key={g.id} value={g.id}>{g.name} ({g.members})</option>)}
            </select>
            {!toGroup.group_id && <input value={toGroup.new_name} onChange={(e) => setToGroup((x) => ({ ...x, new_name: e.target.value }))} placeholder="Nazwa nowej grupy"
              className="bg-[#0F0F10] border hairline px-3 py-2.5 text-sm focus:border-[#C9A24A]/60 focus:outline-none" />}
            <button type="button" onClick={sendGroup} disabled={busy} className="btn-relic !px-4 !py-2 text-[10px] disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Dodaj do grupy"}</button>
            <button type="button" onClick={() => setToGroup(null)} className="text-xs text-foreground/50 underline">Anuluj</button>
          </div>
        </div>
      )}
      {msg && <Notice>{msg}{lastGroup && <> <a href={`/admin/newsletter?widok=kampanie&grupa=${encodeURIComponent(lastGroup)}`} className="gold-text underline underline-offset-4">Napisz kampanię do tej grupy →</a></>}</Notice>}

      {!shown.length ? <EmptyState>Nikt nie pasuje do tych filtrów.</EmptyState> : (
        <div className="border hairline divide-y divide-[#3D3D3F]/50">
          {shown.slice(0, 300).map((p) => (
            <button key={p.email} type="button" onClick={() => setPicked(p.email)}
              className="w-full text-left grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_110px_120px] gap-x-4 gap-y-1.5 px-4 py-3 hover:bg-[#0F0F10] items-center">
              <span className="min-w-0">
                <span className="block text-sm text-[#F5EFE1] truncate">{p.name || "—"}</span>
                <span className="block text-xs text-foreground/50 truncate">{p.email}</span>
              </span>
              <span className="min-w-0 space-y-1">
                <Badges p={p} />
                {(p.tagi || []).length > 0 && <span className="block text-[11px] gold-text truncate">#{p.tagi.join(" #")}</span>}
              </span>
              <span className="text-sm font-mono md:text-right">{p.wydal ? zl(p.wydal) : <span className="text-foreground/35">—</span>}{p.zakupy > 1 ? <span className="block text-[11px] text-foreground/45">{p.zakupy} zakupy</span> : null}</span>
              <span className="text-xs text-foreground/50 md:text-right">{day(p.ostatnio)}{in14(p.dostep_do) ? <span className="block text-[11px] text-amber-300">dostęp do {day(p.dostep_do)}</span> : null}</span>
            </button>
          ))}
        </div>
      )}
      {shown.length > 300 && <p className="text-xs text-foreground/45">Pokazuję 300 pierwszych — zawęź filtry albo pobierz CSV z całością.</p>}
      {write && (
        <MessageForm open onClose={() => setWrite(false)} onDone={() => setWrite(false)}
          presetTarget={{ kind: "osoba", emails: withAccount, group_id: "", group_mode: "OBECNI_I_PRZYSZLI", exceptions_add: [], exceptions_drop: [] }} />
      )}
    </div>
  );
}
