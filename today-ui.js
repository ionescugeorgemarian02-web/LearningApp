// Screens of the pedagogical engine (F4): «Astăzi», per-module diagnostic, mastery and module availability.
// All text is set through the `h` helpers (textContent only). `A` is the small API that app.js passes in.
import { exerciseCard, simulationCard, missionCard } from './exercise-ui.js';
import { composeSession, sessionProgress, planIsCurrent, storedPlan, KIND_LABEL, SESSION } from './session.js';
import { diagnosticStatus, startDiagnostic, withDiagnosticAttempt, withDiagnosticFinished, diagnosticReport } from './diagnostic.js';
import { MASTERY, MASTERED } from './mastery.js';
import { itemPlaces, sectionProgress } from './learn.js';

const fmtDate = ms => new Date(ms).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
const pct = x => Math.round(x * 100) + '%';
let reveal = null, lastNotes = null;   // card being revealed; composition notes of the plan created in this page load

const competencyNames = (A, ids) => (ids ?? []).map(id => A.index().competencies.get(id)?.name ?? id).join(', ');
function entryTitle(A, e) {
  const ix = A.index();
  if (e.kind === 'lesson') return ix.lessons.get(e.refId)?.title ?? e.refId;
  if (e.kind === 'card') { const own = A.raw().personalCards[e.refId]; return own ? own.front : A.catalog().cards.find(c => c.id === e.refId)?.front ?? 'Fișă'; }
  if (e.kind === 'simulation') return ix.simulations.get(e.refId)?.title ?? e.refId;
  if (e.kind === 'mission') return ix.missions.get(e.refId)?.title ?? e.refId;
  const p = ix.items.get(e.refId)?.prompt ?? e.refId; return p.length > 90 ? p.slice(0, 87) + '…' : p;
}

