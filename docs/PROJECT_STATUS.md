# Starea proiectului

Ultima actualizare: 2026-12-01 · Faza curentă: **F3A încheiată (validator academic și contract v2), în revizuire** · Ramura: `claude/phase3a-contract-hardening`

## Lanțul de PR-uri (de integrat în ordine; doar proprietarul face merge)

| PR | Conținut | Stare |
|---|---|---|
| #11 (F1) | audit, arhitectură, standarde | integrat în `main` |
| #12 (F2) | siguranța datelor | draft, neintegrat |
| F3A (acest PR) | validator academic, contract v2 | draft, **bazat pe ramura F2**: depinde de #12 (nu doar în sens logic, ci și git: pornește din `claude/phase2-data-safety`) |

Dacă #12 se integrează înaintea acestui PR, ramura F3A trebuie rebazată pe `main` (conflictele așteptate sunt zero: F3A modifică doar `tools/`, `tests/`, `.claude/skills/` și documentația, iar F2 nu le-a atins în aceleași locuri, cu excepția fișierelor de documentație).

## Ce s-a livrat în F3A

Constatările auditului Codex, toate reproduse înainte de corecție (commit-urile `075ebd7`, `32194b4`):

| # | Constatare | Remediere | Dovadă |
|---|---|---|---|
| 1 | Afirmații neverificabile puteau fi aprobate | G3 aplicat de validator: verdict aprobator obligatoriu, abstract-only limitat | 10 teste (5 verdicte blocante) |
| 2 | Surse inaccesibile/fără secțiuni consultate susțineau afirmații verificate | `unavailable`, `consulted` gol, locator în afara `consulted`, dată invalidă sau viitoare: respinse | 6 teste |
| 3 | Recenzii nelegate de afirmație/revizie | Recenzii cu `targetId`+`targetRev`+`fingerprint` (conținut și dovezi), dată, evaluator, rol, justificare; se invalidează la orice modificare | 34 de teste |
| 4 | `doi_check.py` raporta CONSISTENT cu metadate lipsă | Cod 4 „verificare incompletă”; fișiere ilizibile = cod 2 | 7 teste noi |
| 5 | Distribuție comercială cu licențe incompatibile | Tabel de licențe, contradicții, derivate, `permission`; blocare comercială | 13 teste |
| 6 | Înlocuitori retrași fără verificare | Tip, status, compatibilitate cu progresul, lanțuri circulare, tombstone obligatoriu | 9 teste |
| 7 | `TypeError` la `simulations[].variables` | Validare de formă pentru toate listele + protecție internă care raportează, nu ascunde; fuzz pe fiecare câmp | 56 de excepții reproduse → 0 |
| 8 | Authoring și catalog amestecabile | `pack.channel` obligatoriu = mod; mod necunoscut respins; implicit `catalog`; referințe doar către `approved` | 5 teste |

Detalii de format: `DATA_CONTRACT.md` §9. Aplicația nu a fost modificată.

## Teste (executate pe starea livrată)

`npm run check` trecut · `npm test` **175/175** (79 noi de integritate) · `npm run test:py` **23/23** (7 noi) · `npm run test:e2e` regresia D1 + **14/14** (neschimbate, rulate ca verificare de regresie).
**Verificare prin mutație:** 43 de reguli stricate pe rând; suita le-a prins pe toate (3 supraviețuitoare inițiale au dus la teste noi). Rularea a fost manuală, nu este automatizată. Skillul împachetat rulează izolat (verificat).

## Limitări rămase (F3A)

1. **Validatorul verifică procesul, nu adevărul.** Recenziile sunt înregistrări declarate de autor: nu sunt semnate, deci pot fi falsificate. Amprenta oprește învechirea accidentală, nu fraudă. `independent`, numele și tipul evaluatorului (om/AI) nu pot fi verificate de cod.
2. **Drepturile nu sunt consultanță juridică.** Tabelul de licențe este fix, iar contradicțiile de text se detectează euristic (NC, ND, „toate drepturile rezervate”). `permission` este o referință documentată, nu o dovadă verificată. Distribuția comercială cere oricum o recenzie umană de drepturi, pe care validatorul o cere, dar nu o poate evalua.
3. **Compatibilitatea înlocuitorilor** folosește reguli minime pe colecție (de exemplu același `type` și o competență comună la itemi); nu garantează echivalența pedagogică.
4. **Fuzz** modifică câte un câmp pe rând în două pachete-model (peste 3.000 de validări); nu acoperă toate combinațiile posibile.
5. **Schimbare incompatibilă a contractului v2** față de F1 (obligatorii acum: `pack.channel`, `rights.licenseId` la surse, modelul de recenzii). Nu există pachete reale v2 (doar fixture), deci nu e nevoie de migrare.
6. **SHA-256 este implementat de două ori** (`backup.js`, `integrity.mjs`): validatorul trebuie să rămână autonom pentru împachetarea ca skill.
7. **Data de referință** pentru „nu în viitor” este ceasul sistemului (UTC); testele o fixează cu `--today`.
8. **Nu există importator v2 în aplicație** și nu s-a validat niciun conținut real: materialele Gemini rămân neimportate.
9. Riscurile F2 rămân valabile (neverificat pe Android/iOS reale; cota IndexedDB simulată; D6–D11 etc.); vezi `CURRENT_APP_AUDIT.md` §0.

## Punctul exact de reluare

**F3B: importatorul v2 în aplicație** (`IMPLEMENTATION_ROADMAP.md`, rândul F3), peste validatorul întărit. Pași:

1. Integrează (proprietarul) PR #12, apoi acest PR. Creează `claude/phase3b-importer` din `main`; dacă nu sunt integrate, din ramura F3A, documentând dependența.
2. Importator atomic de pachete `catalog` (validare în `catalog` înainte de orice scriere, peste `CatalogStore`, cu copie de siguranță la înlocuire: defectul N1). Pachetele `authoring` nu se importă niciodată în catalogul activ.
3. Persistența încercărilor la itemi în plicul de progres (migrare `data.version` 1→2, cu test).
4. Rulează `npm run check`, `npm test`, `npm run test:py`, `npm run test:e2e`. Actualizează acest fișier.

## Ce așteaptă decizia proprietarului

- Revizuirea și integrarea PR #12, apoi a PR-ului F3A (doar proprietarul).
- **Test pe telefon pentru F2** (reflecție, backup, restaurare, redeschidere): încă neconfirmat.
- Decizia despre recenzia de drepturi: pentru orice distribuție comercială viitoare este necesar un om cu rol `legal` sau `external-expert`.
- Alegerea modulului pilot pentru F7 (recomandare: „Învățare eficientă și metacogniție”).
