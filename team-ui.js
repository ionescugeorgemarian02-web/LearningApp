// «Echipa»: the shift leader's team tool. Today's shift (who is present, the proposed placement), «Am un blocaj»
// (someone missing, an uncovered workstation, a stopped workstation), who knows what, workstations, training, and the
// import of the qualification matrix and the timesheet from Excel/CSV. Text only through textContent (h helpers).
// The team data lives in its own local database (team-store.js); nothing is sent anywhere.
import { readSpreadsheet, SheetError } from './xlsx.js';
import { downloadJSON } from './storage.js';
import {
  LEVELS, AUTONOMOUS, CODE_KINDS, TeamError, detectBook, guessLevels, guessCode, applyMatrix, applyRoster,
  normalizeTeam, demoTeam, isoDate, shiftOptions, expected, dayState, withDay, planFor, placementOf, withoutPerson,
  optionsFor, applyOption, coverage, trainingPlan, levelOf, setLevel, updateStation, moveStation, addPerson, addStation,
  removePerson, removeStation, activeToday, fold,
} from './team.js';
import { TeamStore } from './team-store.js';

const S = { store: null, team: null, loaded: false, loading: false, error: '', hasPrevious: false, date: isoDate(Date.now()), imp: null, busy: false };
const RISK = { critic: 'nimeni autonom', mare: 'un singur om autonom', mediu: 'sub țintă', ok: 'acoperit' };
const lvl = L => LEVELS[L] ?? LEVELS[0];
// Romanian counts: «1 post», «3 posturi», «20 de posturi»
const nr = (n, one, many) => n === 1 ? '1 ' + one : n % 100 >= 20 || (n > 0 && n % 100 === 0) ? `${n} de ${many}` : `${n} ${many}`;
const lvlText = L => `${lvl(L).sym} ${lvl(L).label}${lvl(L).iluo ? ' (' + lvl(L).iluo + ')' : ''}`;

function ensureLoaded(A) {
  if (S.loaded || S.loading) return;
  S.loading = true; S.store ??= new TeamStore();
  (async () => {
    try { S.team = await S.store.read(); S.hasPrevious = await S.store.hasPrevious(); S.error = ''; }
    catch (e) { S.team = null; S.error = e.message || String(e); }
    S.loaded = true; S.loading = false; A.render();
  })();
}
async function save(A, team, message) {
  try { S.team = await S.store.save(team); S.hasPrevious = true; if (message) A.notify(message); return true; }
  catch (e) { A.notify(e.message || String(e)); return false; }
  finally { A.render(); }
}
const people = () => S.team?.people ?? [];
const personName = id => people().find(p => p.id === id)?.name ?? '—';
const stationName = id => S.team?.stations.find(s => s.id === id)?.name ?? '—';
function currentShift(A) {
  const opts = shiftOptions(S.team, S.date), saved = A.prefs('teamShift');
  return opts.some(o => o.key === saved) ? saved : opts[0].key;
}
const shiftLabel = (A, key) => shiftOptions(S.team, S.date).find(o => o.key === key)?.label ?? 'Toată echipa';
const fmtDay = iso => new Date(iso + 'T12:00:00').toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });

function crumbs(A, ...rest) { const { h } = A; return h.box('crumbs', A.link('Echipa', 'echipa', 'crumb'), ...rest.map(t => h.el('span', 'crumb-current', t))); }
function select(h, id, label, options, value, onChange) {
  const s = h.el('select'); s.id = id;
  for (const [v, t] of options) { const o = h.el('option', '', t); o.value = v; s.append(o); }
  s.value = value; s.addEventListener('change', () => onChange(s.value));
  const l = h.el('label', '', label); l.htmlFor = id;
  return h.box('field', l, s);
}
function row(h, left, right, cls = '') { return h.box('team-row ' + cls, h.el('span', 'team-left', left), h.el('span', 'team-right', right)); }

// ---------------------------------------------------------------- «Astăzi» card
export function teamTodayCard(A) {
  const { h } = A; ensureLoaded(A);
  const c = h.card(h.el('span', 'eyebrow', 'TURA MEA'));
  c.classList.add('today-team');
  if (!S.loaded) { c.append(h.el('p', '', 'Se încarcă echipa…')); return c; }
  if (!S.team || !S.team.people.length) {
    c.append(h.el('h2', '', 'Înlocuiri rapide din calificări'), h.el('p', '', 'Încarcă matricea de calificări (și pontajul) ca să vezi cine e azi, pe cine pui unde și cine te poate scoate dintr-un blocaj.'), A.link('Deschide Echipa', 'echipa', 'secondary'));
    return c;
  }
  const shift = currentShift(A), day = dayState(S.team, S.date, shift), plan = planFor(S.team, day), cov = coverage(S.team);
  const unc = plan.uncovered.reduce((n, u) => n + u.missing, 0);
  c.append(h.el('h2', '', shiftLabel(A, shift) + ' · ' + fmtDay(S.date)),
    h.el('p', '', `Prezenți: ${day.present.length} · posturi neacoperite: ${unc} · posturi cu risc: ${cov.critical}`),
    h.box('actions', A.link('Repartizarea', 'echipa', unc ? '' : 'secondary'), A.link('Am un blocaj', 'echipa/blocaj', 'secondary')));
  return c;
}

