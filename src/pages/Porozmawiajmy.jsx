import React, { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Check } from "lucide-react";
import { useAccountPrefill } from "@/components/common/AccountContact";
import { sendForm } from "@/lib/outbox";
import { useCrisis } from "@/components/crisis/CrisisContext";
import { ROZMOWA_TAG } from "@/components/studio/rozmowa";

// EXLIVE (17.12.2026): „Porozmawiajmy” — dobrowolna prośba o rozmowę po spotkaniu (przycisk akcji w pokoju).
// Trafia do Skrzynki (contact_messages) z oznaczeniem spotkania; bez zapisu do Listów ani kampanii.
export default function Porozmawiajmy() {
  const [params] = useSearchParams();
  const spotkanie = String(params.get("z") || "").replace(/[\r\n]+/g, " ").slice(0, 120);
  const [form, setForm] = useState({ name: "", email: "", message: "", website: "" });
  useAccountPrefill((a) => setForm((f) => ({ ...f, name: f.name || a.firstName, email: f.email || a.email })));
  const { open: openCrisis } = useCrisis();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    const head = `${ROZMOWA_TAG}${spotkanie ? ` po spotkaniu: ${spotkanie}` : ""}`;
    try {
      const res = await sendForm("createContactMessage", { ...form, message: `${head}\n\n${form.message.trim() || "(bez dodatkowej wiadomości)"}` });
      setSent(true);
      if (res?.pilne) openCrisis();
    } catch (err) {
      setError(err?.response?.data?.error || "Nie udało się wysłać. Spróbuj ponownie albo napisz na kontakt@exmortis.pl.");
    } finally { setBusy(false); }
  };

  const input = "w-full bg-black border hairline p-3 text-[#F5EFE1]";
  return (
    <div className="min-h-[70svh] pt-32 pb-24 px-5">
      <div className="mx-auto max-w-xl">
        <p className="technical text-[10px] gold-text mb-4">PO SPOTKANIU</p>
        <h1 className="shop-heading text-3xl md:text-4xl text-[#F5EFE1]">Porozmawiajmy</h1>
        {spotkanie && <p className="text-foreground/70 mt-3">{spotkanie}</p>}
        {sent ? (
          <div className="mt-8 space-y-4" role="status">
            <p className="flex items-center gap-2 text-[#F5EFE1]"><Check className="h-5 w-5 text-[#C9A24A]" aria-hidden="true" /> Dziękuję. Odezwę się na podany adres e-mail.</p>
            <p className="text-sm text-foreground/60">Możesz wrócić do spotkania — ta karta nie przerwała połączenia.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-4">
            <p className="text-foreground/75 leading-relaxed">Zostaw imię i adres e-mail. Odezwę się osobiście i umówimy rozmowę w dogodnym terminie.</p>
            <label className="block text-sm text-foreground/80">Imię
              <input className={input} maxLength={200} autoComplete="given-name" value={form.name} onChange={set("name")} required />
            </label>
            <label className="block text-sm text-foreground/80">Adres e-mail
              <input type="email" className={input} maxLength={200} autoComplete="email" value={form.email} onChange={set("email")} required />
            </label>
            <label className="block text-sm text-foreground/80">Kilka słów (nieobowiązkowo)
              <textarea rows={4} className={input} maxLength={2000} value={form.message} onChange={set("message")} />
            </label>
            <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={form.website} onChange={set("website")} />
            <button className="btn-relic min-h-[44px]" disabled={busy || !form.name.trim() || !form.email.trim()}>{busy ? "Wysyłam…" : "Poproś o rozmowę"}</button>
            <p className="text-xs text-foreground/55 leading-relaxed">
              Zgłoszenie widzi tylko prowadzący. Nie zapisuje Cię do Listów ani żadnych wiadomości marketingowych.
              Szczegóły w <Link className="underline" to="/polityka-prywatnosci">polityce prywatności</Link>.
            </p>
            {error && <p role="alert" className="text-[#E6C57C]">{error}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
