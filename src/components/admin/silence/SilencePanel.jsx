import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import SoundLibrary from "./library/SoundLibrary";
import SignalsTab from "./library/SignalsTab";
import SilenceSettingsForm from "./SilenceSettingsForm";
import SilenceModeSettings from "./SilenceModeSettings";
import SilenceStats30 from "./SilenceStats30";
import BackgroundsSection from "./backgrounds/BackgroundsSection";
import { SETTINGS_DEFAULTS } from "@/components/exmortis/cisza/prefs";
import { useSearchParams } from "react-router-dom";
import { ViewTabs } from "@/components/admin/ui/kit";
import TresciTab from "./cisza2/TresciTab";
import CoramTab from "./cisza2/CoramTab";
import RozaniecTab from "./cisza2/modlitwy/RozaniecTab";

// CISZA 2.0 (9.12.2026): trzy zakładki — Chwila ciszy (dotychczasowy minutnik), Treści (medytacje, dobre słowo,
// modlitwy, rozważania, lectio), Coram Deo (liturgia, oprawy, refleksje AETERNUM), Różaniec i Koronka (10.12.2026). Zakładka w adresie (?tab=).
const TABS = [["chwila", "Chwila ciszy"], ["tresci", "Treści"], ["coram", "Coram Deo"], ["rozaniec", "Różaniec i Koronka"]];
export default function SilencePanel() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get("tab")) ? params.get("tab") : "chwila";
  return (
    <div className="space-y-8">
      <ViewTabs tabs={TABS.map(([k, l]) => [k, l, null])} value={tab} onChange={(k) => setParams({ tab: k }, { replace: true })} label="Cisza" />
      {tab === "chwila" && <Minutnik />}
      {tab === "tresci" && <TresciTab />}
      {tab === "coram" && <CoramTab />}
      {tab === "rozaniec" && <RozaniecTab />}
    </div>
  );
}

// Chwila ciszy (minutnik) — tryb, sygnały (biblioteka utworów tylko przy włączonej muzyce), ustawienia, tła, statystyki.
function Minutnik() {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    base44.entities.SilenceSettings.filter({}, { limit: 1 }).then((p) => setSettings({ ...SETTINGS_DEFAULTS, ...(p.items[0] || {}) }));
  }, []);

  if (!settings) return <p className="text-foreground/50">Ładowanie…</p>;
  const merge = (s) => setSettings((c) => ({ ...c, ...s }));

  return (
    <div className="space-y-10">
      <SilenceModeSettings settings={settings} onSaved={merge} />
      {settings.muzyka_wlaczona ? <SoundLibrary /> : (
        <section className="space-y-5">
          <h2 className="relic-heading text-2xl">Sygnały (wstęp i zakończenie)</h2>
          <SignalsTab />
        </section>
      )}
      <SilenceSettingsForm settings={settings} onSaved={merge} />
      <BackgroundsSection />
      <SilenceStats30 />
    </div>
  );
}