# Auditul materialelor Gemini (KnowledgeBase-v2)

Data: 2026-12-01 · Sursa: Google Drive, folderul `KnowledgeBase-v2` (proprietarul proiectului) · Acces: citire, prin conectorul Google Drive.

Originalele **nu au fost modificate**. Am lucrat pe o copie locală, în modul doar citire, din scratchpad-ul sesiunii. Copia nu este inclusă în repository. Acest document conține doar metadate și constatări agregate, fără textul materialelor.

Auditul este realizat de un model AI. Partea automată are acoperire completă. Partea academică este un eșantion și **nu este o validare academică independentă**.

## A. Audit automat integral (acoperire 100%)

Unealtă: `tools/legacy_kb_audit.py` (deterministă, read-only), rulată pe toate cele 68 de fișiere JSON. Pentru schemă am folosit `jsonschema` (Draft 2020-12) cu propria schemă `schema.json` a bazei.

| Verificare | Rezultat |
|---|---|
| Fișiere / JSON valid / UTF-8 fără BOM | 68 / 68 / 68 |
| Diacritice cu sedilă, mojibake, contoare declarate greșit | 0 |
| Înregistrări validate față de schema proprie | 384, **0 eșecuri de schemă** |
| Identificatori duplicați exact | 0 |
| Același id cu conținut diferit | 1 (`con-04-stoic-dichotomy-of-control`, în două fișiere cu același nume) |
| **Referințe către entități inexistente** | **212** |
| din care: lecții → misiuni practice inexistente | 86 (din 94 de lecții; există doar 8 misiuni) |
| lecții → simulări inexistente | 66 (există doar 2 simulări) |
| lecții → module inexistente | 20 |
| module → evaluări inițiale/finale inexistente | 28 (există doar 4 evaluări) |
| lecții → concepte inexistente / surse inexistente | 11 / 1 |
| Cicluri în dependențe | 0 |
| Simulări cu graf defect | 2 din 2 (câte 3 noduri; nodurile finale au opțiuni) |
| „Scenarii de decizie” din lecții | 94, toate text simplu, **fără opțiuni de ales** |
| Curriculum principal (15 module × 6 lecții) | 66/90 lecții materializate; modulele 12–15 lipsesc |
| Linii paralele de curriculum | 3 (15 module „v2”, 5 module „kb_v2 core”, 20 de lecții din loturile 3–4 legate de module inexistente) |
| Lungime lecție (cuvinte, întreaga înregistrare) | min 138, median 734, max 924; ~40 h estimate în total |
| Termeni absoluți (întotdeauna, niciodată, garantează, 100%…) | 88 de apariții |
| Procente în text | 149 (necesită verificare la sursa primară înainte de publicare) |
| Pasaje lungi aproape duplicate între înregistrări | 0 |

### Sursele (75 de înregistrări)

| Tip | Număr | Observație |
|---|---|---|
| Manuale universitare (OpenStax) | 35 | Surse legitime de sinteză; 19 sunt marcate „inventoried_not_analyzed” |
| Prelegeri YouTube („conferinta”) | 18 | Experiență practică (Voss, Greene, Willink, Pfeffer, Gruenfeld, Neale…); nu sunt dovezi empirice |
| Cărți (clasice și istorice) | 17 | Aristotel, Hobbes, Machiavelli, Epictet, Marcus Aurelius, Taylor, Schopenhauer, Sun Tzu |
| Ghiduri „interne” generate de AI | 5 | **Nu sunt surse**; nu au URL |
| Studii primare, meta-analize, DOI | **0** | Nicio sursă empirică primară, nicio meta-analiză |

### Rapoartele de validare Gemini nu sunt fiabile

- `validation_report_batch4.json` declară explicit că **nu** a existat execuție programatică.
- Rapoartele ulterioare din aceeași zi declară `jsonschema_library_used: true` și `overall_passed: true`.
- `validation_report_final` raportează 48 de concepte și 8 lecții. Un raport intermediar raportează 57 de concepte. Statusul lotului 5 raportează 66 de lecții.
- Niciunul nu a detectat cele 212 referințe invalide.

**Concluzie:** rapoartele de validare și statusurile Gemini sunt afirmații, nu dovezi.

## B. Verificare academică prin eșantionare

**Regula de selecție:** am prioritizat afirmațiile cu risc mare de eroare:

- cifre precise;
- studii numite;
- interpretări de mecanism;
- licențe cu impact comercial.

Plus o lecție completă citită editorial. Eșantion: 9 verificări de afirmații și surse, 1 lecție. Instrumente: conectorii OpenAlex și PubMed, documentația oficială OpenStax.