// ---------------------------------------------------------------- router
export function teamView(A, root, sub = '') {
  const { h } = A; ensureLoaded(A);
  if (!S.loaded) { root.append(h.heading('Echipa', 'Tura mea', 'Se încarcă datele echipei…')); return; }
  const [a, b, c] = sub.split('/');
  if (a === 'import') return importView(A, root);
  if (a === 'oameni') return peopleView(A, root);
  if (!S.team || !S.team.people.length) return emptyView(A, root);
  if (a === 'prezenta') return presenceView(A, root);
  if (a === 'blocaj' && b === 'om' && c) return withoutView(A, root, c);
  if (a === 'blocaj' && b === 'post' && c) return optionsView(A, root, c);
  if (a === 'blocaj') return blockView(A, root);
  if (a === 'om' && b) return personView(A, root, b);
  if (a === 'post' && b) return stationView(A, root, b);
  if (a === 'instruire') return trainingView(A, root);
  return homeView(A, root);
}

function privacyNote(h) {
  return h.el('small', 'team-privacy', 'Datele echipei stau doar pe acest telefon, într-o bază separată: nu intră în backupul învățării și nu se trimit nicăieri. Folosește-le doar pentru organizarea turei și respectă regulile firmei despre datele colegilor.');
}

function emptyView(A, root) {
  const { h } = A;
  root.append(h.heading('Echipa', 'Tura mea', 'Cine e azi, cine ce știe și pe cine pui unde când apare un blocaj.'));
  if (S.error) root.append(h.el('p', 'notice', S.error));
  root.append(h.card(h.el('h2', '', 'Încarcă echipa'),
    h.el('p', '', 'Pasul 1: matricea de calificări (Excel sau CSV) — oamenii pe rânduri, posturile pe coloane, nivelul în celule (I/L/U/O, 1–4, X sau procente).'),
    h.el('p', '', 'Pasul 2 (opțional): pontajul lunii — aplicația află cine lucrează în fiecare zi și în ce schimb.'),
    h.box('actions', A.link('Importă din Excel', 'echipa/import', ''), h.btn('Încearcă un exemplu inventat', () => save(A, demoTeam(), 'Exemplu încărcat: 10 operatori inventați, 6 posturi.'), 'secondary'))),
  h.card(h.el('h2', '', 'Sau adaugă de mână'), h.el('p', '', 'Poți începe și fără fișier: adaugi oamenii și posturile, apoi nivelurile.'), A.link('Adaugă oameni și posturi', 'echipa/oameni', 'secondary')), privacyNote(h));
}

// ---------------------------------------------------------------- home: today's shift
function dayBar(A) {
  const { h } = A, shift = currentShift(A);
  const date = h.el('input'); date.type = 'date'; date.id = 'team-date'; date.value = S.date;
  date.addEventListener('change', () => { if (date.value) { S.date = date.value; A.render(); } });
  const dl = h.el('label', '', 'Ziua'); dl.htmlFor = 'team-date';
  const sh = select(h, 'team-shift', 'Tura', shiftOptions(S.team, S.date).map(o => [o.key, o.label]), shift, v => { A.prefs('teamShift', v); A.render(); });
  return h.box('team-daybar', h.box('field', dl, date), sh);
}

function homeView(A, root) {
  const { h } = A, shift = currentShift(A), day = dayState(S.team, S.date, shift), plan = planFor(S.team, day);
  const exp = expected(S.team, S.date, shift), cov = coverage(S.team);
  root.append(h.heading('Echipa', 'Tura mea', 'Cine e azi, pe cine pui unde și ce faci când apare un blocaj. Tu decizi; aplicația propune.'));
  const unc = plan.uncovered.reduce((n, u) => n + u.missing, 0), need = activeToday(S.team, day.off).reduce((n, s) => n + s.need, 0);
  const src = day.saved ? 'prezența bifată de tine' : exp.source === 'roster' ? 'din pontaj' : exp.source === 'crew' ? 'din schimbul trecut în matrice' : 'toată echipa (bifează cine lipsește)';
  const top = h.card(dayBar(A), h.el('p', 'team-stats', `Prezenți: ${day.present.length} · oameni necesari: ${need} · neacoperite: ${unc}`), h.el('small', '', 'Prezența: ' + src + '.'),
    h.box('actions', A.link(`Cine e azi (${day.present.length})`, 'echipa/prezenta', 'secondary'), A.link('Am un blocaj', 'echipa/blocaj', '')));
  top.classList.add('team-top');
  root.append(top);

  const pc = h.card(h.el('h2', '', 'Repartizarea propusă'));
  pc.classList.add('team-plan');
  if (!plan.slots.length) pc.append(h.el('p', '', 'Nu există posturi active. Activează posturile din lista de mai jos.'));
  for (const x of plan.slots) {
    if (!x.personId) { pc.append(row(h, stationName(x.stationId), '— neacoperit —', 'team-uncovered')); continue; }
    pc.append(row(h, stationName(x.stationId), personName(x.personId) + (x.level < AUTONOMOUS ? ' · cu sprijin' : ''), x.level < AUTONOMOUS ? 'team-support' : ''));
  }
  if (plan.free.length) pc.append(h.el('p', 'team-free', 'Rezervă (liberi): ' + plan.free.map(personName).join(', ')));
  if (plan.support.length) pc.append(h.el('small', 'notice', 'Cine lucrează „cu sprijin” are nevoie de un coleg autonom aproape.'));
  for (const u of plan.uncovered) pc.append(h.box('actions', h.el('small', '', stationName(u.stationId) + ': ' + (u.missing === 1 ? 'lipsește un om' : 'lipsesc ' + nr(u.missing, 'om', 'oameni'))), A.link('Cine poate veni', 'echipa/blocaj/post/' + u.stationId, 'secondary small')));
  pc.append(h.box('actions',
    h.btn(Object.keys(day.placed).length ? 'Fixează din nou repartizarea' : 'Fixează repartizarea', () => save(A, withDay(S.team, S.date, shift, { present: day.present, placed: placementOf(plan) }), 'Repartizarea de azi este salvată.'), 'secondary'),
    ...(Object.keys(day.placed).length ? [h.btn('Propune din nou', () => save(A, withDay(S.team, S.date, shift, { placed: {} }), 'Am refăcut propunerea.'), 'secondary')] : [])),
  h.el('small', '', 'O propunere: verifici tu siguranța, pauzele, timpul de odihnă și regulile secției.'));
  root.append(pc);

  const rc = h.card(h.el('h2', '', 'Riscuri de acoperire'), h.el('p', '', `Polivalența echipei: ${Math.round(cov.index * 100)}% · ținta: ${cov.target} oameni autonomi pe post.`));
  const risky = cov.stations.filter(r => r.risk !== 'ok');
  if (!risky.length) rc.append(h.el('p', '', 'Toate posturile active au cel puțin ' + cov.target + ' oameni autonomi.'));
  for (const r of risky.slice(0, 6)) rc.append(row(h, stationName(r.stationId), `${nr(r.auto.length, 'autonom', 'autonomi')} · ${RISK[r.risk]}`, 'team-risk-' + r.risk));
  rc.append(A.link('Ce instruire urmează', 'echipa/instruire', 'secondary'));
  root.append(rc);

  const lists = h.el('details', 'team-lists'); lists.append(h.el('summary', '', `Oamenii (${people().length}) și posturile (${S.team.stations.length})`));
  lists.append(h.el('h3', '', 'Oamenii'));
  const auto = new Map(cov.people.map(p => [p.personId, p.skills]));
  for (const p of people()) { const a = h.el('a', 'team-row team-link'); a.href = '#echipa/om/' + p.id; a.append(h.el('span', 'team-left', p.name), h.el('span', 'team-right', nr(auto.get(p.id) ?? 0, 'post', 'posturi') + (p.crew ? ' · ' + p.crew : ''))); lists.append(a); }
  lists.append(h.el('h3', '', 'Posturile (ordinea = prioritatea)'));
  const covBy = new Map(cov.stations.map(r => [r.stationId, r]));
  for (const s of S.team.stations) { const r = covBy.get(s.id), a = h.el('a', 'team-row team-link'); a.href = '#echipa/post/' + s.id; a.append(h.el('span', 'team-left', (s.critical ? '★ ' : '') + s.name), h.el('span', 'team-right', s.active ? `${nr(r?.auto.length ?? 0, 'autonom', 'autonomi')} · necesar ${s.need}` : 'inactiv')); lists.append(a); }
  lists.append(A.link('Adaugă oameni sau posturi', 'echipa/oameni', 'secondary'));
  root.append(lists);
  root.append(dataCard(A));
}

