// MISERICORDIA i ROSARIUM (9.12.2026) — przebieg modlitwy prowadzonej (paciorek po paciorku).
// Formuły modlitw: pakiet CORAM DEO v1.2 (biblioteka modlitw tradycyjnych, w bazie jako treści „tradycyjne”);
// Koronka zgodna z faustyna.pl (Zgromadzenie Sióstr Matki Bożej Miłosierdzia). Tekstów NIE zmieniamy.
// Rozważania tajemnic i teksty autorskie (wprowadzenie, zakończenie) czytamy z treści w bazie (cisza_tresci),
// więc redakcja zmienia je w panelu — bez zmian w kodzie.

export const F = {
  znak: "W imię Ojca i Syna, i Ducha Świętego. Amen.",
  ojcze: "Ojcze nasz, któryś jest w niebie, święć się imię Twoje, przyjdź królestwo Twoje, bądź wola Twoja jako w niebie, tak i na ziemi. Chleba naszego powszedniego daj nam dzisiaj i odpuść nam nasze winy, jako i my odpuszczamy naszym winowajcom. I nie wódź nas na pokuszenie, ale nas zbaw ode złego. Amen.",
  zdrowas: "Zdrowaś Maryjo, łaski pełna, Pan z Tobą, błogosławionaś Ty między niewiastami i błogosławiony owoc żywota Twojego, Jezus. Święta Maryjo, Matko Boża, módl się za nami grzesznymi, teraz i w godzinę śmierci naszej. Amen.",
  chwala: "Chwała Ojcu i Synowi, i Duchowi Świętemu. Jak była na początku, teraz i zawsze, i na wieki wieków. Amen.",
  wierze: "Wierzę w Boga, Ojca wszechmogącego, Stworzyciela nieba i ziemi. I w Jezusa Chrystusa, Syna Jego jedynego, Pana naszego, który się począł z Ducha Świętego, narodził się z Maryi Panny, umęczon pod Ponckim Piłatem, ukrzyżowan, umarł i pogrzebion. Zstąpił do piekieł, trzeciego dnia zmartwychwstał. Wstąpił na niebiosa, siedzi po prawicy Boga Ojca wszechmogącego. Stamtąd przyjdzie sądzić żywych i umarłych. Wierzę w Ducha Świętego, święty Kościół powszechny, świętych obcowanie, grzechów odpuszczenie, ciała zmartwychwstanie, żywot wieczny. Amen.",
  fatimska: "O mój Jezu, przebacz nam nasze grzechy, zachowaj nas od ognia piekielnego, zaprowadź wszystkie dusze do nieba i dopomóż szczególnie tym, którzy najbardziej potrzebują Twojego miłosierdzia.",
  witaj: "Witaj, Królowo, Matko miłosierdzia, życie, słodyczy i nadziejo nasza, witaj! Do Ciebie wołamy, wygnańcy, synowie Ewy; do Ciebie wzdychamy, jęcząc i płacząc na tym łez padole. Przeto, Orędowniczko nasza, one miłosierne oczy Twoje na nas zwróć, a Jezusa, błogosławiony owoc żywota Twojego, po tym wygnaniu nam okaż. O łaskawa, o litościwa, o słodka Panno Maryjo!",
  przedwieczny: "Ojcze Przedwieczny, ofiaruję Ci Ciało i Krew, Duszę i Bóstwo najmilszego Syna Twojego, a Pana naszego Jezusa Chrystusa, na przebłaganie za grzechy nasze i całego świata.",
  bolesnej: "Dla Jego bolesnej męki miej miłosierdzie dla nas i całego świata.",
  swiety: "Święty Boże, Święty Mocny, Święty Nieśmiertelny, zmiłuj się nad nami i nad całym światem.",
};

export const CZESCI = {
  radosne: { nazwa: "Tajemnice radosne", dni: "poniedziałek i sobota", slug: "rozaniec-tajemnice-radosne" },
  swiatla: { nazwa: "Tajemnice światła", dni: "czwartek", slug: "rozaniec-tajemnice-swiatla" },
  bolesne: { nazwa: "Tajemnice bolesne", dni: "wtorek i piątek", slug: "rozaniec-tajemnice-bolesne" },
  chwalebne: { nazwa: "Tajemnice chwalebne", dni: "środa i niedziela", slug: "rozaniec-tajemnice-chwalebne" },
};
export const KORONKA_SLUG = "koronka-do-milosierdzia-bozego";

