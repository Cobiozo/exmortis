# Zadania cykliczne (workflows Base44)

> Plik generowany skryptem z kodu (docs/tech/generuj.mjs) — po zmianach uruchom ponownie: `node docs/tech/generuj.mjs`.

Pliki: `base44/workflows/*.jsonc`. Wywołują funkcje serwera z tokenem (`tick_token`) zapisanym w pliku — workflow Base44 nie czyta sekretów. Od 14.10.2026 całe tło obsługuje **jeden workflow „Zadania cykliczne”** (`*/5 * * * *`, czas polski → funkcja `cronTick`, która równolegle robi to samo, co dawniej sześć osobnych workflowów). Sześć starych plików jest **wyłączonych, nie usuniętych** — zostają jako wzorzec i historia. Po migracji: zwykły cron wołający te same adresy z tym samym tokenem.

| Plik | Nazwa | Co robi | Harmonogram | Funkcja |
|---|---|---|---|---|
| BibliotekaTick.jsonc | Biblioteka — wysyłka i higiena danych | WYŁĄCZONY — praca przeniesiona do „Zadania cykliczne” (co 5 minut). Co 5 minut: wysyła wiadomości zaplanowane na teraz (atomowe przejęcie, najwyżej 20 na godzinę), wysyła zbiorcze powiadomienia o nowych materiałach i czy | */5 * * * * | libraryTick |
| CmsZaplanowane.jsonc | Strony — publikacje zaplanowane | WYŁĄCZONY — praca przeniesiona do „Zadania cykliczne” (co 5 minut). Co 5 minut publikuje strony z edytora, których termin publikacji już minął. | */5 * * * * | cmsScheduled |
| DolaczSzczyt.jsonc | Rozgrzewanie strony dołączenia 1.11 | 1 listopada 19:00–20:59 (czas polski): uruchamiane co 5 minut, w środku pinguje stronę /dolacz co minutę. | */5 19-20 1 11 * | eventsPublic |
| RezerwacjePowiadomienia.jsonc | Rezerwacje 1:1 — przypomnienia | WYŁĄCZONY — praca przeniesiona do „Zadania cykliczne” (o pełnych kwadransach). Co 15 minut wysyła przypomnienia 24 h i 1 h przed spotkaniem. Liczone są od aktualnego terminu: po przeniesieniu stare wpisy są anulowane, a  | */15 * * * * | bookingPublic |
| RezerwacjeTick.jsonc | Rezerwacje 1:1 — święta i higiena danych | Raz dziennie: dopisuje polskie święta na 2 lata do przodu (odblokowane zostają odblokowane), czyści rejestr działań starszy niż 12 miesięcy i usuwa odpowiedzi z formularza 60 dni po rozmowie. Wywołanie potwierdza się tok | 15 3 * * * | bookingPublic |
| Rozgrzewanie.jsonc | Rozgrzewanie funkcji startowej | WYŁĄCZONY — praca przeniesiona do „Zadania cykliczne” (co 5 minut). Co 5 minut lekkie wywołanie funkcji startowej (bootstrap) i strony /dolacz, żeby goście nie trafiali na zimny start. | co 5 minutes | bootstrap, eventsPublic |
| RozgrzewanieSzczyt.jsonc | Rozgrzewanie /dolacz w dniu spotkania | 1 listopada 19:00–20:59 (czas polski): uruchamiane co 5 minut, w środku pinguje stronę /dolacz co minutę. | */5 19-20 1 11 * | eventsPublic |
| SpotkaniaTick.jsonc | Spotkania — przypomnienia i higiena danych | WYŁĄCZONY — praca przeniesiona do „Zadania cykliczne” (o pełnych kwadransach). Co 15 minut: przypomnienia 24 h / 1 h przed spotkaniami, podziękowania z nagraniem 12 h po oraz usuwanie zapisów 90 dni po wydarzeniu (tick w | co 15 minutes | eventsPublic |
| ZadaniaCykliczne.jsonc | Zadania cykliczne | Jeden przebieg co 5 minut (czas polski) obsługuje wszystkie zadania w tle: publikację zaplanowanych stron, wysyłkę i higienę biblioteki, rozgrzanie funkcji startowej i strony /dolacz, a o pełnych kwadransach (:00, :15, : | */5 * * * * | cronTick |
| ZmianaAdresuTick.jsonc | Zmiana adresu e-mail — ponawianie | WYŁĄCZONY — praca przeniesiona do „Zadania cykliczne” (o pełnych kwadransach). Co 15 minut: wykrywa przyjęte zaproszenia, ponawia nieudane przeniesienia, oznacza wygasłe linki. | */15 * * * * | emailChange |


## ZADANIE TECHNICZNE (zapisane 10.12.2026): POWRÓT — retencja dowodów zgód i jednorazowe powiadomienie o naborze

Status: do wykonania. Nie jest osobnym projektem.

1. **Automatyczne usuwanie dowodów zgód** (`purgeNaborProofs` w `base44/shared/retention.ts`): dowody zgody `kind = powrot_nabor` usuwane po 3 latach od wygaśnięcia zgody, najpóźniej 42 miesiące od udzielenia. Kod jest na gałęzi, ale zacznie działać dopiero przy najbliższym wdrożeniu funkcji wydarzeń (zadania cykliczne). **Termin: wdrożyć i sprawdzić na danych testowych najpóźniej do 31.12.2028** — pierwsze usunięcie może wypaść w 2029 r. (zgoda wycofana wcześnie = wygaśnięcie wcześniej niż po 6 mies.). Sprawdzić: usuwa tylko `powrot_nabor`, nie rusza innych zgód, wpis w dzienniku zadań.
2. **Przed pierwszą rzeczywistą wysyłką informacji o naborze** (bez osobnego modułu wysyłkowego): powiadomienie może pójść tylko raz i tylko gdy jednocześnie: zgłoszenie istnieje; `consent_nabor_at` jest ustawione, a `consent_nabor_withdrawn_at` puste; od `consent_nabor_at` nie minęło 6 miesięcy; powiadomienie nie zostało wcześniej wysłane. Przed wysyłką dodać znacznik wykorzystania zgody (np. kolumna `nabor_notified_at` w `powrot_applications` + `used_at` w dowodzie zgody) i ustawiać go atomowo przy wysyłce, tak by druga wysyłka była niemożliwa. Po wysyłce zgoda wygasa.
3. **Przed rozpoczęciem właściwego naboru**: ponowna weryfikacja prawna §3 pkt 10 lit. b polityki prywatności (oraz okresu 3 lat dla dowodów zgód).


### 11.12.2026 — potwierdzenie adresu przed powiadomieniem POWRÓT
Nowe formularze zapisują wyłącznie prośbę o powiadomienie (Consent: oczekuje, address_verified=false), atomowo z nowym zgłoszeniem. Starsze wpisy także nie są dowodem potwierdzonego adresu. Właściciel musi przed jakąkolwiek wysyłką zweryfikować odpowiedź z adresu odbiorcy i zachować dowód, wdrożyć znacznik wykorzystania i kontrolę idempotencji oraz wszystkie wcześniejsze warunki ważności i wycofania. Nie wysyłać automatycznie, nie dopisywać do Listów. Nie zmieniano danych historycznych.
