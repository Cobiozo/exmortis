import React, { useEffect, useRef, useState } from "react";
import { useAccountPrefill, AccountContactLine } from "@/components/common/AccountContact";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { track } from "@/lib/track";
import { FUNNEL } from "@/lib/funnelEvents";
import Section from "./Section";
import { TextInput, TextArea, CheckRow } from "./PowrotFields";
import { POWROT } from "@/lib/powrotOffer";

// 10.12.2026: wyłącznie niewiążące zainteresowanie programem (bez kwalifikacji). Wymagane: imię, e-mail, pełnoletność.
// Wiadomość opcjonalna, bez telefonu. Osobna, dobrowolna, domyślnie niezaznaczona zgoda na jednorazową informację o naborze —
// treść zgody zapisuje serwer w rejestrze zgód (Consent, rodzaj powrot_nabor).
const DRAFT_KEY = "exm_powrot_draft_v1";
const readDraft = () => {
  try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null") || {}; return { full_name: d.full_name || "", email: d.email || "", situation: d.situation || "" }; }
  catch { return {}; }
};
const saveDraft = (f) => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ full_name: f.full_name, email: f.email, situation: f.situation })); } catch { /* bez szkicu */ } };
const dropDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* bez szkicu */ } };
const INITIAL = { full_name: "", email: "", situation: "", consent_adult: false, consent_nabor: false };

