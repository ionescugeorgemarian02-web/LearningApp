// Library screens (G): Library → Volume → Chapter → Lesson, plus «Surse și bibliografie» and «Salvate».
//   #library              volumes (with progress, chapters, lessons, competencies), search, saved, sources
//   #library/<trackId>    one volume: chapters with objectives, competencies, unlock state, lessons, recap, diagnostic
//   #sources              books (acquisition list), papers consulted, the complete registry (152)
//   #saved                bookmarked lessons, lessons with notes, personal cards
// Text only through the h-helpers (textContent). Access decisions come from access.js only.
import { volumes, books, sectionProgress } from './learn.js';
import { lessonAccess, chapterAccess, diagnosticAccess, moduleOpen } from './access.js';
import { lessonStatus } from './pedagogy.js';
import { lessonRoute } from './lesson-ui.js';
import { registryDetails } from './learn-ui.js';

const arr = x => (Array.isArray(x) ? x : []);
const ACCESS_LABEL = { open: 'acces liber', 'abstract-only': 'consultat doar rezumatul', paywalled: 'acces plătit — de procurat', physical: 'exemplar fizic', unavailable: 'indisponibil' };
const short = t => String(t ?? '').replace(/ — .*/, '');

function searchBox(A) {
  const { h } = A, input = h.el('input'); input.type = 'search'; input.placeholder = 'Caută lecții, concepte, cărți, exerciții'; input.setAttribute('aria-label', 'Căutare globală');
  const go = () => { if (input.value.trim()) location.hash = 'search/' + encodeURIComponent(input.value.trim()); };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  const f = h.box('search-row', input, h.btn('Caută', go, 'secondary')); return f;
}
function competencyNames(A, modules) {
  const ix = A.index(), ids = [...new Set(modules.flatMap(m => arr(m.competencyIds)))];
  return ids.map(id => ix.competencies.get(id)?.name).filter(Boolean);
}
// The first lesson of a volume the learner can do next: started-but-not-completed first, then the first open new one.
function nextInVolume(A, v) {
  const S = A.engine().S, ix = A.index(), av = A.engine().avail, lessons = v.modules.flatMap(x => x.lessons);
  const done = new Set(arr(S.completed).map(c => c.id));
  return lessons.find(l => !done.has(l.id) && arr(S.attempts).some(a => a.lessonId === l.id))
    ?? lessons.find(l => !done.has(l.id) && lessonAccess(S, ix, av, l.id).open) ?? null;
}

export function libraryHome(A, root) {
  const { h } = A, ix = A.index(), vols = volumes(ix);
  root.append(h.heading('Bibliotecă', 'Volume, capitole și lecții', 'Alege un volum ca să vezi capitolele, lecțiile și ce ai parcurs.'), searchBox(A),
    h.box('quick-links', A.link('Salvate', 'saved', 'secondary'), A.link('Surse și bibliografie', 'sources', 'secondary')));
  if (!vols.length) return false;
  const prog = new Map(sectionProgress(A.engine().S, ix).map(p => [p.id, p]));
  const grid = h.box('volume-grid');
  for (const v of vols) {
    const p = prog.get(v.track.id), next = nextInVolume(A, v), comps = competencyNames(A, v.modules.map(x => x.module));
    const c = h.card(h.el('span', 'eyebrow', v.track.title.split(' — ')[0].toUpperCase()), h.el('h2', '', v.track.title.split(' — ')[1] ?? v.track.title),
      h.el('p', 'meta', `${v.modules.length} capitole · ${p?.lessons ?? 0} lecții · ${comps.length} competențe`),
      A.progressBar(p && p.lessons ? p.lessonsDone / p.lessons * 100 : 0),
      h.el('small', '', `${p?.lessonsDone ?? 0} din ${p?.lessons ?? 0} lecții parcurse · ${p?.tried ?? 0} din ${p?.items ?? 0} exerciții încercate`));
    c.classList.add('volume-card');
    const acts = h.box('actions', A.link('Deschide volumul', 'library/' + v.track.id, next ? 'secondary' : ''));
    if (next) acts.prepend(A.link('Continuă: ' + next.title, lessonRoute(next.id), ''));
    c.append(acts); grid.append(c);
  }
  root.append(grid);
  return true;
}