// ---------------------------------------------------------------- Astăzi
export function todayView(A, root) {
  const { h } = A, E = A.engine(), goal = A.raw().goal;
  root.append(h.heading('Astăzi', 'Sesiunea de azi', 'Câteva minute de învățare din activitatea ta reală (recapitulări, o lecție nouă, aplicare) și tura ta.'));
  let plan = A.raw().dailyPlan;
  if (!planIsCurrent(plan, E.now, goal)) {
    const s = composeSession({ state: E.S, index: A.index(), now: E.now, goal, availability: E.avail, cards: A.dueCards(), ctx: E.ctx, focusTrackId: A.focusTrack ? A.focusTrack() : null });
    if (s.empty) { root.append(A.empty('Nu există conținut disponibil', s.notes.join(' '), A.link('Gestionează biblioteca', 'settings'))); return; }
    lastNotes = { createdAt: s.createdAt, notes: s.notes }; plan = storedPlan(s);
    if (A.storeOk()) { root.append(h.card(h.el('p', '', 'Se pregătește sesiunea…'))); A.commit(st => ({ ...st, dailyPlan: plan }), 'plan zilnic').then(() => A.render()); return; }
    root.append(h.el('p', 'notice', 'Stocarea nu este disponibilă: planul de azi nu se poate salva și nu va putea fi reluat.'));
  }
  const P = sessionProgress(plan, E.S, A.index(), E.now, E.ctx);
  const reviews = plan.entries.filter(e => e.kind === 'review' || e.kind === 'card').length;
  const head = h.card(h.el('span', 'eyebrow', 'SESIUNEA DE AZI · ' + goal + ' MINUTE ALESE'),
    h.el('p', '', `Progres: ${P.done} din ${P.total} activități · aproximativ ${P.summary.minutesDone} din ${P.summary.minutesTotal} minute estimate.`),
    A.progressBar(P.total ? P.done / P.total * 100 : 0),
    h.el('small', '', `Recapitulări scadente incluse: ${reviews} (maximum ${SESSION.reviewCap} pe zi). Timpul estimat este orientativ și diferă de cronometrul de concentrare.`));
  head.classList.add('today-head');
  const notes = lastNotes?.createdAt === plan.createdAt ? lastNotes.notes : (P.summary.minutesTotal < goal * SESSION.shortRatio ? [`Sesiunea durează aproximativ ${Math.round(P.summary.minutesTotal)} din ${goal} minute: azi nu există mai mult conținut potrivit (recapitulări scadente, elemente noi în limita zilnică, module deblocate). Nu adăugăm activități fără valoare.`] : []);
  const noteNodes = notes.map(n => h.el('small', 'plan-note', n));
  if (P.unavailable) noteNodes.push(h.el('small', 'plan-note', `${P.unavailable} activități din plan nu mai există în biblioteca activă și au fost sărite.`));

  // Activities the learner chose to skip today (kept on this device only); the session moves on to the next one.
  const skips = A.todaySkips(plan.createdAt), key = e => e.kind + ':' + e.refId;
  const next = P.entries.find(e => e.available && !e.done && !skips.has(key(e))) ?? null;
  const skipped = P.entries.filter(e => e.available && !e.done && skips.has(key(e)));
  if (!next) root.append(summaryCard(A, P, skipped.length, plan));
  else root.append(nextCard(A, next, plan));
  root.append(head);
  if (A.teamCard) root.append(A.teamCard());

  const list = h.el('details', 'plan-details'); list.append(h.el('summary', '', `Planul de azi (${P.total} activități)`));
  for (const e of P.entries) list.append(h.el('p', 'plan-row' + (e.done ? ' done' : ''), (e.done ? '✓ ' : skips.has(key(e)) && e.available ? '↷ ' : e.available ? '○ ' : '– ') + KIND_LABEL[e.kind] + ': ' + entryTitle(A, e) + ' · ~' + e.minutes + ' min'));
  const skippedRow = skipped.length && next ? h.box('resume-row', h.el('span', '', `Sărite azi: ${skipped.length}.`), h.btn('Reia activitățile sărite', () => { A.todaySkip(plan.createdAt, null); A.render(); }, 'secondary small')) : null;
  list.append(...noteNodes);
  list.append(h.box('actions', h.btn('Recompune sesiunea', async () => { if (await A.commit(st => ({ ...st, dailyPlan: null }), 'plan zilnic')) A.render(); }, 'secondary')),
    h.el('small', '', 'Recompune după ce instalezi conținut nou. Răspunsurile date rămân salvate; nimic nu se numără de două ori.'));
  if (skippedRow) root.append(skippedRow);
  root.append(list);
  // interrupted training series (device preference): one tap to resume
  const open = Object.values(A.prefs('series') ?? {}).filter(s => s && !s.finishedAt && s.pos < (s.itemIds ?? []).length).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];
  if (open) root.append(h.box('resume-row', h.el('span', '', `Serie întreruptă: ${open.title} (${open.pos + 1}/${open.itemIds.length})`), A.link('Continuă', 'practice/serie/' + encodeURIComponent(open.key), 'secondary small')));
  root.append(h.box('quick-links', A.link('Învață', 'invata', 'secondary'), A.link('Echipa', 'echipa', 'secondary'), A.link('Antrenament', 'practice', 'secondary')));
}

