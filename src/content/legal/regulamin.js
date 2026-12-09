// Regulamin — wersja z 9.11.2026 (zgodność z art. 12 upk i wymaganiami PayU 08.2026).
// 29.11.2026: §7 ust. 6 — płatność odroczona PayPo (przez PayU); §23 ust. 3 — daty (14-dniowe powiadomienie; 2.12: przesunięte na 17.12, bo powiadomienie nie wyszło do 30.11).
// 3.12.2026 (zatwierdzone przez Dawida 23:41): §12 ust. 3 i §18 — nagrywana może być wyłącznie część prowadzącego (Wieczory powrotu), bez uczestników;
// §23 ust. 3 — nowe umowy od 4.12, dotychczasowi użytkownicy od 18.12 (powiadomienie 4.12; 17.12 nieaktualne, bo powiadomienie nie wyszło do 3.12).
// 29.11.2026: §17 ust. 1–2 — kod 15 zł za opinię (niezależnie od oceny, raz na zamówienie, 90 dni, bez POWRÓT i Rozmowy na progu).
// 26.11.2026: §7 ust. 10 — pakiety (skład, „osobno”, gwarancja w całości, „bez kodów”). Wersję publikuje panel (Dokumenty prawne → Zapisz).
// 19.11.2026: §5 ust. 2 — kod 10 zł za potwierdzenie zapisu na Listy powrotu (od 49 zł, 30 dni, raz na adres).
// Dane firmy w nawiasach kwadratowych wstawia src/lib/firma.js z Ustawień → Dane firmy.
// Numer wersji nadaje archiwum w panelu (Ustawienia → Dokumenty prawne → Zapisz).
// 9.12.2026 (zatwierdzone przez Dawida 13:49): §17 ust. 5–7 — oceny i komentarze pod odcinkami podcastu; §23 ust. 4 — obowiązuje od 9.12.2026 (nowa, dobrowolna funkcja).
export const REGULAMIN = {
  title: "Regulamin serwisu i sklepu exmortis.pl",
  sections: [
    { id: "p1", title: "§1. Sprzedawca i kontakt", body: [
      "1. Serwis exmortis.pl (dalej: „Serwis”) prowadzi [IMIĘ I NAZWISKO], przedsiębiorca prowadzący działalność gospodarczą pod firmą [NAZWA FIRMY], wpisany do Centralnej Ewidencji i Informacji o Działalności Gospodarczej, NIP [NIP], REGON [REGON], adres do doręczeń wpisany do CEIDG: [ADRES DO KORESPONDENCJI] (dalej: „Sprzedawca”).",
      "2. Kontakt: e-mail [E-MAIL KONTAKTOWY], telefon [TELEFON] (opłata według taryfy operatora), formularz na stronie Kontakt, poczta: [ADRES DO KORESPONDENCJI]. Ten sam adres służy do składania reklamacji i oświadczeń o odstąpieniu od umowy.",
      "3. Regulamin określa zasady korzystania z Serwisu, Konta i usług bezpłatnych, zakupu treści cyfrowych i kart podarunkowych, sesji 1:1, programu POWRÓT i udziału w Wydarzeniach. Jest regulaminem w rozumieniu ustawy o świadczeniu usług drogą elektroniczną.",
      "4. Regulamin jest dostępny bezpłatnie pod adresem exmortis.pl/regulamin w sposób umożliwiający jego pobranie, utrwalenie i wydrukowanie. Wcześniejsze wersje są dostępne na tej stronie w części „Poprzednie wersje”.",
    ]},
    { id: "p2", title: "§2. Definicje", body: [
      "1. Klient — osoba fizyczna, osoba prawna lub jednostka organizacyjna, która korzysta z Serwisu lub zawiera umowę ze Sprzedawcą.",
      "2. Konsument — Klient będący osobą fizyczną, zawierający umowę niezwiązaną bezpośrednio z jego działalnością gospodarczą lub zawodową.",
      "3. Przedsiębiorca na prawach konsumenta (PNPK) — osoba fizyczna zawierająca umowę bezpośrednio związaną z jej działalnością gospodarczą, gdy z treści umowy wynika, że nie ma ona dla niej charakteru zawodowego (§19).",
      "4. Konto — indywidualny panel Klienta w Serwisie.",
      "5. Treści cyfrowe — pliki PDF, nagrania audio, filmy i kursy wideo udostępniane w Koncie lub e-mailem.",
      "6. Karta podarunkowa — jednorazowy kod kwotowy do wykorzystania w Skarbcu (§13).",
      "7. Sesja 1:1 — odpłatne spotkanie indywidualne, w szczególności „Rozmowa na progu”.",
      "8. Program POWRÓT — wieloetapowy program mentoringowy zawierany po rozmowie kwalifikacyjnej.",
      "9. Wydarzenie — spotkanie grupowe online lub stacjonarne (np. webinar, „Wieczór powrotu”), bezpłatne albo płatne.",
      "10. Usługi bezpłatne — Konto, newsletter „Listy powrotu”, test „Która śmierć jest Twoja?”, Minutnik ciszy, Biblioteka, bezpłatne materiały, opinie oraz zapisy na bezpłatne Wydarzenia.",
      "11. Skarbiec — część Serwisu z ofertą produktów i usług.",
      "12. Zamówienie — oświadczenie woli Klienta zmierzające do zawarcia umowy o dostarczenie Treści cyfrowej lub Karty podarunkowej albo o świadczenie usługi.",
    ]},
    { id: "p3", title: "§3. Wymagania techniczne, funkcjonalność i kompatybilność", body: [
      "1. Do korzystania z Serwisu potrzebne są: urządzenie z dostępem do internetu, aktualna wersja przeglądarki Chrome, Firefox, Safari lub Edge z włączoną obsługą JavaScript oraz aktywny adres e-mail.",
      "2. Pliki PDF wymagają programu do ich odczytu. Nagrania audio można odtworzyć w przeglądarce albo pobrać. Filmy odtwarza się w przeglądarce po zalogowaniu; zalecane łącze to co najmniej 5 Mb/s. Wydarzenia i sesje online odbywają się przez Zoom (aplikacja albo przeglądarka).",
      "3. Treści cyfrowe są chronione technicznie: pliki PDF zawierają oznaczenie licencji (adres e-mail kupującego, numer zamówienia, datę) i ukryte znaczniki, a filmy wyświetlają znak wodny z adresem e-mail. Film można odtwarzać na jednym urządzeniu naraz. Próba usunięcia znaku wodnego zatrzymuje odtwarzanie.",
      "4. Korzystanie z internetu wiąże się z ryzykami (np. złośliwe oprogramowanie, phishing, przejęcie hasła). Sprzedawca nigdy nie prosi o podanie hasła e-mailem ani telefonicznie.",
      "5. Zakazane jest dostarczanie treści o charakterze bezprawnym i podejmowanie działań zakłócających pracę Serwisu.",
    ]},
    { id: "p4", title: "§4. Charakter usług — ważne zastrzeżenie", body: [
      "1. Usługi i treści exmortis mają charakter mentoringowy i rozwojowy. Nie są psychoterapią, leczeniem, diagnozą ani poradnictwem medycznym, psychologicznym, prawnym lub finansowym i nie zastępują pomocy specjalisty.",
      "2. W kryzysie, przy myślach samobójczych albo zagrożeniu życia lub zdrowia należy niezwłocznie zadzwonić pod numer 112, 116 123 (Telefon Zaufania dla Dorosłych) lub 800 70 2222 (Centrum Wsparcia, bezpłatnie, całą dobę) albo skontaktować się z lekarzem.",
      "3. Konto i usługi odpłatne są przeznaczone dla osób pełnoletnich.",
    ]},
    { id: "p5", title: "§5. Usługi bezpłatne", body: [
      "1. Umowa o Usługę bezpłatną zostaje zawarta z chwilą rozpoczęcia korzystania z niej (np. wysłania formularza, otwarcia testu), na czas nieoznaczony, a przy usługach jednorazowych — na czas ich wykonania.",
      "2. Newsletter „Listy powrotu” jest wysyłany po potwierdzeniu zapisu linkiem z e-maila. Wypisać się można w każdej chwili, bez kosztów, linkiem w każdej wiadomości. Osoba, która po raz pierwszy potwierdzi zapis, otrzymuje e-mailem jednorazowy kod rabatowy o wartości 10 zł, ważny 30 dni od wydania i przypisany do adresu e-mail zapisu. Kod obejmuje e-booki, audio, kursy i pakiety, gdy ich wartość w Zamówieniu wynosi co najmniej 49 zł; nie obejmuje sesji, programu POWRÓT, biletów ani Kart podarunkowych. Każdy adres e-mail otrzymuje ten kod tylko raz, także po ponownym zapisie. W jednym Zamówieniu można użyć jednego kodu rabatowego.",
      "3. Test „Która śmierć jest Twoja?” służy autorefleksji, działa w przeglądarce i nie wymaga podania danych.",
      "4. Klient może w każdej chwili bez kosztów zrezygnować z Usługi bezpłatnej (np. wypisać się, usunąć Konto).",
      "5. Sprzedawca może zakończyć świadczenie Usługi bezpłatnej z ważnej przyczyny (trwałe zakończenie usługi, rażące naruszenie Regulaminu) z 14-dniowym wypowiedzeniem przesłanym e-mailem. Nie wpływa to na dostęp do opłaconych Treści cyfrowych.",
    ]},
    { id: "p6", title: "§6. Konto", body: [
      "1. Założenie Konta jest bezpłatne i dobrowolne — zakupy można składać bez Konta. Konto zakłada się przez rejestrację (imię, adres e-mail i hasło albo logowanie przez Google, potwierdzenie pełnoletności i akceptacja Regulaminu), polem „Załóż mi konto” przy Zamówieniu (Klient otrzymuje wtedy e-mail z linkiem do ustawienia hasła) albo po zakupie, przyciskiem „Aktywuj konto” z e-maila lub ze strony z materiałami — wtedy Konto powstaje na adres z Zamówienia i Klient zostaje od razu zalogowany; hasło może ustawić później. Zakupy złożone na adres Konta pojawiają się w nim automatycznie, także te sprzed jego założenia.",
      "2. Konto jest osobiste. Zabronione jest udostępnianie Konta i danych logowania innym osobom.",
      "3. Klient może pobrać swoje dane i usunąć Konto w ustawieniach Konta. Usunięcie Konta kończy dostęp do Treści cyfrowych udostępnianych w Koncie, dlatego warto wcześniej pobrać pliki PDF i audio. Usunięcie Konta nie jest odstąpieniem od umowy i nie wpływa na uprawnienia z §14 i §15.",
      "4. Klient, który założy Konto w związku z zakupem (polem przy Zamówieniu, przyciskiem „Aktywuj konto” albo rejestracją na adres z opłaconego Zamówienia), otrzymuje jednorazowy kod rabatowy o wartości 20 zł, ważny 30 dni i przypisany do adresu Konta. Kod obejmuje e-booki, audio, kursy i pakiety, gdy ich wartość w Zamówieniu wynosi co najmniej 49 zł; nie obejmuje sesji, programu POWRÓT, biletów ani Kart podarunkowych. Osoba, która zakłada Konto bez zakupu, otrzymuje kod powitalny na warunkach podanych przy jego udostępnieniu. W jednym Zamówieniu można użyć jednego kodu — kody się nie sumują.",
    ]},
    { id: "p7", title: "§7. Zamówienia, ceny i płatności", body: [
      "1. Informacje w Serwisie nie stanowią oferty w rozumieniu Kodeksu cywilnego, lecz zaproszenie do zawarcia umowy.",
      "2. Ceny są podawane w złotych polskich i są cenami całkowitymi, które Klient płaci. Sprzedawca korzysta ze zwolnienia podmiotowego z podatku VAT (art. 113 ust. 1 ustawy o podatku od towarów i usług), dlatego ceny nie zawierają VAT. Nie ma kosztów dostawy ani innych opłat dodatkowych. Przy obniżce ceny Sprzedawca podaje także najniższą cenę z 30 dni przed wprowadzeniem obniżki.",
      "3. Wiążąca jest cena widoczna w podsumowaniu Zamówienia w chwili jego złożenia. Kody rabatowe mają warunki podane przy ich udostępnieniu.",
      "4. Aby złożyć Zamówienie, Klient wybiera produkt, podaje dane, akceptuje Regulamin, składa oświadczenia wymagane dla danego świadczenia (§9 ust. 2, §10 ust. 2) i klika przycisk „Zamawiam z obowiązkiem zapłaty”. Następnie zostaje przekierowany do płatności.",
      "5. Umowa zostaje zawarta z chwilą zaksięgowania płatności. Nieopłacone Zamówienie nie prowadzi do zawarcia umowy i zostaje anulowane.",
      "6. Płatności obsługuje PayU S.A. z siedzibą w Poznaniu (ul. Grunwaldzka 186, 60-166 Poznań). Dostępne są metody udostępnione przez PayU, w szczególności BLIK, szybkie przelewy internetowe i przelew bankowy — aktualna lista jest widoczna na stronie PayU przy płatności. Płatność jest jednorazowa i z góry, w terminie wskazanym na stronie PayU. Klient może też wybrać na stronie PayU płatność z odroczonym terminem PayPo, jeżeli PayPo sp. z o.o. udostępni ją dla danej płatności. Umowę o odroczenie płatności Klient zawiera bezpośrednio z PayPo sp. z o.o., na jej warunkach; o jej zawarciu decyduje PayPo. Sprzedawca otrzymuje całą cenę od operatora płatności, a zwrot należny Klientowi trafia do PayPo i zmniejsza zobowiązanie Klienta wobec PayPo według jej zasad.",
      "7. Po zawarciu umowy Klient otrzymuje e-mailem (trwały nośnik) potwierdzenie z treścią Regulaminu w wersji z dnia Zamówienia, złożonymi oświadczeniami i informacją o prawie odstąpienia od umowy albo jego utracie.",
      "8. Dokument sprzedaży: na każdą sprzedaż Sprzedawca wystawia fakturę bez VAT (zwolnienie podmiotowe) i wysyła ją e-mailem. Dane do faktury można podać w Zamówieniu.",
      "9. Serwis jest prowadzony w języku polskim, a sprzedaż odbywa się w złotych polskich. Treści cyfrowe, Karty podarunkowe i usługi online są dostępne bez ograniczeń terytorialnych, o ile prawo państwa Klienta nie zakazuje ich nabycia. Wydarzenia stacjonarne odbywają się w miejscu podanym w ich opisie.",
      "10. Pakiet to kilka Treści cyfrowych sprzedawanych razem za jedną cenę, niższą niż suma ich cen kupowanych osobno. Skład pakietu, jego cena i czas dostępu są podane na stronie pakietu. Informacja „osobno” to suma bieżących cen produktów z pakietu, a nie poprzednia cena pakietu. Po opłaceniu Klient otrzymuje dostęp do każdego produktu z pakietu. Gwarancja 14 dni (§16) obejmuje pakiet w całości: zwrot dotyczy całej zapłaconej ceny pakietu i wyłącza dostęp do wszystkich jego produktów. Jeżeli przy pakiecie podano, że kody rabatowe go nie obejmują, kod rabatowy nie obniża jego ceny; Kartą podarunkową można zapłacić za pakiet bez ograniczeń.",
    ]},
    { id: "p8", title: "§8. Realizacja zamówienia i terminy", body: [
      "1. Wszystkie świadczenia są dostarczane elektronicznie albo wykonywane osobiście — Sprzedawca nie wysyła przesyłek. Terminy liczy się od zaksięgowania płatności; przy tradycyjnym przelewie bankowym księgowanie trwa zwykle do 2 dni roboczych.",
      "2. Treści cyfrowe — pliki PDF i audio: osobisty link do pobrania wysyłany e-mailem i pokazywany na stronie po płatności; link działa 7 dni, a nowy Klient może zamówić w każdej chwili na stronie exmortis.pl/pobierz (przychodzi na adres z Zamówienia). Kursy i filmy — w Koncie, które Klient może aktywować jednym kliknięciem z e-maila. Klient z Kontem ma wszystkie zakupy także w zakładce „Moje produkty”. Termin: zwykle kilka minut, najpóźniej 1 dzień roboczy.",
      "3. Karta podarunkowa — kod wysyłany e-mailem: zwykle w ciągu kilku minut, najpóźniej w ciągu 1 dnia roboczego.",
      "4. Bilet na Wydarzenie — e-mail z biletem i kodem QR albo z linkiem do Wydarzenia online: zwykle w ciągu kilku minut, najpóźniej w ciągu 1 dnia roboczego.",
      "5. Sesja 1:1 — w terminie wybranym w kalendarzu rezerwacji; jeśli Klient nie wybrał terminu, Sprzedawca proponuje go w ciągu 3 dni roboczych.",
      "6. Program POWRÓT — według harmonogramu określonego w umowie POWRÓT.",
    ]},
    { id: "p9", title: "§9. Treści cyfrowe i licencja", body: [
      "1. Okres dostępu jest podany w opisie produktu przed zakupem, w potwierdzeniu Zamówienia i w Koncie. Jeśli opis nie mówi inaczej: pliki PDF i audio są dostępne bez ograniczenia czasu, dopóki Serwis działa, a filmy i kursy wideo — przez 12 miesięcy od zaksięgowania płatności. O zamknięciu Serwisu Sprzedawca uprzedzi e-mailem co najmniej 30 dni wcześniej, aby można było pobrać pliki.",
      "2. Treści cyfrowe są dostarczane od razu po zakupie. Dlatego przed złożeniem Zamówienia Klient wyraża zgodę na dostarczenie Treści cyfrowej przed upływem terminu na odstąpienie od umowy i przyjmuje do wiadomości, że traci przez to prawo odstąpienia. Potwierdzenie tego oświadczenia trafia do e-maila, o którym mowa w §7 ust. 7.",
      "3. Kurs wideo może być udostępniany stopniowo według harmonogramu podanego w opisie produktu.",
      "4. Licencja: z chwilą dostarczenia Klient otrzymuje niewyłączną, niezbywalną licencję na korzystanie z Treści cyfrowych na własny użytek, na terytorium całego świata, w okresie dostępu, z prawem wydruku na własne potrzeby. Licencja nie obejmuje udostępniania Treści cyfrowych lub Konta innym osobom, rozpowszechniania, odsprzedaży, nagrywania filmów, usuwania oznaczeń licencji ani wykorzystania w celach komercyjnych — z zastrzeżeniem dozwolonego użytku osobistego.",
      "5. Sprzedawca zapewnia aktualizacje potrzebne do zachowania zgodności Treści cyfrowej z umową przez okres dostępu i informuje o nich. Inne zmiany Treści cyfrowej są możliwe tylko na zasadach art. 43i ustawy o prawach konsumenta.",
      "6. Przy rażącym lub powtarzającym się naruszeniu licencji Sprzedawca może, po bezskutecznym wezwaniu do zaprzestania naruszeń, wypowiedzieć umowę.",
      "7. Prawa do Serwisu, nazwy i znaku „exmortis”, tekstów, nagrań, grafik i materiałów przysługują Sprzedawcy lub podmiotom, które udzieliły mu licencji.",
    ]},
    { id: "p10", title: "§10. Sesje 1:1", body: [
      "1. Opis, czas trwania, forma (online przez Zoom albo na żywo) i cena sesji są podane na stronie produktu.",
      "2. Jeśli sesja ma się odbyć przed upływem 14 dni od zawarcia umowy, Klient składa przy Zamówieniu żądanie rozpoczęcia usługi przed upływem tego terminu (§14 ust. 5).",
      "3. Klient może bezpłatnie przełożyć albo odwołać sesję najpóźniej 24 godziny przed jej rozpoczęciem. Przy odwołaniu w tym terminie Klient wybiera zwrot ceny albo nowy termin.",
      "4. Nieobecność bez uprzedzenia albo odwołanie później niż 24 godziny przed sesją oznacza wykorzystanie sesji, chyba że wynika z przyczyn niezależnych od Klienta (np. nagła choroba, awaria) — wtedy strony ustalają nowy termin.",
      "5. Sprzedawca może przełożyć sesję z ważnej przyczyny, proponując nowy termin. Jeśli Klient go nie przyjmie, otrzymuje zwrot ceny tej sesji.",
      "6. Sesje nie są nagrywane. Treść rozmów jest poufna, z wyjątkiem sytuacji bezpośredniego zagrożenia życia lub zdrowia oraz obowiązków wynikających z przepisów prawa.",
      "7. Sprzedawca może odmówić sesji albo zaproponować jej przerwanie, jeśli uzna, że Klient potrzebuje najpierw pomocy specjalisty. Klient otrzymuje wtedy zwrot za niewykonaną część usługi.",
      "8. Rozmowa na progu: zamówienie poprzedza krótkie zgłoszenie z pytaniami przygotowującymi do spotkania. Zgłoszenie nie zobowiązuje do zakupu. Po zgłoszeniu Klient otrzymuje osobisty link do płatności, ważny 7 dni. Kolejną Rozmowę na progu można zamówić najwcześniej 30 dni po poprzedniej.",
      "9. Częścią Rozmowy na progu jest — na życzenie Klienta wyrażone w zgłoszeniu — pisemne podsumowanie spotkania, przygotowane w ciągu 48 godzin po spotkaniu i udostępnione w Koncie. Do jego odczytania potrzebne jest Konto założone na adres e-mail podany w zgłoszeniu.",
      "10. Rozmowa na progu jest spotkaniem mentoringowym. Nie jest psychoterapią, diagnozą ani pomocą w kryzysie. Sprzedawca może przed spotkaniem zamknąć zgłoszenie albo odwołać spotkanie, jeśli uzna, że usługa nie odpowiada potrzebom Klienta; Klient otrzymuje wtedy pełny zwrot ceny.",
    ]},
    { id: "p11", title: "§11. Program POWRÓT", body: [
      "1. Udział poprzedza zgłoszenie, ankieta i bezpłatna rozmowa wstępna na zaproszenie Sprzedawcy. Ani zgłoszenie, ani ankieta, ani rozmowa nie zobowiązują do zakupu.",
      "2. Zakres, liczba i częstotliwość spotkań, czas trwania, cena i harmonogram są określone w umowie POWRÓT, przekazywanej Klientowi przed zapłatą. W sprawach nieuregulowanych umową stosuje się Regulamin.",
      "3. Do przekładania spotkań i nieobecności stosuje się §10 ust. 3–5, chyba że umowa POWRÓT jest dla Klienta korzystniejsza.",
      "4. Po upływie terminu na odstąpienie od umowy Klient może zakończyć udział w programie z ważnej przyczyny, która trwale albo na dłużej niż 8 tygodni uniemożliwia lub istotnie utrudnia udział w spotkaniach (np. stan zdrowia, nagła zmiana sytuacji życiowej, rodzinnej lub zawodowej, zdarzenie losowe). Sprzedawca zwraca wtedy cenę spotkań, które się nie odbyły, liczoną proporcjonalnie do ceny całkowitej. W pozostałych przypadkach Sprzedawca proponuje wstrzymanie programu albo dokończenie spotkań w terminie określonym w umowie POWRÓT. Szczegóły, w tym rozliczenie płatności w ratach przez PayU, określa umowa POWRÓT. Postanowienie to nie ogranicza uprawnień Klienta wynikających z bezwzględnie obowiązujących przepisów, a prawo odstąpienia od umowy (§14) obowiązuje niezależnie.",
      "5. Sprzedawca może zakończyć program z przyczyny wskazanej w §10 ust. 7 albo przy rażącym naruszeniu umowy, zwracając cenę niewykorzystanej części.",
      "6. Z ważnej przyczyny Klient może wstrzymać program łącznie do 8 tygodni; termin na odbycie wszystkich spotkań wydłuża się o czas wstrzymania. Zasady kontaktu między spotkaniami, przechowywania notatek i korzystania z materiałów określa umowa POWRÓT.",
    ]},
    { id: "p12", title: "§12. Wydarzenia i bilety", body: [
      "1. Udział w Wydarzeniu wymaga zapisu (Wydarzenia bezpłatne) albo zakupu biletu (Wydarzenia płatne), chyba że opis stanowi inaczej. Link do Wydarzenia online i bilet z kodem QR są osobiste; bilet zawiera imię i nazwisko uczestnika.",
      "2. Sprzedawca może odwołać albo przełożyć Wydarzenie, informując zapisanych e-mailem. Przy płatnym Wydarzeniu Klient wybiera nowy termin albo zwrot ceny.",
      "3. Uczestnik może mieć wyłączoną kamerę i mikrofon. Wypowiedzi, wizerunek i dane uczestników nie są nagrywane; nagrywana może być wyłącznie część prowadzącego (§18).",
      "4. Zabronione jest nagrywanie Wydarzeń przez uczestników, zakłócanie ich przebiegu i publikowanie treści obraźliwych lub bezprawnych. Osoba naruszająca te zasady może zostać usunięta z Wydarzenia.",
    ]},
    { id: "p13", title: "§13. Karty podarunkowe", body: [
      "1. Karta podarunkowa to jednorazowy kod o wartości wybranej przy zakupie, do wykorzystania na produkty w Skarbcu. Kod przychodzi e-mailem razem z kartą do przekazania obdarowanemu.",
      "2. Kod jest ważny 6 miesięcy od dnia zakupu; data ważności jest podana na karcie i w e-mailu. Po tym terminie kodu nie można wykorzystać.",
      "3. Kod wykorzystuje się jednorazowo, wpisując go w kasie. Jeżeli wartość Zamówienia jest niższa niż wartość karty, niewykorzystana różnica nie jest wypłacana ani przenoszona na kolejne zakupy.",
      "4. Karty podarunkowej nie można wymienić na gotówkę. Konsument, który kupił kartę, może odstąpić od umowy w terminie 14 dni od zakupu, jeżeli kod nie został wykorzystany.",
    ]},
    { id: "p14", title: "§14. Prawo odstąpienia od umowy i zwroty", body: [
      "1. Konsument może odstąpić od umowy zawartej na odległość w terminie 14 dni od dnia jej zawarcia, bez podania przyczyny i bez ponoszenia kosztów, z zastrzeżeniem ust. 4–5.",
      "2. Aby odstąpić, wystarczy przed upływem terminu wysłać oświadczenie: formularzem „Odstąp od umowy tutaj” na stronie exmortis.pl/odstapienie, e-mailem na [E-MAIL KONTAKTOWY] albo pocztą na [ADRES DO KORESPONDENCJI]. Można skorzystać ze wzoru formularza (Załącznik nr 1), ale nie jest to obowiązkowe.",
      "3. Sprzedawca niezwłocznie potwierdza e-mailem otrzymanie oświadczenia, z datą i godziną jego wpływu, i zwraca wszystkie płatności w ciągu 14 dni od jego otrzymania, tym samym sposobem płatności, którego użył Konsument, chyba że Konsument zgodzi się na inny sposób niewiążący się dla niego z kosztami. Sprzedawca nie sprzedaje rzeczy, więc Konsument niczego nie odsyła i nie ponosi kosztów zwrotu.",
      "4. TREŚCI CYFROWE — prawo odstąpienia nie przysługuje, jeżeli Sprzedawca rozpoczął dostarczanie Treści cyfrowych za wyraźną i uprzednią zgodą Konsumenta, który został poinformowany przed rozpoczęciem świadczenia, że po jego spełnieniu utraci prawo odstąpienia, przyjął to do wiadomości, a Sprzedawca przekazał mu potwierdzenie (art. 38 ust. 1 pkt 13 ustawy o prawach konsumenta). Powodem jest to, że dostarczonej treści cyfrowej nie da się zwrócić.",
      "5. SESJE 1:1, PROGRAM POWRÓT I PŁATNE WYDARZENIA ONLINE — jeżeli Konsument zażądał rozpoczęcia usługi przed upływem terminu na odstąpienie, a następnie odstąpi od umowy, płaci za świadczenia spełnione do chwili odstąpienia, proporcjonalnie do ceny całkowitej (art. 35 ustawy o prawach konsumenta). Prawo odstąpienia nie przysługuje po pełnym wykonaniu usługi, jeżeli Sprzedawca wykonał ją za wyraźną i uprzednią zgodą Konsumenta, który został poinformowany, że po jej spełnieniu utraci prawo odstąpienia, i przyjął to do wiadomości (art. 38 ust. 1 pkt 1).",
      "6. Bez żądania, o którym mowa w ust. 5, usługa zaczyna się po upływie 14 dni od zawarcia umowy.",
      "7. Odstąpienie od umowy, reklamacja i ewentualna dobrowolna gwarancja zwrotu to odrębne uprawnienia; skorzystanie z jednego nie ogranicza pozostałych.",
    ]},
    { id: "p15", title: "§15. Zgodność z umową i reklamacje", body: [
      "1. Sprzedawca odpowiada wobec Konsumenta i PNPK za zgodność Treści cyfrowych z umową na zasadach rozdziału 5b ustawy o prawach konsumenta, a za usługi — na zasadach Kodeksu cywilnego.",
      "2. Przy braku zgodności Treści cyfrowej z umową Klient może żądać doprowadzenia do zgodności (np. poprawionego pliku, przywrócenia dostępu), a gdy nie jest to możliwe, nie nastąpiło w rozsądnym czasie albo brak zgodności jest istotny — obniżenia ceny albo odstąpienia od umowy.",
      "3. Reklamację można złożyć formularzem na stronie Kontakt, e-mailem na [E-MAIL KONTAKTOWY] albo pocztą na [ADRES DO KORESPONDENCJI]. Warto opisać problem, podać numer zamówienia i swoje żądanie — brak tych informacji nie powoduje odrzucenia reklamacji.",
      "4. Sprzedawca odpowiada na reklamację w ciągu 14 dni od jej otrzymania, e-mailem albo na piśmie. Brak odpowiedzi w tym terminie oznacza uznanie reklamacji (art. 7a ustawy o prawach konsumenta).",
    ]},
    { id: "p16", title: "§16. Gwarancja zwrotu i pomoc po zakupie", body: [
      "1. Sprzedawca udziela dobrowolnej gwarancji zwrotu ceny („Gwarancja 14 dni”) na Treści cyfrowe kupione w Serwisie, także w pakietach. Gwarantem jest Sprzedawca. Warunki gwarancji są podane również na stronie każdego produktu objętego gwarancją.",
      "2. W ciągu 14 dni od zakupu Klient może zażądać zwrotu ceny bez podawania przyczyny, wysyłając wiadomość na adres [E-MAIL KONTAKTOWY] z numerem zamówienia.",
      "3. Sprzedawca zwraca pełną zapłaconą cenę w ciągu 14 dni od otrzymania żądania, tym samym sposobem płatności, którego użył Klient, chyba że Klient wskaże inny sposób, niewiążący się dla niego z kosztami. Po zwrocie dostęp do Treści cyfrowej zostaje wyłączony.",
      "4. Gwarancja nie obejmuje Sesji 1:1, Programu POWRÓT, Wydarzeń ani Kart podarunkowych. Zasady zwrotu w Programie POWRÓT określa umowa POWRÓT. Gwarancja obowiązuje bez ograniczeń terytorialnych.",
      "5. Gwarancja nie wyłącza, nie ogranicza ani nie zawiesza uprawnień Klienta z §14 i §15.",
      "6. Pomoc w sprawach technicznych (dostęp, pobieranie, odtwarzanie) jest bezpłatna: e-mail [E-MAIL KONTAKTOWY] albo formularz Kontakt. Sprzedawca odpowiada zwykle w ciągu 2 dni roboczych.",
    ]},
    { id: "p17", title: "§17. Opinie i treści użytkowników", body: [
      "1. Opinię o produkcie może dodać tylko osoba, która kupiła ten produkt w Serwisie — system sprawdza to na podstawie opłaconego zamówienia przypisanego do Konta. Każda opinia jest przeglądana przed publikacją. Publikowane są opinie pozytywne i negatywne.",
      "2. Za wystawienie opinii o produkcie z opłaconego Zamówienia Klient otrzymuje e-mailem jednorazowy kod rabatowy o wartości 15 zł, niezależnie od wystawionej oceny i treści opinii, jeden na Zamówienie. Kod jest ważny 90 dni od wydania, przypisany do adresu e-mail Klienta i działa, gdy wartość objętych nim produktów w Zamówieniu wynosi co najmniej 49 zł. Kod nie obejmuje Programu POWRÓT, Sesji „Rozmowa na progu”, Kart podarunkowych ani pakietów, przy których podano, że kody rabatowe ich nie obejmują. Kod przysługuje także wtedy, gdy opinia nie zostanie opublikowana z przyczyn wskazanych w ust. 3. W jednym Zamówieniu można użyć jednego kodu rabatowego.",
      "3. Sprzedawca nie publikuje albo usuwa opinie bezprawne, obraźliwe, ujawniające dane osób trzecich, niezwiązane z produktem lub będące reklamą. O odmowie publikacji albo usunięciu informuje autora e-mailem, podając przyczynę; autor może odpowiedzieć na tę decyzję e-mailem.",
      "4. Treści bezprawne w Serwisie można zgłosić na [E-MAIL KONTAKTOWY], wskazując adres strony, opis treści i uzasadnienie. Ten adres jest także punktem kontaktowym dla organów i użytkowników w rozumieniu art. 11 i 12 aktu o usługach cyfrowych (rozporządzenie (UE) 2022/2065); kontakt w języku polskim lub angielskim.",
      "5. Osoba posiadająca Konto może oceniać odcinki podcastu w skali od 1 do 5 i dodawać pod nimi komentarze. Średnia ocen i komentarze są publiczne. Przy komentarzu widoczny jest podpis wybrany przez autora (domyślnie imię i pierwsza litera nazwiska z Konta), bez adresu e-mail. Dodając komentarz, autor udziela Sprzedawcy nieodpłatnej, niewyłącznej licencji na jego wyświetlanie w Serwisie przez czas publikacji. Autor może w każdej chwili usunąć swój komentarz i swoją ocenę.",
      "6. Komentarze są publikowane bez wcześniejszego przeglądu. Z jednego Konta można dodać najwyżej 5 komentarzy w ciągu godziny i 20 w ciągu doby. Sprzedawca ukrywa albo usuwa komentarze bezprawne, obraźliwe, ujawniające dane osób trzecich, niezwiązane z odcinkiem lub będące reklamą; ust. 3 zdanie drugie i ust. 4 stosuje się odpowiednio.",
      "7. Komentarz, który może wskazywać na zagrożenie życia lub zdrowia autora, nie jest publikowany automatycznie. Autor otrzymuje informację o bezpłatnych numerach pomocy, a Sprzedawca zapoznaje się z komentarzem i może skontaktować się z autorem. Serwis nie jest usługą interwencji kryzysowej — w sytuacji zagrożenia należy zadzwonić pod numer 112 lub 116 123.",
    ]},
    { id: "p18", title: "§18. Nagrywanie i publikacja", body: [
      "1. Sesje 1:1 i spotkania programu POWRÓT nie są nagrywane.",
      "2. Nagrywane mogą być wyłącznie: a) spotkania, transmisje i odcinki podcastu, w których występuje sam prowadzący albo prowadzący i zaproszony gość; b) w Wydarzeniach z udziałem uczestników (np. Wieczorach powrotu) — wyłącznie część prowadzącego, to jest jego obraz i głos. Wypowiedzi, wizerunek, imiona ani wiadomości uczestników nie są nagrywane ani publikowane; jeżeli mimo to znajdą się w nagraniu, Sprzedawca usuwa je przed publikacją. Informacja o nagraniu jest podana na stronie Wydarzenia, a nagranie jest udostępniane w Serwisie po zalogowaniu.",
      "3. Nagranie z udziałem gościa wymaga odrębnej umowy albo pisemnej zgody gościa, określającej zakres, miejsce i czas publikacji, formę wystąpienia (z imieniem, pseudonimem lub anonimowo) oraz możliwość zatwierdzenia materiału przed publikacją.",
    ]},
    { id: "p19", title: "§19. Przedsiębiorcy na prawach konsumenta", body: [
      "1. Postanowienia o odstąpieniu od umowy (§14) i o zgodności Treści cyfrowych z umową (§15) stosuje się do PNPK (art. 7aa ustawy o prawach konsumenta). PNPK może oświadczyć przy Zamówieniu albo e-mailem, że umowa nie ma dla niej charakteru zawodowego; złożenie takiego oświadczenia nie jest warunkiem zakupu.",
      "2. Wobec Klientów niebędących Konsumentami ani PNPK odpowiedzialność Sprzedawcy jest ograniczona do wysokości zapłaconej ceny, z wyjątkiem szkody wyrządzonej umyślnie.",
    ]},
    { id: "p20", title: "§20. Pozasądowe rozwiązywanie sporów", body: [
      "Konsument może skorzystać z pomocy miejskiego lub powiatowego rzecznika konsumentów, organizacji konsumenckich, stałego polubownego sądu konsumenckiego przy wojewódzkim inspektorze Inspekcji Handlowej oraz z mediacji. Informacje: uokik.gov.pl. Udział Sprzedawcy w takim postępowaniu jest dobrowolny.",
    ]},
    { id: "p21", title: "§21. Dane osobowe", body: [
      "Zasady przetwarzania danych osobowych opisuje Polityka prywatności (exmortis.pl/polityka-prywatnosci), a zasady plików cookies — Polityka cookies.",
    ]},
    { id: "p22", title: "§22. Zmiany Regulaminu", body: [
      "1. Sprzedawca może zmienić Regulamin z ważnych przyczyn: zmiany przepisów prawa, orzeczeń lub decyzji organów, zmiany zakresu lub sposobu świadczenia usług, zmiany metod płatności, konieczności zapewnienia bezpieczeństwa lub przeciwdziałania nadużyciom albo zmian redakcyjnych.",
      "2. Posiadacze Kont i subskrybenci są informowani o zmianie e-mailem co najmniej 14 dni przed jej wejściem w życie. Kto nie akceptuje zmian, może przed tą datą bez kosztów zrezygnować z Usług bezpłatnych.",
      "3. Do umów zawartych przed zmianą stosuje się Regulamin w brzmieniu z dnia zawarcia umowy.",
    ]},
    { id: "p23", title: "§23. Postanowienia końcowe", body: [
      "1. Regulamin podlega prawu polskiemu. Wybór prawa nie pozbawia Konsumenta ochrony przysługującej mu na podstawie bezwzględnie obowiązujących przepisów państwa jego zwykłego pobytu.",
      "2. Postanowienia Regulaminu nie wyłączają ani nie ograniczają praw Konsumentów i PNPK wynikających z bezwzględnie obowiązujących przepisów.",
      "3. Regulamin w tym brzmieniu obowiązuje od 4 grudnia 2026 r. dla umów zawieranych od tego dnia; zmiany w §7 ust. 6 i §17 ust. 2 stosuje się do umów zawieranych od 29 listopada 2026 r. Wobec osób, które przed 4 grudnia 2026 r. założyły Konto lub zapisały się na newsletter, zmiany z 29 listopada i 4 grudnia 2026 r. w zakresie Usług bezpłatnych obowiązują od 18 grudnia 2026 r. (po co najmniej 14-dniowym powiadomieniu); do tego czasu stosuje się wobec nich wersję wcześniejszą, dostępną w części „Poprzednie wersje”. Kod rabatowy za opinię (§17 ust. 2) jest przyznawany od 29 listopada 2026 r. wszystkim osobom wystawiającym opinie.",
      "4. §17 ust. 5–7 (oceny i komentarze pod odcinkami podcastu) obowiązują od 9 grudnia 2026 r. i dotyczą wyłącznie osób, które korzystają z tej funkcji. Korzystanie z niej jest dobrowolne.",
    ]},
  ],
};

export const WZOR = {
  id: "zalacznik-1",
  title: "Załącznik nr 1 — Wzór formularza odstąpienia od umowy",
  body: [
    "(formularz należy wypełnić i odesłać tylko w przypadku chęci odstąpienia od umowy)",
    "Adresat: [NAZWA FIRMY], [ADRES DO KORESPONDENCJI], e-mail: [E-MAIL KONTAKTOWY]",
    "Ja/My(*) niniejszym informuję/informujemy(*) o moim/naszym(*) odstąpieniu od umowy o dostarczenie następujących treści cyfrowych(*) / o świadczenie następującej usługi(*): ………………………………………",
    "Data zawarcia umowy: ………………",
    "Numer zamówienia (jeśli znany): ………………",
    "Imię i nazwisko konsumenta(-ów): ………………",
    "Adres konsumenta(-ów): ………………",
    "Adres e-mail użyty przy zamówieniu: ………………",
    "Podpis konsumenta(-ów) (tylko jeżeli formularz jest przesyłany w wersji papierowej): ………………",
    "Data: ………………",
    "(*) Niepotrzebne skreślić.",
  ],
};
