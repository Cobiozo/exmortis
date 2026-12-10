import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ExternalLink, Pencil } from "lucide-react";
import { Notice, SkeletonList } from "@/components/admin/ui/kit";
import { cisza, inp, lbl } from "../api";
import { SlotAudio } from "./Pola";
import Edytor from "./Edytor";
import { NAZWY, obrazSerii, stan } from "./mUtils";

// Panel → Cisza → Różaniec i Koronka (10.12.2026): przegląd kompletności pięciu części, edytor, ustawienia modlitwy prowadzonej.
const dt = (v) => (v ? new Intl.DateTimeFormat("pl-PL", { dateStyle: "short", timeZone: "Europe/Warsaw" }).format(new Date(v)) : "");

function Pasek({ label, n, max }) {
  const pct = max ? Math.round((n / max) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs"><span className="text-foreground/65">{label}</span><span className={n >= max && max ? "gold-text" : "text-foreground/50"}>{max ? `${n}/${max}` : "—"}</span></div>
      <div className="mt-1 h-1.5 bg-white/5"><div className="h-full bg-[#C9A24A]/70" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function Karta({ c, ust, onEdit }) {
  const d = c.szkic || c.dane;
  const s = stan(c.czesc, d, ust);
  const kor = c.czesc === "koronka";
  const status = c.szkic ? ["Szkic zmian", "border-[#C9A24A]/60 gold-text"] : c.nowa ? ["Z tekstu strony", "hairline text-foreground/60"] : ["Opublikowane", "border-emerald-400/40 text-emerald-300"];
  const podglad = kor ? "/cisza/coram-deo/koronka/modlitwa?tryb=rozwazania" : `/cisza/coram-deo/rozaniec/modlitwa?czesc=${c.czesc}&tryb=rozwazania`;
  return (
    <li className="flex flex-col border hairline bg-[#0F0F10] p-5">
      <div className="flex items-start gap-3">
        <div className="flex -space-x-2">{[1, 2, 3].map((n) => { const src = d?.tajemnice?.[n - 1]?.obraz || obrazSerii(c.czesc, n); return src ? <img key={n} src={src} alt="" className="h-10 w-10 rounded-full border border-[#0F0F10] object-cover" /> : null; })}</div>
        <div className="min-w-0 flex-1">
          <h3 className="relic-heading text-lg">{NAZWY[c.czesc]}</h3>
          <p className="text-xs text-foreground/50">{c.opublikowano_at ? `Opublikowano ${dt(c.opublikowano_at)}` : "Jeszcze nie publikowano z panelu"}{c.zmienil ? ` · ${c.zmienil}` : ""}</p>
        </div>
        <span className={`shrink-0 border px-2 py-0.5 text-[11px] ${status[1]}`}>{status[0]}</span>
      </div>
      <div className="mt-4 space-y-2.5">
        <Pasek label={kor ? "Rozważania do dziesiątek" : "Rozważania"} n={s.rozwazania} max={5} />
        <Pasek label="Obrazy" n={s.obrazy} max={5} />
        <Pasek label="Nagrania rozważań" n={s.nagraniaRoz} max={s.nagraniaRozMax} />
        <Pasek label="Nagrania dziesiątek" n={s.nagraniaDz} max={5} />
        <p className="text-xs text-foreground/55">Nagrania: wprowadzenie {s.wprowadzenie ? "✓" : "—"} · zakończenie {s.zakonczenie ? "✓" : "—"} · cała modlitwa {s.calosc ? "✓" : "—"}</p>
      </div>
      {s.uwagi.length > 0 && <ul className="mt-3 list-disc space-y-0.5 pl-4 text-xs gold-text">{s.uwagi.slice(0, 3).map((u) => <li key={u}>{u}</li>)}{s.uwagi.length > 3 && <li>i {s.uwagi.length - 3} więcej</li>}</ul>}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <button type="button" onClick={onEdit} className="btn-relic inline-flex !min-h-10 items-center gap-1.5 !px-4 !py-2 text-sm"><Pencil className="h-4 w-4" /> Edytuj</button>
        <a href={podglad} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 border hairline px-3 text-sm hover:border-[#C9A24A]"><ExternalLink className="h-4 w-4" /> Podgląd jak użytkownik</a>
      </div>
    </li>
  );
}

function Ustawienia({ u, onSaved }) {
  const [f, setF] = useState(u);
  const [msg, setMsg] = useState("");
  const save = async (next) => { setF(next); setMsg(""); try { await cisza("modlitwy_ustawienia", { dane: next }); setMsg("Zapisano."); onSaved(); } catch (e) { setMsg(e.message); } };
  return (
    <section className="space-y-4 border hairline p-5">
      <h3 className="relic-heading text-xl">Ustawienia modlitwy prowadzonej</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <label className={lbl}><span>Domyślny sposób modlitwy (osoba może przełączyć; zapamiętujemy jej wybór)</span>
          <select className={inp} value={f.tryb} onChange={(e) => save({ ...f, tryb: e.target.value })}>
            <option value="rozwazania">Z rozważaniami — ekran na tajemnicę</option>
            <option value="paciorki">Paciorek po paciorku</option>
          </select>
        </label>
        <div className="space-y-3 pt-5">
          <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#C9A24A]" checked={f.fatimska} onChange={(e) => save({ ...f, fatimska: e.target.checked })} /> Modlitwa fatimska domyślnie włączona</label>
          <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#C9A24A]" checked={f.calosc_komplet} onChange={(e) => save({ ...f, calosc_komplet: e.target.checked })} /> „Odtwarzaj całość” dopiero przy komplecie nagrań rozważań</label>
        </div>
      </div>
      <SlotAudio label="Wspólne nagranie dziesiątki dla całego Różańca" rodzaj="dziesiatka" value={f.dziesiatka} onChange={(v) => save({ ...f, dziesiatka: v })}
        hint="Używane w każdej części Różańca, gdy ani tajemnica, ani część nie mają własnego nagrania dziesiątki. Koronka ma własne nagrania (w swojej części)." />
      {msg && <p className="text-xs text-foreground/60" role="status">{msg}</p>}
    </section>
  );
}

export default function RozaniecTab() {
  const [params, setParams] = useSearchParams();
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const edit = params.get("czesc");
  const load = useCallback(() => cisza("modlitwy_admin").then((r) => { setD(r); setErr(""); }).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const go = (c) => { const q = new URLSearchParams(params); if (c) q.set("czesc", c); else q.delete("czesc"); setParams(q, { replace: false }); };

  if (err) return <Notice tone="error">{err}</Notice>;
  if (!d) return <SkeletonList rows={3} h="h-40" />;
  const c = d.czesci.find((x) => x.czesc === edit);
  if (c) return <Edytor key={`${c.czesc}-${c.updated_at}-${c.opublikowano_at}`} c={c} ust={d.ustawienia} onBack={() => { go(null); load(); }} onReload={(wyjdz) => { load(); if (wyjdz) go(null); }} />;

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="text-sm leading-relaxed text-foreground/70">Pięć części: cztery części Różańca i Koronka. Zmiany zapisują się jako szkic i trafiają na stronę dopiero po „Opublikuj zmiany”. Publikacja aktualizuje też stronę z pełnym tekstem modlitwy. Formuł modlitw (Ojcze nasz, Zdrowaś Maryjo itd.) nie edytujemy — są stałe.</p>
      </div>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {d.czesci.map((x) => <Karta key={x.czesc} c={x} ust={d.ustawienia} onEdit={() => go(x.czesc)} />)}
      </ul>
      <Ustawienia u={d.ustawienia} onSaved={load} />
    </div>
  );
}
