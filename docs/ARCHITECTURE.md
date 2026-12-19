# Arhitectura LearningApp

Statut: propunere F1. **Implementat în F2:** §4 (stocare, carantină, backup, migrare, persistență) în forma din `PROJECT_STATUS.md` (module plate, plic versionat în loc de jurnal de evenimente, bază separată pentru progres). Restul rămâne propunere.

## 1. Constrângeri care determină arhitectura

| Constrângere | Consecință |
|---|---|
| Proprietar fără VPS, fără server, lucrează doar de pe telefon | Site static, fără pas de build obligatoriu; toate uneltele de dezvoltare rulează cu `node`/`python3` simplu, în Claude Code Cloud |
| Fără costuri | GitHub Pages: gratuit **doar pentru repository public** (documentație GitHub, verificat 2026-12-01). Pe planurile cu plată, Pages din repository privat poate fi publicat, dar site-ul rămâne public |
| Materialele private nu se publică | **Separare strictă:** repository public = aplicație + conținut cu licență distribuibilă; conținut privat = pachet importat local din fișier |
| Offline | PWA cu Service Worker și IndexedDB; fără apeluri de rețea în timpul antrenamentului |
| Fără LLM la rulare | Evaluare deterministă pentru itemii obiectivi; autoevaluare cu rubrici pentru răspunsurile deschise |
| Evoluție comercială | Conținutul poartă drepturi pe entitate; pachetele „commercial” sunt validate separat; arhitectura permite ulterior un ambalaj nativ, fără a presupune că publicarea în magazine este gratuită |

## 2. Vedere de ansamblu

```
┌──────────────── Repository public (GitHub) ────────────────┐
│ index.html · styles.css · src/*.js (module ES) · sw.js     │
│ content/public/*.pack.json  (doar conținut distribuibil)   │
│ tools/ (validatoare, audit) · tests/ · docs/ · .claude/    │
└──────────────┬─────────────────────────────────────────────┘
               │ GitHub Pages (static, HTTPS)
┌──────────────▼──────────── Telefon (browser/PWA) ──────────┐
│ UI (ecrane) → motor pedagogic → depozit (IndexedDB)        │
│   catalog: pachete importate (validate cu contract.mjs)    │
│   progres: jurnal de evenimente + stări derivate           │
│ Import: fișier .pack.json (din Drive/Descărcări)           │
│ Backup: fișier .backup.json cu sumă de control             │
└────────────────────────────────────────────────────────────┘
┌──────── Spațiu privat de autor (Drive sau repo privat) ────┐
│ surse/afirmații/lecții în lucru → validare → pachet privat │
└────────────────────────────────────────────────────────────┘
```

## 3. Module de cod (țintă)

| Modul | Responsabilitate | Pornește de la |
|---|---|---|
| `src/contract.js` | Validare pachete v2 (aceeași funcție ca `tools/content/contract.mjs`, partajată prin import relativ) | `tools/content/contract.mjs` |
| `src/db.js` | IndexedDB versionat: stores `packs`, `entities`, `events`, `state`, `quarantine`; migrări numerotate | `storage.js` |
| `src/importer.js` | Import atomic: citire → validare → verificarea compatibilității cu progresul → tranzacție unică → activare | `app.js:32-34` |
| `src/backup.js` | Export/restaurare cu `checksum` SHA-256 (Web Crypto), versiune de schemă, verificare înainte de înlocuire, restaurare prin îmbinare | `storage.js:13` |
| `src/scheduler.js` | Repetiție spațiată per item/fișă, plafon zilnic, alternarea subiectelor | `core.js:32-34` |
| `src/mastery.js` | Stăpânire pe competențe din evenimente (vezi `CURRICULUM_ARCHITECTURE.md`) | nou |
| `src/session.js` | Compunerea sesiunii zilnice | nou |
| `src/items/*.js` | Randare și evaluare per tip de item (choice, ordering, matching, cloze, error-spotting, rewrite, open-response) | `app.js:35` |
| `src/sim.js` | Rularea simulărilor ramificate cu variabile | nou |
| `src/views/*.js` | Ecrane: Astăzi, Bibliotecă, Lecție, Antrenament, Elocvență, Progres, Jurnal, Setări | `app.js` |
| `src/a11y.js` | Gestionarea focusului după randare, regiuni live | nou |

Fără framework: `app.js` (17 KB) nu justifică React sau Vue. Un framework ar aduce un pas de build, dependențe și actualizări pe care proprietarul nu le poate întreține de pe telefon. Decizia se reevaluează doar dacă interfața depășește ~15 ecrane cu stare complexă.

## 4. Date și stocare

**Implementat în F2.** Fiecare salvare este o singură tranzacție IndexedDB: noul `current`, copia `previous` și, cel mult o dată la 24 h, o copie automată. Concurența se tratează prin revizie: o salvare cu revizie veche este respinsă, iar modificarea (o funcție pură) este reaplicată pe datele noi, de maximum 3 ori. Sumele de control se calculează înainte de tranzacție, pentru că IndexedDB închide tranzacția dacă se așteaptă altceva decât operații de stocare. Datele care nu se pot citi se copiază identic în `quarantine`, iar aplicația intră în recuperare până la o decizie explicită.


