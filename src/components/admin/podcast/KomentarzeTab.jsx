import React, { useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, Eye, EyeOff, Reply, Trash2, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { EmptyState, FilterChips, Notice, SkeletonList } from "@/components/admin/ui/kit";

// Głos → Podcast → Komentarze (9.12.2026): komentarze osób z kontem pod odcinkami. Widoczne od razu;
// „pilne” (sygnały kryzysu) czekają ukryte na Twoją decyzję — najpierw kontakt z osobą, publikacja tylko jeśli ma sens.
const call = async (action, payload = {}) => {
  try { return (await base44.functions.invoke("podcastSpolecznosc", { action, ...payload })).data; }
  catch (e) { throw new Error(e?.response?.data?.error || "Nie udało się połączyć z serwerem."); }
};
const STATUS = { widoczny: "Widoczny", ukryty: "Ukryty", pilny: "Pilny — ukryty" };
const tone = { widoczny: "border-[#9FD3A0]/40 text-[#9FD3A0]", ukryty: "border-foreground/30 text-foreground/55", pilny: "border-[#BC1E22]/60 text-[#E8676A]" };

export default function KomentarzeTab() {
  const [data, setData] = useState(null);
  const [st, setSt] = useState("");
  const [err, setErr] = useState("");
  const [reply, setReply] = useState(null); // { id, text }
  const [del, setDel] = useState(null);
  const load = () => call("admin_list", { status: st }).then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (fn) => { setErr(""); try { await fn(); await load(); } catch (e) { setErr(e.message); } };

  if (!data && !err) return <SkeletonList rows={4} />;
  const items = data?.items || [];
  const c = data?.counts || {};
  return (
    <div className="space-y-5">
      {c.pilne > 0 && (
        <Notice tone="error"><AlertTriangle className="mr-2 inline h-4 w-4" />Pilne komentarze: {c.pilne}. Mają sygnały kryzysu, więc nie zostały opublikowane. Osoba zobaczyła numery pomocy. Jej e-mail jest przy komentarzu — rozważ kontakt.</Notice>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <FilterChips label="Stan komentarza" value={st} onChange={setSt}
          items={[["", "Wszystkie", c.wszystkie], ["widoczny", "Widoczne"], ["ukryty", "Ukryte"], ["pilny", "Pilne", c.pilne || null]]} />
        <span className="ml-auto text-xs text-foreground/50">Ostatnie 7 dni: {c.tydzien || 0}</span>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      {!items.length ? <EmptyState>Nie ma jeszcze komentarzy{st ? " w tym widoku" : ""}. Pojawią się tu, gdy ktoś z kontem skomentuje odcinek.</EmptyState> : (
        <ul className="space-y-3">
          {items.map((k) => (
            <li key={k.id} className={`border p-4 space-y-3 text-sm ${k.status === "pilny" ? "border-[#BC1E22]/50" : "hairline"}`}>
              <div className="flex flex-wrap items-center gap-2 text-xs text-foreground/55">
                <span className={`border px-1.5 py-0.5 ${tone[k.status]}`}>{STATUS[k.status]}</span>
                <span className="text-foreground">{k.autor}</span>
                <span>· {k.email}</span>
                <span>· {new Date(k.created_at).toLocaleString("pl-PL", { dateStyle: "medium", timeStyle: "short" })}</span>
                {k.slug && <a href={`/glos/${k.slug}#komentarze`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:gold-text">· {k.odcinek} <ExternalLink className="h-3 w-3" /></a>}
              </div>
              <p className="whitespace-pre-line break-words text-foreground/85 leading-relaxed">{k.tresc}</p>
              {k.odpowiedz && reply?.id !== k.id && (
                <div className="border-l-2 border-[#C9A24A]/50 pl-3"><p className="text-xs gold-text">Twoja odpowiedź</p><p className="whitespace-pre-line text-foreground/75">{k.odpowiedz}</p></div>
              )}
              {reply?.id === k.id && (
                <div className="space-y-2">
                  <textarea rows={3} maxLength={1500} value={reply.text} onChange={(e) => setReply({ ...reply, text: e.target.value })} className="w-full bg-transparent border hairline px-3 py-2 text-sm" placeholder="Odpowiedź widoczna pod komentarzem jako „Dawid · exmortis”. Puste pole usuwa odpowiedź." />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => act(async () => { await call("admin_reply", { id: k.id, odpowiedz: reply.text }); setReply(null); })} className="btn-relic !px-4 !py-2 text-[12px]">Zapisz odpowiedź</button>
                    <button type="button" onClick={() => setReply(null)} className="btn-ghost !px-4 !py-2 text-[12px]">Anuluj</button>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {reply?.id !== k.id && <button type="button" onClick={() => setReply({ id: k.id, text: k.odpowiedz || "" })} className="btn-ghost !px-3 !py-1.5 text-[11px]"><Reply className="h-3.5 w-3.5" /> {k.odpowiedz ? "Zmień odpowiedź" : "Odpowiedz"}</button>}
                {k.status === "widoczny"
                  ? <button type="button" onClick={() => act(() => call("admin_status", { id: k.id, status: "ukryty" }))} className="btn-ghost !px-3 !py-1.5 text-[11px]"><EyeOff className="h-3.5 w-3.5" /> Ukryj</button>
                  : <button type="button" onClick={() => act(() => call("admin_status", { id: k.id, status: "widoczny" }))} className="btn-ghost !px-3 !py-1.5 text-[11px]"><Eye className="h-3.5 w-3.5" /> {k.status === "pilny" ? "Opublikuj mimo to" : "Pokaż"}</button>}
                {del === k.id ? (
                  <span className="flex items-center gap-2 text-xs text-[#E8676A]">Usunąć na stałe?
                    <button type="button" onClick={() => { setDel(null); act(() => call("admin_delete", { id: k.id })); }} className="border border-[#BC1E22]/60 px-2 py-1"><Trash2 className="inline h-3.5 w-3.5" /> Usuń</button>
                    <button type="button" onClick={() => setDel(null)} aria-label="Anuluj"><X className="h-4 w-4 text-foreground/50" /></button>
                  </span>
                ) : <button type="button" onClick={() => setDel(k.id)} aria-label="Usuń komentarz" className="ml-auto p-1.5 text-foreground/45 hover:text-[#E8676A]"><Trash2 className="h-4 w-4" /></button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
