import { Toaster } from "@/components/ui/toaster"
import OfflineBanner from "@/components/net/OfflineBanner";
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { appParams } from '@/lib/app-params';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import { CartProvider } from '@/components/exmortis/CartContext';
import Layout from '@/components/exmortis/Layout';
import HomeSwitch from '@/components/prelaunch/HomeSwitch';
import PrelaunchGate from '@/components/prelaunch/PrelaunchGate';
const About = lazyPage(() => import('@/pages/About'));
const Rozdroza = lazyPage(() => import('@/pages/Rozdroza'));
const ShopPage = lazyPage(() => import('@/pages/ShopPage'));
const Checkout = lazyPage(() => import('@/pages/Checkout'));
const Powrot = lazyPage(() => import('@/pages/Powrot'));
const PowrotAnkieta = lazyPage(() => import('@/pages/PowrotAnkieta'));
const Ankieta = lazyPage(() => import('@/pages/Ankieta'));
const RozmowaZgloszenie = lazyPage(() => import('@/pages/RozmowaZgloszenie'));
const Glos = lazyPage(() => import('@/pages/Glos'));
const GlosUtwor = lazyPage(() => import('@/pages/GlosUtwor'));
const GlosCenter = lazyPage(() => import('@/pages/GlosCenter'));
const TestPage = lazyPage(() => import('@/pages/TestPage'));
const PokojOsobisty = lazyPage(() => import('@/pages/PokojOsobisty'));
const Events = lazyPage(() => import('@/pages/Events'));
const Login = lazyPage(() => import('@/pages/Login'));
const RegisterGate = lazyPage(() => import('@/components/prelaunch/RegisterGate'));
import SeoMeta from '@/components/seo/SeoMeta';
import Analytics from '@/components/analytics/Analytics';
const ForgotPassword = lazyPage(() => import('@/pages/ForgotPassword'));
const ResetPassword = lazyPage(() => import('@/pages/ResetPassword'));
import { Suspense, lazy } from 'react';
import lazyPage from '@/lib/lazyPage';
const Admin = lazyPage(() => import('@/pages/admin/Admin'));
const AdminStyle = lazyPage(() => import('@/pages/AdminStyle'));
const StudioEkran = lazyPage(() => import('@/pages/StudioEkran'));
const StudioPilot = lazyPage(() => import('@/pages/StudioPilot'));
const CmsPreview = lazyPage(() => import('@/pages/CmsPreview'));
const CoursePlayer = lazyPage(() => import('@/pages/CoursePlayer'));
const Czytnik = lazyPage(() => import('@/pages/Czytnik'));
const Cisza = lazyPage(() => import('@/pages/Cisza'));
// CISZA 2.0 / CORAM DEO (9.12.2026)
const CiszaHub = lazyPage(() => import('@/pages/CiszaHub'));
const CiszaLista = lazyPage(() => import('@/pages/CiszaLista'));
const CiszaTresc = lazyPage(() => import('@/pages/CiszaTresc'));
const CoramDeo = lazyPage(() => import('@/pages/CoramDeo'));
const CoramLiturgia = lazyPage(() => import('@/pages/CoramLiturgia'));
const AeternumFocus = lazyPage(() => import('@/pages/AeternumFocus'));
const ModlitwaProwadzona = lazyPage(() => import('@/pages/ModlitwaProwadzona'));
const Rozaniec = lazyPage(() => import('@/pages/Rozaniec'));
const Koronka = lazyPage(() => import('@/pages/Koronka'));
const Karta = lazyPage(() => import('@/pages/Karta'));
const Bilet = lazyPage(() => import('@/pages/Bilet'));
const Skaner = lazyPage(() => import('@/pages/Skaner'));
import ProtectedRoute from '@/components/ProtectedRoute';
import LoginRedirect from '@/components/LoginRedirect';
import { SiteContentProvider } from '@/components/exmortis/SiteContentProvider';
const PrivacyPolicy = lazyPage(() => import('@/pages/PrivacyPolicy'));
const UmowaPowrot = lazyPage(() => import('@/pages/UmowaPowrot'));
const PowrotPlatnosc = lazyPage(() => import('@/pages/PowrotPlatnosc'));
import { AdminModeProvider } from '@/components/admin/AdminModeContext';
import AdminBar from '@/components/admin/AdminBar';
const Account = lazyPage(() => import('@/pages/Account'));
const Regulamin = lazyPage(() => import('@/pages/Regulamin'));
const PolitykaCookies = lazyPage(() => import('@/pages/PolitykaCookies'));
const Odstapienie = lazyPage(() => import('@/pages/Odstapienie'));
const Kontakt = lazyPage(() => import('@/pages/Kontakt'));
const Zacznij = lazyPage(() => import('@/pages/Zacznij'));
import CookieBanner from '@/components/legal/CookieBanner';
import { PodcastPlayerProvider } from '@/components/exmortis/podcast/PlayerContext';
const CmsPage = lazyPage(() => import('@/pages/CmsPage'));
import CmsRoutePage from '@/components/cms/CmsRoutePage';
import Listopad from '@/pages/Listopad';
import ShopRedirect from '@/components/exmortis/shop/ShopRedirect';
import WieczoryRedirect from '@/components/exmortis/glos/center/WieczoryRedirect';
const ListyPotwierdz = lazyPage(() => import('@/pages/ListyPotwierdz'));
const ListyWypis = lazyPage(() => import('@/pages/ListyWypis'));
const ZmianaAdresu = lazyPage(() => import('@/pages/ZmianaAdresu'));
const JoinMeeting = lazyPage(() => import('@/pages/JoinMeeting'));
import ErrorBoundary from '@/components/errors/ErrorBoundary';
const Rezerwacja = lazyPage(() => import('@/pages/Rezerwacja'));
const Porozmawiajmy = lazyPage(() => import('@/pages/Porozmawiajmy'));
const RezerwacjaTermin = lazyPage(() => import('@/pages/RezerwacjaTermin'));
const Pobierz = lazyPage(() => import('@/pages/Pobierz'));
const RezerwacjaZarzadzaj = lazyPage(() => import('@/pages/RezerwacjaZarzadzaj'));
import { CrisisProvider } from '@/components/crisis/CrisisContext';
import CrisisHelpButton from '@/components/crisis/CrisisHelpButton';
import PwaSetup from '@/components/pwa/PwaSetup';
import InstallHintDeferred from '@/components/pwa/InstallHintDeferred';
// Add page imports here

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Kółko ładowania tylko dla zalogowanych (sprawdzenie konta). Gość widzi stronę od razu —
  // publiczne ustawienia aplikacji dochodzą w tle (wcześniej każdy gość czekał na nie przed pierwszym obrazem).
  if ((isLoadingPublicSettings || isLoadingAuth) && appParams.token) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <CartProvider>
      <AdminModeProvider>
      <AdminBar />
      <SiteContentProvider>
      <PodcastPlayerProvider>
      <PrelaunchGate>
      <SeoMeta />
      <Analytics />
      <ErrorBoundary full>
      <CrisisProvider>
      <CrisisHelpButton />
      <PwaSetup />
      <InstallHintDeferred />
      <Suspense fallback={<div className="min-h-[100svh] bg-[#0A0A0B]" />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<RegisterGate />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route element={<ProtectedRoute unauthenticatedElement={<LoginRedirect />} />}>
          <Route path="/admin/podglad-strony" element={<CmsPreview />} />
          <Route path="/admin/styl" element={<AdminStyle />} />
          <Route path="/admin/studio/ekran" element={<StudioEkran />} />
          <Route path="/admin/studio/pilot" element={<StudioPilot />} />
          <Route path="/skaner" element={<Skaner />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/admin/:section" element={<Admin />} />
          <Route element={<Layout />}>
            <Route path="/konto" element={<Account />} />
            <Route path="/konto/kurs/:accessId" element={<CoursePlayer />} />
            <Route path="/konto/kurs/podglad/:productId" element={<CoursePlayer />} />
            <Route path="/konto/czytaj/:accessId" element={<Czytnik />} />
            <Route path="/konto/czytaj/:accessId/zeszyt" element={<Czytnik courseWorkbook />} />
            <Route path="/konto/rozdroza/*" element={<Rozdroza />} />
          </Route>
        </Route>
        {/* Minutnik (pełny ekran, bez nagłówka) i tryb skupienia AETERNUM — poza układem strony. */}
        <Route path="/cisza/chwila" element={<Cisza />} />
        <Route path="/cisza/coram-deo/aeternum/:slug" element={<AeternumFocus />} />
        <Route path="/cisza/coram-deo/rozaniec/modlitwa" element={<ModlitwaProwadzona typ="rozaniec" />} />
        <Route path="/cisza/coram-deo/koronka/modlitwa" element={<ModlitwaProwadzona typ="koronka" />} />
        <Route path="/karta" element={<Karta />} />
        <Route path="/bilet" element={<Bilet />} />
        <Route element={<Layout />}>
          <Route path="/cisza" element={<CiszaHub />} />
          <Route path="/cisza/medytacje" element={<CiszaLista typ="medytacja" />} />
          <Route path="/cisza/dobre-slowo" element={<CiszaLista typ="dobre_slowo" />} />
          <Route path="/cisza/t/:slug" element={<CiszaTresc />} />
          <Route path="/cisza/coram-deo" element={<CoramDeo />} />
          <Route path="/cisza/coram-deo/rozaniec" element={<Rozaniec />} />
          <Route path="/cisza/coram-deo/koronka" element={<Koronka />} />
          <Route path="/cisza/coram-deo/liturgia" element={<CoramLiturgia />} />
          <Route path="/" element={<HomeSwitch />} />
          <Route path="/o-mnie" element={<About />} />
          <Route path="/skarbiec" element={<ShopPage />} />
          {/* Stary adres z błędem (do 17.11.2026) → poprawny. */}
          <Route path="/skarbiec/kiedy-kto-bliski-ga-nie-mini" element={<Navigate to="/skarbiec/kiedy-ktos-bliski-gasnie-mini" replace />} />
          <Route path="/skarbiec/:slug" element={<CmsRoutePage slug="_produkt" />} />
          <Route path="/sklep" element={<ShopRedirect />} />
          <Route path="/sklep/:slug" element={<ShopRedirect />} />
          <Route path="/produkt/:slug" element={<ShopRedirect />} />
          <Route path="/kasa" element={<Checkout />} />
          <Route path="/powrot" element={<Powrot />} />
          <Route path="/powrot/ankieta" element={<PowrotAnkieta />} />
          <Route path="/ankieta/:slug" element={<Ankieta />} />
          <Route path="/rozmowa-na-progu/zgloszenie" element={<RozmowaZgloszenie />} />
          <Route path="/glos" element={<Glos />} />
          <Route path="/glos/muzyka/:slug" element={<GlosUtwor />} />
          <Route path="/glos/album/:slug" element={<GlosCenter view="album" />} />
          <Route path="/glos/kolekcja/:slug" element={<GlosCenter view="album" />} />
          <Route path="/glos/muzyka" element={<GlosCenter view="muzyka" />} />
          <Route path="/glos/albumy" element={<GlosCenter view="albumy" />} />
          <Route path="/glos/podcast" element={<GlosCenter view="podcast" />} />
          <Route path="/glos/szukaj" element={<GlosCenter view="szukaj" />} />
          <Route path="/glos/wideo" element={<GlosCenter view="wideo" />} />
          <Route path="/glos/wideo/:slug" element={<GlosCenter view="wideoFilm" />} />
          {/* Stare adresy Wieczorów (do 6.12.2026) → Wideo. Linki z maili dalej działają. */}
          <Route path="/glos/wieczory" element={<WieczoryRedirect />} />
          <Route path="/glos/wieczory/:slug" element={<WieczoryRedirect />} />
          <Route path="/glos/biblioteka" element={<GlosCenter view="biblioteka" />} />
          <Route path="/glos/biblioteka/playlista/:ref" element={<GlosCenter view="playlista" />} />
          <Route path="/glos/:slug" element={<CmsRoutePage slug="_odcinek" />} />
          <Route path="/test" element={<TestPage />} />
          <Route path="/spotkania" element={<Events />} />
          <Route path="/spotkania/:slug" element={<CmsRoutePage slug="_spotkanie" />} />
          <Route path="/spotkania/:slug/dolacz" element={<JoinMeeting />} />
          <Route path="/:short/dolacz" element={<JoinMeeting />} />
          <Route path="/pokoj/:slug" element={<PokojOsobisty />} />
          <Route path="/polityka-prywatnosci" element={<PrivacyPolicy />} />
          <Route path="/umowa-powrot" element={<UmowaPowrot />} />
          <Route path="/powrot/platnosc" element={<PowrotPlatnosc />} />
          <Route path="/regulamin" element={<Regulamin />} />
          <Route path="/polityka-cookies" element={<PolitykaCookies />} />
          <Route path="/odstapienie" element={<Odstapienie />} />
          <Route path="/kontakt" element={<Kontakt />} />
          <Route path="/porozmawiajmy" element={<Porozmawiajmy />} />
          <Route path="/zacznij" element={<Zacznij />} />
          <Route path="/rezerwacja/termin" element={<RezerwacjaTermin />} />
          <Route path="/pobierz" element={<Pobierz />} />
          <Route path="/rezerwacja/zarzadzaj" element={<RezerwacjaZarzadzaj />} />
          <Route path="/rezerwacja/:slug" element={<Rezerwacja />} />
          <Route path="/strona/:slug" element={<CmsPage />} />
          <Route path="/1-listopada" element={<Listopad />} />
          <Route path="/listy/potwierdz" element={<ListyPotwierdz />} />
          <Route path="/listy/wypis" element={<ListyWypis />} />
          <Route path="/zmiana-adresu" element={<ZmianaAdresu />} />
          {/* Obok zakończone 5.11.2026 — materiały dla zalogowanych są w Bibliotece konta. */}
          <Route path="/obok/*" element={<Navigate to="/konto?tab=biblioteka" replace />} />
          <Route path="*" element={<PageNotFound />} />
        </Route>
      </Routes>
      </Suspense>
      </CrisisProvider>
      </ErrorBoundary>
      </PrelaunchGate>
      </PodcastPlayerProvider>
      <CookieBanner />
      </SiteContentProvider>
      </AdminModeProvider>
    </CartProvider>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
        <OfflineBanner />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App