function dataCard(A) {
  const { h } = A, t = S.team, src = t.sources;
  const c = h.el('details', 'team-lists'); c.append(h.el('summary', '', 'Datele echipei (import, salvare, ștergere)'));
  c.append(h.el('p', '', 'Matrice: ' + (src.matrix ? `${src.matrix.file} · ${new Date(src.matrix.at).toLocaleDateString('ro-RO')}` : 'neimportată')));
  const days = Object.keys(t.roster).sort();
  c.append(h.el('p', '', 'Pontaj: ' + (src.roster && days.length ? `${src.roster.file} · ${days.length} zile (${days[0]} … ${days[days.length - 1]})` : 'neimportat')));
  c.append(h.box('actions', A.link('Importă calificări sau pontaj', 'echipa/import', 'secondary'),
    h.btn('Salvează echipa într-un fișier', () => downloadJSON(S.team, 'echipa-' + isoDate(Date.now()) + '.json'), 'secondary'),
    ...(S.hasPrevious ? [h.btn('Anulează ultima modificare', async () => { try { S.team = await S.store.undo(); S.hasPrevious = false; A.notify('Am revenit la versiunea anterioară.'); } catch (e) { A.notify(e.message); } A.render(); }, 'secondary')] : []),
    h.btn('Șterge datele echipei', async () => {
      if (!confirm('Ștergi toate datele echipei de pe acest telefon (oameni, calificări, pontaj, repartizări)? Nu se pot recupera decât dintr-un fișier salvat.')) return;
      try { await S.store.clear(); S.team = null; S.hasPrevious = false; A.notify('Datele echipei au fost șterse de pe telefon.'); } catch (e) { A.notify(e.message); }
      location.hash = 'echipa'; A.render();
    }, 'danger')));
  c.append(privacyNote(h));
  return c;
}

