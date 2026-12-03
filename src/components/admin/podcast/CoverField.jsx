import React, { useRef, useState } from "react";
import { ImagePlus, Loader2, Music, Trash2, Youtube } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { extractVideoId } from "@/components/exmortis/glos/youtube";
import { isYoutubeImage } from "@/components/exmortis/glos/ownCover";
import { uploadImage } from "./podAdmin";

// Miniatura z YouTube → kopia na exmortis.pl (audyt 3.12.2026, S4): serwer pobiera miniaturę, panel przycina ją
// do kwadratu z środka kadru 16:9 (bez czarnych pasów) i wgrywa jak zwykłą okładkę. Adres i.ytimg.com nie trafia do okładki.
async function copyYoutubeCover(videoId) {
  const r = await base44.functions.invoke("ytOkladka", { id: videoId });
  const { b64, type } = r.data || {};
  if (!b64) throw new Error(r.data?.error || "Nie udało się pobrać miniatury.");
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const bmp = await createImageBitmap(new Blob([bytes], { type: type || "image/jpeg" }));
  const side = Math.round(Math.min(bmp.height, (bmp.width * 9) / 16));
  const out = Math.min(1000, side);
  const c = document.createElement("canvas");
  c.width = out; c.height = out;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, Math.round((bmp.width - side) / 2), Math.round((bmp.height - side) / 2), side, side, 0, 0, out, out);
  bmp.close?.();
  const blob = await new Promise((res) => c.toBlob(res, "image/webp", 0.86));
  if (!blob) throw new Error("Nie udało się przygotować okładki.");
  return uploadImage(new File([blob], `okladka-yt-${videoId}.webp`, { type: "image/webp" }));
}

// Okładka utworu (27.11.2026): podgląd, wgranie z urządzenia, miniatura z YouTube i usunięcie.
// Kwadrat — tak okładka jest pokazywana na liście utworów i w odtwarzaczu na /glos.
export default function CoverField({ value, youtubeUrl, onChange, onError, label = "Okładka utworu" }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const ytId = extractVideoId(youtubeUrl || "");
  // Okładka zapisana wcześniej jako adres z YouTube — identyfikator filmu z adresu miniatury albo z linku utworu.
  const ytCover = isYoutubeImage(value);
  const coverId = (ytCover && (String(value).match(/\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\//) || [])[1]) || ytId;
  const fromYoutube = async (id) => {
    setBusy(true);
    onError?.("");
    try { onChange(await copyYoutubeCover(id)); } catch (x) { onError?.(x?.message || "Nie udało się skopiować miniatury."); } finally { setBusy(false); }
  };

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    onError?.("");
    try {
      onChange(await uploadImage(file));
    } catch (x) {
      onError?.(x?.message || "Nie udało się wgrać okładki.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <span className="block text-xs text-foreground/60">{label}</span>
      <div className="flex items-start gap-4">
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded border hairline bg-[#161618]">
          {value ? (
            <img src={value} alt={label} className="h-full w-full object-cover" />
          ) : (
            <span className="grid h-full w-full place-items-center"><Music className="h-6 w-6 gold-text" aria-hidden="true" /></span>
          )}
        </div>
        <div className="flex flex-col items-start gap-2">
          <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="btn-ghost !min-h-[36px] !px-3 text-[11px] disabled:opacity-40">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
            {value ? "Zmień okładkę" : "Wgraj okładkę"}
          </button>
          {ytCover && (
            <p className="max-w-xs text-[11px] text-amber-300">
              Ta okładka jest na serwerach YouTube — bez zgody na treści zewnętrzne słuchacz jej nie zobaczy.
              {coverId ? " Zapisz kopię na exmortis.pl." : " Wgraj własną okładkę."}
            </p>
          )}
          {coverId && (
            <button type="button" disabled={busy} onClick={() => fromYoutube(coverId)} className={`inline-flex items-center gap-1.5 text-[11px] disabled:opacity-40 ${ytCover ? "gold-text" : "text-foreground/60 hover:gold-text"}`}>
              <Youtube className="h-3.5 w-3.5" /> {ytCover ? "Zapisz kopię okładki na exmortis.pl" : "Użyj miniatury z YouTube (kopia na exmortis.pl)"}
            </button>
          )}
          {value && (
            <button type="button" onClick={() => onChange("")} className="inline-flex items-center gap-1.5 text-[11px] text-foreground/50 hover:text-[#BC1E22]">
              <Trash2 className="h-3.5 w-3.5" /> Usuń okładkę
            </button>
          )}
          <span className="text-[11px] text-foreground/45">Najlepiej kwadrat, np. 1000 × 1000 px (JPG, PNG albo WEBP).</span>
        </div>
      </div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={pick} />
    </div>
  );
}
