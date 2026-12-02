# Contractul de date v2 (pachete de conținut)

**Statut:** specificație, validator (`tools/content/contract.mjs`) și importator în aplicație (F3B, `library.js`) implementate. Aplicația importă pachete v2 în modul `catalog` cu **același validator** ca linia de comandă; formatul vechi v1 (`docs/content-contract.md`) rămâne acceptat doar ca material marcat „neverificat academic” (§10.5).

## 1. Pachetul

```json
{
  "format": "learningapp.pack",
  "schemaVersion": 2,
  "pack": { "id": "pack.core-ro", "version": "1.0.0", "title": "…", "language": "ro", "distribution": "private", "channel": "authoring" },
  "sources": [], "claims": [], "concepts": [], "competencies": [], "tracks": [], "modules": [],
  "lessons": [], "items": [], "cards": [], "simulations": [], "missions": [], "rubrics": [], "terms": [],
  "retired": [ { "id": "les.vechi", "replacedBy": "les.nou" } ]
}
```

`distribution` poate fi:

- `private`: doar pe dispozitivul proprietarului;
- `public`: poate fi publicat gratuit;
- `commercial`: poate fi vândut.

Orice entitate trebuie să aibă o distribuție cel puțin la fel de permisivă ca pachetul.

## 2. Câmpuri comune tuturor entităților

| Câmp | Regulă |
|---|---|
| `id` | `prefix.slug`, ASCII minuscul, max. 80 de caractere, unic în tot pachetul. Prefixe: `src clm con cmp trk mod les itm crd sim mis rub trm` |
| `rev` | întreg ≥ 1, incrementat la orice schimbare de conținut |
| `status` | `draft → validated → reviewed → approved → retired`. Catalogul activ acceptă doar `approved` |
| `rights` | `origin` (original, adapted, quoted, public-domain), `license` (text), `licenseId`, `distribution`, `derivedFrom[]`, `attribution`, `permission`. Reguli în §9 |
| `provenance` | `createdBy` (human, ai, ai+human), `authors[]` (opțional), `reviews[]` legate de revizia și amprenta exactă. Reguli în §9 |

## 3. Entități

| Colecție | Câmpuri specifice esențiale | Reguli verificate automat |
|---|---|---|
| `sources` | `kind`, `authors[]`, `title` (original), `year`, `edition`, `doi`, `url`, `access`, `consulted[]`, `method`, `limitations`, `license`, `reuse`, `verifiedAt` | DOI fără prefix, URL `https`, DOI sau URL obligatoriu (cu excepția cărților și a textelor istorice), secțiunile consultate sunt obligatorii în afara stării `draft` |
| `claims` | `text`, `evidenceType`, `inference` (causal, correlational, descriptive, normative), `confidence`, `support[]` (`sourceId`, `locator`, `relation`: supports, qualifies, contradicts), `limitations` | Cel puțin o sursă „supports”. Afirmațiile empirice nu pot fi susținute de prelegeri sau surse practice. Avertisment pentru cauzalitate cu încredere ridicată dintr-un singur studiu |
| `concepts` | `name`, `definition`, `claimIds`, `relatedIds`, `prerequisiteIds`, `misconceptions[]` | Fără cicluri |
| `competencies` | `name`, `domain`, `level` 1–5, `indicators[]` observabili, `prerequisiteIds`, `conceptIds` | Graf aciclic |
| `tracks` | `title`, `moduleIds` (ordonate) | — |
| `modules` | `title`, `description`, `competencyIds`, `prerequisiteIds`, `lessonIds`, `diagnosticItemIds`, `masteryThreshold` (0,5–1) | Lecțiile își indică modulul |
| `lessons` | `title`, `moduleId`, `minutes` (2–60), `objectives[]`, `conceptIds`, `segments[]`, `itemIds` (min. 2), `cardIds`, `simulationIds`, `missionId` | Segmentele `text` au `claimIds` sau o justificare explicită `claimFreeReason`. Segmentele `fiction` nu pot purta afirmații. Avertisment dacă lipsește un item de transfer |
| `items` | `type`, `purpose` (diagnostic, practice, retention, transfer), `difficulty`, `prompt`, `competencyIds`, `timeLimitSec` + câmpuri pe tip | single-choice: exact o opțiune corectă. Feedback pe fiecare opțiune. `rewrite`/`open-response`: rubrică, exemplu puternic și exemplu slab, niciodată `autoGraded` |
| `cards` | `front`, `back`, `conceptId`, `claimIds` | — |
| `simulations` | `fictional: true`, `context`, `variables[]`, `startNodeId`, `nodes[]` (`text`, `terminal`, `debrief`, `choices[]` cu `next`, `effects`, `feedback`) | Start existent. Noduri accesibile. Fără cicluri. ≥ 2 finaluri. Nodurile finale nu au opțiuni, iar cele nefinale au ≥ 2. Efectele folosesc doar variabile declarate |
| `missions` | `title`, `instructions`, `competencyIds`, `successCriteria[]`, `safeguards[]` | Limitele etice și de siguranță sunt obligatorii |
| `rubrics` | `criteria[]` cu `levels[]` (`score` 0–4, `descriptor`) | ≥ 2 niveluri, scoruri unice |
| `terms` | `term`, `definition`, `examples[]`, `register`, `avoid[]` | Vocabular activ pentru modulul de elocvență |