// ---------------------------------------------------------------- presence
function presenceView(A, root) {
  const { h } = A, shift = currentShift(A), day = dayState(S.team, S.date, shift), exp = expected(S.team, S.date, shift);
  root.append(crumbs(A, 'Cine e azi'), h.heading('Prezență', 'Cine e azi', shiftLabel(A, shift) + ' · ' + fmtDay(S.date) + '. Bifează cine e în tură.'));
  const chosen = new Set(day.present);
  const groups = [['În tură', exp.scheduled], ['Lucrează azi, dar tura nu reiese din pontaj', exp.unknownShift], ['Nu lucrează azi, după pontaj', exp.off], ['Fără date în pontaj pentru ziua aceasta', exp.noData]];
  const form = h.card(dayBar(A));
  for (const [title, ids] of groups) {
    if (!ids.length) continue;
    form.append(h.el('h3', '', `${title} (${ids.length})`));
    for (const id of ids) {
      const cb = h.el('input'); cb.type = 'checkbox'; cb.id = 'pr-' + id; cb.checked = chosen.has(id);
      cb.addEventListener('change', () => { if (cb.checked) chosen.add(id); else chosen.delete(id); count.textContent = `Bifați: ${chosen.size}`; });
      const l = h.el('label', 'choice team-check'); l.htmlFor = cb.id; l.append(cb, h.el('span', '', personName(id)));
      form.append(l);
    }
  }
  const count = h.el('p', 'team-stats', `Bifați: ${chosen.size}`);
  form.append(count, h.box('actions',
    h.btn('Salvează prezența', async () => { if (await save(A, withDay(S.team, S.date, shift, { present: [...chosen], placed: Object.fromEntries(Object.entries(day.placed).filter(([p]) => chosen.has(p))) }), 'Prezența de azi este salvată.')) location.hash = 'echipa'; }),
    h.btn('Bifează pe toți', () => { for (const cb of form.querySelectorAll('input[type=checkbox]')) { cb.checked = true; chosen.add(cb.id.slice(3)); } count.textContent = `Bifați: ${chosen.size}`; }, 'secondary'),
    h.btn('Debifează tot', () => { for (const cb of form.querySelectorAll('input[type=checkbox]')) cb.checked = false; chosen.clear(); count.textContent = 'Bifați: 0'; }, 'secondary')));
  root.append(form);
}

// ---------------------------------------------------------------- «Am un blocaj»
function blockView(A, root) {
  const { h } = A, shift = currentShift(A), day = dayState(S.team, S.date, shift), plan = planFor(S.team, day), placed = placementOf(plan);
  root.append(crumbs(A, 'Am un blocaj'), h.heading('Blocaj', 'Am un blocaj', 'Alege ce s-a întâmplat. Aplicația îți arată varianta cu cele mai puține mutări; tu decizi.'));
  const c1 = h.card(h.el('h2', '', 'Lipsește sau pleacă cineva'));
  if (!day.present.length) c1.append(h.el('p', '', 'Nu ai pe nimeni bifat azi.'), A.link('Bifează prezența', 'echipa/prezenta', 'secondary'));
  for (const id of day.present) { const a = h.el('a', 'team-row team-link'); a.href = '#echipa/blocaj/om/' + id; a.append(h.el('span', 'team-left', personName(id)), h.el('span', 'team-right', placed[id] ? stationName(placed[id]) : 'rezervă')); c1.append(a); }
  const c2 = h.card(h.el('h2', '', 'Un post nu are om'));
  if (!plan.uncovered.length) c2.append(h.el('p', '', 'Toate posturile active au om. Dacă un post are nevoie de încă un om, mărește numărul necesar din pagina postului.'));
  for (const u of plan.uncovered) { const a = h.el('a', 'team-row team-link team-uncovered'); a.href = '#echipa/blocaj/post/' + u.stationId; a.append(h.el('span', 'team-left', stationName(u.stationId)), h.el('span', 'team-right', u.missing === 1 ? 'lipsește un om' : `lipsesc ${nr(u.missing, 'om', 'oameni')}`)); c2.append(a); }
  const c3 = h.card(h.el('h2', '', 'Un post se oprește azi'), h.el('small', '', 'Defect, lipsă de material, schimbare de plan: oamenii lui devin liberi și sunt mutați unde e nevoie.'));
  for (const s of S.team.stations.filter(x => x.active)) {
    const isOff = day.off.includes(s.id);
    c3.append(h.box('team-row', h.el('span', 'team-left', s.name + (isOff ? ' · oprit azi' : '')), h.btn(isOff ? 'Pornește' : 'Oprește azi', () => save(A, withDay(S.team, S.date, shift, { off: isOff ? day.off.filter(x => x !== s.id) : [...day.off, s.id] }), isOff ? 'Postul lucrează din nou azi.' : 'Postul e oprit azi; repartizarea s-a refăcut.'), 'secondary small')));
  }
  root.append(c1, c2, c3);
}

function withoutView(A, root, pid) {
  const { h } = A, shift = currentShift(A), day = dayState(S.team, S.date, shift);
  if (!day.present.includes(pid)) { root.append(crumbs(A, 'Am un blocaj'), A.empty('Persoana nu e în tura de azi', 'Alege din lista celor prezenți.', A.link('Înapoi', 'echipa/blocaj'))); return; }
  const r = withoutPerson(S.team, day, pid), name = personName(pid);
  root.append(crumbs(A, 'Am un blocaj', 'Fără ' + name), h.heading('Blocaj', 'Fără ' + name, r.lostStation ? `${name} lucra pe ${stationName(r.lostStation)}.` : `${name} era în rezervă.`));
  const c = h.card(h.el('h2', '', 'Ce se schimbă'));
  if (!r.changes.length) c.append(h.el('p', '', 'Nimic de mutat: restul repartizării rămâne la fel.'));
  for (const m of r.changes) c.append(h.el('p', 'team-move', m.from && m.to ? `${personName(m.personId)}: de pe ${stationName(m.from)} pe ${stationName(m.to)}` : m.to ? `${personName(m.personId)}: intră pe ${stationName(m.to)} (era în rezervă)` : `${personName(m.personId)}: iese de pe ${stationName(m.from)} și rămâne în rezervă`));
  for (const u of r.plan.uncovered) c.append(h.el('p', 'team-uncovered-text', `Rămâne neacoperit: ${stationName(u.stationId)}` + (u.missing > 1 ? ` (lipsesc ${nr(u.missing, 'om', 'oameni')})` : '')));
  if (r.plan.uncovered.length) c.append(h.el('small', '', 'După ce aplici, îți arăt cine poate veni pe postul rămas fără om.'));
  if (r.plan.support.length) c.append(h.el('small', 'notice', 'Lucrează cu sprijin: ' + r.plan.support.map(personName).join(', ') + '. Pune lângă ei un coleg autonom.'));
  const next = r.plan.uncovered[0] ? 'echipa/blocaj/post/' + r.plan.uncovered[0].stationId : 'echipa';
  c.append(h.box('actions', h.btn('Aplică: ' + name + ' lipsește', async () => { if (await save(A, withDay(S.team, S.date, shift, { present: r.present, placed: placementOf(r.plan) }), 'Am marcat absența și am mutat oamenii.')) location.hash = next; }), A.link('Înapoi', 'echipa/blocaj', 'secondary')));
  root.append(c);
}

