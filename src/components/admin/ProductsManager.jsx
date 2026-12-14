import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Image } from "@/components/ui/image";
import { Plus, Pencil, Trash2, Eye, EyeOff, Star, Package, AlertTriangle, Users, Copy } from "lucide-react";
import HoldersPanel from "./HoldersPanel";
import { ModuleBar, FilterChips, SearchField, EmptyState, SkeletonList, Notice } from "@/components/admin/ui/kit";
import { unitPrice, zl } from "@/lib/productPrice";
import ProductEditor from "./ProductEditor";
import WaitlistPanel from "./WaitlistPanel";
import ReviewsPanel from "./reviews/ReviewsPanel";
import { confirmDialog, alertDialog } from "@/components/admin/ui/confirmDialog";

const LEVEL_NAMES = {
  0: "BRAMA",
  1: "PIERWSZY KROK",
  2: "PRAKTYKA",
  3: "KRĄG",
  4: "GŁĘBIA",
  5: "SPECJALNE",
};

// Porządek listy (25.11.2026): zakładki według tego, co klient widzi, a w „W sprzedaży” grupy.
const isSoon = (p) => (p.status || "dostępny") === "wkrótce";
const isHidden = (p) => !p.active || p.status === "ukryty";
// Archiwum (28.11.2026): wycofane produkty tylko w swojej zakładce — nie zaśmiecają pozostałych.
const arch = (p) => p.archiwum === true;
const TABS = [
  ["sprzedaz", "W sprzedaży", (p) => !arch(p) && !isHidden(p) && !isSoon(p)],
  ["zapowiedzi", "Zapowiedzi", (p) => !arch(p) && !isHidden(p) && isSoon(p)],
  ["pakiety", "Pakiety", (p) => !arch(p) && p.product_type === "pakiet"],
  ["ukryte", "Ukryte", (p) => !arch(p) && isHidden(p)],
  ["wszystkie", "Wszystkie", (p) => !arch(p)],
  ["archiwum", "Archiwum", arch],
];
const GROUPS = [
  ["pakiety", "Pakiety", (p) => p.product_type === "pakiet"],
  ["platne", "Książki i materiały płatne", (p) => !p.is_free && !["usluga", "karta"].includes(p.product_type)],
  ["darmowe", "Bezpłatne", (p) => p.is_free && p.product_type !== "usluga"],
  ["uslugi", "Praca indywidualna i spotkania", (p) => p.product_type === "usluga"],
  ["karty", "Karty podarunkowe", (p) => p.product_type === "karta"],
];
const priceOf = (p) => (p.price_regular != null ? Number(p.price_regular) : Number(p.price) || 0);
const groupOf = (p) => (GROUPS.find(([, , m]) => m(p)) || ["platne"])[0];
// Pakiet: stan składników i opłacalność — ostrzeżenie na liście, gdy coś się zmieniło po zapisie.
const onSale = (p) => p && p.active !== false && (p.status || "dostępny") === "dostępny";
function bundleState(p, byId) {
  const ids = Array.isArray(p.bundle_items) ? p.bundle_items.map(String) : [];
  const rows = ids.map((id) => byId.get(id));
  const issues = [];
  if (rows.some((r) => !r)) issues.push("produkt z pakietu został usunięty");
  const off = rows.filter((r) => r && !onSale(r));
  if (off.length) issues.push(`nie w sprzedaży: ${off.map((r) => r.name).join(", ")}`);
  const separately = Math.round(rows.reduce((s, r) => s + (r && !r.is_free ? unitPrice(r) : 0), 0) * 100) / 100;
  const own = unitPrice(p);
  const save = Math.round((separately - own) * 100) / 100;
  if (!p.is_free && own > 0 && rows.length && save <= 0) issues.push("pakiet nie jest tańszy niż produkty osobno");
  if (ids.length < 2) issues.push("mniej niż 2 produkty");
  return { count: ids.length, separately, save, pct: separately > 0 ? Math.round((save / separately) * 100) : 0, issues };
}
const readTab = () => { try { return localStorage.getItem("exm_admin_products_tab") || "sprzedaz"; } catch { return "sprzedaz"; } };

