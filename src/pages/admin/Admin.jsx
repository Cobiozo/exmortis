import React, { Suspense, useEffect } from "react";
import lazyPage from "@/lib/lazyPage";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import MfaGate from "@/components/admin/MfaGate";
import { useNoIndex } from "@/lib/useNoIndex";
import { ShieldAlert, RefreshCw } from "lucide-react";
import AdminDashboard from "@/components/admin/AdminDashboard";
import TechDashboard from "@/components/admin/TechDashboard";
import AdminShell from "@/components/admin/layout/AdminShell";
import useDashboardData, { warmDashboard, markAdminBrowser, isKnownAdminBrowser } from "@/components/admin/layout/useDashboardData";

// Moduły ładowane na żądanie (telefon nie pobiera całego panelu naraz).
// Najechanie na pozycję menu zaczyna pobierać moduł zawczasu — po kliknięciu otwiera się od razu.
const LOAD = {
  spotkania: () => import("@/components/admin/EventsManager"),
  rezerwacje: () => import("@/components/admin/booking/BookingAdmin"),
  ogloszenia: () => import("@/components/admin/announce/AnnouncementsAdmin"),
  cisza: () => import("@/components/admin/silence/SilencePanel"),
  skarbiec: () => import("@/components/admin/ProductsManager"),
  zamowienia: () => import("@/components/admin/orders/OrdersPanel"),
  funnel: () => import("@/components/admin/stats/FunnelPanel"),
  free: () => import("@/components/admin/stats/FreeMaterialsPanel"),
  silenceStats: () => import("@/components/admin/SilenceStatsPanel"),
  testy: () => import("@/components/admin/TestCountPanel"),
  raport: () => import("@/components/admin/stats/MonthlyReportBox"),
  kalendarz: () => import("@/components/admin/calendar/ContentCalendar"),
  studio: () => import("@/components/admin/studio/StudioPanel"),
  exlive: () => import("@/components/admin/exlive/ExlivePanel"),
  ankiety: () => import("@/components/admin/ankiety/AnkietyPanel"),
  glos: () => import("@/components/admin/glos/GlosAdmin"),
  skrzynka: () => import("@/components/admin/inbox/InboxPanel"),
  tablica: () => import("@/components/admin/individual/IndividualBoard"),
  szukaj: () => import("@/components/admin/search/SearchPanel"),
  kontakty: () => import("@/components/admin/ContactsTabs"),
  powrot: () => import("@/components/admin/powrot/PowrotPanel"),
  rozmowa: () => import("@/components/admin/prog/ProgPanel"),
  obok: () => import("@/components/admin/obok/ObokAdmin"),
  rozdroza: () => import("@/components/admin/rozdroza/RozdrozaAdmin"),
  klienci: () => import("@/components/admin/clients/ClientsPanel"),
  biblioteka: () => import("@/components/admin/library/LibraryPanel"),
  grupy: () => import("@/components/admin/library/GroupsTab"),
  wiadomosci: () => import("@/components/admin/library/MessagesPanel"),
  historia: () => import("@/components/admin/library/HistoryPanel"),
  rabaty: () => import("@/components/admin/DiscountsPanel"),
  bezpieczenstwo: () => import("@/components/admin/security/SecurityPanel"),
  "dane-osoby": () => import("@/components/admin/gdpr/PersonDataPanel"),
  newsletter: () => import("@/components/admin/NewsletterManager"),
  tresci: () => import("@/components/admin/cms/ContentHub"),
  menu: () => import("@/components/admin/cms/nav/NavEditor"),
  integracje: () => import("@/components/admin/IntegrationsManager"),
  ustawienia: () => import("@/components/admin/settings/SiteSettingsPanel"),
};
const C = Object.fromEntries(Object.entries(LOAD).map(([k, f]) => [k, lazyPage(f)]));
const PersonData = C["dane-osoby"];
const PRELOAD = { statystyki: ["funnel", "free", "silenceStats", "testy"] };
const preloaded = new Set();
const preload = (key) => {
  (PRELOAD[key] || [key]).forEach((k) => {
    if (preloaded.has(k) || !LOAD[k]) return;
    preloaded.add(k);
    LOAD[k]().catch(() => preloaded.delete(k));
  });
};

