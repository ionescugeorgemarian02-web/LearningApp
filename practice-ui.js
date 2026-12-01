import {skillLabels, simulationScores, validateSimulation} from './practice.js';

const scenarioFiles = ['salariu', 'echipa'];
let resources;
let run;
let status = 'idle';

export function resetPractice() {
  run = null;
}

function readJSON(file) {
  return fetch(new URL('./simulations/' + file + '.json', import.meta.url)).then(response => {
    if (!response.ok) throw Error('Materialele de practică nu sunt disponibile.');
    return response.json();
  });
}

function load() {
  return Promise.all([
    Promise.all(scenarioFiles.map(async file => validateSimulation(await readJSON(file)))),
    readJSON('missions'),
    readJSON('rubric'),
  ]);
}

export function renderPractice({root, el, btn, card, heading, link, notify, render, state, commit, day}) {
  root.append(heading('Training', 'Exerciții practice', 'Explorează consecințele deciziilor și încearcă o misiune în viața de zi cu zi.'));
  if (status === 'idle') {
    status = 'loading';
    load().then(result => { resources = result; status = 'ready'; }, () => { status = 'error'; })
      .finally(() => { if (location.hash === '#practice') render(); });
  }
  if (status === 'loading') {
    const loading = el('p', '', 'Se încarcă exercițiile…');
    loading.setAttribute('role', 'status');
    root.append(loading);
    return;
  }
  if (status === 'error') {
    root.append(card(el('p', '', 'Materialele de practică nu au putut fi încărcate.'),
      btn('Încearcă din nou', () => { status = 'idle'; render(); })));
    return;
  }
  const [scenarios, missions, rubric] = resources;
  if (run) {
    const node = run.scenario.nodes.get(run.nodeId);
    const panel = card(el('h2', '', run.scenario.title), el('p', '', node.text));
    const previous = run.decisions.at(-1);
    if (previous) panel.append(el('p', 'notice', previous.feedback));
    for (const choice of node.choices) {
      panel.append(btn(choice.label, () => {
        run.decisions.push(choice);
        run.nodeId = choice.nextId;
        render();
        root.focus();
      }, 'option'));
    }
    if (!node.choices.length) {
      const scores = simulationScores(run.decisions);
      panel.append(el('h3', '', 'Efectele alegerilor'));
      for (const [skill, score] of Object.entries(scores)) {
        panel.append(el('p', '', skillLabels[skill] + ' ' + (score >= 0 ? '+' : '') + score));
      }
      const history = el('ol');
      for (const choice of run.decisions) history.append(el('li', '', choice.label + ' — ' + choice.feedback));
      panel.append(history);
      const form = el('form', 'practice-form');
      form.append(el('h3', '', 'Autoevaluare opțională'));
      for (const criterion of rubric.criteria) {
        const label = el('label', 'field', criterion.label + ' · ' + criterion.description);
        const select = el('select');
        select.name = criterion.id;
        const none = el('option', '', 'Alege un scor');
        none.value = '';
        select.append(none);
        for (const [index, level] of rubric.levels.entries()) {
          const option = el('option', '', level);
          option.value = index + 1;
          select.append(option);
        }
        label.append(select);
        form.append(label);
      }
      form.append(el('button', 'btn', 'Salvează rezultatul'));
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!run) return;
        const assessment = Object.fromEntries([...new FormData(form)].filter(([, value]) => value).map(([id, value]) => [id, Number(value)]));
        const result = {id: run.scenario.id, at: new Date().toISOString(), ending: node.id, scores, rubric: assessment};
        if (!await commit(current => ({...current, simulations: [...current.simulations.filter(row => row.id !== result.id), result]}))) return;
        resetPractice();
        render();
        root.focus();
        notify('Rezultatul simulării a fost salvat.');
      });
      panel.append(form);
    }
    panel.append(btn('Înapoi la exerciții', () => { resetPractice(); render(); root.focus(); }, 'secondary'));
    root.append(panel);
    return;
  }

  root.append(el('h2', '', 'Simulări'));
  for (const scenario of scenarios) {
    const done = state.simulations.some(row => row.id === scenario.id);
    root.append(card(el('h3', '', scenario.title), btn(done ? 'Reia simularea' : 'Pornește simularea', () => {
      run = {scenario, nodeId: scenario.startId, decisions: []};
      render();
      root.focus();
    })));
  }

  root.append(el('h2', '', 'Misiuni pentru astăzi'));
  for (const mission of missions) {
    const saved = state.missions.find(row => row.day === day && row.id === mission.id);
    const note = el('textarea');
    note.maxLength = 3000;
    note.value = saved?.note ?? '';
    const label = el('label', 'field', 'Notițe · ' + mission.title);
    label.append(note);
    const select = el('select');
    for (const [value, text] of [['done', 'Finalizată'], ['skipped', 'Nefinalizată']]) {
      const option = el('option', '', text);
      option.value = value;
      select.append(option);
    }
    select.value = saved?.status ?? 'skipped';
    const statusLabel = el('label', 'field', 'Stare · ' + mission.title);
    statusLabel.append(select);
    root.append(card(el('h3', '', mission.title), el('p', '', mission.text), label, statusLabel,
      btn('Salvează misiunea', async () => {
        const next = {id: mission.id, day, status: select.value, note: note.value};
        if (await commit(current => ({...current, missions: [...current.missions.filter(row => row.day !== day || row.id !== mission.id), next]}))) {
          notify('Misiune salvată.');
        }
      })));
  }
  root.append(link('Înapoi la Training', 'train'));
}
