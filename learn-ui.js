// Screens for the content library (F7): volumes and chapters, book guides, practice, Articulation Training, global search,
// and the owner's approval of an «authoring» pack. Text is set only through the h-helpers (textContent), never innerHTML.
import { MASTERED } from './mastery.js';
import { reviewSummary, approveForPersonalUse, CONFIRM_PHRASE } from './owner-review.js';
import { volumes, books, mistakeItems, competencyItems, transferItems, chapterItems, mixedItems, lessonOfItems, dailyDrill, writingHistory, articulationItems, searchLibrary, ideaCard } from './learn.js';

const arr = x => (Array.isArray(x) ? x : []);
const ACCESS_LABEL = { open: 'acces liber', 'abstract-only': 'consultat doar rezumatul', paywalled: 'acces plătit — de procurat', physical: 'exemplar fizic', unavailable: 'indisponibil' };

function exerciseList(A, root, items, emptyText) {
  const { h } = A, lessonOf = lessonOfItems(A.index());
  if (!items.length) { root.append(h.card(h.el('p', '', emptyText))); return; }
  items.forEach((it, i) => {
    const l = lessonOf.get(it.id), lesson = l ? { id: l.id, rev: l.rev, packId: l.packId } : null;
    root.append(A.exCard(it, lesson, A.exCtx({ continueLabel: i + 1 < items.length ? 'Următorul exercițiu' : 'Ai terminat seria' })));
  });
}
const sourceLine = s => arr(s.authors).join(', ') + (s.year ? ` (${s.year})` : '') + ' — ' + s.title;

