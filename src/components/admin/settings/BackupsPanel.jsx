import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Database, Download } from "lucide-react";

const mb = (b) => `${(Number(b || 0) / 1024 / 1024).toFixed(2)} MB`;
const when = (v) => (v ? String(v).slice(0, 16).replace("T", " ") : "—");

// Kopie zapasowe: lista, pobranie (podpisany link 5 minut) i wykonanie na żądanie.
export default function BackupsPanel() {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  // Test odtworzenia kopii (28.11.2026).
  const [test, setTest] = useState(null);
  const [testing, setTesting] = useState(false);
  const [last, setLast] = useState(null);

  const load = () =>
    base44.functions
      .invoke("backupAdmin", { action: "list" })
      .then((r) => setItems(r.data.items || []))
      .catch(() => setItems([]));

  useEffect(() => {
    load();
    base44.functions.invoke("backupAdmin", { action: "verify_last" }).then((r) => setLast(r.data.last)).catch(() => {});
  }, []);

  const verify = async () => {
    setTesting(true); setTest(null);
    await base44.functions.invoke("backupAdmin", { action: "verify" })
      .then((r) => { setTest(r.data); setLast(r.data); })
      .catch((e) => setTest({ error: e?.response?.data?.error || "Test się nie udał." }));
    setTesting(false);
  };

  const make = async () => {
    setBusy(true); setMsg(null);
    await base44.functions.invoke("backupAdmin", { action: "now" })
      .then((r) => { setMsg({ ok: true, text: `Gotowe: ${mb(r.data.size)} · ${r.data.rows} wierszy.` }); return load(); })
      .catch((e) => setMsg({ ok: false, text: e?.response?.data?.error || "Nie udało się zrobić kopii." }));
    setBusy(false);
  };

  const download = async (id) => {
    setMsg(null);
    await base44.functions.invoke("backupAdmin", { action: "download", id })
      .then((r) => { window.location.href = r.data.url; })
      .catch((e) => setMsg({ ok: false, text: e?.response?.data?.error || "Nie udało się pobrać kopii." }));
  };

  return (
    <section className="border hairline p-6 md:p-8">
      <div className="flex items-center gap-3 mb-2">
        <Database className="h-5 w-5 gold-text" />
        <h2 className="relic-heading text-xl">Kopie zapasowe</h2>
      </div>
      <p className="text-sm text-foreground/50 mb-6">
        Raz w tygodniu (niedziela ok. 3:30) powstaje kopia najważniejszych danych — zamówienia, zwroty,
        zapisy, produkty, biblioteka i rezerwacje. Zostaje 8 najnowszych. Kopie są plikami prywatnymi:
        pobranie tworzy link ważny 5 minut i zapisuje wpis w logu bezpieczeństwa.
      </p>

      <div className="flex flex-wrap items-center gap-4 mb-6">
        <button onClick={make} disabled={busy} className="btn-relic">
          {busy ? "Robię kopię…" : "Zrób kopię teraz"}
        </button>
        <button onClick={verify} disabled={testing || busy} className="btn-ghost px-4 py-2 disabled:opacity-60">
          {testing ? "Sprawdzam odtworzenie…" : "Sprawdź odtworzenie najnowszej kopii"}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "gold-text" : "blood-text"}`}>{msg.text}</span>}
      </div>
      <p className="text-xs text-foreground/45 -mt-3 mb-6">
        Test wgrywa najnowszą kopię do tymczasowego, osobnego schematu w bazie, liczy wiersze każdej tabeli i od razu go usuwa — dane na stronie nie są ruszane.
        Warto zrobić raz na kwartał.{last?.at ? ` Ostatni test: ${when(last.at)} — ${last.ok ? "wszystko odtworzone" : `problemy w ${last.failed} tabelach`}.` : " Test nie był jeszcze robiony."}
      </p>
      {test && (test.error ? <p className="text-sm blood-text mb-6">{test.error}</p> : (
        <div className="border hairline p-4 mb-6 space-y-2">
          <p className={`text-sm ${test.ok ? "gold-text" : "blood-text"}`}>
            {test.ok ? "Kopia odtwarza się w całości." : `Problemy w ${test.failed} tabelach.`} Kopia z {when(test.backup_at)} · {mb(test.size)} · test trwał {test.seconds} s.
          </p>
          <div className="max-h-64 overflow-auto text-xs">
            <table className="w-full">
              <thead><tr className="text-foreground/45 text-left"><th className="py-1 pr-3">Tabela</th><th className="pr-3">W kopii</th><th className="pr-3">Odtworzone</th><th className="pr-3">Teraz w bazie</th><th /></tr></thead>
              <tbody>{test.tables.map((t) => (
                <tr key={t.table} className={t.ok ? "text-foreground/70" : "blood-text"}>
                  <td className="py-0.5 pr-3 font-mono">{t.table}</td><td className="pr-3">{t.backup}</td>
                  <td className="pr-3">{t.kind === "encja" ? "— (rekordy aplikacji)" : t.restored ?? "—"}</td><td className="pr-3">{t.live ?? "—"}</td>
                  <td>{t.ok ? "✓" : t.note || "różnica"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      ))}

      {items === null ? (
        <p className="technical text-[10px] text-foreground/40">WCZYTUJĘ…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-foreground/50">Nie ma jeszcze żadnej kopii.</p>
      ) : (
        <div className="border hairline divide-y divide-[#3D3D3F]/40">
          {items.map((b) => (
            <div key={b.id} className="flex items-center gap-4 px-4 py-3">
              <span className="flex-1 min-w-0">
                <span className="block font-mono text-xs text-foreground/80">{when(b.created_at)}</span>
                <span className="block text-xs text-foreground/50 mt-1">
                  {b.status === "blad"
                    ? `Nie udało się: ${b.blad || "błąd"}`
                    : `${mb(b.size)} · ${b.rows} wierszy · ${b.tables.length} tabel · ${b.format}`}
                  {b.kto ? ` · ${b.kto}` : ""}
                </span>
              </span>
              {b.status === "gotowa" && (
                <button onClick={() => download(b.id)} className="btn-ghost px-4 py-2">
                  <Download className="h-4 w-4" /> Pobierz
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}