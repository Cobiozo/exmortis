import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Share2, Link2, Check, X } from "lucide-react";
import { SITE_URL } from "@/config/site";

// „Udostępnij” odcinek albo utwór: na telefonie systemowe okno udostępniania (Instagram, Messenger, WhatsApp, SMS…),
// na komputerze lista serwisów i kopiowanie linku. Odcinek: ep → /glos/<slug>; utwór: path="/glos/muzyka/<slug>".
// Serwer podaje pod tymi adresami tytuł, opis i okładkę dla podglądu linku.
// Menu w portalu (30.11.2026) — nie ucina go przewijana lista ani karta z overflow-hidden.
// btnClass (3.12.2026) — własny wygląd przycisku (np. okrągły w wierszu utworu); manual — adres do ręcznego
// skopiowania, gdy przeglądarka nie daje dostępu do schowka (np. przeglądarki wewnątrz aplikacji).
// at (9.12.2026) — sekunda odtwarzania: w menu dochodzi „Kopiuj link od 12:34” (odcinek otwiera się w tym miejscu, ?t=).
const fmtAt = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };

export default function ShareButton({ ep, path, title, what = "odcinek", iconOnly = false, className = "", btnClass = "", up = true, at = 0 }) {
  const [pos, setPos] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copiedAt, setCopiedAt] = useState(false);
  const [manual, setManual] = useState(false);
  const btn = useRef(null);
  const menu = useRef(null);
  const base = `${SITE_URL}${path || `/glos/${ep.slug}`}`;
  const u = (src) => `${base}?src=${src}`;
  const text = title || `${ep.tytul} — Podcast exmortis`;
  const open = !!pos;
  const close = () => { setPos(null); setManual(false); };

  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!menu.current?.contains(e.target) && !btn.current?.contains(e.target)) close(); };
    const esc = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", esc);
    // Zamykamy dopiero przy wyraźnym przewinięciu strony (drobne przesunięcia, np. przy fokusie pola, nie zamykają menu).
    const y0 = window.scrollY;
    const onScroll = (e) => { if (menu.current?.contains(e.target)) return; if (Math.abs(window.scrollY - y0) > 48) close(); };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", close);
    };
  }, [open]);

  const click = async (e) => {
    e.stopPropagation();
    // 30.11.2026: zawsze nasze menu z serwisami (systemowe okno iOS chowa media społecznościowe) — systemowe jako „Więcej opcji”.
    if (open) { close(); return; }
    const r = btn.current.getBoundingClientRect();
    const w = Math.min(256, window.innerWidth * 0.8);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    const roomUp = r.top > 380;
    setPos(up && roomUp ? { left, bottom: window.innerHeight - r.top + 8 } : { left, top: r.bottom + 8 });
  };
  const copy = () => {
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2000); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(u("link")).then(done).catch(() => setManual(true));
    else setManual(true);
  };
  const atSec = Math.floor(Number(at) || 0);
  const copyAt = () => {
    const link = `${base}?t=${fmtAt(atSec)}`;
    const done = () => { setCopiedAt(true); setTimeout(() => setCopiedAt(false), 2000); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(done).catch(() => setManual(true));
    else setManual(true);
  };

  const touch = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  const native = touch && typeof navigator.share === "function";
  const more = async () => {
    close();
    try { await navigator.share({ title: text, text, url: u("udostepnij") }); } catch { /* anulowano */ }
  };
  const item = "flex w-full items-center gap-3 rounded-[var(--exm-r-field)] px-3 py-2.5 text-left text-[14px] text-exm-ivory hover:bg-exm-surface-2";
  const links = [
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u("facebook"))}`],
    ...(touch ? [["Messenger", `fb-messenger://share/?link=${encodeURIComponent(u("messenger"))}`]] : []),
    ["WhatsApp", `https://wa.me/?text=${encodeURIComponent(`${text} ${u("whatsapp")}`)}`],
    ["Telegram", `https://t.me/share/url?url=${encodeURIComponent(u("telegram"))}&text=${encodeURIComponent(text)}`],
    ["X (Twitter)", `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(u("x"))}`],
    ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(u("linkedin"))}`],
    ["E-mail", `mailto:?subject=${encodeURIComponent(text)}&body=${encodeURIComponent(`${text}\n${u("email")}`)}`],
  ];
  const label = `Udostępnij ${what}`;

  return (
    <div className={`inline-block ${className}`}>
      <button ref={btn} type="button" onClick={click} aria-haspopup="menu" aria-expanded={open} aria-label={iconOnly ? label : undefined} title={iconOnly ? label : undefined}
        className={btnClass || (iconOnly
          ? "grid h-10 w-10 shrink-0 place-items-center rounded-[var(--exm-r-field)] text-exm-muted transition-colors hover:text-exm-gold"
          : "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--exm-r-field)] border border-exm-line px-4 text-[14px] text-exm-ivory transition-colors hover:border-exm-gold-line")}>
        <Share2 className="h-4 w-4" aria-hidden="true" />{!iconOnly && " Udostępnij"}
      </button>
      {open && createPortal(
        <div ref={menu} role="menu" aria-label={label} style={pos}
          className="fixed z-[210] w-64 max-w-[80vw] rounded-[var(--exm-r-card)] border border-exm-line bg-exm-bg p-2 shadow-[0_12px_40px_rgba(0,0,0,0.55)]">
          <div className="flex items-center justify-between px-3 pb-2 pt-1">
            <span className="exm-eyebrow">{label}</span>
            <button type="button" onClick={close} aria-label="Zamknij" className="text-exm-muted hover:text-exm-ivory"><X className="h-4 w-4" /></button>
          </div>
          <button type="button" role="menuitem" onClick={copy} className={item}>
            {copied ? <Check className="h-4 w-4 text-exm-gold" /> : <Link2 className="h-4 w-4 text-exm-muted" />}
            <span role="status" aria-live="polite">{copied ? "Link skopiowany" : "Kopiuj link"}</span>
          </button>
          {atSec > 5 && (
            <button type="button" role="menuitem" onClick={copyAt} className={item}>
              {copiedAt ? <Check className="h-4 w-4 text-exm-gold" /> : <Link2 className="h-4 w-4 text-exm-muted" />}
              <span role="status" aria-live="polite">{copiedAt ? "Link skopiowany" : `Kopiuj link od ${fmtAt(atSec)}`}</span>
            </button>
          )}
          {manual && (
            <label className="block px-3 pb-2 text-[12px] text-exm-muted">Skopiuj adres ręcznie:
              <input readOnly value={u("link")} onFocus={(e) => e.target.select()} ref={(el) => el?.focus({ preventScroll: true })}
                className="mt-1 w-full rounded-[var(--exm-r-field)] border border-exm-line-strong bg-exm-surface px-2 py-1.5 text-[13px] text-exm-ivory" />
            </label>
          )}
          {links.map(([l, href]) => (
            <a key={l} role="menuitem" href={href} target="_blank" rel="noopener noreferrer" className={item} onClick={close}>
              <span className="inline-block h-4 w-4" aria-hidden="true" />{l}
            </a>
          ))}
          {native && (
            <button type="button" role="menuitem" onClick={more} className={item}>
              <Share2 className="h-4 w-4 text-exm-muted" aria-hidden="true" />Więcej opcji (Instagram, SMS…)
            </button>
          )}
          <p className="px-3 pb-1 pt-2 text-[12px] leading-snug text-exm-muted">Instagram i TikTok: skopiuj link i wklej go w wiadomości lub relacji{native ? " albo wybierz „Więcej opcji”" : ""}.</p>
        </div>,
        document.body
      )}
    </div>
  );
}