const SECTIONS = {
  skrzynka: ["Skrzynka — wiadomości z formularza", () => <C.skrzynka />],
  tablica: ["Klienci indywidualni — tablica", () => <C.tablica />],
  szukaj: ["Szukaj w panelu", () => <C.szukaj />],
  spotkania: ["Spotkania", () => <C.spotkania />],
  rezerwacje: ["Rezerwacje — praca indywidualna", () => <C.rezerwacje />],
  ogloszenia: ["Ogłoszenia", () => <C.ogloszenia />],
  cisza: ["Cisza", () => <C.cisza />],
  skarbiec: ["Skarbiec", () => <C.skarbiec />],
  zamowienia: ["Zamówienia", () => <C.zamowienia />],
  statystyki: ["Statystyki", () => <div className="space-y-16"><C.raport /><C.funnel /><C.free /><C.silenceStats /><C.testy /></div>],
  kalendarz: ["Kalendarz treści", () => <C.kalendarz />],
  studio: ["Studio spotkań", () => <C.studio />],
  exlive: ["EXLIVE — webinary i spotkania", () => <C.exlive />],
  ankiety: ["Ankiety", () => <C.ankiety />],
  glos: ["Głos — podcast i muzyka", () => <C.glos />],
  kontakty: ["Baza kontaktów", () => <C.kontakty />],
  powrot: ["Zgłoszenia POWRÓT", () => <C.powrot />],
  rozmowa: ["Rozmowa na progu — uczestnicy", () => <C.rozmowa />],
  // Dawna sekcja „Podcast” (do 27.11.2026) — adres prowadzi do Głosu, widok Podcast.
  podcast: ["Głos — podcast i muzyka", () => <Navigate to="/admin/glos?widok=podcast" replace />],
  obok: ["Obok", () => <C.obok />],
  rozdroza: ["Rozdroża", () => <C.rozdroza />],
  klienci: ["Osoby i klienci", () => <C.klienci />],
  biblioteka: ["Biblioteka", () => <C.biblioteka />],
  grupy: ["Grupy", () => <C.grupy />],
  // Sekcje modułu biblioteki i wiadomości — wyłącznie dla roli „admin".
  wiadomosci: ["Wiadomości", () => <C.wiadomosci />],
  historia: ["Historia zmian", () => <C.historia />],
  rabaty: ["Kody rabatowe", () => <C.rabaty />],
  bezpieczenstwo: ["Bezpieczeństwo", () => <C.bezpieczenstwo />],
  "dane-osoby": ["Dane osoby (RODO)", () => <PersonData />],
  newsletter: ["Newsletter i subskrybenci", () => <C.newsletter />],
  tresci: ["Treści stron", () => <C.tresci />],
  menu: ["Menu i stopka", () => <C.menu />],
  integracje: ["Integracje", () => <C.integracje />],
  ustawienia: ["Ustawienia strony", () => <C.ustawienia />],
  testy: ["Ukończenia testu", () => <C.testy />],
};

// Rola „techniczna”: ustawienia, treści, wygląd — bez danych osobowych.
const TECH = ["tresci", "menu", "ustawienia", "integracje", "cisza"];

const Spinner = () => (
  <div className="py-16 flex justify-center"><div className="w-6 h-6 border-2 border-[#3D3D3F] border-t-[#C9A24A] rounded-full animate-spin" /></div>
);
const hhmm = (t) => new Date(t).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" });

export default function Admin() {
  useNoIndex();
  const { section } = useParams();
  const { user: me, isLoadingAuth, authChecked } = useAuth();
  const isAdmin = me?.role === "admin";

  // Przeglądarka, w której panel był już otwierany: dane pulpitu zaczynają się pobierać od razu,
  // równolegle ze sprawdzaniem logowania (serwer i tak sprawdza uprawnienia przy każdym zapytaniu).
  useEffect(() => { if (isKnownAdminBrowser()) warmDashboard(); }, []);
  useEffect(() => { if (isAdmin) markAdminBrowser(); }, [isAdmin]);
  const { d, at, refresh, refreshing } = useDashboardData({ enabled: isAdmin });

  if (isLoadingAuth || !authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0A0B]">
        <div className="w-8 h-8 border-4 border-[#3D3D3F] border-t-[#C9A24A] rounded-full animate-spin" />
      </div>
    );
  }

  const tech = me?.role === "techniczna";
  if (!me || (!isAdmin && !tech) || (tech && section && !TECH.includes(section))) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-5 text-center">
        <ShieldAlert className="h-12 w-12 blood-text" />
        <p className="relic-heading text-3xl">Nie masz dostępu</p>
        <p className="text-foreground/55 max-w-sm">Ta część strony jest dostępna tylko dla administratora.</p>
        <Link to="/" className="btn-relic">Strona główna</Link>
      </div>
    );
  }

  const current = section ? SECTIONS[section] : null;
  const badges = isAdmin ? {
    powrot: (d.powrot?.todo || 0) + (d.todo?.powrot_decision || 0),
    rozmowa: d.todo?.prog_todo || 0,
    skrzynka: d.todo?.contacts_new || 0,
    zamowienia: d.stats?.invoices_todo || 0,
    glos: d.podcastNew || 0,
  } : {};

  const today = new Date().toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Warsaw" });
  const actions = !section && isAdmin ? (
    <div className="flex items-center gap-3">
      <span className="hidden sm:inline text-xs text-foreground/50">
        {refreshing && !at ? "Wczytuję…" : at ? `${today} · zaktualizowano ${hhmm(at)}` : today}
      </span>
      <button type="button" onClick={refresh} disabled={refreshing}
        className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-md border hairline text-sm text-foreground/80 hover:border-[#C9A24A] disabled:opacity-60">
        <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Odśwież
      </button>
    </div>
  ) : null;

  return (
    <AdminShell me={me} tech={tech} techKeys={TECH} libOn={!!d.libOn} badges={badges}
      active={section || ""} title={current ? current[0] : "Pulpit"} actions={actions} onPreload={preload}>
      <MfaGate>
        <Suspense fallback={<Spinner />}>
          {!section
            ? (tech ? <TechDashboard sections={TECH.map((k) => [k, SECTIONS[k][0]])} /> : <AdminDashboard d={d} />)
            : current ? current[1]() : <p className="text-foreground/55">Nie ma takiej sekcji.</p>}
        </Suspense>
      </MfaGate>
    </AdminShell>
  );
}
