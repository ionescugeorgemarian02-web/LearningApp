# Contractul de date v2 (pachete de conținut)

**Statut:** specificație și validator implementate (`tools/content/contract.mjs`, 30 de teste în `tests/contract.test.js`). Aplicația folosește încă v1 (`docs/content-contract.md`). Migrarea aplicației la v2 este o etapă ulterioară.

## 1. Pachetul

```json
{
  "format": "learningapp.pack",
  "schemaVersion": 2,
  "pack": { "id": "pack.core-ro", "version": "1.0.0", "title": "…", "language": "ro", "distribution": "private" },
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
| `rights` | `origin` (original, adapted, quoted, public-domain), `license`, `distribution` |
| `provenance` | `createdBy` (human, ai, ai+human), `reviews[]` (`role`, `at`, `independent`, `outcome`). Conținutul cu componentă AI devine `approved` doar după o recenzie independentă aprobată |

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

1. Fișierul se citește strict ca UTF-8, fără BOM, cu dimensiune maximă configurabilă (20 MB, ca în v1).
2. Se rulează `validatePack(pack, {mode: 'catalog'})`. Orice eroare oprește importul, iar nimic nu se scrie.
3. Se verifică ciocnirile de ID cu alte pachete active și se aplică regulile `retired → replacedBy` pe progres.
4. Se scrie într-o singură tranzacție IndexedDB. Pachetul anterior rămâne disponibil pentru revenire până la confirmare.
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

Acesta este formatul datelor utilizatorului. Este separat de pachetele de conținut (§1–§7). Starea din interior este modelul v1 din `core.js` (`validateState`).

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

**Limite:** backupul conține progresul, jurnalul și setările, **nu și biblioteca importată** (aceasta are export separat). Nu este criptat. Suma de control detectează deteriorarea accidentală, nu falsificarea.
