// Guided lesson screens (G): opening screen → one step per screen → finish. Routes:
//   #lesson/<id>                     opening screen (volume, chapter, duration, objectives, progress, Start / Continue)
//   #lesson/<id>/pas/<n>             step n (0-based) · «final» = the finish step
//   …/sesiune/…                      same, opened from «Astăzi»: the finish returns to the daily session
//   #lesson/<id>/integral            the whole lesson on one page (kept from F3C/F7: notes, bookmark, references)
// Answers are saved as attempts in the progress database by the exercise component; the position in the lesson is a
// device preference. A lesson is marked completed only by the explicit button on the finish step.
import { exerciseCard, simulationCard, missionCard } from './exercise-ui.js';
import { lessonStatus } from './pedagogy.js';
import { lessonSteps, clampStep, lessonAnswers, nextLessonInVolume, lessonPlace } from './lesson-flow.js';
import { lessonAccess } from './access.js';
import { newSeries } from './train-ui.js';

const arr = x => (Array.isArray(x) ? x : []);
const RESULT = { correct: 'corect', incorrect: 'de revizuit', 'self-assessed': 'autoevaluat' };

export function lessonRoute(id, { session = false, step = null } = {}) {
  return 'lesson/' + id + (session ? '/sesiune' : '') + (step === null ? '' : '/pas/' + step);
}
export function parseLessonRoute(rest) {
  const parts = rest.split('/'), id = parts[0], session = parts.includes('sesiune'), integral = parts.includes('integral');
  const pi = parts.indexOf('pas'), step = pi >= 0 ? parts[pi + 1] ?? '0' : null;
  return { id, session, integral, step };
}

function stored(A, id) { return (A.prefs('lessonPos') ?? {})[id] ?? null; }
function remember(A, lesson, step) { const all = { ...(A.prefs('lessonPos') ?? {}) }; all[lesson.id] = { rev: lesson.rev, step }; A.prefs('lessonPos', all); }

function crumbs(A, lesson) {
  const { h } = A, { module: m, track: t } = lessonPlace(lesson, A.index());
  const row = h.box('crumbs');
  row.append(A.link('Bibliotecă', 'library', 'crumb'));
  if (t) row.append(A.link(t.title.replace(/ — .*/, ''), 'library/' + t.id, 'crumb'));
  if (m) row.append(h.el('span', 'crumb-current', m.title.replace(/ · .*/, '')));
  return row;
}

export function lessonFlowView(A, root, { id, session, step }) {
  const { h } = A, ix = A.index(), lesson = ix.lessons.get(id), S = A.engine().S;
  if (!lesson) { root.append(A.empty('Lecție indisponibilă', 'Lecția nu există în biblioteca activă.', A.link('Bibliotecă', 'library', ''))); return; }
  const acc = lessonAccess(S, ix, A.engine().avail, id);
  if (!acc.open) {
    root.append(crumbs(A, lesson), h.heading('Lecție', lesson.title, 'Capitol blocat'),
      h.card(h.el('h2', '', 'Lecția nu este încă disponibilă'), h.el('p', '', acc.reason), h.el('small', '', 'Deblocarea se bazează pe dovezi din exerciții (inclusiv recapitulări în zile diferite), nu pe lecții deschise.'),
        h.box('actions', A.link('Mergi la Astăzi', 'today', ''), A.link('Înapoi la bibliotecă', 'library'))));
    return;
  }
  const steps = lessonSteps(lesson, ix);
  if (step === null) return openingScreen(A, root, lesson, steps, session);
  const n = step === 'final' ? steps.length - 1 : clampStep(step, steps);
  remember(A, lesson, n);
  stepScreen(A, root, lesson, steps, n, session);
}

