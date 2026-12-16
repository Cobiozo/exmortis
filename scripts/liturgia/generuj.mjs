// Generator danych kalendarza liturgicznego CISZA / CORAM DEO (16.12.2026).
// Źródło: romcal 3.0.0-dev.148 + @romcal/calendar.poland 3.0.0-dev.148 (licencja MIT) — kalendarz ogólny Kościoła w Polsce.
// Obliczenie deterministyczne: bez modelu językowego, bez zewnętrznych serwisów, bez tekstów czytań.
// Biblioteki NIE są zależnością aplikacji (nie trafiają do package.json ani do paczki strony). Uruchomienie:
//   mkdir -p /tmp/litgen && cd /tmp/litgen && npm i romcal@3.0.0-dev.148 @romcal/calendar.poland@3.0.0-dev.148
//   cp <repo>/scripts/liturgia/generuj.mjs . && OUT=<repo>/src/data/liturgia node generuj.mjs 2026 2027 2028
// Plik roku jest nadpisywany w całości. Korekty redakcji są w osobnym pliku (src/data/liturgia/korekty.js)
// i nakładane dopiero w aplikacji — ponowne generowanie ich nie usuwa.
import { Romcal } from 'romcal';
import { Poland_Pl } from '@romcal/calendar.poland';
import fs from 'node:fs';

const ERRATA = [[/głownej/g, 'głównej']]; // literówki źródła poprawiane przy generowaniu (3 maja)
const fix = (s) => ERRATA.reduce((a, [re, to]) => a.replace(re, to), String(s || ''));
// Stopnie: U uroczystość, N niedziela, S święto, W wspomnienie obowiązkowe, P dzień powszedni, X Wspomnienie wszystkich wiernych zmarłych.
const RANK = { SOLEMNITY: 'U', SUNDAY: 'N', FEAST: 'S', MEMORIAL: 'W', WEEKDAY: 'P' };
const SEASON = { ADVENT: 'ADW', CHRISTMAS_TIME: 'BN', ORDINARY_TIME: 'OZ', LENT: 'WP', PASCHAL_TRIDUUM: 'TP', EASTER_TIME: 'WN' };
const COLOR = { WHITE: 'b', GREEN: 'z', RED: 'c', PURPLE: 'f', ROSE: 'r', BLACK: 'k', GOLD: 'b' };
const cyc = (c) => ({ YEAR_A: 'A', YEAR_B: 'B', YEAR_C: 'C' }[c] || '');
const wc = (c) => ({ YEAR_1: 'I', YEAR_2: 'II' }[c] || '');
const ps = (c) => Number(String(c || '').replace('WEEK_', '')) || 0;
// Kolor wspomnienia świętego, gdy źródło go nie podaje: reguła OWMR 346 (męczennicy — czerwony, pozostali święci — biały).
const kolory = (e) => {
  const k = (e.colors || []).map((x) => COLOR[x] || '').filter(Boolean);
  if (k.length || e.cycles?.properCycle === 'PROPER_OF_TIME' || e.id === 'holy_saturday') return k;
  return [/męczenni/i.test(e.name || '') ? 'c' : 'b'];
};
const one = (e) => ({
  id: e.id, n: fix(e.name),
  r: e.id === 'commemoration_of_all_the_faithful_departed' ? 'X' : (RANK[e.rank] || 'P'),
  k: kolory(e), ...(e.isOptional ? { opc: 1 } : {}),
});

const OUT = process.env.OUT || 'out';
const years = process.argv.slice(2).map(Number).filter(Boolean);
const r = new Romcal({ localizedCalendar: Poland_Pl, scope: 'gregorian' });
for (const y of years) {
  const cal = await r.generateCalendar(y);
  const dni = {};
  for (const [d, list] of Object.entries(cal)) {
    const main = list.find((e) => !e.isOptional) || list[0];
    const rest = list.filter((e) => e !== main);
    dni[d] = {
      ...one(main),
      s: SEASON[main.seasons?.[0]] || '',
      t: main.calendar?.weekOfSeason || 0,
      cn: cyc(main.cycles?.sundayCycle), cp: wc(main.cycles?.weekdayCycle), ps: ps(main.cycles?.psalterWeek),
      ...(rest.length ? { o: rest.map(one) } : {}),
    };
    // Wielki Czwartek: w źródle nazwa Mszy Wieczerzy Pańskiej jest niewypełniona — uzupełniamy nazwą liturgiczną.
    if (main.id === 'holy_thursday') {
      dni[d].n = 'Wielki Czwartek';
      dni[d].o = [{ id: 'thursday_of_the_lords_supper', n: 'Wieczorem: Msza Wieczerzy Pańskiej — początek Triduum Paschalnego', r: 'P', k: ['b'] }];
    }
  }
  const out = {
    rok: y,
    zrodlo: 'romcal 3.0.0-dev.148 + @romcal/calendar.poland 3.0.0-dev.148 (licencja MIT), kalendarz ogólny Kościoła w Polsce',
    wygenerowano: new Date().toISOString().slice(0, 10),
    dni,
  };
  fs.writeFileSync(`${OUT}/${y}.json`, JSON.stringify(out));
  console.log(y, Object.keys(dni).length, 'dni');
}