function optionsView(A, root, sid) {
  const { h } = A, shift = currentShift(A), day = dayState(S.team, S.date, shift);
  const st = S.team.stations.find(s => s.id === sid);
  if (!st) { root.append(A.empty('Post necunoscut', 'Postul nu mai există în listă.', A.link('Echipa', 'echipa'))); return; }
  const opts = optionsFor(S.team, day, sid), missing = planFor(S.team, day).uncovered.find(u => u.stationId === sid);
  root.append(crumbs(A, 'Am un blocaj', st.name), missing
    ? h.heading('Post fără om', st.name, 'Cine poate veni, în ordinea în care strică cel mai puțin restul turei.')
    : h.heading('Post', st.name, 'Postul are om acum. Dacă trebuie înlocuit, iată cine poate veni, în ordinea în care strică cel mai puțin restul turei.'));
  const apply = async o => { if (await save(A, applyOption(S.team, S.date, shift, day, sid, o), `${personName(o.personId)} merge pe ${st.name}.`)) location.hash = 'echipa'; };
  const inShift = opts.filter(o => o.kind !== 'other-shift'), other = opts.filter(o => o.kind === 'other-shift');
  const c = h.card(h.el('h2', '', 'Din tura de azi'));
  if (!inShift.length) c.append(h.el('p', '', 'Nimeni din tura de azi nu știe acest post.'));
  for (const o of inShift.slice(0, 8)) {
    const text = o.kind === 'free' ? `${personName(o.personId)} — liber acum · ${lvl(o.level).label}`
      : o.kind === 'support' ? `${personName(o.personId)} — liber, dar lucrează doar cu sprijin (pune lângă el un coleg autonom)`
        : `${personName(o.personId)} — de pe ${stationName(o.from)}` + (o.replacement ? `; pe ${stationName(o.from)} intră ${personName(o.replacement)} (liber)` : `; ${stationName(o.from)} rămâne fără om` + (o.lowerPriority ? ' (post cu prioritate mai mică)' : ''));
    c.append(h.box('team-option', h.el('p', '', text), h.btn(o.kind === 'chain' ? 'Mută' : 'Pune-l aici', () => apply(o), o.kind === 'free' ? '' : 'secondary small')));
  }
  root.append(c);
  const oc = h.card(h.el('h2', '', 'Știu postul, dar nu sunt în tura de azi'));
  if (!other.length) oc.append(h.el('p', '', 'Nimeni altcineva din echipă nu e autonom pe acest post.'));
  for (const o of other.slice(0, 6)) oc.append(h.el('p', '', `${personName(o.personId)} · ${lvl(o.level).label}`));
  oc.append(h.el('small', '', 'Dacă chemi pe cineva din alt schimb, respectă timpul de odihnă dintre ture și regulile de ore suplimentare (verifică la HR).'));
  root.append(oc, h.box('actions', A.link('Cine ar trebui instruit pe acest post', 'echipa/post/' + sid, 'secondary'), A.link('Înapoi', 'echipa/blocaj', 'secondary')));
}

// ---------------------------------------------------------------- people and workstations
function levelSelect(A, id, pid, sid) {
  const { h } = A;
  return select(h, id, '', LEVELS.map(L => [String(L.v), lvlText(L.v)]), String(levelOf(S.team, pid, sid)), v => save(A, setLevel(S.team, pid, sid, Number(v)), 'Nivel actualizat.'));
}

function personView(A, root, pid) {
  const { h } = A, p = people().find(x => x.id === pid);
  if (!p) { root.append(A.empty('Persoană necunoscută', 'Nu mai există în listă.', A.link('Echipa', 'echipa'))); return; }
  const known = S.team.stations.filter(s => levelOf(S.team, pid, s.id) > 0).sort((a, b) => levelOf(S.team, pid, b.id) - levelOf(S.team, pid, a.id));
  root.append(crumbs(A, p.name), h.heading('Om', p.name, p.crew ? 'Schimbul / echipa: ' + p.crew : 'Ce știe și la ce nivel.'));
  const c = h.card(h.el('h2', '', `Ce știe · autonom pe ${nr(known.filter(s => levelOf(S.team, pid, s.id) >= AUTONOMOUS).length, 'post', 'posturi')}`));
  if (!known.length) c.append(h.el('p', '', 'Nu are niciun post trecut.'));
  for (const s of known) c.append(row(h, s.name, lvlText(levelOf(S.team, pid, s.id))));
  root.append(c);
  const e = h.el('details', 'team-lists'); e.append(h.el('summary', '', 'Schimbă nivelurile'));
  for (const [i, s] of S.team.stations.entries()) { const f = levelSelect(A, 'lv-' + i, pid, s.id); f.querySelector('label').textContent = s.name; e.append(f); }
  const crew = h.el('input'); crew.id = 'crew'; crew.maxLength = 20; crew.value = p.crew; const cl = h.el('label', '', 'Schimbul / echipa (de exemplu: Sch 2)'); cl.htmlFor = 'crew';
  e.append(h.box('field', cl, crew), h.btn('Salvează schimbul', () => { const t = structuredClone(S.team); t.people.find(x => x.id === pid).crew = crew.value; save(A, normalizeTeam(t), 'Salvat.'); }, 'secondary'),
    h.btn('Șterge persoana din echipă', async () => { if (!confirm('Ștergi pe ' + p.name + ' din echipă (cu tot cu niveluri)?')) return; if (await save(A, removePerson(S.team, pid), 'Persoana a fost ștearsă.')) location.hash = 'echipa'; }, 'danger'));
  root.append(e);
}