function nextCard(A, e, plan) {
  const { h } = A, ix = A.index(), item = ix.items.get(e.refId);
  const c = h.card(h.el('span', 'eyebrow', 'URMEAZĂ · ' + KIND_LABEL[e.kind].toUpperCase()), h.el('h2', '', entryTitle(A, e)), h.el('p', '', 'De ce: ' + e.reason));
  c.classList.add('today-next');
  if (item) c.append(h.el('small', '', 'Competență exersată: ' + (competencyNames(A, item.competencyIds) || '—') + ' · timp estimat ~' + e.minutes + ' min'));
  else c.append(h.el('small', '', 'Timp estimat ~' + e.minutes + ' min'));
  const go = () => { A.render(); window.scrollTo(0, 0); };
  const skip = h.btn('Sari peste această activitate', () => { A.todaySkip(plan.createdAt, e.kind + ':' + e.refId); go(); }, 'secondary small');
  if (item) {
    const l = e.lessonId ? ix.lessons.get(e.lessonId) : null;
    c.append(exerciseCard(h, A.exCtx({ continueLabel: 'Continuă sesiunea', onContinue: go }), item, l ? { id: l.id, rev: l.rev, packId: l.packId } : null));
    if (l && /recitește/.test(e.reason)) c.append(A.link('Recitește lecția', 'lesson/' + l.id));
  } else if (e.kind === 'lesson') {
    c.append(h.el('p', '', 'Citește lecția și rezolvă exercițiile ei. Când apeși „Marchează ca parcursă”, te întorci automat aici, la următoarea activitate.'), A.link('Deschide lecția', 'lesson/' + e.refId + '/sesiune', ''));
  } else if (e.kind === 'card') {
    const own = A.raw().personalCards[e.refId], cat = A.catalog().cards.find(x => x.id === e.refId), front = own?.front ?? cat?.front, back = own?.back ?? cat?.back;
    if (reveal === e.refId) {
      c.append(h.el('p', 'lesson-text', back ?? ''), h.box('actions', ...[['again', 'Repetă'], ['good', 'Bine'], ['easy', 'Ușor']].map(([r, n]) => h.btn(n, async () => { if (await A.rateCard(e.refId, own ? 'personal' : 'catalog', r)) { reveal = null; go(); } }, 'secondary'))));
    } else c.append(h.el('p', '', front ?? ''), h.btn('Arată răspunsul', () => { reveal = e.refId; go(); }));
  } else if (e.kind === 'simulation') { const s = ix.simulations.get(e.refId); if (s) c.append(simulationCard(h, A.exCtx(), s)); }
  else if (e.kind === 'mission') { const m = ix.missions.get(e.refId); if (m) c.append(missionCard(h, A.exCtx(), m)); }
  c.append(h.box('actions', skip));
  return c;
}

function summaryCard(A, P, skipped = 0, plan = null) {
  const { h } = A, s = P.summary, ix = A.index(), graded = s.correct + s.incorrect;
  const c = h.card(h.el('span', 'eyebrow', 'SESIUNE ÎNCHEIATĂ'), h.el('h2', '', skipped ? 'Ai ajuns la capătul planului de azi.' : 'Ai terminat planul de azi.'),
    h.el('p', '', `Activități făcute: ${P.done} din ${P.total}` + (skipped ? ` (sărite: ${skipped})` : '') + ` · aproximativ ${s.minutesDone} minute.`),
    h.el('p', '', `Răspunsuri corecte (evaluate automat): ${s.correct} · de revizuit: ${s.incorrect} · autoevaluări: ${s.selfAssessed}` + (graded ? ` · acuratețe ${pct(s.correct / graded)}.` : '.')),
    h.el('p', '', P.nextDue ? 'Următoarea recapitulare programată: ' + fmtDate(P.nextDue) + '.' : 'Nu există recapitulări programate încă.'));
  c.classList.add('today-summary');
  // today's answers per volume
  const places = itemPlaces(ix), per = new Map();
  for (const e of P.entries) { if (!e.attempt) continue; const t = places.get(e.refId)?.track?.title ?? 'Alte materiale', r = per.get(t) ?? { n: 0, ok: 0 }; r.n++; if (e.attempt.result === 'correct') r.ok++; per.set(t, r); }
  if (per.size) { c.append(h.el('h3', '', 'Azi, pe volume')); for (const [t, r] of per) c.append(h.el('small', 'section-row', `${t}: ${r.n} răspunsuri, ${r.ok} corecte`)); }
  // overall progress
  const prog = sectionProgress(A.engine().S, ix), sum = k => prog.reduce((n, v) => n + v[k], 0), mastered = [...A.engine().mastery.values()].filter(m => MASTERED.has(m.status)).length;
  if (prog.length) c.append(h.el('h3', '', 'Progres total'), h.el('p', '', `Lecții parcurse: ${sum('lessonsDone')} din ${sum('lessons')} · exerciții încercate: ${sum('tried')} din ${sum('items')} · competențe stăpânite: ${mastered} din ${A.engine().mastery.size}.`), A.progressBar(sum('items') ? sum('tried') / sum('items') * 100 : 0));
  c.append(h.el('small', '', 'Stăpânirea cere dovezi repetate în zile diferite, nu doar sesiunea de azi.'),
    h.box('actions', A.link('Continuă cu antrenament pe secțiuni', 'practice/sesiune', ''), A.link('Progres pe secțiuni', 'progress', 'secondary'), ...(skipped && plan ? [h.btn('Reia activitățile sărite', () => { A.todaySkip(plan.createdAt, null); A.render(); }, 'secondary')] : [])));
  return c;
}