// ---------------------------------------------------------------- Library: volumes → chapters → lessons; books; sources
export function libraryVolumes(A, root) {
  const { h } = A, index = A.index(), vols = volumes(index);
  if (!vols.length) return false;
  const eng = A.engine(), S = eng.S;
  const search = h.el('input'); search.type = 'search'; search.placeholder = 'Caută în toată biblioteca (concepte, cărți, lecții, exerciții)'; search.setAttribute('aria-label', 'Căutare globală');
  search.addEventListener('keydown', e => { if (e.key === 'Enter' && search.value.trim()) location.hash = 'search/' + encodeURIComponent(search.value.trim()); });
  root.append(h.card(search, h.box('actions', A.link('Caută', 'search', 'secondary'), A.link('Antrenament', 'practice', 'secondary'), A.link('Articulation Training', 'articulation', 'secondary'))));
  for (const v of vols) {
    const sec = h.el('details', 'volume'); sec.open = vols.length === 1;
    const sum = h.el('summary', '', v.track.title); sec.append(sum);
    if (A.ownerOnly(v.track.packId)) sec.append(h.el('p', 'notice', 'Conținut scris cu ajutorul unui model AI, verificat automat și aprobat de tine pentru uz personal. Nu are recenzie academică independentă.'));
    for (const { module: m, lessons } of v.modules) {
      const done = lessons.filter(l => S.completed.some(c => c.id === l.id)).length, av = eng.avail.get(m.id);
      const c = h.card(h.el('h3', '', m.title), h.el('p', '', m.description), h.el('small', '', done + ' / ' + lessons.length + ' lecții parcurse'), A.progressBar(lessons.length ? done / lessons.length * 100 : 0));
      if (av && !av.available) c.append(h.el('p', 'notice', '🔒 ' + av.explanation));
      for (const l of lessons) { const mark = S.completed.some(x => x.id === l.id) ? '✓ ' : A.lessonLock(l.id) ? '🔒 ' : ''; c.append(A.link(mark + l.title, 'lesson/' + l.id, 'lesson-link')); }
      const acts = h.box('actions', A.link('Recapitulare capitol', 'practice/capitol/' + m.id, 'secondary'));
      if (arr(m.diagnosticItemIds).length) acts.append(A.link('Diagnostic', 'diagnostic/' + m.id, 'secondary'));
      c.append(acts); sec.append(c);
    }
    root.append(sec);
  }
  const bk = books(index);
  if (bk.length) {
    const d = h.el('details', 'books'); d.append(h.el('summary', '', `Cărți (${bk.length}) și lista de achiziție`));
    d.append(h.el('p', '', 'Edițiile au fost verificate în cataloage. „De procurat” înseamnă că a fost consultată doar descrierea editorială: ghidul explică ideile prin cercetarea verificată, nu înlocuiește cartea.'));
    for (const b of bk) {
      const row = h.card(h.el('h3', '', b.source.title), h.el('small', '', arr(b.source.authors).join(', ') + ' · ' + (b.source.edition ?? '') + ' · ' + (b.readInFull ? 'citită integral' : ACCESS_LABEL[b.source.access] ?? b.source.access)));
      const acts = h.box('actions'); if (b.guide) acts.append(A.link('Ghidul cărții', 'lesson/' + b.guide.id, 'secondary'));
      if (b.source.url) { const a = h.el('a', 'btn secondary', 'Pagina cărții'); a.href = b.source.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; acts.append(a); }
      row.append(acts); d.append(row);
    }
    root.append(d);
  }
  const papers = [...index.sources.values()].filter(s => s.kind !== 'book');
  if (papers.length) {
    const d = h.el('details', 'papers'); d.append(h.el('summary', '', `Lucrări academice consultate (${papers.length})`));
    for (const s of papers.sort((a, b) => (a.title < b.title ? -1 : 1))) {
      const row = h.box('source-row', h.el('p', '', sourceLine(s)), h.el('small', '', (ACCESS_LABEL[s.access] ?? s.access) + ' · consultat: ' + arr(s.consulted).join('; ')));
      if (s.url) { const a = h.el('a', '', 'Deschide sursa'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; row.append(a); }
      d.append(row);
    }
    root.append(d);
  }
  return true;
}

// ---------------------------------------------------------------- Practice hub (#practice, #practice/<mode>[/<id>])
const MODES = [['greseli', 'Greșelile mele', 'Exerciții la care ultimul răspuns a fost greșit.'], ['transfer', 'Transfer', 'Aplicarea în situații noi, diferite de lecție.'], ['mixt', 'Recapitulare mixtă', 'Exerciții deja încercate, amestecate între capitole.'], ['vocabular', 'Vocabular activ', 'Termeni precisi pentru comunicarea profesională.'], ['competenta', 'O competență anume', 'Alegi competența și exersezi doar pe ea.']];
export function practiceHub(A, root, mode, arg) {
  const { h } = A, index = A.index(), S = A.engine().S;
  root.append(h.heading('Antrenament', 'Practică personalizată', 'Exerciții alese din progresul tău real. Răspunsurile se salvează și intră în recapitulările din „Astăzi”.'));
  const nav = h.box('actions'); for (const [m, label] of MODES) nav.append(A.link(label, 'practice/' + m, m === mode ? '' : 'secondary')); root.append(h.card(nav));
  if (!index.items.size) { root.append(A.empty('Nicio lecție instalată', 'Antrenamentul folosește exercițiile din pachetele instalate.', A.link('Setări', 'settings'))); return false; }
  if (!mode) { for (const [m, label, d] of MODES) root.append(h.card(h.el('h3', '', label), h.el('p', '', d), A.link('Începe', 'practice/' + m, ''))); return true; }
  if (mode === 'greseli') { root.append(h.el('h2', '', 'Greșelile mele')); exerciseList(A, root, mistakeItems(S, index), 'Nu ai greșeli recente la revizia curentă a exercițiilor. Bravo — continuă cu „Transfer” sau „Recapitulare mixtă”.'); return true; }
  if (mode === 'transfer') { root.append(h.el('h2', '', 'Exerciții de transfer')); exerciseList(A, root, transferItems(S, index), 'Nu există exerciții de transfer.'); return true; }
  if (mode === 'mixt') { root.append(h.el('h2', '', 'Recapitulare mixtă')); exerciseList(A, root, mixedItems(S, index), 'Recapitularea mixtă folosește exerciții deja încercate. Începe cu o lecție.'); return true; }
  if (mode === 'capitol') {
    const m = index.modules.get(arg); root.append(h.el('h2', '', 'Recapitulare: ' + (m?.title ?? 'capitol necunoscut')));
    if (m) root.append(h.el('p', '', 'Exercițiile capitolului, amestecate. Cele neîncercate sau greșite vin primele.'));
    exerciseList(A, root, m ? chapterItems(S, index, arg) : [], 'Capitolul nu există sau nu are exerciții.'); return true;
  }
  if (mode === 'vocabular') {
    root.append(h.el('h2', '', 'Vocabular activ'));
    const terms = [...index.terms.values()];
    if (!terms.length) { root.append(h.card(h.el('p', '', 'Nu există vocabular în pachetele instalate.'))); return true; }
    for (const t of terms) {
      const c = h.card(h.el('h3', '', t.term), h.el('p', '', t.definition));
      for (const ex of arr(t.examples)) c.append(h.el('p', 'lesson-text', 'Exemplu: ' + ex));
      if (arr(t.avoid).length) c.append(h.el('small', '', 'De evitat: ' + t.avoid.join('; ')));
      c.append(h.btn('Adaugă la fișele mele', () => A.saveIdea({ id: 'vocab-' + t.id.replace(/[^a-z0-9]/gi, '-'), front: 'Ce înseamnă „' + t.term + '” și cum îl folosești?', back: t.definition + (arr(t.examples).length ? ' Exemplu: ' + t.examples[0] : ''), review: null }), 'secondary'));
      root.append(c);
    }
    return true;
  }
  if (mode === 'competenta') {
    const comps = [...index.competencies.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
    if (!arg) { root.append(h.el('h2', '', 'Alege competența')); const mastery = A.engine().mastery; for (const c of comps) { const m = mastery.get(c.id); root.append(h.card(h.el('h3', '', c.name), h.el('small', '', m ? m.label : ''), A.link('Exersează', 'practice/competenta/' + c.id, 'secondary'))); } return true; }
    const c = index.competencies.get(arg); root.append(h.el('h2', '', c ? c.name : 'Competență necunoscută'));
    exerciseList(A, root, c ? competencyItems(S, index, arg) : [], 'Nu există exerciții pentru această competență.'); return true;
  }
  root.append(h.card(h.el('p', '', 'Mod de antrenament necunoscut.'))); return true;
}

// ---------------------------------------------------------------- Articulation Training (#articulation)
export function articulationView(A, root) {
  const { h } = A, index = A.index(), eng = A.engine(), S = eng.S;
  root.append(h.heading('Articulation Training', 'Exprimarea ideilor, zilnic', 'Antrenament exclusiv în scris: claritate, structură, concizie, argumentare, comunicare executivă. Aplicația nu evaluează vocea, pronunția sau fluența vorbirii; textele tale se autoevaluează pe rubrici, după exemple comentate.'));
  const items = articulationItems(index);
  if (!items.length) { root.append(A.empty('Traseul nu este instalat', 'Importă pachetul Volumului III (Comunicare) din Setări.', A.link('Setări', 'settings'))); return; }
  const drill = dailyDrill(S, index);
  root.append(h.el('h2', '', 'Exercițiul zilei'));
  if (drill) { const l = lessonOfItems(index).get(drill.id); root.append(A.exCard(drill, l ? { id: l.id, rev: l.rev, packId: l.packId } : null, A.exCtx({ continueLabel: 'Gata pentru azi' }))); }
  const track = [...index.tracks.values()].find(t => t.id === 'trk.articulation');
  if (track) {
    root.append(h.el('h2', '', 'Traseul'));
    for (const mid of arr(track.moduleIds)) {
      const m = index.modules.get(mid); if (!m) continue;
      const av = eng.avail.get(m.id), c = h.card(h.el('h3', '', m.title), h.el('p', '', m.description));
      if (av && !av.available) c.append(h.el('p', 'notice', '🔒 ' + av.explanation));
      for (const lid of arr(m.lessonIds)) { const l = index.lessons.get(lid); if (l) c.append(A.link((S.completed.some(x => x.id === l.id) ? '✓ ' : A.lessonLock(l.id) ? '🔒 ' : '') + l.title, 'lesson/' + l.id, 'lesson-link')); }
      for (const cid of arr(m.competencyIds)) { const ms = eng.mastery.get(cid), comp = index.competencies.get(cid); if (ms && comp) c.append(h.el('small', '', comp.name + ': ' + ms.label + (MASTERED.has(ms.status) ? ' ✓' : ''))); }
      root.append(c);
    }
  }
  const hist = writingHistory(S, index).filter(r => items.some(i => i.id === r.item.id));
  root.append(h.el('h2', '', 'Istoricul tău: prima variantă și cea mai nouă'));
  if (!hist.length) root.append(h.card(h.el('p', '', 'După primul exercițiu scris, aici apar variantele tale, ca să vezi cum se schimbă formularea.')));
  for (const r of hist) {
    const score = a => a.score == null ? '' : ' · autoevaluare ' + Math.round(a.score * 100) + '%';
    const c = h.card(h.el('h3', '', r.item.prompt.slice(0, 140) + (r.item.prompt.length > 140 ? '…' : '')), h.el('small', '', r.count + (r.count === 1 ? ' variantă' : ' variante')));
    c.append(h.el('p', 'lesson-text', 'Prima (' + new Date(r.first.at).toLocaleDateString('ro-RO') + score(r.first) + '): ' + r.first.response.text));
    if (r.count > 1) c.append(h.el('p', 'lesson-text', 'Cea mai nouă (' + new Date(r.latest.at).toLocaleDateString('ro-RO') + score(r.latest) + '): ' + r.latest.response.text));
    root.append(c);
  }
  root.append(h.box('actions', A.link('Vocabular activ', 'practice/vocabular', 'secondary'), A.link('Toate exercițiile de comunicare', 'practice/competenta', 'secondary')));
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
    else if (r.kind === 'chapter') c.append(A.link('Recapitulare capitol', 'practice/capitol/' + r.id, 'secondary'));
    else if (r.kind === 'exercise' && r.lessonId) c.append(A.link('Deschide lecția', 'lesson/' + r.lessonId, 'secondary'));
    else if (r.kind === 'source' && r.url) { const a = h.el('a', 'btn secondary', 'Deschide sursa'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; c.append(a); }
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