function stationView(A, root, sid) {
  const { h } = A, st = S.team.stations.find(s => s.id === sid);
  if (!st) { root.append(A.empty('Post necunoscut', 'Postul nu mai există în listă.', A.link('Echipa', 'echipa'))); return; }
  const shift = currentShift(A), day = dayState(S.team, S.date, shift), here = new Set(day.present);
  root.append(crumbs(A, st.name), h.heading('Post', st.name, 'Cine știe postul și cum îl acoperi.'));
  const c = h.card(h.el('h2', '', 'Cine știe postul'));
  for (const L of [4, 3, 2, 1]) {
    const ids = people().filter(p => levelOf(S.team, p.id, sid) === L).map(p => p.id);
    if (!ids.length) continue;
    c.append(h.el('h3', '', lvlText(L) + ` (${ids.length})`), h.el('p', '', ids.map(id => personName(id) + (here.has(id) ? ' (azi în tură)' : '')).join(', ')));
  }
  if (!people().some(p => levelOf(S.team, p.id, sid) > 0)) c.append(h.el('p', '', 'Nimeni nu are acest post trecut în matrice.'));
  root.append(c);
  const sug = trainingPlan(S.team, { max: 50 }).filter(x => x.stationId === sid);
  if (sug.length) root.append(h.card(h.el('h2', '', 'Pe cine să instruiești aici'), ...sug.map(x => h.el('p', '', `${personName(x.personId)} — ${x.why}`))));
  const sc = h.card(h.el('h2', '', 'Setările postului'));
  sc.append(h.box('team-row', h.el('span', 'team-left', `Oameni necesari: ${st.need}`), h.box('actions', h.btn('−', () => save(A, updateStation(S.team, sid, { need: st.need - 1 }), 'Salvat.'), 'secondary small'), h.btn('+', () => save(A, updateStation(S.team, sid, { need: st.need + 1 }), 'Salvat.'), 'secondary small'))));
  const toggle = (label, key, on, msg) => { const cb = h.el('input'); cb.type = 'checkbox'; cb.id = 'st-' + key; cb.checked = on; cb.addEventListener('change', () => save(A, updateStation(S.team, sid, { [key]: cb.checked }), msg)); const l = h.el('label', 'choice team-check'); l.htmlFor = cb.id; l.append(cb, h.el('span', '', label)); return l; };
  sc.append(toggle('Prioritar (se acoperă primul când lipsesc oameni)', 'critical', st.critical, 'Salvat.'), toggle('Activ (lucrează în mod normal)', 'active', st.active, 'Salvat.'));
  sc.append(h.box('actions', h.btn('Mai sus în prioritate', () => save(A, moveStation(S.team, sid, -1), 'Ordinea s-a schimbat.'), 'secondary small'), h.btn('Mai jos', () => save(A, moveStation(S.team, sid, 1), 'Ordinea s-a schimbat.'), 'secondary small')));
  root.append(sc);
  const e = h.el('details', 'team-lists'); e.append(h.el('summary', '', 'Schimbă nivelurile pe acest post'));
  for (const [i, p] of people().entries()) { const f = levelSelect(A, 'sv-' + i, p.id, sid); f.querySelector('label').textContent = p.name; e.append(f); }
  e.append(h.btn('Șterge postul', async () => { if (!confirm('Ștergi postul „' + st.name + '” (cu tot cu nivelurile oamenilor pe el)?')) return; if (await save(A, removeStation(S.team, sid), 'Postul a fost șters.')) location.hash = 'echipa'; }, 'danger'));
  root.append(e);
}

function peopleView(A, root) {
  const { h } = A;
  root.append(crumbs(A, 'Adaugă'), h.heading('Echipa', 'Adaugă oameni și posturi', 'Pentru început fără fișier sau pentru completări. Nivelurile le pui din pagina omului sau a postului.'));
  const add = (label, id, fn, ok) => { const i = h.el('input'); i.id = id; i.maxLength = 80; const l = h.el('label', '', label); l.htmlFor = id; return h.card(h.box('field', l, i), h.btn('Adaugă', async () => { try { if (await save(A, fn(S.team ?? normalizeTeam({ format: 'learningapp.team', version: 1 }), i.value), ok)) i.value = ''; } catch (e) { A.notify(e.message); } })); };
  root.append(add('Numele persoanei', 'add-person', (t, v) => addPerson(t, v), 'Persoană adăugată.'), add('Numele postului (de exemplu: Linia 1 · Post 10)', 'add-station', (t, v) => addStation(t, v), 'Post adăugat.'));
  root.append(h.el('p', '', `În echipă: ${people().length} oameni, ${S.team?.stations.length ?? 0} posturi.`), A.link('Înapoi la Echipa', 'echipa', 'secondary'));
}

