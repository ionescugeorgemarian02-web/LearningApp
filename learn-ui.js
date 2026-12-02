// Screens for practice (G: grouped hub), Elocvență, global search, the source registry,
// and the owner's approval of an «authoring» pack. Text is set only through the h-helpers (textContent only, never HTML strings).
import { MASTERED } from './mastery.js';
import { reviewSummary, approveForPersonalUse, CONFIRM_PHRASE } from './owner-review.js';
import { newSeries, seriesView, sectionChooser } from './train-ui.js';
import { volumes, books, mistakeItems, competencyItems, transferItems, chapterItems, mixedItems, lessonOfItems, dailyDrill, writingHistory, articulationItems, searchLibrary, ideaCard } from './learn.js';

const arr = x => (Array.isArray(x) ? x : []);
const ACCESS_LABEL = { open: 'acces liber', 'abstract-only': 'consultat doar rezumatul', paywalled: 'acces plătit — de procurat', physical: 'exemplar fizic', unavailable: 'indisponibil' };

const sourceLine = s => arr(s.authors).join(', ') + (s.year ? ` (${s.year})` : '') + ' — ' + s.title;

// The complete bibliographic registry (152 sources), including the ones not yet used in lessons. Loaded on demand.
const VOL = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
export function registryDetails(A) {
  const { h } = A, d = h.el('details', 'registry'); d.append(h.el('summary', '', 'Registrul complet de surse (toate sursele adunate)'));
  const body = h.box(''); d.append(h.el('p', '', 'Toate sursele inventariate: cele folosite în lecții, cele verificate bibliografic dar încă nefolosite și materialele din Google Drive încă neprelucrate. Statutul fiecăreia este spus deschis.'), body);
  let loaded = false;
  d.addEventListener('toggle', async () => {
    if (!d.open || loaded) return; loaded = true; body.replaceChildren(h.el('p', '', 'Se încarcă registrul…'));
    try {
      const r = await fetch('./content/library/sources-master.json'); if (!r.ok) throw Error();
      const reg = await r.json(), groups = new Map();
      for (const s of arr(reg.sources)) { const g = groups.get(s.status) ?? []; g.push(s); groups.set(s.status, g); }
      body.replaceChildren();
      for (const [status, list] of groups) {
        const g = h.el('details', 'registry-group'); g.append(h.el('summary', '', `${status} (${list.length})`));
        for (const s of list.sort((a, b) => (a.volume - b.volume) || (a.title < b.title ? -1 : 1))) {
          const row = h.box('source-row', h.el('p', '', `Vol. ${VOL[s.volume] ?? '?'} · ${s.type ?? ''} · ${arr(s.authors).join(', ')}${s.year ? ' (' + s.year + ')' : ''} — ${s.title}`));
          const meta = [s.edition, s.isbn ? 'ISBN ' + s.isbn : null, s.doi ? 'DOI ' + s.doi : null, arr(s.consulted).length ? 'consultat: ' + arr(s.consulted).join('; ') : null].filter(Boolean).join(' · ');
          if (meta) row.append(h.el('small', '', meta));
          if (s.url && /^https:\/\//.test(s.url)) { const a = h.el('a', '', 'Deschide'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; row.append(a); }
          g.append(row);
        }
        body.append(g);
      }
    } catch { loaded = false; body.replaceChildren(h.el('p', 'notice', 'Registrul nu a putut fi încărcat (ești offline?). Încearcă din nou cu internet.')); }
  });
  return d;
}

// A practice mode runs as a series: one exercise per screen, automatic move to the next, a result at the end.
// An unfinished series resumes where it stopped; a finished one shows its result until «Încă o serie».
// Every list passes through the access policy (access.js): no new exercise from a locked chapter.
function runMode(A, root, key, title, build, emptyText) {
  let s = A.seriesGet(key);
  if (!s) { const items = A.openItems(build()); if (!items.length) { root.append(A.h.card(A.h.el('h2', '', title), A.h.el('p', '', emptyText), A.link('Înapoi la Antrenament', 'practice', 'secondary'))); return; } s = newSeries(key, title, items, 'practice'); A.seriesSave(s); }
  seriesView(A, root, s);
}

// ---------------------------------------------------------------- Practice hub (#practice, #practice/<mode>[/<id>])
// Four groups, each function listed once (docs/UX_SPECIFICATION.md §0.2).
const GROUPS = [
  ['Pe capitole', 'Alegi volumele și capitolele deschise; exercițiile vin pe rând, cu rezultat la final.', [['sesiune', 'Alege capitolele', 'Toate, neîncercate, greșite, transfer sau scrise; 10–50 de exerciții.']]],
  ['Personalizat', 'Exerciții alese din răspunsurile tale.', [['greseli', 'Greșelile mele', 'Exercițiile la care ultimul răspuns a fost greșit.'], ['mixt', 'Recapitulare mixtă', 'Exerciții deja încercate, amestecate între capitole.'], ['competenta', 'O competență anume', 'Alegi competența și exersezi doar pe ea.'], ['transfer', 'Aplicare și transfer', 'Situații noi, diferite de cele din lecții.']]],
  ['Practică profesională', 'Scenarii ramificate și misiuni de aplicat la locul de muncă.', [['simulari', 'Simulări', 'Decizii într-un scenariu fictiv, cu urmări și debriefing.'], ['misiuni', 'Misiuni practice', 'O acțiune reală de făcut și de notat.']]],
  ['Recapitulare', 'Repetarea spațiată a fișelor.', [['fise', 'Fișe scadente', 'Fișele din bibliotecă și fișele tale, la intervale crescătoare.']]],
];
function practiceHome(A, root) {
  const { h } = A, index = A.index();
  root.append(h.heading('Antrenament', 'Practică', 'Exersezi ce ai învățat: un exercițiu pe ecran, feedback după fiecare răspuns, rezultat la final. Răspunsurile intră în recapitulările din „Astăzi”.'));
  const open = Object.values(A.prefs('series') ?? {}).filter(s => s && !s.finishedAt && s.pos < arr(s.itemIds).length).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];
  if (open) { const c = h.card(h.el('span', 'eyebrow', 'SERIE ÎNTRERUPTĂ'), h.el('h2', '', open.title), h.el('p', '', `Exercițiul ${open.pos + 1} din ${open.itemIds.length}.`), A.link('Continuă seria', 'practice/serie/' + encodeURIComponent(open.key), '')); c.classList.add('resume-card'); root.append(c); }
  if (!index.items.size) { root.append(A.empty('Biblioteca nu este instalată', 'Antrenamentul folosește exercițiile din biblioteca instalată.', A.link('Instalează biblioteca', 'today', ''))); return; }
  const counts = { simulari: index.simulations.size, misiuni: index.missions.size, fise: A.dueCards().length };
  GROUPS.forEach(([title, desc, modes], gi) => {
    const sec = h.el('section', 'hub-group'); sec.append(h.el('span', 'eyebrow', String.fromCharCode(65 + gi) + ' · ' + title.toUpperCase()), h.el('p', 'group-desc', desc));
    const list = h.el('div', 'hub-list');
    for (const [m, label, d] of modes) {
      const a = h.el('a', 'hub-row'); a.href = '#practice/' + m;
      a.append(h.box('hub-row-body', h.el('strong', '', label + (m in counts ? ` (${counts[m]})` : '')), h.el('small', '', d)), h.el('span', 'chev', '›'));
      list.append(a);
    }
    sec.append(list); root.append(sec);
  });
  root.append(h.box('quick-links', A.link('Fișele mele', 'cards', 'secondary'), A.link('Cronometru de concentrare', 'focus', 'secondary'), A.link('Jurnal', 'journal', 'secondary')));
}

