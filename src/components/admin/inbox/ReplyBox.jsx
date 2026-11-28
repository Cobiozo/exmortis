import React, { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { confirmDialog } from "@/components/admin/ui/confirmDialog";

// Odpowiedź z panelu (28.11.2026): mail z adresu strony, zapis w historii wiadomości, status „Odpowiedziane”.
// Gotowa odpowiedź wstawia się jednym kliknięciem; {imie} → imię nadawcy.
const when = (d) => new Date(d).toLocaleString("pl-PL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" });

export default function ReplyBox({ m, templates, onSent }) {
  const [text, setText] = useState("");
  const [subject, setSubject] = useState("Odpowiedź na Twoją wiadomość — exmortis");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const first = String(m.name || "").trim().split(/\s+/)[0] || "";
  const use = (t) => setText(String(t.body || "").replace(/\{imie\}/g, first).replace(/ ,/g, ","));
  const send = async () => {
    if (text.trim().length < 2) return setErr("Wpisz treść odpowiedzi.");
    if (!(await confirmDialog(`Wysłać odpowiedź do ${m.email}? Zostanie zapisana w historii tej wiadomości.`, "Wyślij"))) return;
    setBusy(true); setErr("");
    try {
      const r = await base44.functions.invoke("adminDashboard", { action: "inbox_reply", id: m.id, body: text, subject });
      setText("");
      onSent?.(r.data.reply);
    } catch (e) { setErr(e?.response?.data?.error || "Nie udało się wysłać."); }
    setBusy(false);
  };
  const replies = Array.isArray(m.replies) ? m.replies : [];
  return (
    <div className="space-y-3">
      {replies.length > 0 && (
        <div className="space-y-2">
          {replies.map((r, i) => (
            <div key={i} className="border-l-2 border-emerald-500/50 pl-3">
              <p className="text-[11px] text-emerald-400/80">Twoja odpowiedź · {when(r.at)}</p>
              <p className="text-sm text-foreground/75 whitespace-pre-line">{r.body}</p>
            </div>
          ))}
        </div>
      )}
      {templates?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-foreground/45">Gotowe odpowiedzi:</span>
          {templates.map((t) => <button key={t.name} type="button" onClick={() => use(t)} className="text-[11px] border hairline px-2 py-1 text-foreground/70 hover:gold-text hover:border-[#C9A24A]/40">{t.name}</button>)}
        </div>
      )}
      <input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Temat odpowiedzi"
        className="w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none" />
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder={`Dzień dobry${first ? ` ${first}` : ""},\n\n…`}
        className="w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none" aria-label="Treść odpowiedzi" />
      {err && <p className="text-xs text-[#E8C547]" role="alert">{err}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={send} disabled={busy || !text.trim()} className="btn-relic !py-2 !px-4 text-[11px] disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Wyślij odpowiedź
        </button>
        <span className="text-[11px] text-foreground/45">Mail wychodzi z adresu strony; klient może po prostu odpisać.</span>
      </div>
    </div>
  );
}
