# Strategia de testare

Principiu: **orice verificare care poate fi deterministă se face prin cod**, nu prin LLM. Fiecare raport de testare listează comenzile rulate și rezultatul. Un test neexecutat este raportat ca „NEEXECUTAT”.

## 1. Comenzi (rulează în Claude Code Cloud; nu necesită `npm install`)

| Comandă | Ce verifică | Stare la 2026-12-01 |
|---|---|---|
| `npm run check` | Sintaxa JS a shell-ului | trecut |
| `npm test` | `tests/core.test.js` (6) + `tests/contract.test.js` (30) | 36/36 trecute |
| `python3 -I -m unittest discover -s tests -p 'test_*.py'` | auditul bazei vechi (6) + `ro_lint`, `doi_check` (10) | 16/16 trecute |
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

## 3. Cazuri obligatorii (de implementat odată cu codul)

1. Date de progres corupte → carantină + export brut, **fără suprascriere** (regresie pentru defectul D1).
2. Import invalid → nimic scris, catalogul anterior intact.
3. Import cu `retired → replacedBy` → evenimentele de progres mutate pe ID-ul nou.
4. Backup → ștergere → restaurare → hash identic; backup cu sumă de control greșită → respins.
5. Planificator: plafon zilnic respectat; alternare fără concepte consecutive identice; restanțele distribuite.
6. Stăpânire: fără dovezi de retenție și de transfer, competența nu devine „stăpânit”.
7. Simulare: toate căile duc la un final; efectele sunt aplicate corect.
8. Offline: reîncărcare fără rețea → sesiune completă.
9. Mobil: fără overflow orizontal la 360 px; ținte ≥ 44 px.
10. Securitate: payload HTML în orice câmp text → nicio injecție.

## 4. Limite cunoscute ale mediului

- Crossref și API-ul REST OpenAlex sunt blocate de politica de rețea a containerului (proxy 403). Verificarea surselor folosește conectorii MCP.
- Testele pe iOS/Android reale nu pot fi rulate în cloud. Emularea Playwright nu înlocuiește dispozitivul.
