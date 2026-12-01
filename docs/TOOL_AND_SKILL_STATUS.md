# Starea instrumentelor și a skillurilor

Verificat pe 2026-12-01 prin operațiuni reale în sesiunea Claude Code Cloud.

## Conectori și funcții Claude

| Instrument | Stare | Dovada |
|---|---|---|
| GitHub (prin sesiune și `gh api`) | Funcțional | Citirea repository-ului `ionescugeorgemarian02-web/LearningApp`; push pe ramura de lucru |
| Google Drive | Funcțional | Listarea recursivă a `KnowledgeBase-v2` (68 de fișiere); descărcarea tuturor fișierelor |
| OpenAlex (MCP) | Funcțional | ~25 de căutări după titlu cu DOI returnat |
| PubMed (MCP) | Funcțional | Căutare + metadate (doi:10.1037/a0030489) |
| Context7 (MCP) | Funcțional (testat în sesiunea anterioară) | Documentație Next.js returnată; plan gratuit cu limită lunară |
| Web Search | Funcțional | Licență OpenStax, planuri GitHub Pages, competitori |
| Code Execution | Funcțional | Node 22, Python 3 cu `jsonschema`, Playwright + Chromium |
| File Creation | Funcțional | Fișierele din acest PR |
| Crossref / API REST OpenAlex direct din container | **Blocat** de politica de rețea (proxy 403) | `curl` → 403; nu este necesar cât timp conectorii MCP funcționează |
| Skill Creator | Folosit | Format oficial; `quick_validate` trecut pentru toate cele 7 skilluri; arhive create cu `package_skill` |
| Frontend Design | **Neactiv** la ultima verificare (sesiunea anterioară) | `ListPlugins`/`ListSkills` nu l-au listat; activarea depinde de proprietar |

## Skilluri personalizate (`.claude/skills/`)

| Skill | Conținut | Scripturi deterministe | Teste |
|---|---|---|---|
| academic-research | Flux de cercetare, ierarhia surselor, drepturi | `scripts/doi_check.py` (cod 4 = verificare incompletă) | 11 (pozitive și negative) |
| evidence-auditor | Procedură pe afirmație, verdicte, eșantionare | — (folosește validatorul) | — |
| learning-science | Reguli de design cu DOI, model de progres, tipuri de itemi | — | — |
| articulation-training | Exerciții de elocvență exclusiv textuale, rubrici | — | — |
| romanian-editor | Reguli de limbă, terminologie | `scripts/ro_lint.py` | 6 |
| knowledgebase-validator | Rularea și interpretarea validatoarelor | `tools/content/validate.mjs`, `contract.mjs`, `integrity.mjs`, `tools/legacy_kb_audit.py` (copiate în arhivă) | 30 + 79 (contract și integritate) + 6 (audit) |
| learningapp-engineering | Constrângeri, securitate, verificări înainte de finalizare | — | — |

### Statutul real

- **În Claude Code** (această sesiune și orice sesiune viitoare care clonează repository-ul): skillurile din `.claude/skills/` sunt skilluri de proiect. Sunt descoperite automat după ce ramura ajunge în `main` sau după deschiderea unei sesiuni pe această ramură. În sesiunea curentă **nu au fost încărcate ca skilluri active**, pentru că au fost create în timpul ei.
- **În aplicația Claude (claude.ai):** **neinstalate.** Arhivele `.skill` au fost generate și trimise ca fișiere. Activarea se face de proprietar: deschide fișierul `.skill` și apasă „Save skill”, dacă organizația permite, sau Settings → Capabilities → Skills → Upload.
- **Evaluările de declanșare și de comportament** cu subagenți (ciclul complet Skill Creator) **nu au fost rulate**, pentru economie de cotă. Scripturile au teste. Instrucțiunile nu au fost evaluate pe prompturi reale.
