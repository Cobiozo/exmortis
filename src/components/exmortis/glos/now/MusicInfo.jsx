import React from "react";

// Nagłówek, pozycja w kolekcji, tytuł, wykonawca, kolekcja i krótki opis — tylko pola z danymi.
export default function MusicInfo({ song, eyebrow, pos, n, collection }) {
  const meta = [song.autor || "EXMORTIS", collection || song.kategoria].filter(Boolean);
  return (
    <div className="min-w-0 text-center md:text-left">
      <p className="exm-eyebrow">{eyebrow}{pos > 0 ? ` · ${pos} z ${n}` : ""}</p>
      <h3 className="mt-2 font-exm-serif text-[clamp(1.6rem,3vw,2.25rem)] leading-[1.1] text-exm-ivory">{song.tytul}</h3>
      <p className="mt-1.5 text-[14px] text-exm-muted">{meta.join(" · ")}</p>
      {song.opis && <p className="mt-3 line-clamp-3 max-w-[62ch] text-[14px] leading-relaxed text-exm-muted">{song.opis}</p>}
    </div>
  );
}