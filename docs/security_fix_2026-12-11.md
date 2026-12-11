# Plan naprawczy bezpieczeństwa — wdrożenie 11.12.2026

Kod: commit `cd4dd106` (punkt wyjścia `220585239`). Projekt Supabase `fqhvxhnbeyvwubpnuzxe`.

## Co zmieniono
1. `_shared/compat.ts` — usunięty globalny `CURRENT_REQ`; `auth.me()` jest wiązane z konkretnym żądaniem (brak ryzyka pomylenia użytkowników przy równoległych wywołaniach).
2. `_shared/rateLimit.ts` — limit atomowy przez RPC `exm_rate_limit_strict`; przy awarii odmawia (fail-closed).
3. Migracja `2026-12-11_powrot_interest_and_limits.sql` — funkcje `exm_powrot_interest_submit` i `exm_rate_limit_strict` (EXECUTE tylko service_role).
4. POWRÓT: blokada sprzedaży po stronie serwera (orderFree, payuCreateOrder), minimalny formularz zgłoszenia.
5. Kursy (course, courseKit), clientError, adminPowrot, authMail, supabaseData.
6. `server.js`: `/api/media/sign` tylko dla roli zespołu (admin/techniczna).
7. `LegalDocVersion.kto` ukryte przez RLS.

## Wdrożenie funkcji
- 45 funkcji zgodnych z repo: wdrożone z `cd4dd106` (etapy I–IV).
- 36 funkcji, w których produkcja miała starsze wersje modułów niż repo (głównie `smtp`, `emailLayout`, `mailTexts`, `discounts`, `powrotPay`, `events`, `newsletter`, `replicate`, `retention`, `invoices`, `crisis`): wdrożone **chirurgicznie** — kod odtworzony 1:1 z produkcji (wersje modułów dopasowane do historii repo), podmienione tylko `compat.ts` i `rateLimit.ts` z `cd4dd106`. Zachowanie tych funkcji poza poprawką bez zmian.
- Wynik: 85/85 ACTIVE, `CURRENT_REQ` nie występuje w żadnej funkcji, wszystkie funkcje z limitem używają nowego RPC, `verify_jwt` bez zmian.

## Testy
- Migracja: 19/19 w transakcji z ROLLBACK, potem zastosowana.
- Produkcja (bez zapisów): blokada POWRÓT 409, kursy 401 bez sesji, 24 funkcje administracyjne/konta 401/403 dla gościa, start wszystkich funkcji bez BOOT_ERROR, `/api/media/sign` 401 bez sesji, archiwum dokumentów bez pola `kto`.
- Liczby danych bez zmian (zgłoszenia POWRÓT 3, zgody 351, dziennik 659).

## Otwarte
- Testy ról na prawdziwych kontach (zwykłe / admin / zespół) — brak kont testowych.
- Test równoległy limitu (advisory lock) — niewykonany.
- Potwierdzenie wdrożenia `server.js` (MFA przy podpisywaniu) na hostingu.
- **Dług:** produkcja nie ma części zmian z repo (moduły pocztowe i in. wymienione wyżej). Przed pełnym wdrożeniem tych 36 funkcji z HEAD — przegląd różnic i testy.

## Wycofanie
1. Funkcje: wdrożyć ponownie z `220585239` (dla 36 funkcji chirurgicznych: kod produkcyjny + stary `compat.ts`/`rateLimit.ts`).
2. Potem `DROP FUNCTION exm_powrot_interest_submit, exm_rate_limit_strict` (migracja nie zmieniała danych). Kolejność ważna.