## 4. Reguli de limbă verificate automat

- Diacritice `ș ț` (virgulă dedesubt). `ş ţ` (sedilă) sunt eroare.
- Text normalizat NFC. Fără HTML.
- Formulările absolute (întotdeauna, niciodată, garantează, 100%…) generează avertisment pentru revizie umană.

## 5. Import atomic și compatibilitate

Implementat în aplicație (`library.js`, detalii în §10):

1. Fișierul se citește strict ca UTF-8, fără BOM, cu dimensiune maximă 20 MB.
2. Se rulează `validatePack(pack, {mode: 'catalog'})`. Orice eroare oprește importul, iar nimic nu se scrie. Pachetele `authoring` sunt respinse explicit.
3. Se verifică ciocnirile de ID cu alte pachete și cu materialele v1 și regulile de actualizare față de versiunea instalată (§10.2).
4. Se scrie într-o singură tranzacție IndexedDB, împreună cu copia anterioară a bibliotecii, care rămâne disponibilă pentru revenire.
5. Raportul de import afișează câte entități au fost adăugate, actualizate (rev mai mare) sau retrase.

## 6. Versiuni

- `schemaVersion` crește doar la schimbări incompatibile, cu un migrator `v(n) → v(n+1)` testat.
- Pachetele folosesc semver: patch = corecturi, minor = conținut nou, major = restructurare cu `retired`.
- Backupul de progres are versiune proprie (`backupVersion`) și sumă de control.

## 7. Maparea din KnowledgeBase-v2 (Gemini)

| Gemini | v2 |
|---|---|
| `source_record` | `sources` (+ `reuse`, `consulted`; `ghid_intern_ai` este eliminat) |
| `evidence_claim_record` | `claims` (`classification` → `evidenceType`; `ai_synthesis` și `unverified` devin `draft`) |
| `concept_record` | `concepts` (definiție; mecanismele devin `claims`) |
| `lesson_record` | `lessons.segments` + `items` separate; `decision_scenarios` → `items` cu opțiuni sau `simulations` |
| `curriculum_module_record` | `modules` + `tracks` |
| `simulation_record` | `simulations` (reconstruite) |

Importatorul de migrare este planificat. Toate entitățile migrate intră cu `status: "draft"` și `provenance.createdBy: "ai"`.

## 8. Progres și backup (implementat în F2)