function trainingView(A, root) {
  const { h } = A, cov = coverage(S.team), plan = trainingPlan(S.team, { max: 12 });
  root.append(crumbs(A, 'Instruire'), h.heading('Instruire', 'Ce instruire urmează', 'Pe cine să instruiești, ca un blocaj să nu mai depindă de un singur om.'));
  root.append(h.card(select(h, 'team-target', 'Ținta: câți oameni autonomi vrei pe fiecare post', [1, 2, 3, 4, 5, 6].map(n => [String(n), String(n)]), String(cov.target), v => { const t = structuredClone(S.team); t.settings.target = Number(v); save(A, normalizeTeam(t), 'Ținta a fost schimbată.'); }),
    h.el('p', '', `Polivalența echipei: ${Math.round(cov.index * 100)}% · oameni care știu un singur post: ${cov.people.filter(p => p.skills === 1).length} · fără niciun post autonom: ${cov.people.filter(p => p.skills === 0).length}`),
    h.el('small', '', 'Ținta este o regulă de lucru aleasă de tine, nu un standard. Instruirea se face după procedura secției.')));
  const c = h.card(h.el('h2', '', 'Propuneri'));
  if (!plan.length) c.append(h.el('p', '', 'Toate posturile active ating ținta. Poți ridica ținta sau poți instrui pe cineva ca formator (nivelul O).'));
  for (const x of plan) c.append(h.box('team-option', h.el('p', '', `${stationName(x.stationId)} (${RISK[x.risk]}): ${personName(x.personId)}`), h.el('small', '', `De la „${lvl(x.from).label}” la „autonom”, pentru că ${x.why}.`)));
  root.append(c);
}

// ---------------------------------------------------------------- import
function importView(A, root) {
  const { h } = A, imp = S.imp;
  root.append(crumbs(A, 'Import'), h.heading('Import', 'Importă din Excel', 'Matricea de calificări sau pontajul (.xlsx sau .csv). Fișierul se citește pe telefon, fără internet; nu se trimite nicăieri.'));
  const input = h.el('input'); input.type = 'file'; input.id = 'team-file'; input.accept = '.xlsx,.xlsm,.csv,.txt,.json,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const label = h.el('label', '', 'Alege fișierul'); label.htmlFor = 'team-file';
  input.addEventListener('change', async () => {
    const file = input.files[0]; if (!file) return;
    input.disabled = true;
    try {
      if (/\.json$/i.test(file.name)) {
        const team = normalizeTeam(JSON.parse(await file.text()));
        if (S.team && !confirm('Înlocuiești echipa de pe telefon cu cea din fișier? Versiunea de acum rămâne pentru „Anulează ultima modificare”.')) return;
        if (await save(A, team, `Echipă încărcată: ${team.people.length} oameni, ${team.stations.length} posturi.`)) { S.imp = null; location.hash = 'echipa'; }
        return;
      }
      const book = await readSpreadsheet(file);
      const { matrix, roster, kind } = detectBook(book.sheets, file.name);
      S.imp = { file: file.name, sheets: book.sheets, matrix, roster, kind, truncated: book.sheets.some(s => s.truncated) };
    } catch (e) { S.imp = null; A.notify(e instanceof SheetError || e instanceof TeamError ? e.message : 'Fișierul nu a putut fi citit: ' + (e.message || e)); }
    finally { input.disabled = false; input.value = ''; A.render(); }
  });
  root.append(h.card(h.box('field', label, input), h.el('small', '', 'Merge și o echipă salvată anterior din aplicație (fișier .json).')));
  if (!imp) { root.append(tips(h)); return; }
  if (imp.truncated) root.append(h.el('p', 'notice', 'Fișierul e foarte mare: am citit doar primele 5000 de rânduri din fiecare foaie.'));
  if (!imp.kind) { root.append(h.card(h.el('h2', '', 'Nu am recunoscut tabelul'), h.el('p', '', `În „${imp.file}” nu am găsit o matrice de calificări sau un pontaj.`)), tips(h)); return; }
  if (imp.matrix && imp.roster) root.append(h.box('actions', h.btn('Matricea de calificări', () => { imp.kind = 'matrix'; A.render(); }, imp.kind === 'matrix' ? '' : 'secondary'), h.btn('Pontajul', () => { imp.kind = 'roster'; A.render(); }, imp.kind === 'roster' ? '' : 'secondary')));
  if (imp.kind === 'matrix') matrixConfirm(A, root, imp); else rosterConfirm(A, root, imp);
}

function tips(h) {
  return h.card(h.el('h2', '', 'Ce fel de tabel recunosc'),
    h.el('p', '', 'Matricea de calificări: un rând cu numele posturilor și o coloană cu numele oamenilor; în celule nivelul (I/L/U/O, 1–4, X, procente sau bulinele ◔◑◕●). Un rând deasupra cu linia (de exemplu „Linia 1”) devine prefixul postului.'),
    h.el('p', '', 'Pontajul: un rând cu zilele (1–31 sau date) și o coloană cu numele; în celule ore, schimbul (1/2/3, S1, I/II/III) sau coduri (CO, CM…). Aplicația păstrează doar „lucrează / nu lucrează / schimbul”, nu motivul absenței.'),
    h.el('small', '', 'Fișierele .xls vechi sau cu parolă: deschide-le în Excel și salvează-le ca .xlsx (fără parolă) sau CSV.'));
}

function preview(h, names) { const n = names.length; return h.el('p', '', `${n} ${n === 1 ? 'persoană' : 'persoane'}: ` + names.slice(0, 4).join(', ') + (n > 4 ? ` … și încă ${n - 4}` : '')); }

