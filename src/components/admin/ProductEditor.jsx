import React, { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Image } from "@/components/ui/image";
import ReleaseFields from "@/components/admin/ReleaseFields";
import { ArrowLeft, Plus, Trash2, Upload } from "lucide-react";
import RichTextEditor from "./RichTextEditor";
import ProductAccessFields from "./ProductAccessFields";
import BundleItemsPicker from "./BundleItemsPicker";
import LessonsManager from "./course/LessonsManager";
import CourseKitPanel from "./course/kit/CourseKitPanel";
import PriceSteps from "./PriceSteps";
import ProductPricePlan from "./ProductPricePlan";
import CoverAiButton from "./CoverAiButton";
import { HIGHLIGHT_OPTIONS, HIGHLIGHT_HINT, newUntil } from "@/lib/productHighlight";
import { makeBundleCover } from "@/lib/bundleCover";
import { warsawToday, zl } from "@/lib/productPrice";

const CATEGORIES = ["ebook", "warsztat", "mentoring", "mastermind", "retreat", "darmowe"];
const LEVELS = [
  { value: 0, label: "0 — Brama (za darmo)" },
  { value: 1, label: "1 — Pierwszy krok" },
  { value: 2, label: "2 — Praktyka" },
  { value: 3, label: "3 — Krąg" },
  { value: 4, label: "4 — Głębia" },
  { value: 5, label: "5 — Specjalne" },
];
const STAGES = ["Śmierć", "Próg", "Powrót", "Inny", "Wszystkie"];
const FORMS = ["Czytam", "Słucham", "Oglądam", "Uczestniczę", "Idę głęboko"];
// Jeden wybór stanu (28.11.2026) zamiast „STATUS” + „WIDOCZNY W SKLEPIE”. Zapis: active, status, archiwum.
const STATES = [
  ["sprzedaz", "W sprzedaży", "Widoczny w Skarbcu, można kupić."],
  ["zapowiedz", "Zapowiedź", "Widoczny w Skarbcu jako zapowiedź z datą premiery; zapisy na listę oczekujących."],
  ["ukryty", "Ukryty", "Niewidoczny w Skarbcu i nie do kupienia. Klienci, którzy go mają, zachowują dostęp."],
  ["archiwum", "Archiwum", "Wycofany na stałe: niewidoczny w sklepie i schowany z list panelu (zakładka Archiwum). Klienci zachowują dostęp."],
];
const stateOf = (f) => (f.archiwum ? "archiwum" : !f.active || f.status === "ukryty" ? "ukryty" : f.status === "wkrótce" ? "zapowiedz" : "sprzedaz");
const STATE_FIELDS = {
  sprzedaz: () => ({ active: true, status: "dostępny", archiwum: false }),
  zapowiedz: () => ({ active: true, status: "wkrótce", archiwum: false }),
  ukryty: (f) => ({ active: false, archiwum: false, status: f.status === "ukryty" ? "dostępny" : f.status }),
  archiwum: (f) => ({ active: false, archiwum: true, status: f.status === "ukryty" ? "dostępny" : f.status }),
};
const AUDIENCES = ["Mężczyzna", "Kobieta", "Ojciec", "Matka", "Mąż", "Żona", "Lider"];

const inputCls =
  "w-full bg-transparent border hairline px-4 py-3 focus:border-[#C9A24A] focus:outline-none transition-colors";
const selectCls = `${inputCls} bg-[#0A0A0B]`;
const labelCls = "technical text-[10px] text-foreground/50 block mb-2";

const toLocalInput = (iso) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const formatPriceDate = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString("pl-PL", { day: "numeric", month: "long", timeZone: "Europe/Warsaw" });