export function modulesCard(A, E) {
  const { h } = A, c = h.card(h.el('h2', '', 'Module'), h.el('small', '', 'Un modul se deblochează când competențele prealabile sunt stăpânite (dovezi din încercări, nu lecții citite).'));
  if (!A.index().modules.size) c.append(h.el('p', '', 'Nu există module instalate.'));
  for (const m of A.index().modules.values()) { const av = E.avail.get(m.id); c.append(h.el('p', av.available ? '' : 'notice', (av.available ? '🔓 ' : '🔒 ') + m.title + ': ' + av.explanation)); }
  return c;
}

// ---------------------------------------------------------------- diagnostic
export function diagnosticView(A, root, moduleId) {
  const { h } = A, ix = A.index(), m = ix.modules.get(moduleId);
  if (!m) { root.append(A.empty('Modul indisponibil', 'Modulul nu există în biblioteca activă.', A.link('Astăzi', 'today'))); return; }
  root.append(h.box('crumbs', A.link('Bibliotecă', 'library', 'crumb'), A.link('Evaluări', 'progress/evaluari', 'crumb')), h.heading('Diagnostic', m.title, 'Răspunzi fără să vezi dacă ai greșit; rezultatele apar la final și rămân în Progres → Evaluări.'));
  const E = A.engine(), st = diagnosticStatus(E.S, ix, m);
  if (!st.available) { root.append(A.empty('Fără diagnostic', 'Modulul nu are itemi de diagnostic validați. Nu inventăm întrebări.')); return; }
  const acc = A.diagnosticAccess(m);
  if (!acc.open) { root.append(h.card(h.el('h2', '', 'Diagnosticul nu este disponibil încă'), h.el('p', '', '🔒 ' + acc.reason), h.el('small', '', 'Diagnosticul unui capitol se poate face după ce capitolul se deschide; capitolele se deschid pe baza dovezilor din exerciții.'))); return; }
  const begin = async () => { const rec = startDiagnostic(m, st.items, Date.now()); if (await A.commit(s => ({ ...s, diagnostics: [...s.diagnostics, rec] }), 'diagnostic')) A.render(); };
  if (!st.record) {
    root.append(h.card(h.el('p', '', `${st.items.length} întrebări evaluate automat. Nu primești feedback până la final.`),
      h.el('p', '', 'Diagnosticul nu deblochează module și nu sare peste lecții; recomandă lecții de recuperare. Răspunsurile se păstrează și contează ca dovezi cu pondere mică.'),
      ...(st.outdated ? [h.el('small', '', 'Există un diagnostic al unei revizii anterioare a modulului; nu se mai folosește pentru revizia curentă.')] : []), h.btn('Începe diagnosticul', begin)));
    return;
  }
  const rec = st.record;
  if (!st.finished) {
    root.append(h.card(h.el('p', '', `Răspunsuri înregistrate: ${st.answered.size} din ${rec.itemIds.length}. Poți întrerupe oricând; reiei de aici.`), A.progressBar(st.answered.size / rec.itemIds.length * 100)));
    const nextId = st.pending[0], item = nextId ? ix.items.get(nextId) : null;
    if (item) {
      const ctx = A.exCtx({ blind: true, continueLabel: 'Următoarea întrebare', onContinue: () => A.render(), recordAttempt: a => A.commit(s => withDiagnosticAttempt(s, rec.id, a), 'diagnostic') });
      root.append(exerciseCard(h, ctx, item, null));
    } else root.append(h.card(h.el('p', '', 'Ai răspuns la toate întrebările disponibile.'), h.btn('Finalizează și vezi raportul', async () => { if (await A.commit(s => withDiagnosticFinished(s, rec.id, Date.now()), 'diagnostic')) A.render(); })));
    return;
  }
  const r = diagnosticReport(E.S, ix, m, rec), c = h.card(h.el('h2', '', 'Raportul diagnosticului'), h.el('p', '', `Răspunsuri corecte: ${r.correct} din ${r.answered}.`));
  c.classList.add('diagnostic-report');
  for (const x of r.competencies) {
    c.append(h.el('p', '', x.name + ': ' + (x.sufficient ? `${x.correct} din ${x.answered} corecte (${pct(x.ratio)})` : `dovezi insuficiente (${x.answered} întrebări; minimum 2)`)));
    if (x.recommended.length) c.append(h.box('actions', h.el('small', '', 'Lecții de recuperare:'), ...x.recommended.map(l => A.link(l.title, 'lesson/' + l.id))));
  }
  for (const n of r.notes) c.append(h.el('small', '', n));
  c.append(h.btn('Reia diagnosticul', begin, 'secondary'));
  root.append(c);
}

