import { useEffect, useState } from "react";
import { KOREKTY, SPRAWDZONE } from "@/data/liturgia/korekty";
import { loadCisza, todayWarsaw } from "./ciszaData";

// Kalendarz liturgiczny CISZA / CORAM DEO (16.12.2026).
// Dane roku są plikiem w repozytorium (src/data/liturgia/RRRR.json), wczytywanym leniwie z własnego serwera —
// żadnego zapytania do zewnętrznego serwisu przy wejściu na stronę i nic o odwiedzającym nie jest zapisywane.
const PLIKI = import.meta.glob("../../../data/liturgia/*.json");
const lata = new Map();
export const ROKI = Object.keys(PLIKI).map((p) => Number(p.match(/(\d{4})\.json$/)?.[1])).filter(Boolean).sort();

export function loadRok(y) {
  const key = Object.keys(PLIKI).find((p) => p.endsWith(`/${y}.json`));
  if (!key) return Promise.resolve(null);
  if (!lata.has(y)) lata.set(y, PLIKI[key]().then((m) => m.default || m).catch((e) => { lata.delete(y); throw e; }));
  return lata.get(y);
}

export const OKRES = { ADW: "Adwent", BN: "Okres Narodzenia Pańskiego", OZ: "Okres zwykły", WP: "Wielki Post", TP: "Triduum Paschalne", WN: "Okres wielkanocny" };
export const STOPIEN = { U: "uroczystość", N: "niedziela", S: "święto", W: "wspomnienie obowiązkowe", P: "dzień powszedni", X: "" };
// Kolory liturgiczne — wyłącznie jako dyskretne akcenty (kropki), nie tło strony.
export const KOLOR = {
  b: { nazwa: "biały", hex: "#ECE6D6" },
  z: { nazwa: "zielony", hex: "#6E9B66" },
  c: { nazwa: "czerwony", hex: "#B5483F" },
  f: { nazwa: "fioletowy", hex: "#8A68AE" },
  r: { nazwa: "różowy", hex: "#D59AB0" },
  k: { nazwa: "czarny", hex: "#1A1A1A" },
};
const RZYM = ["", "I", "II", "III", "IV"];

export const opokaUrl = (d) => `https://opoka.org.pl/liturgia/${d}`;
export const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) && !isNaN(Date.parse(`${d}T12:00:00Z`));
export const addDays = (d, n) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
export const fmtDay = (d, opts = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) =>
  new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", ...opts }).format(new Date(`${d}T12:00:00Z`));

export function tydzien(r) {
  if (r.s === "TP") return "Triduum Paschalne";
  if (r.s === "BN") return "Okres Narodzenia Pańskiego";
  if (r.s === "WP" && !r.t) return "Wielki Post, dni po Popielcu";
  if (!r.t) return OKRES[r.s] || "";
  return { ADW: `${r.t}. tydzień Adwentu`, OZ: `${r.t}. tydzień zwykły`, WP: `${r.t}. tydzień Wielkiego Postu`, WN: `${r.t}. tydzień wielkanocny` }[r.s] || OKRES[r.s] || "";
}

// Korekty redakcji: z pliku w repozytorium i z panelu (funkcja `cisza`, akcja list). Panel wygrywa z plikiem.
// Gdy funkcja jest niedostępna, zostają korekty z pliku — opis dnia działa dalej.
export const loadKorekty = () => loadCisza(todayWarsaw()).then((c) => ({ ...KOREKTY, ...(c?.liturgia_korekty || {}) })).catch(() => KOREKTY);

// Rekord dnia złożony z danych roku i korekt redakcji (korekta zawsze wygrywa).
export function rekord(d, rok, rokNast, korekty = KOREKTY) {
  const raw = rok?.dni?.[d];
  if (!raw) return null;
  const KOREKTY = korekty || {};
  const kor = KOREKTY[d] || null;
  const r = { ...raw, ...(kor || {}) };
  const nastD = addDays(d, 1);
  const nast = (nastD.slice(0, 4) === d.slice(0, 4) ? rok : rokNast)?.dni?.[nastD] || null;
  // Dni oktawy Wielkanocy mają stopień uroczystości, ale nie mają Mszy wigilijnej.
  const wigilia = nast && (nast.r === "N" || (nast.r === "U" && !/^easter_(monday|tuesday|wednesday|thursday|friday|saturday)$/.test(nast.id)));
  const status = kor ? "poprawione przez redakcję" : SPRAWDZONE.dni.includes(d) ? "sprawdzone ręcznie" : "wyliczone automatycznie";
  return {
    data: d,
    id: r.id,
    nazwa: r.n,
    stopien: STOPIEN[r.r] ?? "",
    r: r.r,
    okres: OKRES[r.s] || "",
    okresKod: r.s,
    tydzien: tydzien(r),
    kolory: (r.k || []).map((k) => ({ kod: k, ...KOLOR[k] })).filter((k) => k.nazwa),
    cyklNiedzielny: r.cn,
    cyklFerialny: r.cp,
    psalterz: RZYM[r.ps] || "",
    dowolne: (r.o || []).map((o) => ({ nazwa: o.n, stopien: o.opc ? "wspomnienie dowolne" : STOPIEN[o.r] || "", kolory: (o.k || []).map((k) => ({ kod: k, ...KOLOR[k] })).filter((k) => k.nazwa) })),
    ewangelia: kor?.ewangelia || "",
    notatka: kor?.notatka || "",
    // Wieczorem przed niedzielą lub uroczystością odprawia się już Msze z liturgii dnia następnego.
    wieczorem: wigilia ? { data: nastD, nazwa: KOREKTY[nastD]?.n || nast.n } : null,
    zrodlo: kor ? "korekta redakcji EXMORTIS" : rok.zrodlo,
    wygenerowano: rok.wygenerowano,
    status,
    zweryfikowano: kor?.kiedy || (SPRAWDZONE.dni.includes(d) ? SPRAWDZONE.data : ""),
    czytania: opokaUrl(d),
  };
}

// Dzień liturgiczny dla daty RRRR-MM-DD. stan: "laduje" | "ok" | "brak".
export function useDzien(d) {
  const [st, setSt] = useState({ d: null, stan: "laduje", dzien: null });
  useEffect(() => {
    if (!isDay(d)) { setSt({ d, stan: "brak", dzien: null }); return; }
    let off = false;
    const y = Number(d.slice(0, 4));
    const potrzebny = d.slice(5) === "12-31" ? [y, y + 1] : [y];
    Promise.all([...potrzebny.map((x) => loadRok(x).catch(() => null)), loadKorekty()]).then((wyn) => {
      if (off) return;
      const [a, b] = wyn;
      const dzien = rekord(d, a, potrzebny.length > 1 ? b : null, wyn[wyn.length - 1]);
      setSt({ d, stan: dzien ? "ok" : "brak", dzien });
    });
    return () => { off = true; };
  }, [d]);
  return st.d === d ? st : { stan: "laduje", dzien: null };
}

// Rok danych (dla widoku miesiąca).
export function useRok(y) {
  const [st, setSt] = useState({ y: null, rok: null, stan: "laduje" });
  useEffect(() => {
    let off = false;
    loadRok(y).then((rok) => !off && setSt({ y, rok, stan: rok ? "ok" : "brak" })).catch(() => !off && setSt({ y, rok: null, stan: "brak" }));
    return () => { off = true; };
  }, [y]);
  return st.y === y ? st : { rok: null, stan: "laduje" };
}
