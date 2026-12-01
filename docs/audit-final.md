# Faza 7 — Audit de lansare

Mediu de test: Debian 13, Node.js 24.22.3, Chromium 156.0.8078.79, Playwright, Lighthouse 13 și axe-core 4. Aplicația a rulat pe un server HTTP local. Datele de test au fost sintetice și au rămas în profilul izolat al browserului.

| Profil Lighthouse | Performanță | Accesibilitate | First Contentful Paint | Time to Interactive |
| --- | ---: | ---: | ---: | ---: |
| Mobil | 92/100 | 100/100 | 0,76 s | 1,86 s |
| Desktop | 99/100 | 100/100 | 0,20 s | 0,38 s |

Versiunea Lighthouse folosită raportează performanță și accesibilitate. Verificarea PWA a fost făcută separat, prin activarea service worker-ului, reîncărcare offline, acces la catalogul importat, lecție, quiz, simulări și pagina de rezervă după eliminarea shell-ului din cache.

- [x] Navigare și layout verificate la 320, 360, 375, 400, 428, 430 și 1440 CSS px, plus rearanjare la 720 CSS px, echivalentul lățimii disponibile la zoom 200% pe un desktop de 1440 px. Destinațiile principale și comutatorul temei au minimum 44×44 CSS px.
- [x] Navigarea cu tastatura a ajuns la linkul de salt la conținut, cu focus vizibil. Axe a raportat zero încălcări automate în modal, nouă ecrane și ecranul Astăzi în toate cele trei teme.
- [x] Onboardingul apare la prima rulare și după resetarea datelor locale din Setări. Backupul JSON exportat a fost restaurat după resetare, inclusiv notițe, catalog și recapitulări. Un backup invalid a lăsat datele intacte.
- [x] Teste la 23:59 și 00:00 local pentru obiectiv și streak. Data următoarei revizuiri a fost verificată înainte și la instantul programat.
- [x] Zero erori în consolă în fluxurile Chromium verificate. În test, controalele audio au folosit un adaptor Web Speech simulat.
- [ ] Instalare PWA și verificarea vocii reale pe dispozitive Android și iOS.
- [ ] Confirmarea simulărilor de către un expert și acceptanța UX de către doi utilizatori, înainte de lansare.

[Procedură de lansare și rollback](release-v1.1.md)
