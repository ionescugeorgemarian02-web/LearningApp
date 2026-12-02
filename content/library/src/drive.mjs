// Inventarul real al folderului Google Drive «KnowledgeBase-v2» (4 caiete: nb01 Leadership, nb02 Influență, nb03 Negociere/Retorică,
// nb04 Disciplină). Generat determinist din copia locală read-only a fișierelor sources/*.json (72 de înregistrări + 3 în addendum).
// Reconciliere: 5 «ghiduri interne AI» respinse (nu sunt surse); 35 de secțiuni OpenStax = 3 manuale; 4 înregistrări Taylor = 1 carte;
// 2 părți din Leviathan = 1 carte. Rezultă lucrările distincte de mai jos. «driveAccess» descrie ce a indexat Gemini, NU ce am consultat eu.
// În această sesiune: prelegerile YouTube NU au putut fi accesate (rețea restricționată), deci nu susțin nicio afirmație.
// OpenStax conține o clauză împotriva ingestiei în produse AI fără permisiune: textul lor nu a fost folosit pentru a genera conținut.
export const DRIVE_REJECTED = ["src-03-ghid-curs-negociere", "src-01-ghid-curs-leadership", "src-04-ghid-curs-antitimiditate", "src-04-protocol-operational", "src-02-ghid-curs-influenta"];
export const DRIVE_RECORD_COUNT = 75;
export const DRIVE = [
 {
  "id": "drive.aristotle-rhetoric",
  "notebooks": [
   "nb03"
  ],
  "vol": 4,
  "kind": "historical-philosophical",
  "title": "Rhetoric",
  "authors": [
   "Aristotle"
  ],
  "url": "https://classics.mit.edu/Aristotle/rhetoric.mb.txt",
  "edition": "Traducere W. Rhys Roberts (The Internet Classics Archive, MIT)",
  "driveRecords": [
   "src-03-aristotle-rhetoric"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying translation public domain; MIT Internet Classics Archive compilation copyright notice (All rights reserved, C. Stevenson / Web Atomics)"
 },
 {
  "id": "drive.wilding-managing-up",
  "notebooks": [
   "nb03"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "Managing Up: 10 Conversations with your Manager | Melody Wilding | The Art of Charm",
  "authors": [
   "Melody Wilding"
  ],
  "url": "https://www.youtube.com/watch?v=W2be8v_-9ww",
  "edition": "Interviu podcast video (YouTube)",
  "driveRecords": [
   "src-03-wilding-managing-up"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.neale-negotiating-part1",
  "notebooks": [
   "nb03"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "Margaret Neale: Negotiating (more of) What You Want Anywhere with Anyone – Part 1",
  "authors": [
   "Margaret A. Neale"
  ],
  "url": "https://www.youtube.com/watch?v=203Kt_jWTUI",
  "edition": "Prelegere scurtă Stanford GSB (YouTube)",
  "driveRecords": [
   "src-03-neale-negotiating-part1"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.neale-getting-what-you-want",
  "notebooks": [
   "nb03"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "Margaret Neale: Negotiation: Getting What You Want",
  "authors": [
   "Margaret A. Neale"
  ],
  "url": "https://www.youtube.com/watch?v=MXFpOWDAhvM",
  "edition": "Prelegere Stanford (YouTube)",
  "driveRecords": [
   "src-03-neale-getting-what-you-want"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.shapiro-negotiating-nonnegotiable",
  "notebooks": [
   "nb03"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "Negotiating the Nonnegotiable | Dan Shapiro | Talks at Google",
  "authors": [
   "Daniel Shapiro"
  ],
  "url": "https://www.youtube.com/watch?v=xBu9aSR3q7A",
  "edition": "Prelegere Talks at Google (YouTube)",
  "driveRecords": [
   "src-03-shapiro-negotiating-nonnegotiable"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.openstax-organizational-behavior",
  "notebooks": [
   "nb01",
   "nb02",
   "nb03"
  ],
  "vol": 4,
  "kind": "textbook",
  "title": "Organizational Behavior (OpenStax)",
  "authors": [
   "J. Stewart Black",
   "David S. Bright"
  ],
  "url": "https://openstax.org/books/organizational-behavior",
  "edition": "OpenStax First Edition (Jun 5, 2019)",
  "driveRecords": [
   "src-03-openstax-ob-14-1",
   "src-03-openstax-ob-14-3",
   "src-03-openstax-ob-14-4",
   "src-01-openstax-ob-1-4",
   "src-01-openstax-ob-12-1",
   "src-01-openstax-ob-14-2",
   "src-01-openstax-ob-9-3",
   "src-01-openstax-ob-9-4",
   "src-02-openstax-ob-13-1",
   "src-02-openstax-ob-13-2",
   "src-02-openstax-ob-13-3",
   "src-02-openstax-ob-13-4",
   "src-02-openstax-ob-13-key-terms"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "CC BY-NC-SA 4.0 (Rice University / OpenStax)"
 },
 {
  "id": "drive.openstax-principles-management",
  "notebooks": [
   "nb01",
   "nb02",
   "nb03",
   "nb04"
  ],
  "vol": 4,
  "kind": "textbook",
  "title": "Principles of Management (OpenStax)",
  "authors": [
   "David S. Bright",
   "Anastasia H. Cortes"
  ],
  "url": "https://openstax.org/books/principles-management",
  "edition": "OpenStax First Edition (Mar 20, 2019)",
  "driveRecords": [
   "src-03-openstax-pm-16-2",
   "src-03-openstax-pm-16-3",
   "src-03-openstax-pm-16-4",
   "src-01-openstax-pm-13-1",
   "src-01-openstax-pm-13-2",
   "src-01-openstax-pm-13-5",
   "src-01-openstax-pm-13-6",
   "src-01-openstax-pm-13-8",
   "src-01-openstax-pm-15-1",
   "src-01-openstax-pm-15-2",
   "src-01-openstax-pm-15-3",
   "src-01-openstax-pm-2-6",
   "src-04-openstax-pm-16-1",
   "src-02-openstax-pm-14-1"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "CC BY-NC-SA 4.0 (Rice University / OpenStax)"
 },
 {
  "id": "drive.voss-masterclass-parrish",
  "notebooks": [
   "nb03"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "The Negotiating MASTERCLASS | Chris Voss and Shane Parrish",
  "authors": [
   "Chris Voss"
  ],
  "url": "https://www.youtube.com/watch?v=yHjUApypNsU",
  "edition": "Interviu podcast (The Knowledge Project / YouTube)",
  "driveRecords": [
   "src-03-voss-masterclass-parrish"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.voss-explaining-losing",
  "notebooks": [
   "nb03"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "Why Explaining Your Position is the Fastest Way to Lose | Chris Voss",
  "authors": [
   "Chris Voss"
  ],
  "url": "https://www.youtube.com/watch?v=hfdSNrHPZ64",
  "edition": "Interviu video (YouTube)",
  "driveRecords": [
   "src-03-voss-explaining-losing"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.gruenfeld-acting-with-power-full",
  "notebooks": [
   "nb01"
  ],
  "vol": 5,
  "kind": "talk",
  "title": "Acting with Power (Deborah Gruenfeld — Prelegere video)",
  "authors": [
   "Deborah Gruenfeld"
  ],
  "url": "https://www.youtube.com/watch?v=fI0vPTPoE-Q",
  "edition": "",
  "driveRecords": [
   "src-01-gruenfeld-acting-with-power-full"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.aristotle-politics",
  "notebooks": [
   "nb01"
  ],
  "vol": 5,
  "kind": "historical-philosophical",
  "title": "Politics",
  "authors": [
   "Aristotle"
  ],
  "url": "https://classics.mit.edu/Aristotle/politics.mb.txt",
  "edition": "Traducere Benjamin Jowett (The Internet Classics Archive, MIT)",
  "driveRecords": [
   "src-01-aristotle-politics"
  ],
  "driveAccess": [
   "partial_indexed_semantic_retrieval"
  ],
  "license": "Underlying translation public domain; MIT Internet Classics Archive compilation copyright notice (All rights reserved, C. Stevenson / Web Atomics)"
 },
 {
  "id": "drive.marquet-turn-the-ship-around",
  "notebooks": [
   "nb01"
  ],
  "vol": 5,
  "kind": "talk",
  "title": "EP 258: Turn the Ship Around with L. David Marquet",
  "authors": [
   "L. David Marquet"
  ],
  "url": "https://www.youtube.com/watch?v=87cad5HCWQk",
  "edition": "Interviu podcast (YouTube)",
  "driveRecords": [
   "src-01-marquet-turn-the-ship-around"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.taylor-scientific-management",
  "notebooks": [
   "nb01"
  ],
  "vol": 5,
  "kind": "historical-philosophical",
  "title": "The Principles of Scientific Management",
  "authors": [
   "Frederick Winslow Taylor"
  ],
  "url": "https://en.wikisource.org/wiki/The_Principles_of_Scientific_Management",
  "edition": "Harper & Brothers (1913; serializat inițial 1911; Wikisource landing page)",
  "driveRecords": [
   "src-01-taylor-scientific-management",
   "src-01-taylor-intro",
   "src-01-taylor-ch1",
   "src-01-taylor-ch2"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval",
   "toc_or_landing_only"
  ],
  "license": "Public Domain (PD-old; original work published pre-1931); Wikisource site markup CC BY-SA 4.0"
 },
 {
  "id": "drive.willink-extreme-ownership-tedx",
  "notebooks": [
   "nb01"
  ],
  "vol": 5,
  "kind": "talk",
  "title": "Jocko Willink - Extreme Ownership | TEDxUniversityofNevada",
  "authors": [
   "Jocko Willink"
  ],
  "url": "https://www.youtube.com/watch?v=Qnr_VW-AuI4",
  "edition": "Discurs TEDx (YouTube)",
  "driveRecords": [
   "src-01-willink-extreme-ownership-tedx"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.machiavelli-the-prince",
  "notebooks": [
   "nb01"
  ],
  "vol": 5,
  "kind": "historical-philosophical",
  "title": "The Prince (Il Principe)",
  "authors": [
   "Niccolò Machiavelli"
  ],
  "url": "https://www.earlymoderntexts.com/assets/pdfs/machiavelli1532.pdf",
  "edition": "Early Modern Texts (adaptare modernă Jonathan Bennett, lansată Aug 2010)",
  "driveRecords": [
   "src-01-machiavelli-the-prince"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying historical work in public domain; Jonathan Bennett modernized English version Copyright © Jonathan Bennett (All rights reserved)"
 },
 {
  "id": "drive.sun-tzu-art-of-war",
  "notebooks": [
   "nb01"
  ],
  "vol": 5,
  "kind": "historical-philosophical",
  "title": "The Art of War",
  "authors": [
   "Sun Tzu"
  ],
  "url": "https://classics.mit.edu/Tzu/artwar.html",
  "edition": "Traducere Lionel Giles (The Internet Classics Archive, MIT)",
  "driveRecords": [
   "src-01-sun-tzu-art-of-war"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying translation public domain; MIT Internet Classics Archive compilation copyright notice (All rights reserved, C. Stevenson / Web Atomics)"
 },
 {
  "id": "drive.pfeffer-business-of-power",
  "notebooks": [
   "nb01"
  ],
  "vol": 5,
  "kind": "talk",
  "title": "The Business of Power with Jeffrey Pfeffer",
  "authors": [
   "Jeffrey Pfeffer"
  ],
  "url": "https://www.youtube.com/watch?v=JENEsGsB08s",
  "edition": "Interviu video (YouTube)",
  "driveRecords": [
   "src-01-pfeffer-business-of-power"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.hobbes-leviathan",
  "notebooks": [
   "nb01",
   "nb02"
  ],
  "vol": 5,
  "kind": "historical-philosophical",
  "title": "Leviathan (Partea I și Partea a II-a)",
  "authors": [
   "Thomas Hobbes"
  ],
  "url": "https://www.earlymoderntexts.com/assets/pdfs/hobbes1651part2.pdf",
  "edition": "Early Modern Texts (adaptare Jonathan Bennett, Copyright © 2017; lansată Aug 2007)",
  "driveRecords": [
   "src-01-hobbes-leviathan-part2",
   "src-02-hobbes-leviathan-part1"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying historical work in public domain; Jonathan Bennett modernized English version Copyright © Jonathan Bennett (All rights reserved)"
 },
 {
  "id": "drive.thucydides-peloponnesian-war",
  "notebooks": [
   "nb01"
  ],
  "vol": 5,
  "kind": "historical-philosophical",
  "title": "History of the Peloponnesian War",
  "authors": [
   "Thucydides"
  ],
  "url": "https://classics.mit.edu/Thucydides/pelopwar.mb.txt",
  "edition": "The Internet Classics Archive (MIT)",
  "driveRecords": [
   "src-01-thucydides-peloponnesian-war"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying translation public domain; MIT Internet Classics Archive compilation copyright notice (All rights reserved, C. Stevenson / Web Atomics)"
 },
 {
  "id": "drive.gruenfeld-acting-power-short",
  "notebooks": [
   "nb04"
  ],
  "vol": 1,
  "kind": "talk",
  "title": "Acting with Power with Deborah Gruenfeld",
  "authors": [
   "Deborah Gruenfeld"
  ],
  "url": "https://www.youtube.com/watch?v=6mLFUtv0pCo",
  "edition": "Prelegere scurtă video (YouTube)",
  "driveRecords": [
   "src-04-gruenfeld-acting-power-short"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.aristotle-nicomachean-ethics",
  "notebooks": [
   "nb04"
  ],
  "vol": 1,
  "kind": "historical-philosophical",
  "title": "Nicomachean Ethics",
  "authors": [
   "Aristotle"
  ],
  "url": "https://classics.mit.edu/Aristotle/nicomachaen.mb.txt",
  "edition": "The Internet Classics Archive (MIT)",
  "driveRecords": [
   "src-04-aristotle-nicomachean-ethics"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying translation public domain; MIT Internet Classics Archive compilation copyright notice (All rights reserved, C. Stevenson / Web Atomics)"
 },
 {
  "id": "drive.epictetus-discourses",
  "notebooks": [
   "nb04"
  ],
  "vol": 1,
  "kind": "historical-philosophical",
  "title": "The Discourses",
  "authors": [
   "Epictetus"
  ],
  "url": "https://classics.mit.edu/Epictetus/discourses.mb.txt",
  "edition": "The Internet Classics Archive (MIT)",
  "driveRecords": [
   "src-04-epictetus-discourses"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying translation public domain; MIT Internet Classics Archive compilation copyright notice (All rights reserved, C. Stevenson / Web Atomics)"
 },
 {
  "id": "drive.epictetus-enchiridion",
  "notebooks": [
   "nb04"
  ],
  "vol": 1,
  "kind": "historical-philosophical",
  "title": "The Enchiridion (Manual)",
  "authors": [
   "Epictetus"
  ],
  "url": "https://classics.mit.edu/Epictetus/epicench.html",
  "edition": "The Internet Classics Archive (MIT)",
  "driveRecords": [
   "src-04-epictetus-enchiridion"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying translation public domain; MIT Internet Classics Archive compilation copyright notice (All rights reserved, C. Stevenson / Web Atomics)"
 },
 {
  "id": "drive.marcus-aurelius-meditations",
  "notebooks": [
   "nb04"
  ],
  "vol": 1,
  "kind": "historical-philosophical",
  "title": "The Meditations",
  "authors": [
   "Marcus Aurelius"
  ],
  "url": "https://classics.mit.edu/Antoninus/meditations.mb.txt",
  "edition": "The Internet Classics Archive (MIT)",
  "driveRecords": [
   "src-04-marcus-aurelius-meditations"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying translation public domain; MIT Internet Classics Archive compilation copyright notice (All rights reserved, C. Stevenson / Web Atomics)"
 },
 {
  "id": "drive.openstax-psychology-2e",
  "notebooks": [
   "nb02",
   "nb04"
  ],
  "vol": 1,
  "kind": "textbook",
  "title": "Psychology 2e (OpenStax)",
  "authors": [
   "Rose M. Spielman",
   "William J. Jenkins",
   "Marilyn D. Lovett"
  ],
  "url": "https://openstax.org/books/psychology-2e",
  "edition": "2e (Apr 22, 2020)",
  "driveRecords": [
   "src-04-openstax-psy-10-1",
   "src-04-openstax-psy-10-4",
   "src-04-openstax-psy-14-1",
   "src-04-openstax-psy-14-4",
   "src-02-openstax-psy-12-2",
   "src-02-openstax-psy-12-3",
   "src-02-openstax-psy-12-4",
   "src-02-openstax-psy-7-3"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "CC BY-NC-SA 4.0 (Rice University / OpenStax)"
 },
 {
  "id": "drive.greene-holiday-seattle",
  "notebooks": [
   "nb04"
  ],
  "vol": 1,
  "kind": "talk",
  "title": "Power, Stoicism, and Human Nature with Robert Greene and Ryan Holiday | Live from Seattle",
  "authors": [
   "Robert Greene",
   "Ryan Holiday"
  ],
  "url": "https://www.youtube.com/watch?v=HSgLWVPmfqI",
  "edition": "Conversație live video (YouTube)",
  "driveRecords": [
   "src-04-greene-holiday-seattle"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.holiday-stoics-ai",
  "notebooks": [
   "nb04"
  ],
  "vol": 1,
  "kind": "talk",
  "title": "You Can't Outsource Wisdom: Bestselling Author Ryan Holiday on What the Stoics Have to Say About AI",
  "authors": [
   "Ryan Holiday"
  ],
  "url": "https://www.youtube.com/watch?v=w-KmhckQkbU",
  "edition": "Interviu video (YouTube)",
  "driveRecords": [
   "src-04-holiday-stoics-ai"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.pfeffer-7-rules-of-power",
  "notebooks": [
   "nb02"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "7 Rules of Power: How to Master Them with Jeffrey Pfeffer",
  "authors": [
   "Jeffrey Pfeffer"
  ],
  "url": "https://www.youtube.com/watch?v=6pBOJQY87zQ",
  "edition": "Interviu video (YouTube)",
  "driveRecords": [
   "src-02-pfeffer-7-rules-of-power"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.schopenhauer-art-of-controversy",
  "notebooks": [
   "nb02"
  ],
  "vol": 4,
  "kind": "historical-philosophical",
  "title": "The Art of Controversy (Eristische Dialektik — 38 Stratagems)",
  "authors": [
   "Arthur Schopenhauer"
  ],
  "url": "https://en.wikisource.org/wiki/The_Art_of_Controversy",
  "edition": "Traducere în engleză (1896, Wikisource)",
  "driveRecords": [
   "src-02-schopenhauer-art-of-controversy"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Public Domain (PD-old; original work published pre-1931); Wikisource site markup CC BY-SA 4.0"
 },
 {
  "id": "drive.gruenfeld-power-influence",
  "notebooks": [
   "nb02"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "Deborah Gruenfeld: Power & Influence",
  "authors": [
   "Deborah Gruenfeld"
  ],
  "url": "https://www.youtube.com/watch?v=KdQHAeAnHmw",
  "edition": "Prelegere video (YouTube)",
  "driveRecords": [
   "src-02-gruenfeld-power-influence"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.plato-republic",
  "notebooks": [
   "nb02"
  ],
  "vol": 4,
  "kind": "historical-philosophical",
  "title": "The Republic",
  "authors": [
   "Plato"
  ],
  "url": "https://classics.mit.edu/Plato/republic.mb.txt",
  "edition": "The Internet Classics Archive (MIT)",
  "driveRecords": [
   "src-02-plato-republic"
  ],
  "driveAccess": [
   "integral_indexed_semantic_retrieval"
  ],
  "license": "Underlying translation public domain; MIT Internet Classics Archive compilation copyright notice (All rights reserved, C. Stevenson / Web Atomics)"
 },
 {
  "id": "drive.cialdini-power-of-influence",
  "notebooks": [
   "nb02"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "Power of Influence and Persuasion: Robert Cialdini",
  "authors": [
   "Robert B. Cialdini"
  ],
  "url": "https://www.youtube.com/watch?v=8Cx1XHfQnjU",
  "edition": "Interviu video (YouTube)",
  "driveRecords": [
   "src-02-cialdini-power-of-influence"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.greene-laws-human-nature-google",
  "notebooks": [
   "nb02"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "Robert Greene | The Laws of Human Nature | Talks at Google",
  "authors": [
   "Robert Greene"
  ],
  "url": "https://www.youtube.com/watch?v=KcaVhMt71qE",
  "edition": "Prelegere Talks at Google (YouTube)",
  "driveRecords": [
   "src-02-greene-laws-human-nature-google"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 },
 {
  "id": "drive.greene-chapman-university",
  "notebooks": [
   "nb02"
  ],
  "vol": 4,
  "kind": "talk",
  "title": "The Laws of Power and Human Nature | Robert Greene at Chapman University",
  "authors": [
   "Robert Greene"
  ],
  "url": "https://www.youtube.com/watch?v=zOksAgrwdZE",
  "edition": "Prelegere / Q&A universitar (YouTube)",
  "driveRecords": [
   "src-02-greene-chapman-university"
  ],
  "driveAccess": [
   "transcript_indexed_semantic_retrieval"
  ],
  "license": "Standard YouTube License / Creator Copyright (exact creator terms not verified individually)"
 }
];
