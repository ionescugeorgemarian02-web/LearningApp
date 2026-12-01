# Regulile proiectului (pentru orice sesiune de lucru, om sau AI)

## Constrângeri absolute

1. Proprietarul lucrează doar de pe telefon, nu este programator, nu are VPS și nu vrea server propriu.
2. **Zero costuri suplimentare** abonamentului Claude Pro: fără API-uri plătite, fără perioade de probă, fără credite suplimentare.
3. Aplicația funcționează offline. Găzduirea inițială este GitHub Pages (repository public).
4. Publicarea în magazinele de aplicații **nu** este presupusă gratuită.
5. Nicio dependență sau infrastructură fără o nevoie demonstrată.
6. **Nu se modifică direct `main`.** Se lucrează pe ramuri și se deschide un PR draft.
7. **Nu se publică materiale private** în repository (repository-ul și site-ul sunt publice).

## Limbă

- Experiența educațională este integral în română, cu diacritice corecte (ș, ț) și terminologie profesională naturală.
- Titlurile originale, autorii și bibliografia rămân în limba originală.
- Cheile JSON, identificatorii și codul sunt în engleză.

## Modalitate

- Exclusiv textual și interactiv.
- Fără microfon, înregistrare, recunoaștere vocală, transcriere, analiză a vocii, conversații audio cu AI sau exerciții care cer vorbire.
- Citirea audio a lecțiilor este doar o opțiune viitoare.

## Calitate și onestitate

- Nimic nu se declară funcțional, verificat sau pregătit pentru producție fără dovezi (comandă rulată + rezultat).
- Un test neexecutat nu este un test trecut.
- Un audit realizat de același model nu este o validare academică independentă.
- Nu se inventează surse, pagini, citate, procente sau rezultate. Vezi `RESEARCH_PROTOCOL.md`.
- Conținutul intră în catalog doar după porțile din `QUALITY_GATES.md`.

## Materialele Gemini (KnowledgeBase-v2)

Originalele din Drive nu se modifică și nu se șterg. Se lucrează pe copii locale, temporare, care nu se commit-uiesc.

## Economie de cotă

- Nu regenera informații deja verificate (verifică întâi `docs/` și `PROJECT_STATUS.md`).
- Rulează întâi verificările deterministe: validatoare, lint, teste.
- Lucrează incremental și actualizează `PROJECT_STATUS.md` cu punctul exact de reluare.
- Fără documentație care nu servește o decizie sau o etapă.