function openingScreen(A, root, lesson, steps, session) {
  const { h } = A, ix = A.index(), S = A.engine().S, st = lessonStatus(S, ix, lesson), pos = stored(A, lesson.id);
  const resumeAt = pos && pos.rev === lesson.rev ? clampStep(pos.step, steps) : 0, started = resumeAt > 0 || st.items.attempted > 0;
  root.append(crumbs(A, lesson));
  if (session) { const b = h.card(h.el('span', 'eyebrow', 'SESIUNEA DE AZI'), h.el('p', '', 'Parcurge lecția pas cu pas. La final apeși „Marchează ca parcursă și continuă sesiunea” și revii automat la următoarea activitate.'), A.link('Înapoi la sesiune', 'today', 'secondary')); b.classList.add('session-banner'); root.append(b); }
  const head = h.card(h.el('span', 'eyebrow', lesson.guideFor ? 'GHID DE CARTE' : lesson.kind === 'recap' ? 'RECAPITULARE' : 'LECȚIE'), h.el('h1', 'lesson-title', lesson.title),
    h.el('p', 'meta', `${lesson.minutes} minute · ${steps.length - 1} etape · ${arr(lesson.itemIds).length} exerciții`));
  head.classList.add('lesson-opening');
  if (arr(lesson.objectives).length) { const ul = h.el('ul', 'objectives'); for (const o of lesson.objectives) ul.append(h.el('li', '', o)); head.append(h.el('h2', '', 'Ce vei putea face'), ul); }
  if (lesson.guideFor) { const src = ix.sources.get(lesson.guideFor); if (src) head.append(h.el('p', 'notice', `Ghid pentru „${src.title}” (${arr(src.authors).join(', ')}). Cartea nu a fost citită integral: ghidul explică ideile prin descrierea editorială și prin cercetarea verificată.`)); }
  if (A.ownerOnly(lesson.packId)) head.append(h.el('small', '', 'Conținut scris cu ajutorul unui model AI, verificat automat și aprobat de tine pentru uz personal; fără recenzie academică independentă.'));
  const done = st.completed;
  head.append(h.el('p', 'status-line', done ? '✓ Lecție parcursă' : started ? `În curs: etapa ${resumeAt + 1} din ${steps.length}` : 'Neîncepută'),
    A.progressBar(steps.length ? (done ? 100 : resumeAt / (steps.length - 1) * 100) : 0),
    h.el('small', '', `Exerciții încercate: ${st.items.attempted} din ${st.items.total} · corecte: ${st.items.correct} din ${st.items.auto}`));
  const go = A.link(started && !done ? 'Continuă lecția' : done ? 'Parcurge din nou' : 'Începe lecția', lessonRoute(lesson.id, { session, step: started && !done ? resumeAt : 0 }), 'primary-cta');
  head.append(h.box('actions', go));
  root.append(head);
  const more = h.el('details', 'secondary-tools'); more.append(h.el('summary', '', 'Notițe, marcaj, surse și vederea completă'));
  more.append(h.box('actions', A.link('Vezi lecția pe o singură pagină', 'lesson/' + lesson.id + '/integral', 'secondary'), bookmarkButton(A, lesson.id)));
  root.append(more);
}

function bookmarkButton(A, id) {
  const marked = arr(A.raw().bookmarks).includes(id);
  return A.h.btn(marked ? 'Elimină marcajul' : 'Marchează lecția', async () => { if (await A.commit(s => ({ ...s, bookmarks: s.bookmarks.includes(id) ? s.bookmarks.filter(x => x !== id) : [...s.bookmarks, id] }), 'marcaj')) A.render(); }, 'secondary');
}

function stepScreen(A, root, lesson, steps, n, session) {
  const { h } = A, ix = A.index(), step = steps[n], total = steps.length;
  const to = k => { location.hash = lessonRoute(lesson.id, { session, step: k }); };
  const top = h.box('step-top', A.link('← Ieși', lessonRoute(lesson.id, { session }), 'secondary small'), h.el('span', 'step-count', `Etapa ${n + 1} din ${total}`));
  const bar = A.progressBar((n + 1) / total * 100); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(total)); bar.setAttribute('aria-valuenow', String(n + 1)); bar.setAttribute('aria-label', 'Progresul în lecție');
  const head = h.box('step-head', top, bar, h.el('span', 'eyebrow', step.label), h.el('small', 'lesson-name', lesson.title));
  root.append(head);
  const nav = (nextLabel = 'Continuă →') => h.box('step-nav', ...(n > 0 ? [h.btn('← Înapoi', () => to(n - 1), 'secondary')] : []), ...(n + 1 < total ? [h.btn(nextLabel, () => to(n + 1))] : []));
  if (step.kind === 'segment') {
    const c = h.card(h.el('h2', '', step.seg.heading || step.label), h.el('p', 'lesson-text', step.seg.body));
    if (step.seg.type === 'fiction') c.prepend(h.el('span', 'tag', 'Scenariu fictiv'));
    if (step.seg.type === 'warning') c.classList.add('step-warning');
    c.append(h.btn('Salvează ideea ca fișă', () => A.saveIdea(A.ideaCard(lesson, { heading: step.seg.heading, text: step.seg.body }, step.segIndex)), 'secondary small'));
    root.append(c, nav());
  } else if (step.kind === 'item') {
    const prev = lessonAnswers(A.engine().S, lesson, ix).get(step.item.id);
    if (prev) root.append(h.el('p', 'notice', `Ai răspuns deja (${RESULT[prev.result] ?? prev.result}). Poți răspunde din nou sau poți merge mai departe; răspunsurile anterioare rămân salvate.`));
    root.append(A.exCard(step.item, { id: lesson.id, rev: lesson.rev, packId: lesson.packId }, A.exCtx({ continueLabel: 'Continuă →', onContinue: () => to(n + 1) })));
    root.append(nav('Treci peste →'));
  } else if (step.kind === 'simulation') {
    root.append(simulationCard(A.h, A.exCtx(), step.sim), nav());
  } else if (step.kind === 'mission') {
    root.append(missionCard(A.h, A.exCtx(), step.mission), nav());
  } else finishScreen(A, root, lesson, steps, session, nav);
}

