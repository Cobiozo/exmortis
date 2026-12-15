import React from "react";
import { ExternalLink } from "lucide-react";

const formatDay = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "Europe/Warsaw", weekday: "long", day: "numeric", month: "long", year: "numeric",
});

export default function Liturgia({ day }) {
  const validDay = /^\d{4}-\d{2}-\d{2}$/.test(day);
  return (
    <div className="space-y-3">
      {validDay && <time dateTime={day} className="block font-exm-serif text-[20px] text-exm-ivory first-letter:uppercase">{formatDay.format(new Date(`${day}T12:00:00Z`))}</time>}
      <a href={validDay ? `https://niezbednik.niedziela.pl/liturgia/${day}` : "https://niezbednik.niedziela.pl/"} target="_blank" rel="noopener noreferrer"
        className="btn-ghost inline-flex min-h-11 max-w-full items-center gap-2 !px-4 !py-2 text-left text-[14px]">
        {validDay ? "Przeczytaj dzisiejsze czytania" : "Otwórz kalendarz liturgiczny"} <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
      </a>
      <p className="text-[13px] text-exm-muted">Niedziela.pl · źródło zewnętrzne, otwiera się w nowej karcie</p>
    </div>
  );
}