// ---------------------------------------------------------------- progres pe competențe
export function masteryCard(A) {
  const { h } = A, E = A.engine(), c = h.card(h.el('h2', '', 'Stăpânirea competențelor'),
    h.el('small', '', `Reguli operaționale (euristici de calibrat, nu constante științifice): minimum ${MASTERY.minValid} încercări valide evaluate automat, ${MASTERY.minRetention} dovezi de retenție (la ≥ 1 zi), ${MASTERY.minTransfer} de transfer și media ponderată ≥ pragul modulului. Autoevaluările contează cel mult 25% și separat.`));
  c.classList.add('mastery');
  if (!E.mastery.size) c.append(h.el('p', '', 'Nu există competențe în biblioteca instalată.'));
  for (const [cid, r] of E.mastery) {
    const k = r.counts, parts = [`${k.valid} încercări valide`, `retenție ${k.retention}/${MASTERY.minRetention}`, `transfer ${k.transfer}/${MASTERY.minTransfer}`];
    if (r.mean !== null) parts.push(`medie ponderată ${pct(r.mean)} (prag ${pct(r.threshold)})`);
    if (k.selfAssessed) parts.push(`autoevaluări ${k.selfAssessed} (contribuție ${pct(r.selfShare)}, maximum 25%)`);
    c.append(h.box('competency-row', h.el('strong', '', (A.index().competencies.get(cid)?.name ?? cid) + ' — ' + r.label), h.el('small', '', parts.join(' · ')), ...(r.reasons.length ? [h.el('small', '', 'Lipsește: ' + r.reasons.join('; ') + '.')] : [])));
  }
  return c;
}

export function todayTeaser(A) {
  const { h } = A, plan = A.raw().dailyPlan, E = A.engine();
  let text = 'Deschide sesiunea de azi: recapitulări scadente, conținut nou și aplicare.';
  if (planIsCurrent(plan, E.now, A.raw().goal)) { const P = sessionProgress(plan, E.S, A.index(), E.now, E.ctx); text = P.finished ? 'Planul de azi este încheiat.' : `Ai parcurs ${P.done} din ${P.total} activități azi.`; }
  const c = h.card(h.el('span', 'eyebrow', 'ASTĂZI'), h.el('h2', '', 'Sesiunea zilnică'), h.el('p', '', text), A.link('Deschide Astăzi', 'today', ''));
  c.classList.add('today-teaser'); return c;
}