Acesta este formatul datelor utilizatorului. Este separat de pachetele de conținut (§1–§7). Starea din interior este modelul din `core.js` (`validateState`); de la F3C a fost **versiunea 2** (§11); de la F4 este **versiunea 3** (§12). Versiunile 1 și 2 se ridică automat, aditiv.

### 8.1 Plicul de progres (IndexedDB `learningapp.progress.v1`)

| Store | Cheie | Conținut |
|---|---|---|
| `state` | `current` | `{format: "learningapp.progress", envelopeVersion: 1, revision, savedAt, reason, checksum: {alg: "sha256", value}, data}`; `checksum` este SHA-256 al formei canonice (chei sortate) a lui `data` |
| `state` | `previous` | copia valabilă dinaintea ultimei salvări, scrisă în aceeași tranzacție |
| `snapshots` | `s-<timp>-<motiv>-<n>` | maximum 8; motive: `auto` (cel mult una la 24 h), `pre-restore`, `pre-reset`, `pre-migration`. Cele automate se elimină primele |
| `quarantine` | `q-<hash>` | `{at, reason, origin, why, bytes, rawText}`: textul exact găsit, nemodificat. Cheia este derivată din conținut, deci redeschiderile nu creează duplicate |
| `meta` | `info` | `lastBackupAt`, `persistRequestedAt`, `persistGranted` |

În `localStorage`: cheia veche `learningapp.state.v1` (copia dinaintea F2, **nu se modifică și nu se șterge**) și markerul `learningapp.storage.marker` (`{revision, savedAt}`, scris după fiecare salvare).

### 8.2 Reguli

1. **O salvare = o tranzacție:** `current` nou, `previous` și eventualul instantaneu apar împreună sau deloc.
2. **Revizie optimistă:** salvarea cere ca `current` să aibă revizia așteptată. În caz de conflict (altă filă), modificarea se reaplică pe datele noi, de cel mult 3 ori, apoi eroare.
3. **Date ilizibile** (JSON deteriorat, format necunoscut, sumă de control greșită, date invalide): copiate în `quarantine`, aplicația intră în **recuperare**, iar orice salvare este refuzată (`RECOVERY_REQUIRED`).
4. **Date mai noi decât aplicația** (`envelopeVersion` sau `data.version` mai mari): recuperare cu motivul `newer-version`; niciodată coborâte de versiune.
5. **Recuperare:** restaurare dintr-o copie valabilă (`previous`, instantaneu, copia veche) sau dintr-un backup, ori resetare cu confirmare tastată. `previous` nu se atinge în recuperare. La resetare se păstrează ca instantaneu ultima copie valabilă. Dacă copia de siguranță a originalului nu a putut fi salvată, restaurarea și resetarea sunt refuzate (`QUARANTINE_FAILED`).
6. **Migrări:** `data.version` mai mică se migrează prin lanțul `migrations[v]`; fiecare pas trebuie să producă `version = v + 1`. Se păstrează instantaneul `pre-migration`, iar scrierea este verificată prin recitire. Dacă migrarea eșuează, originalul rămâne neatins și aplicația intră în recuperare.
7. **Prima rulare după actualizare:** dacă există `learningapp.state.v1` valid și niciun marker, progresul se mută în `current` (revizia 1), verificat prin recitire. Dacă markerul există, dar `current` lipsește, copia veche se oferă doar ca sursă de recuperare, cu confirmare, ca să nu readucă tăcut date mai vechi.

Motivele de recuperare: `corrupt`, `newer-version`, `migration-failed`, `primary-missing`, `storage-unavailable`.

### 8.3 Fișierul de backup

```json
{ "format": "learningapp.backup", "backupVersion": 1, "app": "LearningApp", "createdAt": "…", "contents": "progress",
  "summary": {"journal": 0, "sessions": 0, "completed": 0, "reviews": 0, "theme": "midnight", "goal": 30},
  "checksum": {"alg": "sha256", "value": "…"}, "data": { "…": "starea v1" } }
```

Validarea, în ordine, înainte de orice confirmare sau scriere:

1. dimensiune ≤ 20 MB (cod `TOO_LARGE`);
2. UTF-8 strict (`NOT_UTF8`);
3. JSON valid (`NOT_JSON`);
4. format recunoscut (`NOT_BACKUP`);
5. versiune acceptată (`INCOMPATIBLE`, `NEWER_VERSION`);
6. secțiune de date și sumă de control prezente (`INCOMPLETE`);
7. sumă de control corectă (`CHECKSUM`);
8. date valide conform `validateState` (`INVALID_DATA`).

Se acceptă și exporturile vechi (starea simplă, fără sumă de control), cu avertisment.

**Limite:** backupul de versiune 1 conține progresul, jurnalul și setările, nu și biblioteca importată (vezi §10.4 pentru backupul complet). Nu este criptat. Suma de control detectează deteriorarea accidentală, nu falsificarea.

## 9. Integritate: canal, recenzii, drepturi, retrageri (F3A)

Validatorul (`tools/content/contract.mjs` + `integrity.mjs`) verifică procesul, nu adevărul. Fiecare regulă are teste pozitive și negative în `tests/contract-integrity.test.js`.

### 9.1 Separarea authoring / catalog
- `pack.channel` (`authoring` | `catalog`) este obligatoriu și trebuie să coincidă cu modul de validare. Un mod necunoscut este respins; fără opțiuni, modul este `catalog`.
- În `catalog`: toate entitățile sunt `approved` (sau tombstone `retired`) și trimit doar la entități `approved`. Un pachet nu devine catalog schimbând modul sau statusurile: recenziile și amprentele trebuie să existe.

### 9.2 Recenzii legate de conținut (`provenance.reviews[]`)
```json
{ "kind": "evidence-audit", "targetId": "clm.x", "targetRev": 3, "fingerprint": "<sha256>",
  "reviewer": {"name": "…", "kind": "human|ai", "role": "owner|domain-expert|external-expert|legal|editor|model"},
  "at": "YYYY-MM-DD", "outcome": "approved|rejected|changes-requested", "independent": true,
  "justification": "minimum 20 de caractere", "verdict": "doar la evidence-audit" }
```
- `kind`: `evidence-audit`, `academic`, `pedagogic`, `editorial`, `rights`. `fingerprint` se obține cu `validate.mjs --fingerprints`; acoperă conținutul entității (fără `status` și `provenance`) și, la afirmații, conținutul surselor care o susțin.
- O recenzie este **curentă** doar dacă `targetId`, `targetRev` și amprenta coincid. Orice modificare a conținutului sau a dovezilor o învechește. Pentru fiecare tip, ultima decizie (după `at`) contează.
- Un AI are mereu `role: "model"` și nu poate fi `independent`. Evaluatorul din `provenance.authors` nu este independent.

**G3 (afirmații):** `reviewed`/`approved` cer recenzie `evidence-audit` curentă cu verdict `susținut`, `susținut-cu-limite` (cere `limitations`) sau `contestat` (cere `evidenceType: contested`). Verdictele `supra-generalizat`, `interpretare-greșită`, `fără-sursă`, `sursă-inexistentă`, `neverificabil` blochează aprobarea. Surse doar `abstract-only`: doar `susținut-cu-limite`, încredere sub `high`.
**Dovezi utilizabile** (afirmații `reviewed`/`approved` sau cu verdict aprobator): sursa nu este `unavailable`, are `consulted[]` nevid, `locator`-ul afirmației figurează în `consulted[]`, `verifiedAt` este dată reală, nu viitoare.
**Cine aprobă (`approved`):** conținut cu componentă AI → recenzie independentă umană; `public` → rol `domain-expert` sau `external-expert`; `commercial` → `external-expert` plus recenzie `rights` umană (`legal` sau `external-expert`).