| # | Afirmație din bază | Verificare | Verdict |
|---|---|---|---|
| 1 | Studiul Hupbach & Fieman (2012): stresul moderat îmbunătățește reamintirea „participanților” | PubMed, doi:10.1037/a0030489. Efect găsit **doar la bărbați**; la femei, fără efect | **Supra-generalizat** |
| 2 | Legea Yerkes–Dodson (1908) despre „activare fiziologică/psihologică” | OpenAlex, doi:10.1002/cne.920180503 (șoareci, intensitatea stimulului). Reformularea „arousal” este ulterioară (Teigen 1994, doi:10.1177/0959354394044004) | **Interpretare anacronică** |
| 3 | Graham (1985) despre diferențele culturale în negociere, cu cifre exacte | Lucrarea există (doi:10.1057/palgrave.jibs.8490443), dar titlul este citat incorect. Cifrele, preluate prin OpenStax, sunt **neverificate la sursa primară** (acces plătit) | Parțial confirmat |
| 4 | „Managerii petrec ~20% din timp gestionând conflicte” (via OpenStax) | Sursa primară probabilă există (Thomas & Schmidt 1976, doi:10.5465/255781). Cifra este neverificată la sursa primară | Parțial confirmat |
| 5 | Efectele „power posing” sunt disputate | Ranehill et al. 2015, doi:10.1177/0956797614553946: niciun efect hormonal pe eșantion mare | **Susținut** (marcare corectă) |
| 6 | Experimentul Langer, copiatorul: justificarea placebo funcționează la cereri mici | Lucrarea există (doi:10.1037/0022-3514.36.6.635). Formularea limitată este consecventă cu designul cunoscut. Textul integral necitit | Susținut cu limite |
| 7 | Licența OpenStax OB/PM: CC BY-NC-SA 4.0 | Paginile oficiale OpenStax confirmă NC-SA (unele figuri au licențe diferite) | **Corect**, cu impact comercial major |
| 8 | Mituri marcate ca disputate: Mehrabian „7-38-55”, 10.000 de ore, Stanford Prison Experiment, amigdală/cortizol | Lecțiile le marchează ca disputate sau eliminate | Practică bună |
| 9 | Durate și intervale precise fără sursă (ex. „10–21 de zile”, „2–3 straturi”) | Nicio sursă asociată | **Fără sursă** |

### Lectură editorială a unei lecții

Lecția citită: modulul 7, distorsiunea verticală a informației.

- **Puncte bune:** româna este naturală și profesională, cu diacritice corecte. Contextul industrial (hală, schimburi) este relevant. Aplicabilitatea este reală.
- **Atribuire amestecată:** sfaturi practice sunt prezentate sub eticheta de model teoretic OpenStax.
- **Formulări absolute:** apar formulări de tipul „toate organizațiile” și „garantezi”.
- **Note de audit în textul pentru cursant:** în alte lecții apar texte ca „Corecție epistemică față de v1” sau „[unverified] Eliminată…”, amestecate în conținutul destinat cursantului.

## C. Probleme de drepturi de autor (impact comercial)

1. **OpenStax OB/PM (CC BY-NC-SA 4.0):** lecțiile adaptate după ele **nu pot fi folosite comercial** și moștenesc licența Share-Alike. Pagina OpenStax menționează și restricții pentru utilizarea în modele lingvistice.
2. **Prelegerile YouTube și cărțile protejate:** rezumatele apropiate de structura și formulările autorilor (Voss, Greene, Marquet, Willink, Cialdini) reprezintă un risc de operă derivată. Pentru uz comercial este necesară rescrierea din surse primare și o analiză juridică.
3. **Textele clasice în domeniul public:** originalul este liber, dar traducerile moderne pot fi protejate. Pentru fiecare se înregistrează traducerea folosită.

## D. Decizii pe categorii

| Categorie | Decizie | Justificare |
|---|---|---|
| Schema `schema.json` | **Nu se adoptă direct; se mapează** prin importator către contractul v2 | Structura este bună, dar amestecă lecția cu exercițiile și misiunile. Lipsesc drepturile pe entitate, statusul de aprobare, afirmațiile legate pe segment și versionarea |
| Inventarul de concepte (72) și lista de competențe (32) | **Păstrare ca materie primă**, apoi corectare | Acoperire tematică utilă; necesită deduplicare (2 linii paralele) și legare la afirmații verificate |
| Lecțiile modulelor 1–11 (66) | **Corectare și reconstrucție parțială** | Proză bună în română, context industrial. Dar sursele sunt 50–75% manuale NC-SA și 14–75% prelegeri; referințele sunt rupte; scenariile nu au opțiuni; notele de audit sunt în text |
| Lecțiile din loturile 3–4 și „core” (28) | **Reconstrucție** | Legate de module inexistente; duplică subiectele curriculumului principal |
| Modulul 8 (negociere) | **Reconstrucție prioritară** | 75% din referințe sunt prelegeri; trebuie fundamentat pe literatura de negociere |
| Simulările (2) și scenariile (94) | **Respingere și reconstrucție** | Nu sunt ramificate în sens real |
| Misiunile practice (8) | **Corectare** | Puține; 86 de referințe către misiuni inexistente |
| Evaluările (4), fișele (4), rubricile (2) | **Reconstrucție** | Volum insuficient pentru un an de antrenament |
| Afirmațiile de dovezi (48) | **Păstrare ca listă de verificat** | Clasificarea „disputed” este adesea corectă; afirmațiile empirice sunt preluate indirect și trebuie verificate la sursa primară |
| Ghidurile AI ca surse (5) | **Respingere** | Nu sunt surse |
| Rapoartele de validare și statusurile | **Respingere ca dovadă** | Contradictorii; neconfirmate de execuție |
| Curriculum 5 niveluri × 15 module | **Folosit ca intrare** pentru `CURRICULUM_ARCHITECTURE.md` | Prea centrat pe putere/politică; lipsesc elocvența, știința învățării, organizarea producției și gândirea critică |

## E. Ce nu s-a verificat

- Textul integral al surselor cu acces plătit.
- Cele 18 prelegeri YouTube: nu am verificat existența și conținutul transcrierilor.
- Restul celor 48 de afirmații de dovezi și cele 149 de procente.
- Traducerile din clasici.

Rularea API-urilor Crossref și OpenAlex direct din container a fost blocată de politica de rețea (proxy 403). Verificările au folosit conectorii MCP.
