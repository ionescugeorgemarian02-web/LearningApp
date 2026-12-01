# Strategia de testare

Principiu: **orice verificare care poate fi deterministă se face prin cod**, nu prin LLM. Fiecare raport de testare listează comenzile rulate și rezultatul. Un test neexecutat este raportat ca „NEEXECUTAT”.

## 1. Comenzi (rulează în Claude Code Cloud; nu necesită `npm install`)

| Comandă | Ce verifică | Stare la 2026-12-01 |
|---|---|---|
| `npm run check` | Sintaxa JS a shell-ului | trecut |
| `npm test` | `core` (6) + `contract` (30) + `contract-integrity` (79) + `backup` (14) + `store` (41) + `catalog-store` (5) | 175/175 trecute |
| `npm run test:e2e` | Chromium real: regresia D1 (3 verificări) + 14 scenarii (IndexedDB real, Service Worker, offline, actualizare de la versiunea veche) | trecute |
| `python3 -I -m unittest discover -s tests -p 'test_*.py'` | auditul bazei vechi (6) + `ro_lint` (6) + `doi_check` (11) | 23/23 trecute |
| `node tools/content/validate.mjs <pack>` | validarea unui pachet de conținut | folosit pe fixture |
| `tools/package-skills.sh <out> <skill-creator-dir>` | împachetarea skillurilor | 7 arhive create |

## 2. Niveluri

| Nivel | Ce acoperă | Unelte | Când |
|---|---|---|---|
| Unitar | Validator, planificator, stăpânire, migrări, backup (hash), compunerea sesiunii | `node:test` | La fiecare commit |
| Contract | Fixture minim valid + câte un test negativ pentru fiecare regulă | `node:test`, fixture sintetic în `tests/fixtures/` | La fiecare schimbare de contract |
| Date | Validarea fiecărui pachet înainte de import sau publicare | `validate.mjs`, `ro_lint.py` | Înainte de catalog |
| Integrare | IndexedDB (în browser): import atomic, carantină, restaurare | Playwright, pagini de test | Pentru schimbările de stocare |
| End-to-end | Sesiune completă, offline, mobil, accesibilitate | Playwright (Chromium preinstalat în mediul cloud), axe-core ca dependență doar de test | Înainte de fiecare PR de UI |
| Manual pe dispozitiv | Instalare PWA, backup pe iOS/Android, TalkBack/VoiceOver | Proprietarul, cu checklist | Înainte de publicare |

## 2.1 Teste de siguranță a datelor (F2)

- **Backend în memorie cu injecție de erori** (`tests/helpers/memory-backend.js`): scriere eșuată, cotă, abandonare la commit, concurență, indisponibil. Este o dublură: nu dovedește comportamentul IndexedDB real, de aceea scenariile esențiale rulează și în browser.
- **Verificare prin mutație:** 14 apărări din `store.js` au fost stricate pe rând; suita le-a prins pe toate 14. Rularea a fost manuală, nu este automatizată.
- **Browser:** `tests/e2e/phase2.e2e.cjs`. Rulat și pe versiunea veche (`APP_ROOT`): 9 din cele 12 teste de atunci au eșuat, deci pot detecta regresii. Cele 3 care au trecut descriu comportament existent (reflecții persistente, offline) sau pornesc oricum de la versiunea nouă.
- Playwright nu este dependență a repository-ului; rulează în mediul cloud unde este preinstalat.

## 3. Cazuri obligatorii (de implementat odată cu codul)

1. Date de progres corupte → carantină + export brut, **fără suprascriere** (regresie D1). **Făcut în F2.**
2. Import invalid → nimic scris, catalogul anterior intact. **Făcut în F2.**
3. Import cu `retired → replacedBy` → evenimentele de progres mutate pe ID-ul nou.
4. Backup → restaurare; backup cu sumă de control greșită → respins. **Făcut în F2** (egalitatea datelor restaurate este verificată direct, nu printr-un hash separat).
5. Planificator: plafon zilnic respectat; alternare fără concepte consecutive identice; restanțele distribuite.
6. Stăpânire: fără dovezi de retenție și de transfer, competența nu devine „stăpânit”.
7. Simulare: toate căile duc la un final; efectele sunt aplicate corect.
8. Offline: reîncărcare fără rețea → sesiune completă.
9. Mobil: fără overflow orizontal la 360 px; ținte ≥ 44 px.
10. Securitate: payload HTML în orice câmp text → nicio injecție.

## 4. Limite cunoscute ale mediului

- Crossref și API-ul REST OpenAlex sunt blocate de politica de rețea a containerului (proxy 403). Verificarea surselor folosește conectorii MCP.
- Testele pe iOS/Android reale nu pot fi rulate în cloud. Emularea Playwright nu înlocuiește dispozitivul.