export function volumeView(A, root, trackId) {
  const { h } = A, ix = A.index(), v = volumes(ix).find(x => x.track.id === trackId);
  if (!v) { root.append(A.empty('Volum indisponibil', 'Volumul nu există în biblioteca instalată.', A.link('Bibliotecă', 'library', ''))); return; }
  const S = A.engine().S, av = A.engine().avail, done = new Set(arr(S.completed).map(c => c.id));
  root.append(h.box('crumbs', A.link('Bibliotecă', 'library', 'crumb'), h.el('span', 'crumb-current', short(v.track.title))));
  const p = sectionProgress(S, ix).find(x => x.id === trackId), comps = competencyNames(A, v.modules.map(x => x.module));
  const head = h.card(h.el('span', 'eyebrow', 'VOLUM'), h.el('h1', '', v.track.title), h.el('p', 'meta', `${v.modules.length} capitole · ${p.lessons} lecții · ${p.items} exerciții`),
    A.progressBar(p.lessons ? p.lessonsDone / p.lessons * 100 : 0), h.el('small', '', `${p.lessonsDone} din ${p.lessons} lecții parcurse · ${p.tried} din ${p.items} exerciții încercate`));
  if (comps.length) { const d = h.el('details', 'competencies'); d.append(h.el('summary', '', `Competențe urmărite (${comps.length})`)); const ul = h.el('ul', ''); for (const c of comps) ul.append(h.el('li', '', c)); d.append(ul); head.append(d); }
  if (A.ownerOnly(v.track.packId)) head.append(h.el('small', '', 'Scris cu ajutorul unui model AI, verificat automat și aprobat de tine pentru uz personal; fără recenzie academică independentă.'));
  root.append(head);
  for (const { module: m, lessons } of v.modules) {
    const open = moduleOpen(av, m.id), ch = chapterAccess(S, ix, av, m.id), nDone = lessons.filter(l => done.has(l.id)).length;
    const c = h.card(h.el('h2', '', m.title));
    c.classList.add('chapter-card'); if (!open) c.classList.add('locked');
    if (m.description) c.append(h.el('p', '', m.description));
    const mc = arr(m.competencyIds).map(id => ix.competencies.get(id)?.name).filter(Boolean);
    if (mc.length) c.append(h.el('small', 'chips', 'Competențe: ' + mc.join(' · ')));
    c.append(h.el('p', 'status-line', open ? `${nDone} din ${lessons.length} lecții parcurse` : '🔒 Blocat: ' + (av.get(m.id)?.explanation ?? '')), A.progressBar(lessons.length ? nDone / lessons.length * 100 : 0));
    const list = h.el('ol', 'lesson-list');
    for (const l of lessons) {
      const acc = lessonAccess(S, ix, av, l.id), st = lessonStatus(S, ix, l), li = h.el('li', 'lesson-row');
      const state = done.has(l.id) ? '✓ Parcursă' : st.items.attempted ? 'În curs' : acc.open ? 'Nouă' : 'Blocată';
      const body = h.box('lesson-row-body', h.el('span', 'lesson-row-title', l.title), h.el('small', '', `${l.minutes} min · ${state}` + (arr(l.objectives)[0] ? ' · ' + l.objectives[0] : '')));
      if (acc.open) { const a = h.el('a', 'lesson-row-link'); a.href = '#' + lessonRoute(l.id); a.append(h.el('span', 'lesson-row-mark', done.has(l.id) ? '✓ ' : st.items.attempted ? '◐ ' : '○ '), body); li.append(a); }
      else { li.classList.add('locked'); li.append(h.el('span', 'lesson-row-mark', '🔒 '), body); }
      list.append(li);
    }
    c.append(list);
    const acts = h.box('actions');
    if (ch.selectable) acts.append(A.link('Recapitulare capitol', 'practice/capitol/' + m.id, 'secondary'));
    if (arr(m.diagnosticItemIds).length && diagnosticAccess(S, av, m).open) acts.append(A.link('Diagnostic', 'diagnostic/' + m.id, 'secondary'));
    if (acts.childNodes.length) c.append(acts);
    root.append(c);
  }
}

