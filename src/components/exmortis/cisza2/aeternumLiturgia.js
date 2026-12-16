// Pieśń AETERNUM proponowana na dzień liturgiczny (16.12.2026). Reguły dobiera redakcja — bez zgadywania:
// pieśń pojawia się tylko wtedy, gdy reguła pasuje do dnia i pieśń jest opublikowana w albumie AETERNUM.
// Nic nie odtwarza się samo — to tylko odnośnik do trybu skupienia (jeden wspólny odtwarzacz strony).
// Pola reguły: id (RegExp na identyfikator obchodu) albo okres (ADW, BN, OZ, WP, TP, WN); utwor — RegExp na tytuł pieśni.
export const REGULY = [
  { id: /^pentecost_sunday$/, utwor: /veni/i, powod: "Zesłanie Ducha Świętego" },
];

export function piesnNaDzien(dzien, songs) {
  if (!dzien || !Array.isArray(songs) || !songs.length) return null;
  for (const r of REGULY) {
    const pasuje = (r.id && r.id.test(dzien.id || "")) || (r.okres && r.okres === dzien.okresKod);
    if (!pasuje) continue;
    const s = songs.find((x) => r.utwor.test(x.tytul || ""));
    if (s) return { song: s, powod: r.powod };
  }
  return null;
}
