// Screens for exercises, simulations, missions and self-assessment. Text is always set with textContent (via the `h` helpers).
// ctx: { state(), index, recordAttempt(attempt), saveRun(run), saveMission(row), now() }
// ctx.blind (diagnostic mode): the answer is recorded but no correctness, score or explanation is shown until the report.
import { gradeItem, selfAssess, responseProblem, buildAttempt, shuffledIndices, clozeParts, isOpen, startRun, choose, resumable, nodeOf } from './exercises.js';
import { dayKey } from './core.js';

export const TYPE_LABEL = { 'single-choice': 'Răspuns unic', 'multi-choice': 'Răspuns multiplu', 'error-spotting': 'Identificarea erorilor', ordering: 'Ordonare', matching: 'Potrivire', cloze: 'Completare', rewrite: 'Reformulare', 'open-response': 'Răspuns deschis' };
const PURPOSE = { diagnostic: 'diagnostic', practice: 'exersare', retention: 'retenție', transfer: 'transfer' };
const sel = (h, label, options, onChange) => {
  const s = h.el('select'); s.setAttribute('aria-label', label);
  for (const [v, t] of options) { const o = h.el('option', '', t); o.value = String(v); s.append(o); }
  s.addEventListener('change', () => onChange(s.value)); return s;
};