const paras = (t) => String(t || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
// Treść akapitu bez nagłówka i bez znaku krzyża (ten jest osobnym krokiem modlitwy).
const after = (p) => p.split("\n").slice(1).filter((l) => l.trim() !== F.znak).join("\n").trim();

// Część różańca z bazy: wprowadzenie, 5 tajemnic (tytuł, siglum, rozważanie), zakończenie. Bez zmiany treści.
export function parseCzesc(row) {
  const out = { wprowadzenie: "", tajemnice: [], zakonczenie: "" };
  for (const p of paras(row?.tekst)) {
    const first = p.split("\n")[0].trim();
    if (/^Wprowadzenie$/i.test(first)) out.wprowadzenie = after(p);
    else if (/^Zakończenie$/i.test(first)) out.zakonczenie = after(p);
    else if (/^\d\.\s/.test(first)) {
      const lines = p.split("\n");
      out.tajemnice.push({ tytul: first.replace(/^\d\.\s*/, ""), siglum: (lines[1] || "").trim(), rozwazanie: lines.slice(2).join("\n").trim() });
    }
  }
  return out;
}

export function parseKoronka(row) {
  const out = { wprowadzenie: "", zakonczenie: "" };
  for (const p of paras(row?.tekst)) {
    const first = p.split("\n")[0].trim();
    if (/^Wprowadzenie$/i.test(first)) out.wprowadzenie = after(p);
    else if (/^Zakończenie$/i.test(first)) out.zakonczenie = after(p);
  }
  return out;
}

// Krok: { faza, nazwa (modlitwa), tekst, dz (1–5), pac (1–10), z (liczba paciorków w grupie), tajemnica, siglum, rozwazanie, opc }
export function krokiRozanca(czesc, { dodatki = true } = {}) {
  const k = [];
  const s = (x) => k.push(x);
  s({ faza: "wstep", nazwa: "Znak krzyża", tekst: F.znak });
  if (czesc.wprowadzenie) s({ faza: "wstep", nazwa: "Wprowadzenie", tekst: czesc.wprowadzenie, opc: true });
  s({ faza: "wstep", nazwa: "Wierzę w Boga", tekst: F.wierze });
  s({ faza: "wstep", nazwa: "Ojcze nasz", tekst: F.ojcze });
  [1, 2, 3].forEach((i) => s({ faza: "wstep", nazwa: "Zdrowaś Maryjo", tekst: F.zdrowas, pac: i, z: 3, intencja: ["o wiarę", "o nadzieję", "o miłość"][i - 1] }));
  s({ faza: "wstep", nazwa: "Chwała Ojcu", tekst: F.chwala });
  czesc.tajemnice.slice(0, 5).forEach((t, i) => {
    const dz = i + 1;
    s({ faza: "tajemnica", nazwa: `Tajemnica ${dz}`, dz, tajemnica: t.tytul, siglum: t.siglum, rozwazanie: t.rozwazanie });
    s({ faza: "dziesiatka", nazwa: "Ojcze nasz", tekst: F.ojcze, dz, tajemnica: t.tytul });
    for (let p = 1; p <= 10; p++) s({ faza: "dziesiatka", nazwa: "Zdrowaś Maryjo", tekst: F.zdrowas, dz, pac: p, z: 10, tajemnica: t.tytul });
    s({ faza: "dziesiatka", nazwa: "Chwała Ojcu", tekst: F.chwala, dz, tajemnica: t.tytul });
    if (dodatki) s({ faza: "dziesiatka", nazwa: "Modlitwa fatimska", tekst: F.fatimska, dz, tajemnica: t.tytul, opc: true });
  });
  s({ faza: "koniec", nazwa: "Witaj, Królowo", tekst: F.witaj, opc: !dodatki });
  if (czesc.zakonczenie) s({ faza: "koniec", nazwa: "Modlitwa na zakończenie", tekst: czesc.zakonczenie, opc: true });
  s({ faza: "koniec", nazwa: "Znak krzyża", tekst: F.znak });
  return k;
}

export function krokiKoronki(kor) {
  const k = [];
  const s = (x) => k.push(x);
  s({ faza: "wstep", nazwa: "Znak krzyża", tekst: F.znak });
  if (kor.wprowadzenie) s({ faza: "wstep", nazwa: "Wprowadzenie", tekst: kor.wprowadzenie, opc: true });
  s({ faza: "wstep", nazwa: "Ojcze nasz", tekst: F.ojcze });
  s({ faza: "wstep", nazwa: "Zdrowaś Maryjo", tekst: F.zdrowas });
  s({ faza: "wstep", nazwa: "Wierzę w Boga", tekst: F.wierze });
  for (let dz = 1; dz <= 5; dz++) {
    // Rozważanie do dziesiątki (z panelu, gdy jest) — przed dużym paciorkiem.
    const t = kor.tajemnice?.[dz - 1];
    if (t?.rozwazanie) s({ faza: "tajemnica", nazwa: `Dziesiątka ${dz}`, dz, tajemnica: t.temat || `Dziesiątka ${dz}`, rozwazanie: t.rozwazanie });
    s({ faza: "dziesiatka", nazwa: "Na dużym paciorku", tekst: F.przedwieczny, dz });
    for (let p = 1; p <= 10; p++) s({ faza: "dziesiatka", nazwa: "Na małym paciorku", tekst: F.bolesnej, dz, pac: p, z: 10 });
  }
  [1, 2, 3].forEach((i) => s({ faza: "koniec", nazwa: "Na zakończenie (trzy razy)", tekst: F.swiety, pac: i, z: 3 }));
  if (kor.zakonczenie) s({ faza: "koniec", nazwa: "Modlitwa na zakończenie", tekst: kor.zakonczenie, opc: true });
  s({ faza: "koniec", nazwa: "Znak krzyża", tekst: F.znak });
  return k;
}

// Etykieta kroku dla nagłówka i czytnika ekranu.
export const etykieta = (x, typ) => {
  if (x.faza === "tajemnica") return `${typ === "koronka" ? "Dziesiątka" : "Tajemnica"} ${x.dz} z 5`;
  if (x.dz) return `Dziesiątka ${x.dz} z 5${x.pac ? ` · paciorek ${x.pac} z ${x.z}` : ""}`;
  if (x.pac) return `${x.pac} z ${x.z}${x.intencja ? ` · ${x.intencja}` : ""}`;
  return x.faza === "wstep" ? (typ === "koronka" ? "Modlitwy wstępne" : "Rozpoczęcie") : "Zakończenie";
};
