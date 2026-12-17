import React, { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Check } from "lucide-react";
import { useAccountPrefill } from "@/components/common/AccountContact";
import { sendForm } from "@/lib/outbox";
import { useCrisis } from "@/components/crisis/CrisisContext";

// EXLIVE (17.12.2026): „Porozmawiajmy” — dobrowolna prośba o rozmowę po spotkaniu (przycisk akcji w pokoju).
// Trafia do Skrzynki (contact_messages) z oznaczeniem spotkania; bez zapisu do Listów ani kampanii.
export const ROZMOWA_TAG = "[Prośba o rozmowę]";

export default function Porozmawiajmy() {
  const [params] = useSearchParams();
  const spotkanie = String(params.get("z") || "").slice(0, 120);
  const [form, setForm] = useState({ name: "", email: "", message: "", website: "" });
  const acc = useAccountPrefill((a) => setForm((f) => ({ ...f, name: f.name || a.firstName, email: f.email || a.email })));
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

  return (
    <div className="min-h-[70svh] pt-32 pb-24 px-5">
      <div className="mx-auto max-w-xl">
        <p className="technical text-[10px] gold-text mb-4">PORozmawiajmy".toUpperCase ? "PORozmawiajmy" : ""</p>
      </div>
    </div>
  );
}
