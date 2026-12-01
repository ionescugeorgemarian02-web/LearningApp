# Protocolul de cercetare și anti-halucinații

Scop: orice afirmație factuală importantă din aplicație este legată verificabil de o sursă consultată efectiv. Cercetarea servește învățării; nu colecționăm bibliografie.

## 1. Fluxul pentru o afirmație

1. **Formulează propoziția verificabilă** în română. Precizează populația, contextul și rezultatul.
2. **Caută** în ordine, oprindu-te când dovezile sunt suficiente:
   - OpenAlex (titlu sau subiect; preferă `review`);
   - PubMed (stres, emoții, sănătate);
   - Crossref, când rețeaua permite;
   - pagini oficiale: editură, universitate, OpenStax, Perseus/Wikisource pentru clasici.
3. **Consultă efectiv** secțiunea relevantă. Cu acces doar la rezumat, afirmația se limitează la ce spune rezumatul (`access: "abstract-only"`).
4. **Înregistrează sursa** (`sources`) și **afirmația** (`claims`) conform `DATA_CONTRACT.md`, cu toate câmpurile:
   - autori, titlu original, an, DOI sau URL, ediție;
   - secțiuni consultate, nivel de acces;
   - tipul dovezii, metodologia, limitele;
   - licența, dreptul de reutilizare, data verificării.
5. **Auditează legătura** (skillul `evidence-auditor`): populație, context, design, efect, replicare.
6. **Leagă afirmația** de segmentul de lecție (`claimIds`). Fără legătură, segmentul nu trece validatorul.

## 2. Ierarhia dovezilor

| Rang | Tip (`evidenceType`) | Exemple | Cum se prezintă cursantului |
|---|---|---|---|
| 1 | `empirical-synthesis` | meta-analize, revizuiri sistematice | „Sintezele cercetării arată…”, cu limite |
| 2 | `empirical-primary` | studii experimentale sau observaționale | „Un studiu pe [populație] a găsit…” (nu „știința arată”) |
| 3 | `textbook-consensus` | manuale universitare | „Manualele de comportament organizațional descriu…” |
| 4 | `theoretical-model` | modele (ex. path-goal, LMX) | „Un model teoretic propune…”, cu dovezile lui separat |
| 5 | `expert-practice` | cărți și prelegeri ale practicienilor | „Din experiența practicianului X…”; nu ca dovadă |
| 6 | `philosophical` / `historical` | Epictet, Aristotel, Machiavelli, Taylor | Clasificate distinct; idei de reflecție, nu rezultate |
| — | `contested` | power posing, Stanford Prison Experiment | Ambele poziții, cu sursa care contrazice |

## 3. Interdicții (cu motivul lor)

| Interdicție | Motiv |
|---|---|
| Inventarea de pagini, citate, autori, procente sau rezultate | Distruge încrederea și nu poate fi detectată de cursant |
| Transformarea corelației în cauzalitate (`inference` explicit) | Duce la intervenții greșite asupra oamenilor |
| Tratarea existenței unei surse ca confirmare a afirmației | O sursă reală poate spune altceva sau mai puțin |
| Prezentarea experienței profesionale sau a filozofiei ca dovadă experimentală | Cursantul trebuie să poată cântări sursa |
| Prezentarea afirmațiilor controversate ca adevăruri universale | — |
| Atribuirea de intenții manipulative fără dovezi | Recunoașterea manipulării se predă pe comportamente, nu pe procese de intenție |
| Promisiuni de rezultat („garantează autoritatea”, „elimină timiditatea”, „control emoțional total”) | — |
| Exemple fictive nemarcate | Exemplele fictive au `type: "fiction"` și nu pot purta afirmații |

## 4. Rezultatele verificării din Faza 1

- **Surse de știința învățării verificate:** 11, cu DOI. Lista este în `CURRICULUM_ARCHITECTURE.md` §1.
- **Eșantionul de audit al bazei Gemini:** `EXISTING_CONTENT_AUDIT.md` §B.

Aceste verificări au confirmat existența și metadatele lucrărilor. Textul integral a fost consultat doar unde se menționează explicit, de exemplu prin rezumatul PubMed.

## 5. Recenzie independentă

O afirmație cu componentă AI trece în `approved` doar după o recenzie `independent: true` **făcută de un om**, legată de revizia și amprenta exactă a afirmației și a surselor ei, cu dată, evaluator, rol și justificare (`DATA_CONTRACT.md` §9.2). Orice modificare ulterioară a afirmației sau a sursei invalidează aprobarea.

**Același model care a scris conținutul nu poate fi recenzentul independent.** Proprietarul poate aproba pentru uz personal (`distribution: "private"`). Distribuția publică sau comercială cere recenzie externă.

## 6. Economie de cotă

- Nu reverifica o sursă care are `verifiedAt` în ultimele 12 luni și aceleași câmpuri.
- Mai întâi rulează verificările deterministe (validator, `doi_check.py`, `ro_lint.py`), apoi raționamentul LLM doar pentru judecăți.
- Salvează rezultatele intermediare (surse, afirmații) în fișiere JSON versionate, în spațiul privat de autor.
