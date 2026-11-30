import React, { useState } from "react";

// Nagłówek, pozycja w kolekcji, tytuł, wykonawca, kolekcja i krótki opis — tylko pola z danymi.
// Opis skrócony do 3 linii; kliknięcie rozwija pełny tekst (i zwija z powrotem).
export default function MusicInfo({ song, eyebrow, pos, n, collection }) {
  const [full, setFull] = useState(false);
  const meta = [song.autor || "EXMORTIS", collection || song.kategoria].filter(Boolean);
  return (
    <div className="min-w-0 text-center md:text-left">
      <p className="exm-eyebrow">{eyebrow}{pos > 0 ? ` · ${pos} z ${n}` : ""}</p>
      <h3 className="mt-2 font-exm-serif text-[clamp(1.6rem,3vw,2.25rem)] leading-[1.1] text-exm-ivory">{song.tytul}</h3>
      <p className="mt-1.5 text-[14px] text-exm-muted">{meta.join(" · ")}</p>
      {song.opis && (
        <button type="button" onClick={() => setFull((v) => !v)} aria-expanded={full}
          className="mt-3 block w-full max-w-[62ch] text-center text-[14px] leading-relaxed text-exm-muted md:text-left">
          <span className={`whitespace-pre-line ${full ? "" : "line-clamp-3"}`}>{song.opis}</span>
          <span className="mt-1 block text-[13px] font-medium text-exm-gold">{full ? "Zwiń opis" : "Pokaż cały opis"}</span>
        </button>
      )}
    </div>
  );
}