export function exerciseCard(h, ctx, item, lesson) {
  const root = h.card(); root.classList.add('exercise'); root.dataset.itemId = item.id;
  const started = ctx.now();
  const meta = [TYPE_LABEL[item.type] ?? item.type, PURPOSE[item.purpose] ?? item.purpose, 'dificultate ' + item.difficulty + '/5', ...(item.timeLimitSec ? ['timp recomandat ' + Math.ceil(item.timeLimitSec / 60) + ' min'] : [])].join(' · ');
  const feedback = h.box('feedback'); feedback.setAttribute('aria-live', 'polite');
  let r = {}, locked = false, checkButton = null;
  const inputs = [];
  const body = h.box('exercise-body');
  const lock = () => { locked = true; for (const i of inputs) i.disabled = true; if (checkButton) checkButton.disabled = true; };

  async function record(graded, response) {
    const a = buildAttempt({ item, lesson, packId: lesson?.packId ?? item.packId ?? null, response, graded, now: ctx.now(), durationSec: Math.min(86400, Math.round((ctx.now() - started) / 1000)) });
    return ctx.recordAttempt(a);
  }
  const retry = () => h.btn('Încearcă din nou', () => ctx.rerender(), 'secondary');
  const blindNote = h.box('feedback'); blindNote.setAttribute('aria-live', 'polite');
  async function finishAttempt(graded, response) {
    if (!(await record(graded, response))) { h.notify('Încercarea nu a putut fi salvată.'); (ctx.blind ? blindNote : feedback).append(retry()); return; }
    if (ctx.blind) {
      blindNote.append(h.el('p', 'notice', 'Răspuns înregistrat. Rezultatele apar în raportul de la final.'));
      if (typeof ctx.onContinue === 'function') blindNote.append(h.btn(ctx.continueLabel || 'Următoarea întrebare', () => ctx.onContinue(item.id), 'secondary'));
      return;
    }
    feedback.append(retry());
    if (typeof ctx.onContinue === 'function') feedback.append(h.btn(ctx.continueLabel || 'Următorul exercițiu', () => ctx.onContinue(item.id), 'secondary'));
  }

  if (['single-choice', 'multi-choice', 'error-spotting'].includes(item.type)) {
    const single = item.type === 'single-choice', order = shuffledIndices(item.options.length), chosen = new Set();
    r = { selected: [] };
    const group = h.el('div', 'choices'); group.setAttribute('role', single ? 'radiogroup' : 'group'); group.setAttribute('aria-label', 'Variante');
    for (const i of order) {
      const o = item.options[i], label = h.el('label', 'choice'), inp = h.el('input'); inp.type = single ? 'radio' : 'checkbox'; inp.name = item.id; inp.value = o.id;
      inp.addEventListener('change', () => { if (single) chosen.clear(); if (inp.checked) chosen.add(o.id); else chosen.delete(o.id); r.selected = [...chosen]; });
      label.append(inp, h.el('span', '', o.text)); group.append(label); inputs.push(inp);
    }
    body.append(group);
    var check = async () => {
      const p = responseProblem(item, r); if (p) { h.notify(p); return; }
      const g = gradeItem(item, r); lock();
      feedback.replaceChildren(h.el('p', 'notice', g.result === 'correct' ? 'Corect.' : 'De revizuit. Rezultat: ' + Math.round(g.score * 100) + '%.'));
      for (const o of item.options) if (r.selected.includes(o.id) || o.correct) feedback.append(h.el('p', '', (o.correct ? '✓ ' : '✗ ') + o.text + ' — ' + o.feedback));
      await finishAttempt(g, { selected: r.selected });
    };
  } else if (item.type === 'ordering') {
    let arr = shuffledIndices(item.sequence.length, Math.random, true); r = { order: arr };
    const list = h.el('ol', 'ordering');
    const draw = () => {
      list.replaceChildren();
      arr.forEach((orig, pos) => {
        const li = h.el('li', 'order-row'); li.append(h.el('span', 'order-text', item.sequence[orig]));
        const up = h.btn('▲', () => { [arr[pos - 1], arr[pos]] = [arr[pos], arr[pos - 1]]; r.order = arr; draw(); }, 'secondary'), dn = h.btn('▼', () => { [arr[pos + 1], arr[pos]] = [arr[pos], arr[pos + 1]]; r.order = arr; draw(); }, 'secondary');
        up.setAttribute('aria-label', 'Mută mai sus: ' + item.sequence[orig]); dn.setAttribute('aria-label', 'Mută mai jos: ' + item.sequence[orig]); up.disabled = locked || pos === 0; dn.disabled = locked || pos === arr.length - 1;
        li.append(up, dn); list.append(li);
      });
    };
    draw(); body.append(list);
    var check = async () => {
      const g = gradeItem(item, r); lock(); draw();
      feedback.replaceChildren(h.el('p', 'notice', g.result === 'correct' ? 'Corect.' : 'De revizuit: ' + g.detail.positionsRight + ' din ' + item.sequence.length + ' pași la locul potrivit.'), h.el('p', '', 'Ordinea corectă: ' + item.sequence.map((s, i) => (i + 1) + '. ' + s).join(' · ')), h.el('p', '', item.explanation));
      await finishAttempt(g, { order: [...r.order] });
    };
  } else if (item.type === 'matching') {
    const rightOrder = shuffledIndices(item.pairs.length, Math.random, true), picked = new Array(item.pairs.length).fill(null); r = { pairs: [] };
    const list = h.el('div', 'matching');
    item.pairs.forEach((p, l) => {
      const row = h.box('match-row', h.el('span', 'match-left', p.left));
      const s = sel(h, 'Potrivire pentru: ' + p.left, [['', 'Alege…'], ...rightOrder.map(i => [i, item.pairs[i].right])], v => { picked[l] = v === '' ? null : Number(v); r.pairs = picked.map((x, i) => (x === null ? null : [i, x])).filter(Boolean); });
      inputs.push(s); row.append(s); list.append(row);
    });
    body.append(list);
    var check = async () => {
      const p = responseProblem(item, r); if (p) { h.notify(p); return; }
      let g; try { g = gradeItem(item, r); } catch (e) { h.notify(e.message); return; }
      lock();
      feedback.replaceChildren(h.el('p', 'notice', g.result === 'correct' ? 'Corect.' : 'De revizuit: ' + g.detail.pairsRight + ' din ' + item.pairs.length + ' perechi corecte.'), ...item.pairs.map(p => h.el('p', '', p.left + ' → ' + p.right)), h.el('p', '', item.explanation));
      await finishAttempt(g, { pairs: r.pairs.map(x => [...x]) });
    };
  } else if (item.type === 'cloze') {
    r = { answers: new Array(item.blanks.length).fill('') };
    const p = h.el('p', 'cloze');
    for (const part of clozeParts(item.prompt)) {
      if (part.text !== undefined) p.append(document.createTextNode(part.text));
      else { const i = h.el('input'); i.type = 'text'; i.maxLength = 120; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Golul ' + (part.blank + 1)); i.addEventListener('input', () => { r.answers[part.blank] = i.value; }); inputs.push(i); p.append(i); }
    }
    body.append(p);
    var check = async () => {
      const pr = responseProblem(item, r); if (pr) { h.notify(pr); return; }
      const g = gradeItem(item, r); lock();
      feedback.replaceChildren(h.el('p', 'notice', g.result === 'correct' ? 'Corect.' : 'De revizuit: ' + g.detail.blanks.filter(Boolean).length + ' din ' + g.detail.blanks.length + ' goluri corecte.'), h.el('p', '', 'Variante acceptate: ' + item.blanks.map((b, i) => (i + 1) + '. ' + b.join(' / ')).join(' · ')), h.el('p', '', item.explanation));
      await finishAttempt(g, { answers: [...r.answers] });
    };
  } else if (isOpen(item)) {
    const rubric = ctx.index.rubrics.get(item.rubricId);
    const ta = h.el('textarea'); ta.maxLength = 10000; ta.rows = 6; ta.setAttribute('aria-label', 'Răspunsul tău'); inputs.push(ta);
    const stage2 = h.box('self-assess'); stage2.hidden = true;
    body.append(ta, h.el('small', '', 'Aplicația nu evaluează textul. După ce scrii, compari cu exemplele și te evaluezi singur, pe rubrică.'));
    const reveal = h.btn('Compară cu exemplele și evaluează-te', () => {
      if (!ta.value.trim()) { h.notify('Scrie mai întâi răspunsul.'); return; }
      if (!rubric) { h.notify('Rubrica acestui exercițiu lipsește din bibliotecă.'); return; }
      ta.disabled = true; reveal.hidden = true; stage2.hidden = false;
    }, 'secondary');
    const scores = new Array(rubric?.criteria.length ?? 0).fill(null);
    for (const e of item.exemplars) stage2.append(h.box('exemplar', h.el('strong', '', e.quality === 'strong' ? 'Exemplu puternic' : 'Exemplu slab'), h.el('p', '', e.text), h.el('small', '', e.commentary)));
    (rubric?.criteria ?? []).forEach((c, i) => {
      const lab = h.el('label', 'field', c.label);
      const s = sel(h, 'Nivel pentru: ' + c.label, [['', 'Alege nivelul…'], ...[...c.levels].sort((a, b) => a.score - b.score).map(l => [l.score, l.score + ' — ' + l.descriptor])], v => { scores[i] = v === '' ? null : Number(v); });
      lab.append(s); stage2.append(lab);
    });
    const save = h.btn('Salvează autoevaluarea', async () => {
      let sa; try { sa = selfAssess(item, { ...rubric }, ta.value, scores); } catch (e) { h.notify(e.message); return; }
      save.disabled = true;
      feedback.replaceChildren(h.el('p', 'notice', 'Autoevaluare salvată: ' + Math.round(sa.score * 100) + '% din punctajul rubricii. Este judecata ta, nu o evaluare automată.'));
      await finishAttempt(sa, sa.response);
    });
    stage2.append(save); body.append(reveal, stage2);
    var check = null;
  } else { body.append(h.el('p', 'notice', 'Tip de exercițiu nesuportat: ' + item.type)); var check = null; }

  root.append(h.el('small', 'exercise-meta', meta), item.type === 'cloze' ? h.el('h3', '', 'Completează golurile') : h.el('h3', '', item.prompt), body);
  if (check) { checkButton = h.btn('Verifică', check); root.append(checkButton); }
  root.append(feedback);
  if (ctx.blind) { feedback.hidden = true; root.append(blindNote); }
  return root;
}

// ---------------------------------------------------------------- simulations
export function simulationCard(h, ctx, sim) {
  const root = h.card(); root.classList.add('simulation'); root.dataset.simId = sim.id;
  const runs = ctx.state().simulationRuns.filter(r => r.simulationId === sim.id);
  const open = runs.find(r => resumable(sim, r));
  const stale = runs.some(r => r.status === 'in-progress' && !resumable(sim, r));
  let run = open ?? null, last = '';
  root.append(h.el('small', '', 'Scenariu fictiv · ' + sim.title), h.el('p', '', sim.context));
  const view = h.box('sim-view'); root.append(view);
  async function save(next) { run = next; return ctx.saveRun(next); }
  function draw() {
    view.replaceChildren();
    if (!run) {
      if (stale) view.append(h.el('p', 'notice', 'Simularea s-a modificat de la ultima parcurgere neterminată. Aceea rămâne păstrată ca istoric, dar nu mai poate fi continuată.'));
      view.append(h.btn(runs.length ? 'Începe o nouă parcurgere' : 'Începe simularea', async () => { const r = startRun(sim, { packId: sim.packId ?? null, now: ctx.now() }); if (await save(r)) draw(); }));
      if (runs.length) view.append(h.el('small', '', 'Parcurgeri anterioare: ' + runs.length + ' (' + runs.filter(r => r.status === 'finished').length + ' încheiate).'));
      return;
    }
    const node = nodeOf(sim, run);
    const vars = h.el('p', 'sim-vars'); vars.textContent = sim.variables.map(v => v.label + ': ' + run.vars[v.id]).join(' · ');
    if (sim.variables.length) view.append(vars);
    if (last) view.append(h.el('p', 'notice', last));
    view.append(h.el('p', 'lesson-text', node.text));
    if (run.status === 'finished') {
      view.append(h.el('h3', '', 'Analiza finalului'), h.el('p', 'lesson-text', node.debrief), h.btn('Reia de la început', () => { run = null; last = ''; draw(); }, 'secondary'));
      return;
    }
    node.choices.forEach((c, i) => view.append(h.btn(c.text, async () => { const before = run; const next = choose(sim, run, i, ctx.now()); last = 'Feedback: ' + c.feedback; if (!(await save(next))) { run = before; last = ''; } draw(); }, 'option')));
    view.append(h.el('small', '', 'Poți închide aplicația: parcurgerea se salvează la fiecare pas și continuă de unde ai rămas.'));
  }
  draw(); return root;
}

// ---------------------------------------------------------------- missions
export function missionCard(h, ctx, mission) {
  const root = h.card(); root.classList.add('mission'); root.dataset.missionId = mission.id;
  const today = dayKey(ctx.now()), history = ctx.state().missions.filter(m => m.id === mission.id);
  const crit = h.el('ul'); for (const c of mission.successCriteria) crit.append(h.el('li', '', c));
  const safe = h.el('ul'); for (const c of mission.safeguards) safe.append(h.el('li', '', c));
  root.append(h.el('small', '', 'Misiune practică'), h.el('h3', '', mission.title), h.el('p', 'lesson-text', mission.instructions), h.el('strong', '', 'Criterii de reușită'), crit, h.el('strong', '', 'Limite de siguranță'), safe);
  const note = h.el('textarea'); note.maxLength = 3000; note.rows = 3; note.setAttribute('aria-label', 'Notă despre misiune'); note.value = history.find(m => m.day === today)?.note ?? '';
  const mark = status => async () => { if (await ctx.saveMission({ id: mission.id, day: today, status, note: note.value.trim().slice(0, 3000), rev: mission.rev })) { h.notify(status === 'done' ? 'Misiune înregistrată ca făcută.' : 'Misiune amânată.'); ctx.rerender(); } };
  root.append(note, h.box('actions', h.btn('Am făcut-o azi', mark('done')), h.btn('O las pentru altă dată', mark('skipped'), 'secondary')));
  const done = history.filter(m => m.status === 'done');
  root.append(h.el('small', '', 'Făcută de ' + done.length + ' ori' + (done.length ? '; ultima dată: ' + done.map(m => m.day).sort().at(-1) : '') + '. Înregistrarea este declarativă: aplicația nu poate verifica ce ai făcut.'));
  return root;
}
