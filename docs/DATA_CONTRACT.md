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