- **Catalog:** pachete validate, păstrate integral (`packs`), plus un index pe entități pentru căutare. Mai multe pachete pot fi active simultan, de exemplu unul public și unul privat. Conflictele de ID între pachete sunt respinse la import.
- **Progres ca jurnal de evenimente** (`events`): `attempt`, `review`, `lesson-complete`, `self-assessment`, `mission-report`, `sim-run`, `journal`. Stările derivate (intervale, stăpânire) se pot recalcula oricând. Astfel, migrarea și corectarea algoritmilor nu pierd istoricul.
- **Persistență:** `navigator.storage.persist()` la primul import. Mesaj vizibil dacă browserul refuză. Memento de backup după fiecare 7 zile de activitate fără export.
- **Carantină:** datele care nu trec validarea se mută în store-ul `quarantine`, cu opțiunea de export brut. Nu se suprascriu niciodată (corecția defectului D1).
- **Identificatori stabili:** progresul este legat de `id`. Conținutul schimbat primește `rev` incrementat. Retragerea folosește `retired` cu `replacedBy`, iar importatorul mută evenimentele pe ID-ul nou.

## 5. Securitate

- **Randare:** exclusiv `textContent`; niciun conținut importat nu devine HTML.
- **CSP prin meta:** `default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`. GitHub Pages nu permite antete HTTP proprii.
- **Import:** limită de dimensiune, UTF-8 strict, validare completă înainte de orice scriere, tranzacție atomică.
- **Linkuri:** doar `https:`, cu `rel="noopener noreferrer"`.
- **Date personale:** jurnalul rămâne local. Exportul este necriptat, iar utilizatorul este avertizat. Criptarea backupului este opțională, pentru o versiune ulterioară, cu parolă și Web Crypto.
- **Fără analytics, fără SDK-uri terțe și fără fonturi externe.**

## 6. Livrare și actualizare

- GitHub Pages din `main` (root). Din decembrie 2026, la decizia proprietarului, modificările se fac direct pe `main` (fără PR); orice push pe `main` ajunge pe site.
- `sw.js` cu versiune incrementată la fiecare schimbare a fișierelor shell. Noua versiune este anunțată în aplicație („Versiune nouă disponibilă — Reîncarcă”) și nu se activează forțat în timpul unei sesiuni.
- Un pachet public, dacă va exista, este servit din `content/public/` și cache-uit. Pachetele private nu ajung niciodată în cache-ul de rețea, ci doar în IndexedDB.

## 7. Evoluție comercială (fără angajamente de cost)

1. **PWA public**, cu conținut original sau cu licență comercială.
2. **Conturi și sincronizare:** necesită backend, deci costuri. Nu fac parte din acest plan.
3. **Ambalaj nativ** (TWA pentru Android, Capacitor pentru iOS): magazinele au taxe de cont și cerințe de revizuire. Se decide separat.

Contractul de date are deja câmpul `rights.distribution`, deci separarea comercial/privat nu va necesita migrare.

## 8. Echipa (etapa H, implementat)

- **Module:** `xlsx.js` (citirea .xlsx/CSV pe telefon), `team.js` (logică pură: detecție, normalizare, repartizare, blocaj, acoperire, instruire), `team-store.js` (stocare), `team-ui.js` (ecrane). Toate sunt în `ASSETS` din `sw.js`, deci merg offline.
- **Date:** bază IndexedDB separată, `learningapp.team.v1` (store `team`: `current`, `previous`, `quarantine`). Nu se amestecă cu progresul sau cu biblioteca și nu intră în backupul învățării, pentru că sunt date despre colegi. Ies de pe telefon doar prin exportul explicit (fișier JSON), iar importul acelui fișier trece prin aceeași validare (`normalizeTeam`).
- **Forma datelor:** `format: "learningapp.team"`, `version: 1`; posturi (nume, necesar, activ, prioritar; ordinea = prioritatea), oameni (nume, schimb), niveluri 1–4 pe pereche om–post, pontaj pe zile (`w`, `1`, `2`, `3`, `off`, fără motivul absenței), zilele salvate de șeful de schimb (prezenți, repartizare fixată, posturi oprite), setări (ținta de acoperire, semnificația valorilor și a codurilor din fișiere).
- **Repartizare:** problema de alocare se rezolvă exact cu algoritmul maghiar pe o matrice de costuri (nivelul, sprijinul necesar, polivalența păstrată în rezervă, prioritatea postului, fixările făcute de șeful de schimb). Rezultatul este o propunere; aplicația nu cunoaște regulile legale de timp de lucru și odihnă.
- **Securitate:** fișierele sunt citite local, cu limite de mărime, rânduri, coloane și celule; textul este curățat de caractere de control și afișat numai prin `textContent`.
