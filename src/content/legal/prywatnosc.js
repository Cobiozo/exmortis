// Polityka prywatności — 29.11.2026: PayPo jako odbiorca przy płatności odroczonej; obowiązuje od 17.12.2026 (po powiadomieniu; przesunięte 2.12).
// 3.12.2026 (zatwierdzone przez Dawida 23:41): §2 ust. 7 — nagrywana wyłącznie część prowadzącego; obowiązuje od 18.12.2026 (powiadomienie 4.12).
// Wcześniej: wersja z 17.11.2026 (okresy przechowywania: kontakt 12 mies., wydarzenia 12 mies.; zabezpieczenia po audycie); wcześniej 16.11.2026 (zakup bez konta); wcześniej 9.11.2026 (opis zgodny z działaniem kodu; RODO art. 13; wymagania PayU 08.2026).
// Dane firmy w nawiasach kwadratowych wstawia src/lib/firma.js z Ustawień → Dane firmy.
export const PRYWATNOSC = {
  title: "Polityka prywatności exmortis.pl",
  sections: [
    { id: "p1", title: "§1. Administrator", body: [
      "1. Administratorem Twoich danych osobowych jest [IMIĘ I NAZWISKO], przedsiębiorca prowadzący działalność gospodarczą pod firmą [NAZWA FIRMY], NIP [NIP], REGON [REGON], adres do doręczeń: [ADRES DO KORESPONDENCJI] (dalej: „Administrator”, „my”).",
      "2. Kontakt w sprawach danych osobowych: e-mail [E-MAIL KONTAKTOWY], telefon [TELEFON] albo pocztą na adres z ust. 1. Nie wyznaczyliśmy inspektora ochrony danych.",
    ]},
    { id: "p2", title: "§2. Najważniejsze zasady", body: [
      "Zbieramy tylko dane, których potrzebujemy. Nie sprzedajemy danych. Nie wysyłamy informacji handlowych bez Twojej zgody. Informacje o zdrowiu lub przekonaniach przetwarzamy wyłącznie za Twoją wyraźną zgodą i nigdy nie wykorzystujemy ich do reklamy.",
    ]},
    { id: "p3", title: "§3. Cele, dane, podstawy prawne i okresy przechowywania", body: [
      "1. Konto — imię, e-mail, hasło (przechowywane w postaci zabezpieczonej u dostawcy logowania) albo dane z logowania przez Google, ustawienia. Podstawa: wykonanie umowy (art. 6 ust. 1 lit. b RODO). Okres: do usunięcia Konta. Bez tych danych nie założysz Konta.",
      "2. Zamówienia i płatności — imię i nazwisko, e-mail, dane do faktury, produkt, kwota, złożone oświadczenia, numer transakcji PayU. Podstawa: wykonanie umowy (art. 6 ust. 1 lit. b), a w zakresie rozliczeń — obowiązek prawny wynikający z przepisów podatkowych i o rachunkowości (art. 6 ust. 1 lit. c). Okres: czas trwania umowy i dostępu; dokumenty rozliczeniowe — 5 lat od końca roku kalendarzowego, w którym upłynął termin płatności podatku. Bez tych danych nie złożysz Zamówienia. Zamówienie można złożyć bez Konta: materiały udostępniamy wtedy pod osobistym linkiem wysłanym na Twój e-mail (w bazie przechowujemy tylko skrót linku, datę ważności i liczbę pobrań) i raz, po 3 dniach, przypominamy o nich, jeśli nic nie pobrano. Podstawa: wykonanie umowy (art. 6 ust. 1 lit. b). Okres: jak dane Zamówienia.",
      "3. Dowody oświadczeń i zgód (treść oświadczenia, data, wersja dokumentu, e-mail) — Podstawa: obowiązek wykazania zgody (art. 6 ust. 1 lit. c w zw. z art. 7 ust. 1 RODO) i nasz prawnie uzasadniony interes w obronie przed roszczeniami (art. 6 ust. 1 lit. f). Okres: do przedawnienia roszczeń, nie dłużej niż 6 lat od wygaśnięcia zgody lub umowy.",
      "4. Odstąpienia od umowy, reklamacje i korespondencja — dane z wiadomości, numer zamówienia, adres IP przy formularzu odstąpienia i formularzu kontaktowym. Podstawa: obowiązek prawny (art. 6 ust. 1 lit. c) i prawnie uzasadniony interes (art. 6 ust. 1 lit. f). Okres: wiadomości z formularza kontaktowego — 12 miesięcy od wysłania; odstąpienia i reklamacje — do zakończenia sprawy, a następnie do przedawnienia roszczeń.",
      "5. Newsletter „Listy powrotu” — e-mail, imię (opcjonalnie), data i treść zgody, źródło zapisu. Podstawa: Twoja zgoda (art. 6 ust. 1 lit. a RODO) i zgoda na otrzymywanie informacji handlowych e-mailem (art. 398 Prawa komunikacji elektronicznej). Zapis staje się aktywny po kliknięciu linku potwierdzającego. Okres: do wypisania się; niepotwierdzone zapisy usuwamy po 7 dniach.",
      "6. Bezpłatne materiały — imię, e-mail, oznaczenie licencji w pliku. Podstawa: wykonanie umowy (art. 6 ust. 1 lit. b). Okres: do przesłania materiału i rozpatrzenia ewentualnej reklamacji.",
      "7. Wydarzenia — imię, e-mail, obecność, źródło zapisu, pytanie do prowadzącego (jeśli je zadasz); przy Wydarzeniach stacjonarnych — imię i nazwisko na bilecie z kodem QR. Podstawa: wykonanie umowy (art. 6 ust. 1 lit. b). Nie nagrywamy uczestników Wydarzeń: nagrywana może być wyłącznie część prowadzącego (jego obraz i głos), a fragmenty z wypowiedzią, wizerunkiem, imieniem lub wiadomością uczestnika usuwamy przed publikacją nagrania. Okres: 12 miesięcy po Wydarzeniu (zapisy sprzed 17 listopada 2026 r. — 90 dni po Wydarzeniu, jak w poprzedniej wersji Polityki); potem usuwamy imię, e-mail, pytanie i adres IP, a zostaje wyłącznie informacja o liczbie uczestników. Przy płatnych Wydarzeniach — jak Zamówienia.",
      "8. Karty podarunkowe — e-mail kupującego oraz imię obdarowanego i wiadomość na karcie, jeśli je podasz. Podstawa: wykonanie umowy (art. 6 ust. 1 lit. b). Okres: do końca ważności karty i rozliczeń.",
      "9. Sesje 1:1 i rezerwacje — imię, e-mail, termin oraz informacje podane przy rezerwacji; termin z rodzajem spotkania i imieniem zapisujemy w kalendarzu Google. Podstawa: wykonanie umowy (art. 6 ust. 1 lit. b); informacje o zdrowiu lub przekonaniach — wyłącznie za Twoją wyraźną zgodą (art. 9 ust. 2 lit. a). Okres: do odbycia sesji i 12 miesięcy po niej; rozliczenia — jak Zamówienia.",
      "10. Program POWRÓT (zgłoszenie, ankieta, notatki ze spotkań) — dane kontaktowe, odpowiedzi w ankiecie, notatki, w tym informacje o zdrowiu, przekonaniach religijnych lub światopoglądowych i życiu rodzinnym, jeśli je przekażesz. Podstawa: działania przed zawarciem umowy i wykonanie umowy (art. 6 ust. 1 lit. b); dane szczególnych kategorii — Twoja wyraźna zgoda (art. 9 ust. 2 lit. a); w sytuacji bezpośredniego zagrożenia życia — ochrona żywotnych interesów (art. 6 ust. 1 lit. d i art. 9 ust. 2 lit. c). Bez zgody z art. 9 współpraca jest możliwa, ale nie przekazujesz tych informacji. Okres: zgłoszenie bez rozpoczęcia współpracy — 6 miesięcy; po współpracy — 12 miesięcy od jej zakończenia; notatki ze spotkań, do których dostęp ma wyłącznie prowadzący program — 12 miesięcy od ostatniej sesji; rozliczenia — jak Zamówienia.",
      "10a. Rozmowa na progu (zgłoszenie, odpowiedzi przygotowujące do spotkania, podsumowanie) — imię i nazwisko, e-mail, telefon (opcjonalnie), odpowiedzi na pytania przed spotkaniem, informacja, czy chcesz pisemnego podsumowania, oraz treść podsumowania. Nie pytamy o zdrowie ani leczenie. Podstawa: działania przed zawarciem umowy i wykonanie umowy (art. 6 ust. 1 lit. b). Odpowiedzi i podsumowanie widzi wyłącznie prowadzący. Okres: zgłoszenie bez zakupu — 6 miesięcy; po spotkaniu — 12 miesięcy od spotkania; rozliczenia — jak Zamówienia.",
      "11. Zgłoszenia gości podcastu — imię, e-mail, telefon, historia, wybrana forma publikacji, profile w mediach społecznościowych. Podstawa: przygotowanie umowy z gościem (art. 6 ust. 1 lit. b); treści o zdrowiu lub przekonaniach — wyraźna zgoda (art. 9 ust. 2 lit. a). Okres: 6 miesięcy, jeśli nie dojdzie do nagrania; po nagraniu — według umowy z gościem.",
      "12. Nagrania z udziałem zaproszonych gości — głos, wizerunek i wypowiedzi gościa. Podstawa: umowa z gościem (art. 6 ust. 1 lit. b) i zezwolenie na rozpowszechnianie wizerunku (art. 81 ustawy o prawie autorskim i prawach pokrewnych); treści o zdrowiu lub przekonaniach — art. 9 ust. 2 lit. a. Okres: według umowy z gościem.",
      "13. Opinie o produktach — podpis, ocena, treść (publiczne) i powiązanie z zakupem. Podstawa: umowa o usługę elektroniczną (art. 6 ust. 1 lit. b); weryfikacja zakupu i moderacja — prawnie uzasadniony interes (art. 6 ust. 1 lit. f). Okres: do usunięcia opinii.",
      "14. Powiadomienia o dostępności produktu — e-mail i produkt. Podstawa: art. 6 ust. 1 lit. b. Okres: do wysłania powiadomienia, najdłużej 12 miesięcy.",
      "15. Bezpieczeństwo Serwisu i ochrona Treści cyfrowych — adres IP, dane urządzenia i przeglądarki, dziennik logowań i odtworzeń, identyfikator licencji, znak wodny z e-mailem na filmach i w plikach PDF. Podstawa: prawnie uzasadniony interes w zapewnieniu bezpieczeństwa i ochronie praw autorskich (art. 6 ust. 1 lit. f). Okres: dzienniki — 90 dni; identyfikator licencji — jak dane Zamówienia.",
      "16. Adres IP przy zapisach i formularzach — ochrona przed nadużyciami i spamem (np. limit zapisów z jednego adresu). Podstawa: art. 6 ust. 1 lit. f. Okres: 90 dni.",
      "17. Statystyka i marketing (pliki cookies, piksel Meta) — wyłącznie po Twojej zgodzie w panelu cookies (art. 6 ust. 1 lit. a). W zakresie zbierania i przekazywania danych przez piksel Meta jesteśmy współadministratorem z Meta Platforms Ireland Ltd.; dalsze przetwarzanie przez Meta odbywa się na jej zasadach. Okres: do wycofania zgody; okresy plików — w Polityce cookies.",
      "18. Profile w mediach społecznościowych (Facebook, Instagram, WhatsApp) — dane osób, które wchodzą z nami w interakcję. Podstawa: prawnie uzasadniony interes w prowadzeniu komunikacji (art. 6 ust. 1 lit. f). W zakresie statystyk stron jesteśmy współadministratorem z Meta Platforms Ireland Ltd. Okres: do usunięcia treści lub zgłoszenia sprzeciwu.",
      "19. Ustalenie, dochodzenie i obrona roszczeń — Podstawa: prawnie uzasadniony interes (art. 6 ust. 1 lit. f). Okres: do upływu terminów przedawnienia.",
      "20. Anonimowa statystyka odwiedzin — Serwis zlicza, ile razy dziennie otwarto daną stronę (sam adres strony, bez parametrów), z jakiego rodzaju źródła nastąpiło wejście (np. wyszukiwarka, Instagram, wejście bezpośrednie) oraz ile razy wykonano wybrane kroki (np. dodanie do koszyka, zapis na Listy powrotu). Zapisujemy wyłącznie dzienne sumy — bez plików cookies, adresu IP, identyfikatorów urządzenia, Konta i adresu e-mail. Z tych sum nie da się ustalić, kto odwiedził Serwis, więc nie są danymi osobowymi i nie wymagają zgody. Nie liczymy stron Konta, panelu ani stron otwieranych z osobistego linku.",
    ]},
    { id: "p4", title: "§4. Test „Która śmierć jest Twoja?”", body: [
      "1. Test służy autorefleksji; nie jest narzędziem diagnostycznym. Odpowiedzi, punkty, wynik i wybrany etap są liczone wyłącznie w pamięci otwartej strony w Twojej przeglądarce. Nie zapisujemy ich w bazie i nie przekazujemy narzędziom analitycznym ani reklamowym — na stronie testu te narzędzia są wyłączone także po wyrażeniu zgody. Do wykonania testu nie potrzebujesz Konta ani adresu e-mail.",
      "2. Do statystyki strona wysyła anonimowo tylko nazwę wyniku (np. „duchowa”). Zapisujemy wyłącznie dzienną liczbę ukończeń testu w podziale na wynik — bez odpowiedzi, etapu, Konta, adresu e-mail, adresu IP i identyfikatorów. Z tych sum nie da się ustalić, kto wypełnił test, więc nie są danymi osobowymi.",
      "3. Wyniki zapisane przed 4.11.2026 r. zostały 5.11.2026 r. pozbawione imion, adresów e-mail i treści wypowiedzi. Pozostałe sumy punktów usuwamy po 12 miesiącach od zapisu.",
    ]},
    { id: "p5", title: "§5. Czy musisz podać dane?", body: [
      "Podanie danych jest dobrowolne, ale bez nich nie założysz Konta, nie złożysz Zamówienia, nie zapiszesz się na Wydarzenie ani nie otrzymasz newslettera. Dane do rozliczeń są wymagane przepisami podatkowymi.",
    ]},
    { id: "p6", title: "§6. Odbiorcy danych", body: [
      "Dane mogą otrzymać wyłącznie w zakresie potrzebnym do świadczenia usług:",
      "- PayU S.A., ul. Grunwaldzka 186, 60-166 Poznań, KRS 0000274399, NIP 7792308495 — operator płatności, odrębny administrator w zakresie obsługi płatności (imię i nazwisko, e-mail, kwota, numer zamówienia i dane transakcji);",
      "- PayPo sp. z o.o. — dostawca płatności z odroczonym terminem, odrębny administrator; tylko gdy wybierzesz tę metodę na stronie PayU (dane podajesz PayPo bezpośrednio, na zasadach jej polityki prywatności; od nas PayPo otrzymuje przez PayU kwotę i numer zamówienia);",
      "- Supabase, Inc. — baza danych, logowanie i przechowywanie plików (podmiot przetwarzający);",
      "- Base44 — platforma aplikacji i funkcji serwerowych Serwisu (podmiot przetwarzający);",
      "- cyber_Folks — hosting strony exmortis.pl (podmiot przetwarzający, logi serwera);",
      "- dostawca usług poczty elektronicznej — wysyłka wiadomości e-mail, w tym newslettera (podmiot przetwarzający);",
      "- Fakturownia — wystawianie faktur (podmiot przetwarzający);",
      "- Zoom Video Communications, Inc. — sesje i Wydarzenia online (podmiot przetwarzający);",
      "- Google Ireland Ltd. — logowanie przez Google (odrębny administrator) i kalendarz terminów sesji (podmiot przetwarzający);",
      "- Meta Platforms Ireland Ltd. — w zakresie opisanym w §3 ust. 17–18 oraz jako dostawca WhatsApp, jeśli w programie POWRÓT wybierzesz kontakt przez WhatsApp (odrębny administrator);",
      "- YouTube (Google), Spotify i Vimeo — odtwarzacze ładowane dopiero po Twoim kliknięciu albo zgodzie na treści zewnętrzne (odrębni administratorzy). Zdjęcia z naszego profilu na Instagramie pobiera nasz serwer — ich wyświetlenie nie przekazuje Meta Twoich danych;",
      "- biuro rachunkowe i doradcy prawni — gdy jest to potrzebne do rozliczeń lub obrony praw;",
      "- organy publiczne — wyłącznie gdy wymagają tego przepisy.",
    ]},
    { id: "p7", title: "§7. Przekazywanie danych poza Europejski Obszar Gospodarczy", body: [
      "Niektórzy dostawcy (Zoom, Google, Meta, Base44, Supabase) mają siedzibę lub infrastrukturę poza Europejskim Obszarem Gospodarczym, w tym w USA. Przekazanie odbywa się na podstawie decyzji Komisji Europejskiej stwierdzającej odpowiedni stopień ochrony (w tym EU–US Data Privacy Framework dla certyfikowanych podmiotów) albo standardowych klauzul umownych zatwierdzonych przez Komisję. Kopię zabezpieczeń możesz uzyskać, pisząc na [E-MAIL KONTAKTOWY].",
    ]},
    { id: "p8", title: "§8. Twoje prawa", body: [
      "Masz prawo do: dostępu do danych i otrzymania ich kopii, sprostowania, usunięcia, ograniczenia przetwarzania, przenoszenia danych oraz sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie (wobec marketingu — w każdej chwili). Zgodę możesz wycofać w dowolnym momencie; nie wpływa to na zgodność z prawem przetwarzania przed jej wycofaniem. W Koncie możesz pobrać swoje dane („Pobierz moje dane”) i usunąć Konto; pozostałe żądania wyślij na [E-MAIL KONTAKTOWY]. Odpowiadamy w ciągu miesiąca. Masz też prawo wnieść skargę do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stanisława Moniuszki 1A, 00-014 Warszawa, uodo.gov.pl).",
    ]},
    { id: "p9", title: "§9. Zautomatyzowane decyzje", body: [
      "Nie podejmujemy wobec Ciebie decyzji wywołujących skutki prawne wyłącznie w sposób zautomatyzowany. Odtwarzacz zatrzymuje film, gdy ten sam film jest już odtwarzany na innym urządzeniu albo gdy usunięto znak wodny — możesz wtedy do nas napisać, a sprawę sprawdzi człowiek.",
    ]},
    { id: "p10", title: "§10. Bezpieczeństwo i kopie zapasowe", body: [
      "Stosujemy szyfrowane połączenie (HTTPS), zabezpieczone przechowywanie haseł u dostawcy logowania, potwierdzanie adresu e-mail przy zakładaniu Konta, kontrolę dostępu do panelu administracyjnego z weryfikacją dwuetapową (hasło i kod z aplikacji), limity prób przy formularzach i dzienniki bezpieczeństwa. Do treści rozmów mentoringowych dostęp ma wyłącznie prowadzący (Administrator). Kopia zapasowa danych (bez haseł i kluczy) powstaje raz w tygodniu; przechowujemy 8 ostatnich kopii. Dane usunięte z Serwisu znikają z kopii najpóźniej po około 8 tygodniach.",
    ]},
    { id: "p11", title: "§11. Osoby niepełnoletnie", body: [
      "Konto i usługi odpłatne są przeznaczone dla osób pełnoletnich. Jeśli dowiemy się, że przetwarzamy dane osoby poniżej 18. roku życia bez podstawy, usuniemy je.",
    ]},
    { id: "p12", title: "§12. Zmiany Polityki", body: [
      "O istotnych zmianach informujemy na stronie i e-mailem posiadaczy Kont. Poprzednie wersje są dostępne na tej stronie w części „Poprzednie wersje”. Ta wersja obowiązuje od 18 grudnia 2026 r.",
    ]},
  ],
};