### 9.3 Drepturi și distribuție comercială
- `licenseId` din tabelul `LICENSES` (CC0, public-domain, MIT, CC-BY, CC-BY-SA, CC-BY-NC, CC-BY-NC-SA, CC-BY-ND, CC-BY-NC-ND, owner-original, all-rights-reserved, unknown). Obligatoriu pentru surse și pentru distribuție publică/comercială.
- **Contradicții respinse:** textul `license` vs `licenseId` (NC, ND, „toate drepturile rezervate”); `origin: original|public-domain` cu `derivedFrom`; `public-domain` cu altă licență decât `public-domain`/`CC0-1.0`; `reuse` de sursă care promite mai mult decât licența ei.
- **Derivate** (`origin: adapted|quoted`) cer `derivedFrom` către surse existente. Pentru `public` sursa trebuie să aibă `reuse` `adapt-*`; pentru `commercial`, `adapt-commercial` (citat: și `quote-short`). Se blochează: sursă necomercială, fără derivate (ND) sau cu licență nerezolvată, ShareAlike cu altă licență, atribuire lipsă (`rights.attribution`).
- **`permission`** `{grantedBy, scope: public|commercial, at, reference}` poate debloca o licență restrictivă; `scope: public` nu acoperă uzul comercial.

### 9.4 Retragere și înlocuire (`retired[]`)
Fiecare entitate cu status `retired` rămâne în pachet ca tombstone și are intrare `{id, replacedBy}` (`replacedBy: null` = fără înlocuitor). `replacedBy` trebuie să existe, să fie activ (nu retras), din aceeași colecție, diferit de entitatea retrasă, fără lanț circular și compatibil cu progresul moștenit: item cu același `type` și o competență comună; fișă cu același `conceptId`; lecție cu același modul sau un concept comun; modul/misiune/simulare cu o competență comună; competență cu același domeniu. În catalog, înlocuitorul trebuie să fie `approved`, iar tombstone-ul lipsă este eroare (în authoring, avertisment).

### 9.5 Robustețe
Validatorul nu aruncă excepții: orice structură de orice formă produce erori. Testul de fuzz modifică fiecare câmp al pachetelor-model cu 14 valori invalide (peste 3.000 de validări) și cere zero excepții și zero „eroare internă”.

## 10. Biblioteca importată în aplicație (F3B)

### 10.1 Stocare
Baza `learningapp.library.v1`, store `packs` (aceeași bază ca înainte; nu s-a schimbat versiunea IndexedDB). Chei noi, aditive:

| Cheie | Conținut |
|---|---|
| `v2:library` | `{format: "learningapp.library", libraryVersion: 1, revision, savedAt, packs: [{packId, importedAt, checksum: {alg, value}, pack}]}`; `pack` este pachetul v2 **verbatim** (toate colecțiile, recenziile, drepturile, simulările, misiunile, rubricile) |
| `v2:library.previous` | copia dinaintea ultimei modificări, scrisă în aceeași tranzacție |
| `active` | catalogul v1 vechi (neschimbat; vezi §10.5) |
| `state`, `learning` | scrise de versiunea publicată din `gh-pages`; aplicația nu le modifică și nu le șterge (§10.6) |

La citire se verifică suma de control a fiecărui pachet și se rulează din nou validatorul `catalog`; o eroare nu șterge nimic și oferă revenirea la copia anterioară. Ce afișează interfața este o **proiecție** derivată (`catalog-view.js`), nu o versiune simplificată a datelor.

### 10.2 Reguli de actualizare (același `pack.id`)
- `pack.version` trebuie să crească (semver); aceeași versiune cu conținut identic nu scrie nimic; aceeași versiune cu conținut diferit și versiune mai veche sunt respinse.
- O entitate nu poate dispărea: se marchează `retired` (tombstone). `rev` nu poate scădea; conținut schimbat cere `rev` mai mare.
- O entitate retrasă nu poate reveni și nu își poate schimba `replacedBy`.
- Identificatorii sunt unici între pachete. Lecțiile și fișele nu pot avea același id ca un material v1 importat (ar moșteni progres străin).
- Scrierea verifică `revision` (două file): la conflict se refuză, nu se suprascrie.

