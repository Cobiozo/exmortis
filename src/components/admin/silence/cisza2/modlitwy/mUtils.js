import { base44 } from "@/api/base44Client";
import { compressImage } from "../../backgrounds/bgMedia";
import { OBRAZY_TAJEMNIC } from "@/components/exmortis/cisza2/obrazyTajemnic";
import { ALT_TAJEMNIC, klucz } from "@/components/exmortis/cisza2/modlitwyDane";

// Panel → Cisza → Różaniec i Koronka (10.12.2026): pomocnicze — kompletność, ostrzeżenia, wgrywanie plików.
export const NAZWY = { radosne: "Tajemnice radosne", swiatla: "Tajemnice światła", bolesne: "Tajemnice bolesne", chwalebne: "Tajemnice chwalebne", koronka: "Koronka" };
export const MAX_AUDIO_MB = 150;
export const ROZ_ZALECANE = 900;

export const obrazSerii = (czesc, nr) => OBRAZY_TAJEMNIC[klucz(czesc, nr)] || "";
export const altSerii = (czesc, nr) => ALT_TAJEMNIC[klucz(czesc, nr)] || "";
export const fmt = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "");
export const znaki = (t) => String(t || "").length;
export const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function czasTrwania(file) {
  return new Promise((resolve) => {
    const a = new Audio();
    const u = URL.createObjectURL(file);
    const done = (v) => { URL.revokeObjectURL(u); resolve(v); };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? Math.round(a.duration) : 0);
    a.onerror = () => done(0);
    a.src = u;
  });
}

export async function wgrajAudio(file) {
  if (!/\.(mp3|m4a|aac)$/i.test(file.name)) throw new Error("Dozwolone formaty: MP3 albo M4A/AAC.");
  if (file.size > MAX_AUDIO_MB * 1048576) throw new Error(`Plik ma ${Math.round(file.size / 1048576)} MB — limit to ${MAX_AUDIO_MB} MB.`);
  const [s, r] = await Promise.all([czasTrwania(file), base44.integrations.Core.UploadPublicFile({ file })]);
  return { url: r.file_url, s: s || 0, nazwa: file.name };
}

export async function wgrajObraz(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Dozwolone formaty obrazu: JPG, PNG, WebP.");
  const { file: small } = await compressImage(file, 1600, 350);
  return (await base44.integrations.Core.UploadPublicFile({ file: small })).file_url;
}

// Ostrzeżenia o długości nagrania (bardzo krótkie albo bardzo długie bywa pomyłką pliku).
export const uwagaAudio = (a, rodzaj) => {
  if (!a?.s) return "";
  if (a.s < 20) return "Nagranie trwa krócej niż 20 s — sprawdź, czy to właściwy plik.";
  const max = rodzaj === "calosc" ? 3600 : 900;
  if (a.s > max) return `Nagranie jest dłuższe niż ${max / 60} min — sprawdź, czy to właściwy plik.`;
  return "";
};

// Kompletność części: liczniki i ostrzeżenia (pokazywane na karcie i w edytorze).
export function stan(czesc, d, ust) {
  const kor = czesc === "koronka";
  const t = d?.tajemnice || [];
  const zTekstem = t.filter((x) => x.rozwazanie);
  const dz = t.filter((x) => x.audio_dziesiatka || d?.audio?.dziesiatki || (!kor && ust?.dziesiatka)).length;
  const uwagi = [];
  t.forEach((x, i) => {
    const co = kor ? "Dziesiątka" : "Tajemnica";
    if (!kor && !x.tytul) uwagi.push(`${co} ${i + 1}: brak tytułu`);
    if (!kor && !x.siglum) uwagi.push(`${co} ${i + 1}: brak siglum`);
    if (!kor && !x.rozwazanie) uwagi.push(`${co} ${i + 1}: brak rozważania`);
    if (znaki(x.rozwazanie) > ROZ_ZALECANE) uwagi.push(`${co} ${i + 1}: rozważanie ma ${znaki(x.rozwazanie)} znaków (zalecane do ${ROZ_ZALECANE})`);
    if (x.obraz && !x.obraz_alt) uwagi.push(`${co} ${i + 1}: brak opisu obrazu`);
  });
  if (kor && !zTekstem.length) uwagi.push("Brak rozważań do dziesiątek — tryb „Z rozważaniami” pokaże same modlitwy");
  return {
    rozwazania: kor ? zTekstem.length : t.filter((x) => x.tytul && x.rozwazanie).length,
    obrazy: t.filter((x, i) => x.obraz || obrazSerii(czesc, i + 1)).length,
    nagraniaRoz: zTekstem.filter((x) => x.audio_rozwazanie).length,
    nagraniaRozMax: zTekstem.length,
    nagraniaDz: dz,
    wprowadzenie: !!d?.audio?.wprowadzenie, zakonczenie: !!d?.audio?.zakonczenie, calosc: !!d?.audio?.calosc,
    uwagi,
  };
}