function finishScreen(A, root, lesson, steps, session, nav) {
  const { h } = A, ix = A.index(), S = A.engine().S, st = lessonStatus(S, ix, lesson), answers = lessonAnswers(S, lesson, ix);
  const wrong = [...answers.values()].filter(a => a.result === 'incorrect').map(a => ix.items.get(a.itemId)).filter(Boolean);
  const done = st.completed, c = h.card(h.el('h2', '', done ? 'Lecție parcursă' : 'Ai ajuns la finalul lecției'));
  c.classList.add('lesson-finish');
  c.append(h.el('p', '', `Exerciții încercate: ${st.items.attempted} din ${st.items.total} · corecte (evaluate automat): ${st.items.correct} din ${st.items.auto} · autoevaluări: ${st.items.selfAssessed} din ${st.items.open}.`),
    h.el('p', '', wrong.length ? `De revizuit: ${wrong.length} ${wrong.length === 1 ? 'exercițiu' : 'exerciții'}.` : st.items.attempted ? 'Niciun răspuns greșit la ultima încercare.' : 'Nu ai răspuns încă la exercițiile lecției; le poți face acum sau mai târziu, din Antrenament.'),
    h.el('small', '', 'A parcurge o lecție nu acordă o competență: stăpânirea se calculează din exerciții repetate în zile diferite.'));
  if (!done) {
    c.append(h.box('actions', h.btn(session ? 'Marchează ca parcursă și continuă sesiunea' : 'Marchează ca parcursă', async () => {
      const rec = { id: lesson.id, at: new Date().toISOString(), rev: lesson.rev };
      if (await A.commit(s => (s.completed.some(x => x.id === lesson.id) ? s : { ...s, completed: [...s.completed, rec] }), 'lecție parcursă')) {
        A.notify('Lecție înregistrată ca parcursă.');
        if (session) location.hash = 'today'; else A.render();
      }
    })));
  }
  const next = nextLessonInVolume(lesson, ix), nextOk = next && lessonAccess(S, ix, A.engine().avail, next.id).open;
  const acts = h.box('actions');
  if (session || done) acts.append(A.link('Continuă sesiunea de azi', 'today', session ? '' : 'secondary'));
  if (nextOk) acts.append(A.link('Următoarea lecție: ' + next.title, lessonRoute(next.id), 'secondary'));
  else if (next) acts.append(h.el('small', '', 'Următoarea lecție („' + next.title + '”) se deblochează după ce exersezi acest capitol.'));
  if (wrong.length) acts.append(h.btn(`Repetă exercițiile greșite (${wrong.length})`, () => { A.seriesSave(newSeries('lectie/' + lesson.id, 'Greșelile din „' + lesson.title + '”', wrong, lessonRoute(lesson.id))); location.hash = 'practice/serie/' + encodeURIComponent('lectie/' + lesson.id); }, 'secondary'));
  const place = lessonPlace(lesson, ix);
  acts.append(A.link('Înapoi la bibliotecă', place.track ? 'library/' + place.track.id : 'library', 'secondary'));
  c.append(acts);
  root.append(c, nav());
}