### 10.3 Progresul la actualizare
Progresul nu se rescrie niciodată din cauza unui catalog. Intrările pentru lecții și fișe retrase se citesc ca înlocuitorul lor (`libraryAliases` + `applyAliases`); o intrare cu id-ul înlocuitorului are prioritate. Revenirea la copia anterioară a bibliotecii schimbă doar această vedere, nu progresul. Modificarea `rev` a unei lecții nu șterge bifa de parcurgere. Progresul nu înregistrează încă ce `rev` a fost parcursă (planificat odată cu motorul pedagogic, F4).

### 10.4 Backup complet
`backupVersion: 2`, `contents: "progress+library"`: `{…, data: <progres>, library: {v2, v1, published}}`; suma de control acoperă `{data, library}`. Se produce doar când există bibliotecă; altfel se produce backupul de versiune 1. Backupurile F2 se restaurează neschimbat; o aplicație F2 refuză un backup complet cu „versiune mai nouă”. La restaurare se validează totul înainte de orice scriere; biblioteca (v2, v1 și înregistrările păstrate, într-o tranzacție) se scrie înaintea progresului, iar dacă restaurarea progresului eșuează, biblioteca revine la starea dinainte.

### 10.5 Materiale v1
Catalogul v1 rămâne importabil (validare întărită: doar https, fără credențiale, fără caractere de control sau BiDi, fără chei periculoase), dar este marcat în interfață „neverificat academic”. Nu primește niciodată statut aprobat, iar identificatorii lui nu pot coincide cu cei din pachetele v2.

### 10.6 Date de la versiunea publicată (`gh-pages`)
Acea versiune ținea progresul în `learningapp.library.v1` / `packs` / `state` și `learning`. La prima rulare fără progres F2, `published.js` le citește (doar citire), mapează câmpurile cu echivalent (jurnal, sesiuni, lecții, recapitulări, temă, obiectiv; obiectivul de 10 minute devine 15) și le oferă lui `ProgressStore` ca sursă veche. Notele, semnele de carte, misiunile, simulările și fișele personale rămân neatinse în înregistrările originale (și intră în backupul complet), dar nu au încă ecrane.

