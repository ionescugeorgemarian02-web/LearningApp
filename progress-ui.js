// Progress (G): one destination, four tabs. Everything is computed from recorded activity; nothing is invented.
//   #progress            Rezumat: the six distinct notions, volumes and chapters, competencies with their evidence, unlocking
//   #progress/evaluari   Evaluări: module diagnostics (results shown only after the diagnostic is finished)
//   #progress/istoric    Istoric: recent exercises, training series results (this device), focus time (not evidence)
//   #journal             Jurnal (existing screen, reached from the tab bar)
import { diagnosticReport } from './diagnostic.js';
import { itemPlaces } from './learn.js';
import { sectionProgressCard } from './train-ui.js';
import { masteryCard, modulesCard } from './today-ui.js';

const arr = x => (Array.isArray(x) ? x : []);
const RESULT = { correct: 'corect', incorrect: 'de revizuit', 'self-assessed': 'autoevaluat' };
const TABS = [['progress', 'Rezumat'], ['progress/evaluari', 'Evaluări'], ['progress/istoric', 'Istoric'], ['journal', 'Jurnal']];

export function progressTabs(A, current) {
  const { h } = A, nav = h.el('nav', 'tabs'); nav.setAttribute('aria-label', 'Secțiunile progresului');
  for (const [r, label] of TABS) { const a = h.el('a', 'tab', label); a.href = '#' + r; if (r === current) a.setAttribute('aria-current', 'page'); nav.append(a); }
  return nav;
}

export function progressView(A, root, sub) {
  const { h } = A;
  root.append(h.heading('Progres', sub === 'evaluari' ? 'Evaluări și diagnostice' : sub === 'istoric' ? 'Istoricul activității' : 'Progresul tău real', 'Calculat din răspunsurile salvate. Timpul petrecut în aplicație nu este dovadă de competență; nu există puncte, clasamente sau serii.'),
    progressTabs(A, sub ? 'progress/' + sub : 'progress'));
  if (sub === 'evaluari') return evaluations(A, root);
  if (sub === 'istoric') return history(A, root);
  root.append(A.pedagogyCard(), sectionProgressCard(A), masteryCard(A));
  const d = h.el('details', 'unlocking'); d.append(h.el('summary', '', 'Deblocarea capitolelor'), modulesCard(A, A.engine())); root.append(d);
}

function evaluations(A, root) {
  const { h } = A, S = A.engine().S, ix = A.index(), recs = [...arr(S.diagnostics)].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  root.append(h.el('p', '', 'Diagnosticele de capitol nu dau feedback după fiecare răspuns: rezultatele apar aici după ce le finalizezi. Ele nu deblochează capitole și nu sar peste lecții; recomandă lecții de recuperare.'));
  if (!recs.length) { root.append(A.empty('Niciun diagnostic', 'Diagnosticele se pornesc din pagina capitolului (Bibliotecă → volum → capitol).', A.link('Bibliotecă', 'library', ''))); return; }
  for (const r of recs) {
    const m = ix.modules.get(r.moduleId), c = h.card(h.el('h2', '', m?.title ?? r.moduleId), h.el('small', '', 'Început: ' + new Date(r.startedAt).toLocaleString('ro-RO') + (r.finishedAt ? ' · finalizat: ' + new Date(r.finishedAt).toLocaleString('ro-RO') : ' · în desfășurare')));
    if (m && r.finishedAt && r.moduleRev === m.rev) {
      const rep = diagnosticReport(S, ix, m, r);
      c.append(h.el('p', '', `Răspunsuri corecte: ${rep.correct} din ${rep.answered}.`));
      for (const x of rep.competencies) c.append(h.el('small', '', x.name + ': ' + (x.sufficient ? `${x.correct} din ${x.answered} corecte` : `dovezi insuficiente (${x.answered} întrebări)`)));
    } else if (m && r.moduleRev !== m.rev) c.append(h.el('small', 'notice', 'Diagnostic al unei revizii anterioare a capitolului; nu se mai folosește pentru revizia curentă.'));
    if (m) c.append(A.link(r.finishedAt ? 'Raportul complet' : 'Continuă diagnosticul', 'diagnostic/' + m.id, 'secondary'));
    root.append(c);
  }
}

function history(A, root) {
  const { h } = A, S = A.engine().S, ix = A.index(), places = itemPlaces(ix);
  const recent = [...arr(S.attempts)].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 30);
  const c1 = h.card(h.el('h2', '', 'Ultimele exerciții'));
  if (!recent.length) c1.append(h.el('p', '', 'Nu ai răspuns încă la niciun exercițiu.'));
  for (const a of recent) {
    const it = ix.items.get(a.itemId), p = places.get(a.itemId);
    c1.append(h.box('history-row', h.el('span', 'result ' + a.result, RESULT[a.result] ?? a.result), h.box('', h.el('p', '', (it?.prompt ?? a.itemId).slice(0, 110) + ((it?.prompt ?? '').length > 110 ? '…' : '')), h.el('small', '', new Date(a.at).toLocaleString('ro-RO') + (p?.module ? ' · ' + p.module.title : '')))));
  }
  const series = Object.values(A.prefs('series') ?? {}).filter(s => s && s.finishedAt).sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
  const c2 = h.card(h.el('h2', '', 'Sesiuni de antrenament încheiate'), h.el('small', '', 'Păstrate pe acest dispozitiv (cea mai recentă pentru fiecare tip). Rezultatele detaliate se recalculează din răspunsurile salvate.'));
  if (!series.length) c2.append(h.el('p', '', 'Nicio serie încheiată încă.'));
  for (const s of series) c2.append(A.link(`${s.title} · ${new Date(s.finishedAt).toLocaleDateString('ro-RO')}`, 'practice/serie/' + encodeURIComponent(s.key), 'list-link'));
  const d = h.el('details', 'focus-time'); d.append(h.el('summary', '', 'Timp de concentrare (cronometru)'), A.focusSummary());
  root.append(c1, c2, d);
}