export default function PowrotForm() {
  const [form, setForm] = useState(() => ({ ...INITIAL, ...readDraft() }));
  const [errors, setErrors] = useState({});
  const acc = useAccountPrefill((a) => setForm((x) => ({ ...x, full_name: x.full_name || a.name, email: x.email || a.email })));
  const [manual, setManual] = useState(false);
  const fromAccount = acc.signedIn && !manual;
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const setDirect = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  // Szkic w przeglądarce: odpowiedzi nie giną po przypadkowym zamknięciu karty.
  useEffect(() => { if (!sent) saveDraft(form); }, [form, sent]);
  const clearErr = (k) => setErrors((x) => (x[k] ? { ...x, [k]: undefined } : x));
  // Pierwsza interakcja z formularzem — jedno zdarzenie na wizytę.
  const started = useRef(false);
  const markStart = () => { if (!started.current) { started.current = true; track(FUNNEL.powrotFormStart); } };

  const field = (k, type = "text") => ({
    value: form[k],
    onChange: (e) => { markStart(); setDirect(k, e.target.value); clearErr(k); },
    error: errors[k],
    type,
  });
  const check = (k) => ({
    checked: form[k],
    error: errors[k],
    onChange: (v) => { markStart(); setDirect(k, v); clearErr(k); },
  });

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.full_name.trim()) errs.full_name = "Podaj imię.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = "Podaj poprawny adres e-mail.";
    if (!form.consent_adult) errs.consent_adult = "Program jest dla osób pełnoletnich.";
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError("Uzupełnij zaznaczone pola.");
      return;
    }
    setSending(true);
    setError("");
    try {
      await base44.functions.invoke("createPowrotApplication", {
        full_name: form.full_name, email: form.email, situation: form.situation,
        consent_rodo: true, consent_adult: form.consent_adult, consent_nabor: form.consent_nabor === true,
      });
      track("Lead", { content_name: "powrot" });
      setSent(true);
      dropDraft();
    } catch (err) {
      setError(err?.response?.status === 400 || err?.response?.status === 429 ? err.response.data?.error || "Sprawdź formularz." : "Nie udało się wysłać wiadomości. Spróbuj ponownie.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Section dark id="formularz" label="ZAINTERESOWANIE">
      <div className="grid md:grid-cols-2 gap-12 md:gap-20">
        <div className="min-w-0">
          <h2 lang="pl" className="relic-heading text-[clamp(2rem,8vw,2.75rem)] md:text-[clamp(2.25rem,4.2vw,3.75rem)] leading-[0.95] mb-6 break-words">
            Zainteresowanie<br /><span className="gold-text">programem</span>
          </h2>
          <p className="text-foreground/60 leading-relaxed max-w-md">
            Imię i adres e-mail wystarczą. Każdą wiadomość czytam osobiście.
          </p>
          <p className="text-foreground/60 leading-relaxed max-w-md mt-4">
            Program POWRÓT jest w przygotowaniu i nie prowadzę jeszcze naboru. Jeśli chcesz, zaznacz zgodę,
            a wyślę Ci jednorazową informację o jego rozpoczęciu.
          </p>
          <p className="technical text-[10px] text-foreground/55 mt-8">
            BEZPŁATNIE · NIEWIĄŻĄCO
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-foreground/55 text-sm mb-4">
            Nie wiesz, czy to dla Ciebie? Zacznij od{" "}
            <Link to="/test?src=powrot" className="gold-text hover:underline">
              testu «Która śmierć jest Twoja?»
            </Link>
          </p>
          <p className="text-sm text-foreground/75 mb-8">
            Planowana cena: <span className="gold-text">{POWROT.priceFull}</span>
            <span className="block text-xs text-foreground/55 mt-1">{POWROT.installments}</span>
            <span className="block text-xs text-foreground/55 mt-1">{POWROT.priceNote}</span>
          </p>
          {sent ? (
            <div className="border border-[#C9A24A]/40 p-8 md:p-10 flex flex-col items-center justify-center text-center gap-6 h-full">
              <div className="w-14 h-14 border-2 border-[#C9A24A] rounded-full flex items-center justify-center">
                <Check className="h-7 w-7 gold-text" />
              </div>
              <p className="relic-heading text-2xl gold-text">Dziękuję</p>
              <p className="text-foreground/60 leading-relaxed">
                {form.situation.trim() ? "Przeczytam Twoją wiadomość osobiście." : "Dziękuję za zainteresowanie programem."}
                {form.consent_nabor ? " Gdy ruszy nabór, wyślę Ci jednorazową informację e-mail." : ""}
                {" "}Potwierdzenie przyszło też na Twój e-mail.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-8 rounded-[var(--exm-r-card)] border hairline bg-[#0F0F10] p-6 md:p-8">
              <div className="space-y-6">
                <TextInput label="Imię" required {...field("full_name")} />
                {fromAccount && !errors.email
                  ? <AccountContactLine email={acc.email} lead="Odpowiem na:" onChange={() => setManual(true)} />
                  : <TextInput label="E-mail" required {...field("email")} />}
                <TextArea
                  label="Jeśli chcesz, napisz, czego chcesz się dowiedzieć o programie"
                  hint="Nie podawaj informacji o stanie zdrowia, diagnozach, leczeniu ani prywatnych danych innych osób."
                  rows={4}
                  {...field("situation")}
                />
              </div>

              <div className="space-y-4 border-t hairline pt-8">
                <p className="text-xs text-foreground/60 leading-relaxed">
                  Administratorem danych jest Dawid Kowalczyk (EXMORTIS). Przetwarzam je, aby odpowiedzieć na Twoją wiadomość.
                  Wysłanie formularza nie jest zgłoszeniem do naboru, kwalifikacją ani zakupem i nie zapisuje do newslettera.
                  Szczegóły i Twoje prawa:{" "}
                  <Link to="/polityka-prywatnosci" className="gold-text underline">Polityka prywatności</Link>.
                </p>
                <CheckRow {...check("consent_adult")}>
                  Oświadczam, że mam ukończone 18 lat. <span className="gold-text">*</span>
                </CheckRow>
                <CheckRow {...check("consent_nabor")}>
                  Chcę otrzymać jednorazową informację e-mail o rozpoczęciu naboru do programu POWRÓT.
                  <span className="block text-xs text-foreground/55 mt-1">Dobrowolnie. Zgodę możesz wycofać w każdej chwili, odpowiadając na wiadomość potwierdzającą.</span>
                </CheckRow>
              </div>

              {error && <p className="text-sm blood-text">{error}</p>}
              <p className="text-xs text-foreground/60 leading-relaxed">
                Formularz służy wyłącznie do kontaktu w sprawie programu POWRÓT. Nie jest kanałem pomocy kryzysowej
                i nie jest monitorowany całodobowo. W przypadku bezpośredniego zagrożenia życia lub zdrowia zadzwoń pod numer{" "}
                <a href="tel:112" className="gold-text underline">112</a>. Wsparcie w kryzysie emocjonalnym:{" "}
                <a href="tel:116123" className="gold-text underline">116 123</a>,{" "}
                <a href="tel:800702222" className="gold-text underline">800 70 2222</a>.
              </p>
              <button type="submit" disabled={sending} className="btn-relic w-full disabled:opacity-60">
                {sending ? "Wysyłam…" : "Wyrażam zainteresowanie"}{" "}
                {!sending && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          )}
        </div>
      </div>
    </Section>
  );
}