function matrixConfirm(A, root, imp) {
  const { h } = A, f = imp.matrix;
  imp.levelMap ??= new Map([...guessLevels(f.tokens)].map(([k, g]) => [k, S.team?.settings.levelMap[k] ?? g]));
  imp.cols ??= new Set(f.stations.map(s => s.col));
  const c = h.card(h.el('h2', '', 'Matricea de calificări'), h.el('small', '', `Foaia „${f.sheetName}” · antetul pe rândul ${f.headerRow + 1}` + (f.duplicates ? ` · ${f.duplicates} rânduri repetate ignorate` : '')), preview(h, f.people.map(p => p.name)));
  c.append(h.el('h3', '', `Posturi găsite (${f.stations.length}) — debifează ce nu e post`));
  for (const s of f.stations) {
    const cb = h.el('input'); cb.type = 'checkbox'; cb.id = 'col-' + s.col; cb.checked = imp.cols.has(s.col);
    cb.addEventListener('change', () => { if (cb.checked) imp.cols.add(s.col); else imp.cols.delete(s.col); });
    const l = h.el('label', 'choice team-check'); l.htmlFor = cb.id; l.append(cb, h.el('span', '', s.name)); c.append(l);
  }
  c.append(h.el('h3', '', 'Ce înseamnă valorile din tabel'));
  for (const [k, n] of [...f.tokens].sort((a, b) => b[1] - a[1])) {
    const val = imp.levelMap.get(k);
    c.append(select(h, 'tok-' + fold(k).replace(/[^a-z0-9]/g, '_') + '-' + n, `„${k}” (de ${n} ori)`, [['', '— alege —'], ...LEVELS.map(L => [String(L.v), lvlText(L.v)])], val === null || val === undefined ? '' : String(val), v => { imp.levelMap.set(k, v === '' ? null : Number(v)); }));
  }
  c.append(h.el('small', '', 'Celulele goale înseamnă „nu știe”. Importul înlocuiește oamenii, posturile și nivelurile cu cele din fișier; setările posturilor cu același nume rămân.'));
  c.append(h.btn('Importă matricea', async () => {
    const unknown = [...imp.levelMap].filter(([, v]) => v === null || v === undefined).map(([k]) => k);
    if (unknown.length) { A.notify('Alege ce înseamnă: ' + unknown.map(k => '„' + k + '”').join(', ')); return; }
    try {
      const { team, report } = applyMatrix(S.team ?? normalizeTeam({ format: 'learningapp.team', version: 1 }), f, imp.sheets, imp.levelMap, { file: imp.file, stationCols: imp.cols });
      if (await save(A, team, `Matrice importată: ${report.people} oameni, ${report.stations} posturi` + (report.newPeople && S.team ? ` (noi: ${report.newPeople})` : '') + (report.removedPeople ? `, scoși: ${report.removedPeople}` : '') + '.')) { S.imp = null; location.hash = 'echipa'; }
    } catch (e) { A.notify(e.message || String(e)); }
  }));
  root.append(c);
}

function rosterConfirm(A, root, imp) {
  const { h } = A, f = imp.roster, now = new Date();
  imp.codeMap ??= new Map([...f.tokens.keys()].map(k => [k, S.team?.settings.codeMap[k] ?? guessCode(k)]));
  imp.month ??= f.month ?? now.getMonth() + 1; imp.year ??= f.year ?? now.getFullYear();
  const c = h.card(h.el('h2', '', 'Pontajul'), h.el('small', '', `Foaia „${f.sheetName}” · ${f.days.length} zile · antetul pe rândul ${f.headerRow + 1}`), preview(h, f.people.map(p => p.name)));
  if (!S.team?.people.length) c.append(h.el('p', 'notice', 'Importă întâi matricea de calificări: pontajul se potrivește pe oamenii din ea.'));
  if (!f.days.some(x => x.month)) c.append(h.box('team-daybar', select(h, 'r-month', 'Luna', ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'].map((m, i) => [String(i + 1), m]), String(imp.month), v => { imp.month = Number(v); }),
    select(h, 'r-year', 'Anul', [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(y => [String(y), String(y)]), String(imp.year), v => { imp.year = Number(v); })));
  c.append(h.el('h3', '', 'Ce înseamnă codurile din pontaj'));
  for (const [k, n] of [...f.tokens].sort((a, b) => b[1] - a[1])) {
    const val = imp.codeMap.get(k);
    c.append(select(h, 'code-' + fold(k).replace(/[^a-z0-9]/g, '_') + '-' + n, `„${k}” (de ${n} ori)`, [['', '— alege —'], ...Object.entries(CODE_KINDS).map(([v, t]) => [v, t])], val ?? '', v => { imp.codeMap.set(k, v || null); }));
  }
  c.append(h.el('small', '', 'Celulele goale înseamnă „nu lucrează”. Se păstrează doar dacă omul lucrează și în ce schimb, nu motivul absenței.'));
  c.append(h.btn('Importă pontajul', async () => {
    const unknown = [...imp.codeMap].filter(([, v]) => !v).map(([k]) => k);
    if (unknown.length) { A.notify('Alege ce înseamnă: ' + unknown.map(k => '„' + k + '”').join(', ')); return; }
    try {
      const { team, report } = applyRoster(S.team ?? normalizeTeam({ format: 'learningapp.team', version: 1 }), f, imp.sheets, imp.codeMap, { month: imp.month, year: imp.year, file: imp.file });
      if (await save(A, team, `Pontaj importat: ${report.matched} oameni potriviți, ${report.days} zile` + (report.unmatched ? `; ${report.unmatched} din pontaj nu sunt în matrice (nu i-am adăugat)` : '') + '.')) { S.imp = null; location.hash = 'echipa'; }
    } catch (e) { A.notify(e.message || String(e)); }
  }));
  root.append(c);
}

// test hook: lets the browser tests start from a clean module state after the database is cleared
export function resetTeamCache() { S.team = null; S.loaded = false; S.loading = false; S.imp = null; }