### 10.7 Securitate
`unsafeTextProblem` și `urlProblem` (`integrity.mjs`) sunt singura definiție a regulilor de text și URL, folosită de ambele validatoare: caractere de control, invizibile, BiDi, surrogate singure și U+FFFD sunt respinse în orice șir (valori și chei); URL doar `https`, fără credențiale. Cheile `__proto__`, `constructor`, `prototype` sunt respinse. `index.html` are un CSP în `<meta>`: `default-src 'self'`, fără `unsafe-*`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`. `frame-ancestors` nu poate fi setat prin `<meta>` și GitHub Pages nu permite antete: limitare cunoscută.

## 11. Progres v2: încercări, simulări, date păstrate (F3C)

`data.version: 2` (plic `envelopeVersion` neschimbat). Migrarea 1→2 (`migrateState1to2`) este **aditivă**: adaugă câmpuri goale, nu schimbă nimic și nu acordă niciun statut pedagogic. Se aplică la deschiderea plicului (cu instantaneul `pre-migration`, recitire și recuperare la eșec, ca în §8.2), la copia veche din `localStorage` și la restaurarea backupurilor F2. Câmpurile versiunii 1 rămân neschimbate; o stare cu versiune > 2 intră în recuperare «mai nouă».

| Câmp | Conținut |
|---|---|
| `attempts[]` | `{id, itemId, itemRev, lessonId\|null, lessonRev\|null, packId\|null, type, at, result: correct\|incorrect\|self-assessed, score: 0..1\|null, response, durationSec?}`. `response` pe tip: alegere `{selected:[idOpțiune]}`; ordonare `{order:[indici originali]}`; potrivire `{pairs:[[stânga,dreapta]]}`; completare `{answers:[text]}`; deschise `{text, rubric:{rubricId, rubricRev, scores:[…]}}` |
| `simulationRuns[]` | `{id, simulationId, simulationRev, packId, startedAt, updatedAt, status: in-progress\|finished, nodeId, vars, path:[{nodeId, choice, at}], endingNodeId}`; se salvează la fiecare alegere |
| `completed[].rev`, `missions[].rev` | revizia lecției/misiunii la momentul înregistrării (opțional; absent la date vechi) |
| `notes`, `bookmarks`, `missions`, `topics`, `recentLesson`, `onboardDone`, `diagnosticDone`, `simulations` (înregistrări vechi), `personalCards` | recuperate din versiunea publicată (`gh-pages`) și folosite în plan, lecții, misiuni și fișe |
| `legacyLearning` | `{questions, cards, checkpoints}` din versiunea publicată, păstrate verbatim (fără ecrane) |

### 11.1 Tipuri de exerciții (exact cele din contract)
`single-choice`, `multi-choice`, `error-spotting` (alegere; răspunsul este corect doar la mulțimea exactă), `ordering`, `matching`, `cloze` (variante acceptate; diacriticele și majusculele se ignoră) se evaluează automat. `rewrite` și `open-response` **nu se evaluează niciodată automat**: utilizatorul scrie răspunsul, apoi vede exemplele (puternic și slab, comentate) și se autoevaluează pe fiecare criteriu al rubricii; rezultatul este `self-assessed`. Contractul nu definește tipuri separate pentru analiza conversațiilor, compararea strategiilor sau studii de caz: ele se exprimă prin aceste tipuri și prin simulări. Simulările sunt scenarii fictive, ramificate; o parcurgere neterminată se continuă doar dacă `simulationRev` este cel curent, altfel rămâne ca istoric.

### 11.2 Cele șase noțiuni de progres (`pedagogy.js`, derivate, nestocate)
1. **lecție parcursă** — bifată de utilizator; nu acordă nimic altceva;
2. **exercițiu încercat** — există cel puțin o încercare, la orice revizie;
3. **răspuns corect** — ultima încercare la revizia curentă a itemului este `correct` (itemii deschiși nu pot fi «corecți»);
4. **evaluare promovată** — la nivel de lecție: ≥ 2 itemi automați, toți încercați la reviziile curente ale lecției și itemilor, proporția corectă ≥ `masteryThreshold` al modulului, iar itemii de transfer automați sunt corecți;
5. **retenție demonstrată** — răspuns corect la ≥ 24 h după prima încercare la aceeași revizie; la nivel de lecție, la cel puțin pragul modulului dintre itemii automați;
6. **competență exersată** — număr de activități legate de competență (încercări, simulări încheiate, misiuni făcute); niciodată «dobândită».

Încercările la revizii vechi se păstrează, dar nu contează la 3–5: promovarea nu se transferă automat unei lecții modificate. Pragurile sunt alegeri conservatoare ale aplicației, nu dovezi de stăpânire.

## 12. Progres v3: diagnostice pe module și planul zilnic (F4)

`data.version: 3`. Migrarea 2→3 (`migrateState2to3`) este **strict aditivă**: adaugă `diagnostics: []` și `dailyPlan: null`, nu modifică nicio încercare, revizie sau înregistrare și **nu acordă** stăpânire, deblocare sau rezultat de diagnostic (toate se calculează din încercările reale). Se aplică la fel ca 1→2: instantaneu `pre-migration`, scriere verificată prin recitire, recuperare la eșec (originalul rămâne neatins), la copia din `localStorage`, la datele versiunii publicate și la restaurarea backupurilor F2 (v1) și F3C (v2). Backupurile (`backupVersion` 1 și 2) acceptă date până la versiunea 3; o versiune mai nouă este refuzată cu „versiune mai nouă”.

| Câmp | Conținut |
|---|---|
| `diagnostics[]` | `{id, moduleId, moduleRev, packId\|null, startedAt, finishedAt\|null, itemIds:[…], attemptIds:[…]}` — câte o înregistrare pentru fiecare diagnostic al unui modul, la o revizie anume a modulului. `attemptIds` trebuie să existe în `attempts` (validat). Încercarea și legătura ei se scriu în aceeași tranzacție. Booleanul vechi `diagnosticDone` rămâne neschimbat (din versiunea publicată) și nu se mai folosește pentru decizii. |
| `dailyPlan` | `{day: AAAA-LL-ZZ, goal, createdAt, entries:[{kind, refId, lessonId\|null, minutes, reason}]}` sau `null`. `kind` ∈ `review`, `card`, `lesson`, `new`, `transfer`, `simulation`, `eloquence`, `mission`. Planul **nu conține rezultate**: progresul sesiunii se citește din încercările, recapitulările, lecțiile, simulările și misiunile înregistrate după `createdAt`, deci nimic nu se numără de două ori. |

Nimic din programarea recapitulărilor sau din stăpânire nu se stochează: ambele se recalculează deterministic din `attempts` (vezi `CURRICULUM_ARCHITECTURE.md` §4.7).

## 13. Biblioteca F7: câmpuri suplimentare și aprobarea proprietarului

**Contractul nu s-a schimbat.** Pachetele bibliotecii (`docs/LIBRARY.md`) folosesc trei câmpuri opționale, pe care validatorul le tolerează și pe care doar interfața le citește:

| Entitate | Câmp | Sens |
|---|---|---|
| `lessons` | `guideFor` | id-ul sursei de tip `book` pe care o prezintă lecția (ghid de carte) |
| `lessons` | `kind` | `guide` sau `recap` (lecție de recapitulare a capitolului); lipsă = lecție obișnuită |
| `modules` | `chapter` | numărul capitolului editorial în volum (1–5); lipsă la modulul de ghiduri |

**Construire** (`tools/content/build-library.mjs`, `npm run build:library`): din `content/library/src/` rezultă cinci pachete cu `distribution: "private"`, `channel: "authoring"`. Elementele au `provenance.createdBy: "ai"`; afirmațiile au starea `reviewed`, cu o recenzie `evidence-audit` a modelului (`kind: "ai"`, `independent: false`) legată de amprenta exactă; restul elementelor sunt `validated`. Sursele de tip `book` primesc automat `access: "paywalled"` (sau `open` pentru text gratuit) și limita „Cartea NU a fost citită integral”; o lucrare consultată doar prin rezumat primește `access: "abstract-only"`. Pachetele se scriu în `content/build/` (copie de lucru, exclusă din git) și, din F8, în `content/library/packs/` (publicate cu aplicația, la decizia proprietarului; `index.json` dă id, versiune și amprentă); registrul `content/library/sources-master.json` și `content/library/manifest.json` sunt publice (conțin doar metadate bibliografice).

**Aprobarea proprietarului pe dispozitiv** (`owner-review.js`): un pachet `authoring` importat nu intră în bibliotecă. Aplicația arată rezumatul (`reviewSummary`: câte elemente sunt scrise de AI, câte afirmații au doar audit AI, ce surse sunt consultate doar prin rezumat, ce cărți nu au fost citite) și cere numele și fraza exactă `APROB PENTRU UZ PERSONAL`. `approveForPersonalUse` adaugă fiecărui element o recenzie `{kind: "pedagogic", reviewer: {kind: "human", role: "owner"}, independent: true}` legată de amprenta curentă, trece elementele în `approved` și canalul în `catalog`, apoi rulează validatorul complet în modul `catalog`; doar un pachet valid ajunge la importatorul existent (`LibraryStore`). Aprobarea este acceptată de validator numai pentru `distribution: "private"`: pentru `public` sau `commercial` sunt necesare în continuare recenzia de expert și verificarea drepturilor (§9.2–§9.3).