// Wynik produktu (28.11.2026): sprzedaż bez testów (kwota faktycznie zapłacona, po rabatach), dostęp, oceny.
const zlPaid = (n) => `${Number(n || 0).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ZŁ`;
function ProductResult({ p }) {
  const s = p.sales || {};
  const parts = [];
  if (!p.is_free || s.units) {
    parts.push(s.units ? `SPRZEDANO ${s.units} · WPŁYNĘŁO ${zlPaid(s.value)}${s.value30 ? ` (30 DNI: ${zlPaid(s.value30)})` : ""}` : "BEZ SPRZEDAŻY");
  }
  if (p.holders) parts.push(`DOSTĘP: ${p.holders} OS.`);
  if (p.rating?.n) parts.push(`OCENA ${String(p.rating.avg).replace(".", ",")} (${p.rating.n})`);
  if (!parts.length) return null;
  return <p className={`technical text-[9px] mt-1 ${s.units ? "text-emerald-400/80" : "text-foreground/35"}`}>{parts.join(" · ")}</p>;
}

export default function ProductsManager() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null | "new" | produkt
  const [busy, setBusy] = useState(false);
  const [waitlist, setWaitlist] = useState(null);
  // ?opinie=1 (z pulpitu „Opinie do sprawdzenia”) otwiera od razu moderację opinii.
  const [holders, setHolders] = useState(null);
  const [reviews, setReviews] = useState(() => { try { return new URLSearchParams(window.location.search).get("opinie") === "1"; } catch { return false; } });
  const [pending, setPending] = useState(0);
  const [notice, setNotice] = useState(""); // np. „Powiadamiam N osób z listy oczekujących"
  const [tab, setTabState] = useState(readTab);
  const [q, setQ] = useState("");
  const setTab = (t) => { setTabState(t); try { localStorage.setItem("exm_admin_products_tab", t); } catch { /* bez pamięci */ } };
  const byId = useMemo(() => new Map(products.map((p) => [String(p.id), p])), [products]);
  const counts = useMemo(() => Object.fromEntries(TABS.map(([k, , m]) => [k, products.filter(m).length])), [products]);
  const visible = useMemo(() => {
    const m = (TABS.find(([k]) => k === tab) || TABS[0])[2];
    const s = q.trim().toLowerCase();
    return products.filter(m).filter((p) => !s || [p.name, p.slug, p.subtitle].some((x) => String(x || "").toLowerCase().includes(s)));
  }, [products, tab, q]);
  // W sprzedaży: grupy (płatne od najtańszych, bezpłatne, usługi, karty); pozostałe zakładki: jedna lista A–Z.
  const sections = useMemo(() => {
    if (tab !== "sprzedaz") return [[null, null, [...visible].sort((a, b) => String(a.name).localeCompare(String(b.name), "pl"))]];
    return GROUPS.map(([k, label]) => [k, label, visible.filter((p) => groupOf(p) === k)
      .sort((a, b) => priceOf(a) - priceOf(b) || String(a.name).localeCompare(String(b.name), "pl"))]).filter(([, , l]) => l.length);
  }, [visible, tab]);

  const load = () => {
    setLoading(true);
    base44.functions
      .invoke("adminProducts", { action: "list" })
      .then((res) => setProducts(res.data.products))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
    // Licznik opinii czekających na sprawdzenie (przycisk OPINIE).
    base44.functions
      .invoke("reviewsAdmin", { action: "counts" })
      .then((r) => setPending(r.data.counts?.oczekuje || 0))
      .catch(() => setPending(0));
  };
  useEffect(load, []);

  // Komunikat po premierze produktu gaśnie sam.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 12000);
    return () => clearTimeout(t);
  }, [notice]);

  if (reviews) return <ReviewsPanel onBack={() => { setReviews(false); load(); }} />;

  if (editing !== null) {
    return (
      <ProductEditor
        product={typeof editing === "string" ? null : editing}
        preset={editing === "new-pakiet" ? { product_type: "pakiet" } : editing === "new-kurs" ? { product_type: "kurs" } : null}
        onSaved={(data) => {
          setEditing(null);
          // Premiera „wkrótce” → „dostępny”: funkcja wysyła maile w tle i mówi, ile osób obejmuje.
          if (data?.waitlist_auto > 0) setNotice(`Powiadamiam ${data.waitlist_auto} osób z listy oczekujących`);
          // Powiadomienie o nowym produkcie (2.12.2026).
          const nw = data?.nowosc?.notify;
          if (nw === "wyslano") setNotice(`Powiadomienie o nowym produkcie wysyła się do ${data.nowosc.odbiorcy} subskrybentów (Newsletter → Kampanie)`);
          else if (nw === "niedostepny") setNotice("Powiadomienie nie zostało wysłane: produkt nie jest w sprzedaży. Zaznacz je ponownie, gdy produkt będzie dostępny.");
          else if (nw === "juz") setNotice("Powiadomienie o tym produkcie było już wysłane.");
          load();
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }

  const toggleActive = async (p) => {
    setBusy(true);
    try {
      await base44.functions.invoke("adminProducts", {
        action: "save",
        product: { ...p, active: !p.active },
      });
      load();
    } catch (e) {
      alertDialog(e?.response?.data?.error || "Nie udało się zmienić widoczności.");
    } finally {
      setBusy(false);
    }
  };

  // Kopia produktu (28.11.2026): powstaje jako ukryta — do poprawienia nazwy, adresu i treści przed publikacją.
  const duplicate = async (p) => {
    if (!(await confirmDialog(`Utworzyć kopię „${p.name}”? Kopia będzie ukryta w sklepie, dopóki jej nie opublikujesz. Plik do pobrania jest wspólny z oryginałem; lekcji kursu kopia nie przenosi.`, "Utwórz kopię"))) return;
    setBusy(true);
    try {
      const r = await base44.functions.invoke("adminProducts", { action: "duplicate", id: p.id });
      await alertDialog(`Gotowe: „${r.data?.name}” (adres /skarbiec/${r.data?.slug}) — w zakładce Ukryte.`);
      load();
    } catch (e) {
      await alertDialog(e?.response?.data?.error || "Nie udało się utworzyć kopii.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p) => {
    if (!(await confirmDialog(`Usunąć produkt „${p.name}"? Tej operacji nie da się cofnąć.`))) return;
    setBusy(true);
    try {
      await base44.functions.invoke("adminProducts", { action: "delete", id: p.id });
      load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-8">
        <ModuleBar summary={loading ? "ŁADUJĘ…" : `${counts.wszystkie || 0} PRODUKTÓW · ${counts.sprzedaz || 0} W SPRZEDAŻY${counts.archiwum ? ` · ${counts.archiwum} W ARCHIWUM` : ""}`}>
          <button onClick={() => setReviews(true)} className={`btn-ghost !px-4 !py-3 ${pending ? "!border-[#C9A24A] gold-text" : ""}`} title="Opinie kupujących: moderacja i odpowiedzi">
            <Star className="h-4 w-4" /> Opinie{pending ? ` (${pending})` : ""}
          </button>
          <button onClick={() => setEditing("new-pakiet")} className="btn-ghost !px-4 !py-3" title="Kilka produktów cyfrowych w korzystniejszej cenie">
            <Package className="h-4 w-4" /> Nowy pakiet
          </button>
          <button type="button" onClick={() => setEditing("new-kurs")} className="btn-ghost !px-4 !py-3">
            <Plus className="h-4 w-4" /> Nowy kurs
          </button>
          <button onClick={() => setEditing("new")} className="btn-relic !px-5 !py-3">
            <Plus className="h-4 w-4" /> Nowy produkt
          </button>
        </ModuleBar>
      </div>
      {notice && <div className="mb-6"><Notice>{notice}</Notice></div>}
      {loading ? (
        <SkeletonList h="h-20" />
      ) : products.length === 0 ? (
        <EmptyState action={<button onClick={() => setEditing("new")} className="btn-relic !px-5 !py-3"><Plus className="h-4 w-4" /> Nowy produkt</button>}>
          Nie ma jeszcze produktów. Dodaj pierwszy.
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-col gap-4 mb-6 lg:flex-row lg:items-center lg:justify-between">
            <FilterChips items={TABS.map(([k, label]) => [k, label, counts[k] || 0])} value={tab} onChange={setTab} label="Widok produktów" />
            <SearchField value={q} onChange={setQ} placeholder="Szukaj po nazwie" label="Szukaj produktu" className="lg:w-72" />
          </div>
          {visible.length === 0 ? (
            <EmptyState>
              {q ? "Nic nie pasuje do wyszukiwania." : tab === "pakiety" ? "Nie ma jeszcze pakietów. Kliknij „Nowy pakiet”, żeby połączyć kilka produktów w korzystniejszej cenie." : tab === "zapowiedzi" ? "Brak zapowiedzi." : tab === "ukryte" ? "Nic nie jest ukryte." : tab === "archiwum" ? "Archiwum jest puste. Produkt przenosisz tu w edycji: Stan w sklepie → Archiwum." : "Brak produktów w tej zakładce."}
            </EmptyState>
          ) : (
            <div className="space-y-8">
              {sections.map(([k, label, list]) => (
                <section key={k || "lista"} aria-label={label || undefined}>
                  {label && (
                    <div className="flex items-baseline justify-between mb-3">
                      <h3 className="technical text-[10px] gold-text">{label.toUpperCase()}</h3>
                      <span className="technical text-[9px] text-foreground/40">{list.length}</span>
                    </div>
                  )}
                  <div className="border hairline divide-y divide-[#3D3D3F]/40">
                    {list.map((p) => (
            <div key={p.id} className="flex items-center gap-4 p-4 hover:bg-[#0F0F10] transition-colors">
              <div className="w-14 h-14 border hairline flex-shrink-0 overflow-hidden bg-[#0F0F10]">
                {p.image_url && <Image src={p.image_url} className="w-full h-full" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <p className="text-sm truncate">{p.name}</p>
                  {arch(p) ? <span className="technical text-[8px] px-2 py-0.5 border hairline text-foreground/40 shrink-0">ARCHIWUM</span>
                    : isHidden(p) ? <span className="technical text-[8px] px-2 py-0.5 border hairline text-foreground/50 shrink-0">UKRYTY</span>
                    : isSoon(p) ? <span className="technical text-[8px] px-2 py-0.5 border border-[#C9A24A]/40 gold-text shrink-0">ZAPOWIEDŹ</span>
                    : <span className="technical text-[8px] px-2 py-0.5 border border-emerald-500/40 text-emerald-400 shrink-0">W SPRZEDAŻY</span>}
                </div>
                <p className="technical text-[9px] text-foreground/40 mt-1">
                  {LEVEL_NAMES[p.level] || "BEZ POZIOMU"} ·{" "}
                  {p.is_free
                    ? "BEZPŁATNE"
                    : p.price_regular != null
                    ? `${p.price_regular} ZŁ`
                    : p.price === 0
                    ? "BEZPŁATNE"
                    : `${p.price} ZŁ`}
                  {p.seats ? ` · ${p.seats.sold} / ${p.seats.capacity} MIEJSC` : ""}
                </p>
                <ProductResult p={p} />
                {p.product_type === "pakiet" && (() => {
                  const b = bundleState(p, byId);
                  return (
                    <>
                      <p className="technical text-[9px] text-foreground/50 mt-1">
                        PAKIET · {b.count} PROD. · OSOBNO {zl(b.separately).toUpperCase()}
                        {b.save > 0 ? <span className="text-emerald-400"> · TANIEJ O {zl(b.save).toUpperCase()} ({b.pct}%)</span> : ""}
                        {p.bez_kodow ? " · BEZ KODÓW" : ""}
                      </p>
                      {b.issues.length > 0 && !isHidden(p) && (
                        <p className="flex items-start gap-1.5 text-[11px] text-red-300 mt-1">
                          <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-px" /> Sprawdź pakiet: {b.issues.join("; ")}.
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
              {p.holders > 0 && (
                <button onClick={() => setHolders(p)} className="technical text-[9px] px-3 py-2 border hairline text-foreground/70 hover:gold-text hover:border-[#C9A24A]/40 whitespace-nowrap inline-flex items-center gap-1.5" title="Kto ma ten produkt: lista, CSV, wiadomość w koncie">
                  <Users className="h-3.5 w-3.5" /> {p.holders}
                </button>
              )}
              {p.waitlist_count > 0 && (
                <button onClick={() => setWaitlist(p)} className="technical text-[9px] px-3 py-2 border border-[#C9A24A]/40 gold-text hover:bg-[#C9A24A]/10 whitespace-nowrap" title="Lista oczekujących: podgląd, CSV, powiadomienie o premierze">
                  LISTA {p.waitlist_count}
                </button>
              )}
              {!arch(p) && <button
                onClick={() => toggleActive(p)}
                disabled={busy}
                title={p.active ? "Ukryj w sklepie" : "Pokaż w sklepie"}
                className={`technical text-[9px] px-3 py-2 border transition-colors ${
                  p.active
                    ? "border-[#C9A24A]/50 gold-text hover:bg-[#C9A24A]/10"
                    : "hairline text-foreground/40 hover:text-foreground"
                }`}
              >
                {p.active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>}
              <button onClick={() => setEditing(p)} className="text-foreground/50 hover:gold-text transition-colors p-2" aria-label="Edytuj">
                <Pencil className="h-4 w-4" />
              </button>
              <button onClick={() => duplicate(p)} disabled={busy} className="text-foreground/40 hover:gold-text transition-colors p-2" aria-label="Utwórz kopię" title="Utwórz kopię">
                <Copy className="h-4 w-4" />
              </button>
              <button
                onClick={() => remove(p)}
                disabled={busy}
                className="text-foreground/40 hover:blood-text transition-colors p-2"
                aria-label="Usuń"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
      {holders && <HoldersPanel product={holders} onClose={() => setHolders(null)} />}
      {waitlist && <WaitlistPanel product={waitlist} onClose={() => { setWaitlist(null); load(); }} />}
    </div>
  );
}