export function practiceHub(A, root, mode, arg) {
  const { h } = A, index = A.index(), S = A.engine().S;
  if (!mode) { practiceHome(A, root); return true; }
  root.append(h.box('crumbs', A.link('Antrenament', 'practice', 'crumb')));
  if (!index.items.size && !['fise'].includes(mode)) { root.append(A.empty('Biblioteca nu este instalată', 'Antrenamentul folosește exercițiile din biblioteca instalată.', A.link('Instalează biblioteca', 'today', ''))); return false; }
  if (mode === 'sesiune') { sectionChooser(A, root); return true; }
  if (mode === 'serie') { const s = A.seriesGet(arg); if (s) seriesView(A, root, s); else root.append(A.empty('Nicio sesiune în desfășurare', 'Alege capitolele și pornește o sesiune nouă.', A.link('Alege capitolele', 'practice/sesiune', ''))); return true; }
  if (mode === 'greseli') { runMode(A, root, 'greseli', 'Greșelile mele', () => mistakeItems(S, index, { limit: 20 }), 'Nu ai greșeli recente la revizia curentă a exercițiilor. Continuă cu „Aplicare și transfer” sau cu „Recapitulare mixtă”.'); return true; }
  if (mode === 'transfer') { runMode(A, root, 'transfer', 'Aplicare și transfer', () => transferItems(S, index, { limit: 200 }).slice(0, 200), 'Nu există exerciții de transfer în capitolele deschise.'); return true; }
  if (mode === 'mixt') { runMode(A, root, 'mixt', 'Recapitulare mixtă', () => mixedItems(S, index), 'Recapitularea mixtă folosește exerciții deja încercate. Începe cu o lecție sau cu o sesiune pe capitole.'); return true; }
  if (mode === 'capitol') {
    const m = index.modules.get(arg);
    runMode(A, root, 'capitol/' + arg, 'Recapitulare: ' + (m?.title ?? 'capitol necunoscut'), () => (m ? chapterItems(S, index, arg) : []), 'Capitolul nu există, nu are exerciții sau nu este deblocat încă.'); return true;
  }
  if (mode === 'vocabular') { location.hash = 'elocventa/vocabular'; return true; }
  if (mode === 'competenta') {
    const comps = [...index.competencies.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
    if (!arg) { root.append(h.heading('Antrenament', 'O competență anume', 'Alege competența; primești exercițiile ei din capitolele deschise.')); const mastery = A.engine().mastery; const list = h.el('div', 'hub-list'); for (const c of comps) { const a = h.el('a', 'hub-row'); a.href = '#practice/competenta/' + encodeURIComponent(c.id); a.append(h.box('hub-row-body', h.el('strong', '', c.name), h.el('small', '', mastery.get(c.id)?.label ?? '')), h.el('span', 'chev', '›')); list.append(a); } root.append(list); return true; }
    const c = index.competencies.get(arg);
    runMode(A, root, 'competenta/' + arg, c ? c.name : 'Competență necunoscută', () => (c ? competencyItems(S, index, arg, { limit: 20 }) : []), 'Nu există exerciții pentru această competență în capitolele deschise.'); return true;
  }
  if (mode === 'simulari' || mode === 'misiuni') {
    const sims = mode === 'simulari', list = sims ? [...index.simulations.values()] : [...index.missions.values()];
    root.append(h.heading('Practică profesională', sims ? 'Simulări' : 'Misiuni practice', sims ? 'Scenarii fictive ramificate: alegi, vezi urmările, citești debriefingul. Progresul se salvează la fiecare pas.' : 'Acțiuni de aplicat în viața reală; notezi ce ai făcut și ce ai observat.'));
    if (!list.length) root.append(A.empty(sims ? 'Nicio simulare' : 'Nicio misiune', 'Apar după instalarea bibliotecii.', A.link('Astăzi', 'today', '')));
    for (const x of list) root.append(sims ? A.simCard(x) : A.missionCard(x));
    return true;
  }
  if (mode === 'fise') { cardsReview(A, root); return true; }
  root.append(h.card(h.el('p', '', 'Mod de antrenament necunoscut.'), A.link('Antrenament', 'practice', 'secondary'))); return true;
}

// Spaced review of due cards (library cards and personal cards), one card per screen.
let revealId = null;
function cardsReview(A, root) {
  const { h } = A, due = A.dueCards();
  root.append(h.heading('Recapitulare', 'Fișe scadente', 'Încearcă să-ți amintești răspunsul înainte să-l vezi; apoi alege cât de ușor a fost. Intervalul următor se calculează din răspunsul tău.'));
  if (!due.length) { root.append(A.empty('Nicio fișă scadentă', 'Fișele devin scadente după lecțiile parcurse și după ideile salvate. Revino mâine.', A.link('Fișele mele', 'cards', 'secondary'))); return; }
  const c0 = due[0], own = A.raw().personalCards[c0.id], cat = A.catalog().cards.find(x => x.id === c0.id), front = own?.front ?? cat?.front ?? 'Fișă', back = own?.back ?? cat?.back ?? '';
  const c = h.card(h.el('span', 'eyebrow', `FIȘA 1 DIN ${due.length}`), h.el('h2', '', front));
  c.classList.add('flashcard');
  if (revealId === c0.id) {
    c.append(h.el('p', 'lesson-text', back), h.box('actions', ...[['again', 'Repetă'], ['good', 'Bine'], ['easy', 'Ușor']].map(([r, n]) => h.btn(n, async () => { if (await A.rateCard(c0.id, own ? 'personal' : 'catalog', r)) { revealId = null; A.render(); } }, r === 'good' ? '' : 'secondary'))));
  } else c.append(h.btn('Arată răspunsul', () => { revealId = c0.id; A.render(); }));
  root.append(c);
}

// ---------------------------------------------------------------- Elocvență (#elocventa, #elocventa/vocabular)
// Written expression only: clarity, structure, concision, argument, executive communication. No voice, no pronunciation,
// no automatic semantic grading — texts are self-assessed on rubrics after commented good and weak examples.
export function articulationView(A, root, sub) {
  const { h } = A, index = A.index(), eng = A.engine(), S = eng.S;
  if (sub === 'vocabular') return vocabularyView(A, root);
  root.append(h.heading('Elocvență', 'Exprimarea ideilor în scris', 'Claritate, structură, concizie, argumentare și comunicare executivă. Aplicația lucrează doar cu textul scris: nu evaluează vocea, pronunția sau fluența vorbirii, iar textele tale se autoevaluează pe rubrici, după exemple comentate.'));
  const items = articulationItems(index);
  if (!items.length) { root.append(A.empty('Traseul nu este instalat', 'Elocvența folosește Volumul III al bibliotecii.', A.link('Instalează biblioteca', 'today', ''))); return; }
  const drill = A.openItems([dailyDrill(S, index)].filter(Boolean))[0] ?? A.openItems(items.filter(isOpenItem))[0];
  const daily = h.el('section', 'elo-daily'); daily.append(h.el('span', 'eyebrow', 'EXERCIȚIUL ZILEI'));
  if (drill) { const l = lessonOfItems(index).get(drill.id); daily.append(A.exCard(drill, l ? { id: l.id, rev: l.rev, packId: l.packId } : null, A.exCtx({ continueLabel: 'Gata pentru azi' }))); }
  else daily.append(h.el('p', '', 'Exercițiile scrise se deschid pe măsură ce parcurgi etapele traseului.'));
  root.append(daily);
  const track = [...index.tracks.values()].find(t => t.id === 'trk.articulation');
  if (track) {
    const sec = h.el('section', 'elo-track'); sec.append(h.el('h2', '', 'Traseul în cinci etape'));
    const list = h.el('ol', 'stage-list');
    for (const mid of arr(track.moduleIds)) {
      const m = index.modules.get(mid); if (!m) continue;
      const av = eng.avail.get(m.id), li = h.el('li', 'stage' + (av && !av.available ? ' locked' : ''));
      li.append(h.el('strong', '', m.title.replace(/^Articulation \d · /, '')), h.el('small', '', m.description));
      if (av && !av.available) li.append(h.el('small', 'notice', '🔒 ' + av.explanation));
      for (const lid of arr(m.lessonIds)) { const l = index.lessons.get(lid); if (!l) continue; const acc = A.lessonAccess(l.id); if (acc.open) li.append(A.link((S.completed.some(x => x.id === l.id) ? '✓ ' : '') + l.title, 'lesson/' + l.id, 'list-link')); else li.append(h.el('span', 'locked-lesson', '🔒 ' + l.title)); }
      for (const cid of arr(m.competencyIds)) { const ms = eng.mastery.get(cid), comp = index.competencies.get(cid); if (ms && comp) li.append(h.el('small', '', comp.name + ': ' + ms.label + (MASTERED.has(ms.status) ? ' ✓' : ''))); }
      list.append(li);
    }
    sec.append(list); root.append(sec);
  }
  const hist = writingHistory(S, index).filter(r => items.some(i => i.id === r.item.id));
  const hs = h.el('section', 'elo-history'); hs.append(h.el('h2', '', 'Istoricul tău: prima variantă și cea mai nouă'));
  if (!hist.length) hs.append(h.el('p', '', 'După primul exercițiu scris, aici apar variantele tale, ca să vezi cum se schimbă formularea.'));
  for (const r of hist) {
    const score = a => a.score == null ? '' : ' · autoevaluare ' + Math.round(a.score * 100) + '%';
    const c = h.card(h.el('h3', '', r.item.prompt.slice(0, 140) + (r.item.prompt.length > 140 ? '…' : '')), h.el('small', '', r.count + (r.count === 1 ? ' variantă' : ' variante')));
    c.append(h.el('p', 'lesson-text', 'Prima (' + new Date(r.first.at).toLocaleDateString('ro-RO') + score(r.first) + '): ' + r.first.response.text));
    if (r.count > 1) c.append(h.el('p', 'lesson-text', 'Cea mai nouă (' + new Date(r.latest.at).toLocaleDateString('ro-RO') + score(r.latest) + '): ' + r.latest.response.text));
    hs.append(c);
  }
  root.append(hs, h.box('quick-links', A.link('Vocabular activ (' + index.terms.size + ')', 'elocventa/vocabular', 'secondary'), A.link('Exerciții de comunicare pe competențe', 'practice/competenta', 'secondary')));
}
const isOpenItem = it => it && ['rewrite', 'open-response'].includes(it.type);

function vocabularyView(A, root) {
  const { h } = A, terms = [...A.index().terms.values()];
  root.append(h.box('crumbs', A.link('Elocvență', 'elocventa', 'crumb'), h.el('span', 'crumb-current', 'Vocabular activ')),
    h.heading('Elocvență', 'Vocabular activ', 'Termeni precisi pentru comunicarea profesională: definiția, un exemplu de folosire și formulările de evitat.'));
  if (!terms.length) { root.append(h.card(h.el('p', '', 'Nu există vocabular în biblioteca instalată.'))); return; }
  for (const t of terms) {
    const c = h.card(h.el('h3', '', t.term), h.el('p', '', t.definition));
    for (const ex of arr(t.examples)) c.append(h.el('p', 'lesson-text', 'Exemplu: ' + ex));
    if (arr(t.avoid).length) c.append(h.el('small', '', 'De evitat: ' + t.avoid.join('; ')));
    c.append(h.btn('Adaugă la fișele mele', () => A.saveIdea({ id: 'vocab-' + t.id.replace(/[^a-z0-9]/gi, '-'), front: 'Ce înseamnă „' + t.term + '” și cum îl folosești?', back: t.definition + (arr(t.examples).length ? ' Exemplu: ' + t.examples[0] : ''), review: null }), 'secondary small'));
    root.append(c);
  }
}

// ---------------------------------------------------------------- Global search (#search/<query>)
const KIND = { volume: 'Volum', chapter: 'Capitol', lesson: 'Lecție', guide: 'Ghid de carte', concept: 'Concept', term: 'Vocabular', source: 'Sursă', exercise: 'Exercițiu' };
export function searchView(A, root, query) {
  const { h } = A;
  root.append(h.heading('Căutare', 'Caută în bibliotecă', 'Volume, capitole, lecții, ghiduri de carte, concepte, vocabular, surse și exerciții. Căutarea ignoră diacriticele.'));
  const input = h.el('input'); input.type = 'search'; input.value = query; input.setAttribute('aria-label', 'Termenul căutat');
  const go = () => { location.hash = 'search/' + encodeURIComponent(input.value.trim()); };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  root.append(h.card(input, h.btn('Caută', go)));
  if (query.trim().length < 2) { root.append(h.card(h.el('p', '', 'Scrie cel puțin două litere.'))); return; }
  const res = searchLibrary(A.index(), query);
  root.append(h.el('p', '', res.length ? res.length + ' rezultate' : 'Niciun rezultat.'));
  for (const r of res) {
    const c = h.card(h.el('small', 'eyebrow', KIND[r.kind] ?? r.kind), h.el('h3', '', r.title));
    if (r.snippet) c.append(h.el('p', '', r.snippet));
    if (r.kind === 'lesson' || r.kind === 'guide') c.append(A.link('Deschide', 'lesson/' + r.id, 'secondary'));
    else if (r.kind === 'volume') c.append(A.link('Deschide volumul', 'library/' + r.id, 'secondary'));
    else if (r.kind === 'chapter') c.append(A.link('Recapitulare capitol', 'practice/capitol/' + r.id, 'secondary'));
    else if (r.kind === 'exercise' && r.lessonId) c.append(A.link('Deschide lecția', 'lesson/' + r.lessonId, 'secondary'));
    else if (r.kind === 'source' && /^https:\/\//.test(r.url ?? '')) { const a = h.el('a', 'btn secondary', 'Deschide sursa'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; c.append(a); }
    root.append(c);
  }
}

// ---------------------------------------------------------------- Owner approval of an «authoring» pack (shown in Settings)
export function ownerReviewCard(A, pending, { onApproved, onCancel }) {
  const { h } = A, s = pending.summary;
  const c = h.card(h.el('h2', '', 'Pachet în lucru: aprobarea ta pentru uz personal'));
  c.append(h.el('p', '', `„${s.title ?? 'pachet'}” · versiunea ${s.version ?? '?'}`));
  if (!s.ok) { for (const p of s.problems) c.append(h.el('p', 'notice', p)); c.append(h.btn('Închide', onCancel, 'secondary')); return c; }
  c.append(h.el('p', '', 'Acest pachet a fost scris cu ajutorul unui model AI și a trecut validarea automată. Afirmațiile au un audit de dovezi făcut tot de un model AI, care nu este independent. Nicio persoană nu l-a verificat încă.'));
  const facts = [`${s.counts.lessons} lecții, ${s.counts.items} exerciții, ${s.counts.cards} fișe, ${s.counts.simulations} simulări`, `${s.claims} afirmații, toate cu audit AI de dovezi (${s.claimsWithAiAudit})`, `${s.counts.sources} surse: ${s.abstractOnlySources} consultate doar prin rezumat, ${s.booksNotRead} cărți necitite integral (doar descrierea editorială)`];
  for (const f of facts) c.append(h.el('p', '', '• ' + f));
  const mods = h.el('details'); mods.append(h.el('summary', '', 'Capitolele pachetului'));
  for (const m of s.modules) mods.append(h.el('p', '', m.title + ' — ' + m.lessons + ' lecții'));
  c.append(mods);
  c.append(h.el('p', 'notice', 'Aprobând, îți asumi studiul acestui material pentru uz personal, pe acest dispozitiv. Nu este o recenzie academică. Pachetul nu poate fi publicat sau distribuit ca aprobat. Îl poți elimina oricând din Setări.'));
  const name = h.el('input'); name.maxLength = 120; name.setAttribute('aria-label', 'Numele tău'); name.autocomplete = 'name';
  const phrase = h.el('input'); phrase.maxLength = 60; phrase.setAttribute('aria-label', 'Fraza de confirmare');
  c.append(h.box('field', h.el('span', '', 'Numele tău (apare în recenzia înregistrată)'), name), h.box('field', h.el('span', '', `Scrie exact: ${CONFIRM_PHRASE}`), phrase));
  c.append(h.box('actions', h.btn('Aprob și importă', async () => {
    let out; try { out = approveForPersonalUse(pending.pack, { ownerName: name.value, phrase: phrase.value.trim() }); } catch (e) { h.notify(e.message); return; }
    await onApproved(out);
  }), h.btn('Renunță', onCancel, 'secondary')));
  return c;
}
export function summarizeAuthoring(pack) { return { pack, summary: reviewSummary(pack) }; }
export { ideaCard };