export function sourcesView(A, root) {
  const { h } = A, ix = A.index();
  root.append(h.box('crumbs', A.link('Bibliotecă', 'library', 'crumb'), h.el('span', 'crumb-current', 'Surse și bibliografie')),
    h.heading('Bibliotecă', 'Surse și bibliografie', 'Cărțile, lucrările consultate și registrul complet, cu statutul real al fiecărei surse: citită integral, doar rezumatul sau doar descrierea editorială.'));
  const bk = books(ix);
  const d1 = h.el('details', 'books'); d1.open = true; d1.append(h.el('summary', '', `Cărți (${bk.length}) și lista de achiziție`));
  d1.append(h.el('p', '', '„De procurat” înseamnă că a fost consultată doar descrierea editorială: ghidul explică ideile prin cercetarea verificată, nu înlocuiește cartea.'));
  for (const b of bk) {
    const row = h.box('source-row', h.el('p', 'source-title', b.source.title), h.el('small', '', arr(b.source.authors).join(', ') + ' · ' + (b.source.edition ?? '') + ' · ' + (b.readInFull ? 'citită integral' : ACCESS_LABEL[b.source.access] ?? b.source.access)));
    const acts = h.box('actions'); if (b.guide) acts.append(A.link('Ghidul cărții', lessonRoute(b.guide.id), 'secondary small'));
    if (/^https:\/\//.test(b.source.url ?? '')) { const a = h.el('a', 'btn secondary small', 'Pagina cărții'); a.href = b.source.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; acts.append(a); }
    row.append(acts); d1.append(row);
  }
  const papers = [...ix.sources.values()].filter(s => s.kind !== 'book').sort((a, b) => (a.title < b.title ? -1 : 1));
  const d2 = h.el('details', 'papers'); d2.append(h.el('summary', '', `Lucrări academice consultate (${papers.length})`));
  for (const s of papers) {
    const row = h.box('source-row', h.el('p', 'source-title', arr(s.authors).join(', ') + (s.year ? ` (${s.year})` : '') + ' — ' + s.title), h.el('small', '', (ACCESS_LABEL[s.access] ?? s.access) + ' · consultat: ' + arr(s.consulted).join('; ')));
    if (/^https:\/\//.test(s.url ?? '')) { const a = h.el('a', '', 'Deschide sursa'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; row.append(a); }
    d2.append(row);
  }
  root.append(d1, d2, registryDetails(A));
}

export function savedView(A, root) {
  const { h } = A, S = A.engine().S, ix = A.index(), st = A.raw();
  root.append(h.box('crumbs', A.link('Bibliotecă', 'library', 'crumb'), h.el('span', 'crumb-current', 'Salvate')),
    h.heading('Bibliotecă', 'Salvate', 'Lecțiile marcate, lecțiile cu notițe și ideile salvate ca fișe.'));
  const lessonsOf = ids => ids.map(id => ix.lessons.get(id) ?? A.catalog().lessons.find(l => l.id === id)).filter(Boolean);
  const marked = lessonsOf(arr(S.bookmarks)), noted = lessonsOf(Object.keys(st.notes ?? {}));
  const c1 = h.card(h.el('h2', '', `Lecții marcate (${marked.length})`));
  if (!marked.length) c1.append(h.el('p', '', 'Marchează o lecție din ecranul ei de deschidere („Notițe, marcaj…”).'));
  for (const l of marked) c1.append(A.link(l.title, lessonRoute(l.id), 'list-link'));
  const c2 = h.card(h.el('h2', '', `Lecții cu notițe (${noted.length})`));
  if (!noted.length) c2.append(h.el('p', '', 'Notițele se scriu în vederea completă a lecției.'));
  for (const l of noted) c2.append(A.link(l.title, 'lesson/' + l.id + '/integral', 'list-link'), h.el('small', '', String(st.notes[l.id]).slice(0, 160)));
  const n = Object.keys(st.personalCards ?? {}).length;
  const c3 = h.card(h.el('h2', '', `Fișele mele (${n})`), h.el('p', '', 'Ideile salvate din lecții și fișele scrise de tine; intră în repetarea spațiată.'), h.box('actions', A.link('Deschide fișele', 'cards', 'secondary'), A.link('Recapitulează acum', 'practice/fise', 'secondary')));
  root.append(c1, c2, c3);
}
