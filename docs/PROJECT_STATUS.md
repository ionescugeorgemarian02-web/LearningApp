# Starea proiectului

Ultima actualizare: 2026-12-01 · Faza curentă: **F2 încheiată (siguranța datelor), în revizuire** · Ramura: `claude/phase2-data-safety` (din `main` la `addf5ee`, după merge-ul PR #11)

## Unde suntem

- **F1 (audit, arhitectură, standarde):** integrată în `main` prin PR #11.
- **F2 (siguranța datelor):** implementată și testată; PR draft separat, neintegrat. Nu depinde de alte PR-uri deschise.
  - Defectul critic **D1** (progres corupt suprascris tăcut) este reprodus printr-un test înaintea corecției (commit `4cd618f`) și corectat.
  - **D2** (fără cerere de stocare persistentă) și **D3** (progres în `localStorage`, limită ~5 MB, eroare brută în engleză) sunt corectate. Detalii în `CURRENT_APP_AUDIT.md` §0.
- **Conținutul:** neschimbat. Nu s-a generat și nu s-a importat nimic. Materialele Gemini rămân neimportate.

## Ce s-a livrat în F2

| Componentă | Fișier | Rol |
|---|---|---|
| Format de backup | `backup.js` | JSON versionat, sumă de control SHA-256, validare strictă (UTF-8, versiune, sumă, schemă), acceptă și formatul vechi |
| Stocarea progresului | `store.js` | O scriere = o tranzacție atomică; concurență optimistă; carantină; mod de recuperare care refuză scrierea; copii automate; migrări; migrare din `localStorage` |
| Backend IndexedDB | `idb.js` | Durabilitate `strict`, reguli de tranzacție, adaptor `localStorage` |
| Catalog | `storage.js` | `CatalogStore`: validare înainte de scriere, înlocuire atomică |
| Interfață | `safety-ui.js`, `app.js` | Ecran de recuperare, „Siguranța datelor” în Setări, backup/restaurare, mesaje în română |
| Offline | `sw.js` | Cache `v3`, module noi adăugate |

Format și reguli: `DATA_CONTRACT.md` §8. Arhitectură: `ARCHITECTURE.md` §4.

## Decizii luate în F2 (diferențe față de planul din F1)

1. **Progresul rămâne ca stare completă într-un „plic” versionat**, nu jurnal de evenimente. Jurnalul de evenimente cere modelul de conținut v2 (F3–F4); plicul are deja versiune și cadru de migrare, deci trecerea ulterioară se face printr-o migrare testată.
2. **Module plate** (`store.js`, `backup.js`…), nu `src/`. Nu există dovezi că structura trebuie schimbată acum.
3. **Bază separată pentru progres** (`learningapp.progress.v1`). Baza bibliotecii (`learningapp.library.v1`) rămâne neatinsă, ca bibliotecile deja importate să rămână lizibile.
4. **Copia veche din `localStorage` nu se șterge.** Servește la recuperare. După migrare este ignorată; un marker (`learningapp.storage.marker`) distinge „prima rulare” de „copia principală a dispărut”.
5. **Resetarea nu distruge nimic:** originalul rămâne în carantină și se șterge doar la cerere explicită, cu confirmare tastată.

## Riscuri rămase (explicit, nerezolvate)

Vezi și `CURRENT_APP_AUDIT.md` §0. Cele mai importante:

1. **Testat doar în Chromium emulat (Pixel 7), nu pe Android sau iOS reale.** Comportamentul stocării pe iOS Safari (eliminarea datelor, `persist()`) și descărcarea backupului în PWA instalat (D14) sunt neverificate.
2. **Cota IndexedDB depășită este testată doar prin simulare** (backend în memorie); nu am putut umple cota reală a browserului.
3. **Amplificarea scrierilor:** fiecare salvare rescrie starea completă plus copia anterioară. Măsurat: ~4,8 MB de reflecții în 6 salvări = 489 ms pe desktop. Pe telefon va fi mai lent; limita teoretică a validatorului (10.000 × 10.000 de caractere) nu a fost testată.
4. **Backupul nu este criptat, iar suma de control detectează deteriorarea, nu falsificarea** (cine editează fișierul poate recalcula suma).
5. **Biblioteca importată nu intră în backup și nu are copie de siguranță la înlocuire** (se exportă separat).
6. **Dacă `localStorage` și IndexedDB sunt șterse împreună, situația este indistinctă de o instalare nouă.** Detectăm doar ștergerea parțială.
7. **Nerezolvate, în afara scopului F2:** D6 (cronometru), D7 (actualizarea Service Worker abia după închiderea tuturor filelor, fără notificare), D8 (CSP), D9–D11 (accesibilitate), D13, D15. Ecranul de recuperare nu a fost verificat cu cititor de ecran.

## Punctul exact de reluare

**Etapa F3: contractul v2 în aplicație** (`IMPLEMENTATION_ROADMAP.md`). Primul pas concret:

1. Creează ramura `claude/phase3-contract-v2` din `main`, după merge-ul PR-ului F2. Dacă PR-ul F2 nu este integrat, creeaz-o din `claude/phase2-data-safety` și documentează dependența.
2. Importatorul v2 atomic (mai multe pachete), peste `CatalogStore` și validatorul `tools/content/contract.mjs`. Persistența încercărilor la itemi, în plicul de progres (migrare `data.version` 1→2 cu test).
3. Rulează `npm run check`, `npm test`, `npm run test:py`, `npm run test:e2e`. Actualizează acest fișier.

## Ce așteaptă decizia proprietarului

- Revizuirea PR-ului F2 și integrarea lui în `main` (doar proprietarul).
- **Test pe telefonul propriu** înainte de F3: deschide aplicația, salvează o reflecție, exportă un backup, restaurează-l. Verifică dacă fișierul se descarcă și dacă datele rămân după închiderea completă a aplicației.
- Alegerea modulului pilot pentru F7 (recomandare: „Învățare eficientă și metacogniție”).
- Activarea Frontend Design (util în F6).