export default function ProductEditor({ product, preset, onSaved, onCancel }) {
  const [form, setForm] = useState({
    name: product?.name || "",
    slug: product?.slug || "",
    // Drabina Skarbca
    level: product?.level != null ? String(product.level) : "1",
    stage: product?.stage || "Wszystkie",
    form: product?.form || "",
    audience_tags: Array.isArray(product?.audience_tags) ? product.audience_tags : [],
    status: product?.status || "dostępny",
    release_at: product?.release_at ? toLocalInput(product.release_at) : "",
    release_note: product?.release_note || "",
    // Karta w Skarbcu
    promise: product?.promise || "",
    for_whom: product?.for_whom || "",
    format_details: product?.format_details || "",
    button_label: product?.button_label || "",
    checkout_url: product?.checkout_url || "",
    next_step: product?.next_step || "",
    is_featured: !!product?.is_featured,
    show_home: !!product?.show_home,
    wyroznienie: product?.wyroznienie || "auto",
    sort_order: product?.sort_order != null ? String(product.sort_order) : "",
    cover_image: product?.cover_image || "",
    file_url: product?.file_url || "",
    product_type: product?.product_type || preset?.product_type || "pdf",
    // Pakiet: nowy pakiet domyślnie bez kodów rabatowych (decyzja 26.11.2026).
    bez_kodow: product ? !!product.bez_kodow : preset?.product_type === "pakiet",
    access_months: product?.access_months != null ? String(product.access_months) : "",
    capacity: product?.capacity != null ? String(product.capacity) : "",
    private_file_uri: product?.private_file_uri || "",
    private_file_name: product?.private_file_name || "",
    bundle_items: Array.isArray(product?.bundle_items) ? product.bundle_items : [],
    // Ceny
    price_policy: product?.price_policy || null,
    price_start: product?.price_start != null ? String(product.price_start) : "",
    price_regular: product?.price_regular != null ? String(product.price_regular) : "",
    promo_end_date: product?.promo_end_date || "",
    price_options: Array.isArray(product?.price_options) ? product.price_options.join(", ") : "",
    price_steps: Array.isArray(product?.price_steps) ? product.price_steps.map((s) => ({ do: s.do || "", cena: s.cena != null ? String(s.cena) : "" })) : [],
    is_free: !!product?.is_free,
    // Pola klasyczne (strona produktu, koszyk)
    price: product != null && product.price != null ? String(product.price) : "0",
    old_price: product?.old_price != null ? String(product.old_price) : "",
    category: product?.category || "ebook",
    subtitle: product?.subtitle || "",
    description: product?.description || "",
    long_description: product?.long_description || "",
    image_url: product?.image_url || "",
    gallery: Array.isArray(product?.gallery) ? product.gallery : [],
    details: Array.isArray(product?.details) ? product.details : [],
    format: product?.format || "",
    duration: product?.duration || "",
    spots: product?.spots || "",
    active: product ? product.active !== false : preset?.product_type !== "kurs",
    archiwum: product?.archiwum === true,
    seria: product?.seria || "",
    powiadom_nowosc: false,
  });
  const [detailInput, setDetailInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState([]); // produkty z wyboru składników (okładka pakietu przy zapisie)

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value,
    ...(!pid && key === "product_type" && value === "kurs" && f.product_type !== "kurs" ? STATE_FIELDS.ukryty(f) : {}),
  }));
  const toggleTag = (tag) =>
    setForm((f) => ({
      ...f,
      audience_tags: f.audience_tags.includes(tag)
        ? f.audience_tags.filter((t) => t !== tag)
        : [...f.audience_tags, tag],
    }));

  const upload = async (e, key) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      set(key, file_url);
    } catch {
      setError("Nie udało się wgrać zdjęcia.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const uploadGallery = async (e) => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    setUploading(true);
    setError("");
    try {
      const urls = [];
      for (const file of files.slice(0, 6)) {
        const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
        urls.push(file_url);
      }
      setForm((f) => ({ ...f, gallery: [...f.gallery, ...urls] }));
    } catch {
      setError("Nie udało się wgrać zdjęć.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const addDetail = () => {
    const v = detailInput.trim();
    if (!v) return;
    setForm((f) => ({ ...f, details: [...f.details, v] }));
    setDetailInput("");
  };

  // Nowy kurs: „Zapisz i dodaj lekcje” zapisuje produkt i zostaje w edytorze z sekcją lekcji.
  const [savedId, setSavedId] = useState(null);
  const pid = product?.id || savedId;
  const programSection = useRef(null);
  useEffect(() => {
    if (!savedId || form.product_type !== "kurs") return;
    const area = programSection.current;
    area?.scrollIntoView({ block: "start" });
    area?.focus({ preventScroll: true });
  }, [savedId, form.product_type]);
  const today = warsawToday();
  const regular = Number(form.price_regular === "" ? form.price : form.price_regular);
  const priceSchedule = form.price_steps.filter((step) => step.do && step.cena !== "")
    .sort((a, b) => a.do.localeCompare(b.do));
  const activeStep = priceSchedule.find((step) => step.do >= today);
  const hasTimedPrice = form.price_start !== "" || !!form.promo_end_date;
  const timedPriceActive = !priceSchedule.length && form.price_start !== "" && form.promo_end_date >= today;
  const currentPrice = priceSchedule.length ? Number(activeStep?.cena ?? regular)
    : timedPriceActive ? Number(form.price_start) : regular;
  const priceChanged = !product || ["price_start", "price_regular", "promo_end_date", "price"].some(
    (field) => String(product[field] ?? (field === "price" ? 0 : "")) !== String(form[field]),
  );
  const priceIssue = !form.is_free && !priceSchedule.length && hasTimedPrice
    ? form.price_start === "" || !form.promo_end_date
      ? "Uzupełnij cenę promocyjną i datę albo wyczyść oba pola."
      : (form.promo_end_date >= today || priceChanged) && !(Number(form.price_start) > 0 && Number(form.price_start) < regular)
        ? "Cena promocyjna musi być dodatnia i niższa od ceny regularnej."
        : priceChanged && form.promo_end_date < today ? "Wybierz dzisiejszą lub późniejszą datę zakończenia." : ""
    : "";

  const save = async (stay = false) => {
    setError("");
    if (priceIssue && priceChanged) { setError(priceIssue); return; }
    if (!form.name.trim()) {
      setError("Produkt musi mieć nazwę.");
      return;
    }
    if (form.product_type === "pakiet" && (form.bundle_items || []).length < 2) {
      setError("Pakiet: wybierz co najmniej 2 produkty.");
      return;
    }
    setSaving(true);
    try {
      // Pakiet bez własnej okładki: okładka z okładek produktów (gdy się nie uda — zapis i tak przechodzi).
      const extra = {};
      if (form.product_type === "pakiet" && !form.image_url && !form.cover_image) {
        try {
          const ids = (form.bundle_items || []).map(String);
          const rows = ids.map((id) => catalog.find((p) => String(p.id) === id)).filter(Boolean);
          if (rows.length) {
            const file = await makeBundleCover(rows, form.name);
            const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
            extra.image_url = file_url;
            extra.cover_image = file_url;
            setForm((f) => ({ ...f, ...extra }));
          }
        } catch {
          /* bez okładki — można ją dodać później */
        }
      }
      const res = await base44.functions.invoke("adminProducts", {
        action: "save",
        product: {
          ...form,
          ...extra,
          id: pid || undefined,
          price: Number(form.price) || 0,
          old_price: form.old_price === "" ? null : Number(form.old_price),
          price_start: form.price_start === "" ? null : Number(form.price_start),
          price_regular: form.price_regular === "" ? null : Number(form.price_regular),
          price_steps: form.price_steps.filter((s) => s.do || s.cena !== "").map((s) => ({ do: s.do, cena: s.cena === "" ? null : Number(s.cena) })),
          release_at: form.release_at ? new Date(form.release_at).toISOString() : null,
          level: form.level === "" ? null : Number(form.level),
          sort_order: form.sort_order === "" ? null : Number(form.sort_order),
        },
      });
      if (stay === true && res.data?.id) { setSavedId(res.data.id); return; }
      onSaved(res.data || {});
    } catch (err) {
      setError(err?.response?.data?.error || "Nie udało się zapisać produktu.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <button
        onClick={savedId ? () => onSaved({}) : onCancel}
        className="technical text-[10px] text-foreground/40 hover:gold-text flex items-center gap-2 transition-colors mb-8"
      >
        <ArrowLeft className="h-3 w-3" /> POWRÓT DO LISTY
      </button>

      <h2 className="relic-heading text-3xl mb-2">
        {form.product_type === "kurs" ? (pid ? "Edytuj kurs" : "Nowy kurs") : form.product_type === "pakiet" ? (product ? "Edytuj pakiet" : "Nowy pakiet") : product ? "Edytuj produkt" : "Nowy produkt"}
      </h2>
      {/* Historia tego produktu (28.11.2026): zmiany zapisują się w Historii zmian. */}
      {product?.name ? <a href={`/admin/historia?q=${encodeURIComponent(product.name)}`} className="inline-block text-xs text-foreground/50 hover:gold-text underline-offset-4 hover:underline mb-10">Historia zmian tego produktu →</a> : <div className="mb-8" />}

      {/* ===== DRABINA POWROTU ===== */}
      <p className="technical text-[10px] gold-text mb-6">DRABINA POWROTU</p>
      <div className="grid md:grid-cols-2 gap-8 mb-10">
        <div>
          <label className={labelCls} htmlFor="exm-product-name">NAZWA *</label>
          <input id="exm-product-name" value={form.name} onChange={(e) => set("name", e.target.value)} className={inputCls} />
          {form.product_type === "kurs" && !pid && (
            <div className="mt-3 space-y-2">
              <button type="button" disabled={saving || !form.name.trim()} onClick={() => save(true)} className="btn-relic !px-4 !py-2 text-[12px] disabled:opacity-50">
                {saving ? "Zapisuję…" : "Zapisz i przejdź do programu"}
              </button>
              {error && <p role="alert" className="text-xs text-[#E8C547]">{error}</p>}
            </div>
          )}
        </div>
        <div>
          <label className={labelCls}>ADRES (SLUG) — puste = automatycznie z nazwy</label>
          <input
            value={form.slug}
            onChange={(e) => set("slug", e.target.value)}
            className={`${inputCls} font-mono text-sm`}
            placeholder="np. wracam-inny"
          />
        </div>
        <div>
          <label className={labelCls}>POZIOM DRABINY</label>
          <select
            value={form.level}
            onChange={(e) => set("level", e.target.value)}
            className={selectCls}
          >
            {LEVELS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>STAN W SKLEPIE</label>
          <select value={stateOf(form)} onChange={(e) => setForm((f) => ({ ...f, ...STATE_FIELDS[e.target.value](f) }))} className={selectCls}>
            {STATES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <p className="text-[11px] text-foreground/45 mt-2">{STATES.find(([k]) => k === stateOf(form))?.[2]}</p>
        </div>
        {stateOf(form) === "zapowiedz" && (
          <ReleaseFields form={form} set={set} labelCls={labelCls} inputCls={inputCls} />
        )}
        <div>
          <label className={labelCls}>ETAP</label>
          <select value={form.stage} onChange={(e) => set("stage", e.target.value)} className={selectCls}>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>FORMA</label>
          <select value={form.form} onChange={(e) => set("form", e.target.value)} className={selectCls}>
            <option value="">— brak —</option>
            {FORMS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mb-10">
        <label className={labelCls}>DLA KOGO (TAGI ODBIORCY)</label>
        <div className="flex flex-wrap gap-2">
          {AUDIENCES.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => toggleTag(a)}
              className={`technical text-[9px] px-3 py-1.5 border transition-colors ${
                form.audience_tags.includes(a)
                  ? "border-[#C9A24A] gold-text bg-[#C9A24A]/10"
                  : "hairline text-foreground/40 hover:text-foreground/70"
              }`}
            >
              {a.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* ===== KARTA W SKARBCU ===== */}
      <p className="technical text-[10px] gold-text mb-6">KARTA W SKARBCU</p>
      <div className="grid md:grid-cols-2 gap-8 mb-6">
        <div className="md:col-span-2">
          <label className={labelCls}>OBIETNICA (1 ZDANIE NA KARTĘ)</label>
          <input value={form.promise} onChange={(e) => set("promise", e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>DLA KOGO (1 LINIA, „Dla…")</label>
          <input value={form.for_whom} onChange={(e) => set("for_whom", e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>FORMAT I OBJĘTOŚĆ (np. „PDF, 60 stron")</label>
          <input
            value={form.format_details}
            onChange={(e) => set("format_details", e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>PRZYCISK (np. „Zacznij czytać")</label>
          <input
            value={form.button_label}
            onChange={(e) => set("button_label", e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>LINK DO PŁATNOŚCI / ZAPISU (zostaw puste, jeśli brak)</label>
          <input
            value={form.checkout_url}
            onChange={(e) => set("checkout_url", e.target.value)}
            className={`${inputCls} font-mono text-sm`}
            placeholder="np. https://… albo /powrot"
          />
        </div>
        <div>
          <label className={labelCls}>NASTĘPNY KROK („Następny krok: …")</label>
          <input value={form.next_step} onChange={(e) => set("next_step", e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>KOLEJNOŚĆ SORTOWANIA (liczba)</label>
          <input
            type="number"
            value={form.sort_order}
            onChange={(e) => set("sort_order", e.target.value)}
            className={`${inputCls} font-mono`}
          />
        </div>
        <div>
          <label className={labelCls}>WYRÓŻNIENIE NA KARCIE</label>
          <select
            value={form.wyroznienie}
            onChange={(e) => set("wyroznienie", e.target.value)}
            className={selectCls}
          >
            {HIGHLIGHT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-foreground/50 mt-2 leading-relaxed">{HIGHLIGHT_HINT}</p>
          {form.wyroznienie === "nowosc" && (
            <p className="text-[11px] gold-text mt-1">
              {product?.wyroznienie === "nowosc" && newUntil(product)
                ? `Nowość widoczna do ${newUntil(product).toLocaleDateString("pl-PL", { day: "numeric", month: "long" })}.`
                : "Po zapisaniu: Nowość przez 30 dni od dziś."}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-col sm:flex-row gap-6 mb-10">
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={form.is_featured}
            onChange={(e) => set("is_featured", e.target.checked)}
            className="accent-[#C9A24A] w-4 h-4"
          />
          <span className="technical text-[10px] text-foreground/60">WYRÓŻNIONY (DUŻA KARTA)</span>
        </label>
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={form.show_home}
            onChange={(e) => set("show_home", e.target.checked)}
            className="accent-[#C9A24A] w-4 h-4"
          />
          <span className="technical text-[10px] text-foreground/60">POKAŻ NA STRONIE GŁÓWNEJ</span>
        </label>
      </div>

      {/* Seria (2.12.2026): ta sama nazwa = jedna seria w Skarbcu (filtr serii i link na stronie produktu). */}
      <div className="mb-8 max-w-md">
        <label className={labelCls}>SERIA (OPCJONALNIE)</label>
        <input value={form.seria} onChange={(e) => set("seria", e.target.value)} maxLength={80}
          placeholder="np. Wracam jako…" list="exm-serie"
          className="w-full bg-transparent border hairline px-4 py-3 focus:border-[#C9A24A] focus:outline-none" />
        <datalist id="exm-serie">{[...new Set((catalog || []).map((p) => p.seria).filter(Boolean))].map((s) => <option key={s} value={s} />)}</datalist>
        <p className="text-xs text-foreground/45 mt-2">Produkty z tą samą nazwą serii Skarbiec pokaże razem. Puste = bez serii.</p>
      </div>

      {/* Powiadomienie o nowym produkcie (2.12.2026): raz na produkt, do wszystkich aktywnych subskrybentów Listów. */}
      <div className="mb-10 border hairline p-4 max-w-2xl">
        {product?.powiadom_nowosc_at ? (
          <p className="text-sm text-foreground/60">Powiadomienie o tym produkcie wysłano {new Date(product.powiadom_nowosc_at).toLocaleString("pl-PL")}.</p>
        ) : (
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" checked={form.powiadom_nowosc} onChange={(e) => set("powiadom_nowosc", e.target.checked)} className="accent-[#C9A24A] w-4 h-4 mt-1" />
            <span className="text-sm text-foreground/70 leading-relaxed">
              <span className="technical text-[10px] gold-text block mb-1">POWIADOM SUBSKRYBENTÓW O NOWYM PRODUKCIE</span>
              Po zapisaniu wszyscy aktywni subskrybenci Listów dostaną mail o tym produkcie z osobistym kodem −25% tylko na ten produkt,
              ważnym 7 dni (przy bezpłatnym — sama informacja). Wysyłka rusza tylko, gdy produkt jest w sprzedaży; idzie raz na produkt,
              w ciągu kilku minut, partiami. Kampania pojawi się w Newsletter → Kampanie.
            </span>
          </label>
        )}
      </div>

      <section className="mb-6" aria-labelledby="product-prices">
        <h3 id="product-prices" className="technical text-[10px] gold-text mb-5">CENY I PROMOCJE</h3>
        <div className="grid md:grid-cols-3 gap-5">
          <label>
            <span className={labelCls}>Cena regularna (zł)</span>
            <input type="number" min="0" step="0.01" value={form.price_regular === "" ? form.price : form.price_regular}
              onChange={(e) => setForm((f) => ({ ...f, price_regular: e.target.value, price: e.target.value }))}
              className={`${inputCls} font-mono`} />
          </label>
          <label>
            <span className={labelCls}>Cena promocyjna (zł)</span>
            <input type="number" min="0" step="0.01" value={form.price_start}
              onChange={(e) => setForm((f) => ({ ...f, price_start: e.target.value, promo_end_date: e.target.value ? f.promo_end_date : "" }))}
              disabled={priceSchedule.length > 0} placeholder="Opcjonalna" className={`${inputCls} font-mono disabled:opacity-50`} />
          </label>
          <label>
            <span className={labelCls}>Promocja do</span>
            <input type="date" value={form.promo_end_date} onChange={(e) => set("promo_end_date", e.target.value)}
              disabled={priceSchedule.length > 0} className={`${inputCls} font-mono disabled:opacity-50`} />
          </label>
        </div>
        {priceSchedule.length > 0 && <p className="mt-3 text-xs text-foreground/65">Obowiązuje drabinka cen z ustawień zaawansowanych.</p>}
        <p className="mt-4 text-sm text-foreground/75" aria-live="polite">
          {form.is_free ? "Bezpłatnie" : currentPrice > 0 ? `Cena w koszyku ${zl(currentPrice)}` : "Cena do ustalenia"}
          {!form.is_free && timedPriceActive && <> · po {formatPriceDate(form.promo_end_date)} cena regularna {zl(regular)}</>}
          {!form.is_free && activeStep && <> · do {formatPriceDate(activeStep.do)}, potem {zl(priceSchedule[priceSchedule.indexOf(activeStep) + 1]?.cena ?? regular)}</>}
        </p>
        <p className="mt-2 text-xs text-foreground/55">Termin obowiązuje do końca dnia w Polsce. Cenę odniesienia sklep oblicza z historii sprzedaży.</p>
        {priceIssue && <p className="mt-2 text-xs text-[#E8C547]" role="status">{priceIssue}</p>}
      </section>
      {form.product_type === "karta" && (
        <div className="mb-8">
          <label className={labelCls}>KWOTY KARTY PODARUNKOWEJ (ZŁ, PO PRZECINKU)</label>
          <input value={form.price_options} onChange={(e) => set("price_options", e.target.value)} placeholder="97, 197, 497" className={`${inputCls} font-mono`} />
          <p className="text-[11px] text-foreground/50 mt-1">Klient wybiera kwotę na stronie karty i może dopisać imię obdarowanego oraz jedno zdanie. Puste pole = jedna kwota z ceny produktu.</p>
        </div>
      )}
      {!form.is_free && form.product_type !== "karta" && <ProductPricePlan form={form} productId={pid} onChange={(plan) => set("price_policy", plan)} inputCls={inputCls} labelCls={labelCls} />}
      <details className="mb-6 border hairline">
        <summary className="cursor-pointer p-4 text-sm">Ustawienia zaawansowane cen</summary>
        <PriceSteps value={form.price_steps} onChange={(v) => set("price_steps", v)} regular={String(regular)} inputCls={inputCls} labelCls={labelCls} />
      </details>
      <div className="flex flex-col sm:flex-row gap-6 mb-10">
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={form.is_free}
            onChange={(e) => set("is_free", e.target.checked)}
            className="accent-[#C9A24A] w-4 h-4"
          />
          <span className="technical text-[10px] text-foreground/60">BEZPŁATNE</span>
        </label>
      </div>

      {/* ===== OKŁADKA ===== */}
      <p className="technical text-[10px] gold-text mb-6">OKŁADKA W SKARBCU</p>
      <div className="mb-10">
        <div className="flex gap-4 items-start">
          <div className="w-28 h-28 border hairline flex-shrink-0 overflow-hidden">
            {form.cover_image ? (
              <Image src={form.cover_image} className="w-full h-full" />
            ) : (
              <div className="w-full h-full bg-[#0F0F10]" />
            )}
          </div>
          <div className="flex-1 space-y-3">
            <label className="btn-ghost cursor-pointer !px-4 !py-2 text-[10px]">
              <Upload className="h-3.5 w-3.5" /> {uploading ? "Wgrawam..." : "Wgraw z urządzenia"}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => upload(e, "cover_image")} />
            </label>
            {form.category !== "ebook" && <CoverAiButton form={form} onDone={(url) => set("cover_image", url)} />}
            {form.cover_image && (
              <button
                onClick={() => set("cover_image", "")}
                className="technical text-[10px] text-foreground/40 hover:blood-text transition-colors"
              >
                USUŃ OKŁADKĘ
              </button>
            )}
          </div>
        </div>
      </div>

      <ProductAccessFields form={form} set={set} />
      {form.product_type === "pakiet" && <BundleItemsPicker form={form} set={set} onProducts={setCatalog} />}
      {["wideo", "kurs", "zestaw"].includes(form.product_type) && (
        pid ? (form.product_type === "kurs" ? <div ref={programSection} tabIndex={-1} aria-label="Program kursu" className="scroll-mt-24 outline-none"><CourseKitPanel key={pid} productId={pid} /></div> : <LessonsManager key={pid} productId={pid} />) : form.product_type !== "kurs" && (
          <div className="mb-10 space-y-3">
            <p className="technical text-[10px] gold-text">LEKCJE / WIDEO</p>
            <p className="text-sm text-foreground/50">Lekcje dodasz po pierwszym zapisie produktu. Ustaw stan „Ukryty”, jeśli kurs nie ma się jeszcze pojawić w Skarbcu.</p>
            <button type="button" onClick={() => save(true)} disabled={saving} className="btn-relic !px-4 !py-2 text-[12px]">
              {saving ? "Zapisuję..." : form.product_type === "zestaw" ? "Zapisz i dodaj nagrania" : "Zapisz i dodaj lekcje"}
            </button>
            {error && <p className="text-xs text-[#E8C547]">{error}</p>}
          </div>
        )
      )}

      {/* ===== PLIK DO POBRANIA ===== */}
      <p className="technical text-[10px] gold-text mb-6">PLIK DO POBRANIA (BEZPŁATNE MATERIAŁY)</p>
      <div className="mb-10 space-y-3">
        <label className="btn-ghost cursor-pointer !px-4 !py-2 text-[10px]">
          <Upload className="h-3.5 w-3.5" /> {uploading ? "Wgrawam..." : "Wgraw plik"}
          <input
            type="file"
            className="hidden"
            accept=".pdf,.epub,.mobi,.zip"
            onChange={(e) => upload(e, "file_url")}
          />
        </label>
        {form.file_url && (
          <div className="flex items-center gap-4 flex-wrap">
            <span className="font-mono text-xs text-foreground/50 break-all">{form.file_url}</span>
            <button
              onClick={() => set("file_url", "")}
              className="technical text-[10px] text-foreground/40 hover:blood-text transition-colors"
            >
              USUŃ PLIK
            </button>
          </div>
        )}
        <p className="text-xs text-foreground/40 leading-relaxed max-w-xl">
          Plik nie jest dostępny do pobrania na stronie — po złożeniu zamówienia bezpłatnego
          materiału trafia do e-maila z linkiem do pobrania.
        </p>
      </div>

      {/* ===== STRONA PRODUKTU (POLA KLASYCZNE) ===== */}
      <p className="technical text-[10px] gold-text mb-6">STRONA PRODUKTU /PRODUKT/SLUG</p>
      <div className="grid md:grid-cols-3 gap-8 mb-8">
        <div>
          <label className={labelCls}>PODKATEGORIA / PODTYTUŁ</label>
          <input value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>KATEGORIA</label>
          <select value={form.category} onChange={(e) => set("category", e.target.value)} className={selectCls}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-10">
        <label className={labelCls}>KRÓTKI OPIS (LEAD)</label>
        <textarea
          rows={3}
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          className={`${inputCls} resize-none`}
        />
      </div>

      <div className="mb-10">
        <label className={labelCls}>PEŁNY OPIS — EDYTOR ROZBUDOWANEGO TEKSTU</label>
        <RichTextEditor
          value={form.long_description}
          onChange={(v) => set("long_description", v)}
          placeholder="Pełny opis produktu — nagłówki, listy, linki, formatowanie..."
        />
      </div>

      <div className="grid md:grid-cols-2 gap-8 mb-10">
        <div>
          <label className={labelCls}>ZDJĘCIE GŁÓWNE (STRONA PRODUKTU)</label>
          <div className="flex gap-4 items-start">
            <div className="w-28 h-28 border hairline flex-shrink-0 overflow-hidden">
              {form.image_url ? (
                <Image src={form.image_url} className="w-full h-full" />
              ) : (
                <div className="w-full h-full bg-[#0F0F10]" />
              )}
            </div>
            <div className="flex-1 space-y-3">
              <label className="btn-ghost cursor-pointer !px-4 !py-2 text-[10px]">
                <Upload className="h-3.5 w-3.5" /> {uploading ? "Wgrawam..." : "Wgraw z urządzenia"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => upload(e, "image_url")} />
              </label>
              {form.image_url && (
                <button
                  onClick={() => set("image_url", "")}
                  className="technical text-[10px] text-foreground/40 hover:blood-text transition-colors"
                >
                  USUŃ ZDJĘCIE
                </button>
              )}
            </div>
          </div>
        </div>
        <div>
          <label className={labelCls}>GALERIA (MOŻESZ WGRAĆ KILKA)</label>
          <div className="grid grid-cols-4 gap-2 mb-3">
            {form.gallery.map((url, i) => (
              <div key={i} className="relative aspect-square border hairline group">
                <Image src={url} className="w-full h-full" />
                <button
                  onClick={() => set("gallery", form.gallery.filter((_, idx) => idx !== i))}
                  className="absolute top-1 right-1 p-1 bg-[#0A0A0B]/80 text-foreground/60 hover:blood-text transition-colors"
                  aria-label="Usuń"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <label className="btn-ghost cursor-pointer !px-4 !py-2 text-[10px]">
            <Upload className="h-3.5 w-3.5" /> {uploading ? "Wgrawam..." : "Dodaj zdjęcia"}
            <input type="file" accept="image/*" multiple className="hidden" onChange={uploadGallery} />
          </label>
        </div>
      </div>

      <div className="mb-10">
        <label className={labelCls}>SZCZEGÓŁY (CO DOSTAJE KUPOWĄCY)</label>
        <div className="flex gap-3 mb-4">
          <input
            value={detailInput}
            onChange={(e) => setDetailInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addDetail())}
            className={inputCls}
            placeholder="Np. 8 rozdziałów PDF"
          />
          <button onClick={addDetail} className="btn-ghost !px-4">
            <Plus className="h-4 w-4" />
          </button>
        </div>
        {form.details.length > 0 && (
          <ul className="space-y-2">
            {form.details.map((d, i) => (
              <li key={i} className="flex items-center justify-between gap-4 border hairline px-4 py-2">
                <span className="text-sm text-foreground/70">{d}</span>
                <button
                  onClick={() => set("details", form.details.filter((_, idx) => idx !== i))}
                  className="text-foreground/40 hover:blood-text transition-colors"
                  aria-label="Usuń"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid md:grid-cols-3 gap-8 mb-10">
        <div>
          <label className={labelCls}>FORMAT</label>
          <input
            value={form.format}
            onChange={(e) => set("format", e.target.value)}
            className={inputCls}
            placeholder="np. PDF + audio"
          />
        </div>
        <div>
          <label className={labelCls}>CZAS TRWANIA</label>
          <input
            value={form.duration}
            onChange={(e) => set("duration", e.target.value)}
            className={inputCls}
            placeholder="np. 6 tygodni"
          />
        </div>
        <div>
          <label className={labelCls}>MIEJSCA</label>
          <input
            value={form.spots}
            onChange={(e) => set("spots", e.target.value)}
            className={inputCls}
            placeholder="np. 12"
          />
        </div>
      </div>


      {error && <p className="text-sm blood-text mb-6">{error}</p>}

      <div className="flex gap-4 pb-10">
        <button onClick={() => save()} disabled={saving} className="btn-relic disabled:opacity-60">
          {saving ? "Zapisuję..." : "Zapisz produkt"}
        </button>
        <button onClick={onCancel} className="btn-ghost">
          ANULUJ
        </button>
      </div>
    </div>
  );
}