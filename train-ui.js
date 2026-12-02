// Training screens (F8): choose sections (volumes/chapters) and run one exercise at a time, with a result at the end;
// progress per section; one-step installation of the library published with the app.
// Text is set only through the h-helpers (textContent only, never HTML strings). `A` is the API passed by app.js.
import { sectionItems, seriesSummary, sectionProgress, itemPlaces, SECTION_KINDS } from './learn.js';

const arr = x => (Array.isArray(x) ? x : []);
const pct = x => (x == null ? '—' : Math.round(x * 100) + '%');
const COUNTS = [10, 20, 30, 50];

// ---------------------------------------------------------------- a series: one exercise per screen
export function newSeries(key, title, items, back) {
  return { key, title, itemIds: items.map(i => i.id), pos: 0, skipped: [], startedAt: new Date().toISOString(), finishedAt: null, back: back ?? 'practice' };
}

export function seriesView(A, root, s) {
  const { h } = A, ix = A.index(), ids = s.itemIds.filter(id => ix.items.has(id));
  if (!ids.length) { root.append(A.empty('Seria nu mai are exerciții', 'Exercițiile au fost scoase din bibliotecă între timp.', A.link('Antrenament', 'practice'))); return; }
  if (s.finishedAt || s.pos >= ids.length) { seriesResult(A, root, s, ids); return; }
  const it = ix.items.get(ids[s.pos]), place = itemPlaces(ix).get(it.id);
  const head = h.card(h.el('span', 'eyebrow', `EXERCIȚIUL ${s.pos + 1} DIN ${ids.length}`), h.el('h2', '', s.title),
    h.el('small', '', [place?.track?.title, place?.module?.title].filter(Boolean).join(' › ')), A.progressBar(s.pos / ids.length * 100));
  head.classList.add('series-head'); root.append(head);
  const save = patch => { A.seriesSave({ ...s, ...patch }); A.render(); window.scrollTo(0, 0); };
  const advance = extra => { const pos = s.pos + 1; save({ pos, finishedAt: pos >= ids.length ? new Date().toISOString() : null, ...extra }); };
  const lesson = place?.lesson ? { id: place.lesson.id, rev: place.lesson.rev, packId: place.lesson.packId } : null;
  root.append(A.exCard(it, lesson, A.exCtx({ continueLabel: s.pos + 1 < ids.length ? 'Următorul exercițiu →' : 'Vezi rezultatul', onContinue: () => advance() })));
  const acts = h.box('actions', h.btn('Sari peste', () => advance({ skipped: [...s.skipped, it.id] }), 'secondary'),
    h.btn('Oprește și vezi rezultatul', () => save({ finishedAt: new Date().toISOString() }), 'secondary'));
  if (place?.lesson) acts.append(A.link('Recitește lecția', 'lesson/' + place.lesson.id, 'secondary'));
  root.append(h.card(h.el('small', '', 'Răspunzi, citești explicația, apoi treci automat la următorul exercițiu. Răspunsurile se salvează imediat; poți închide aplicația și reiei de aici.'), acts));
}

function seriesResult(A, root, s, ids) {
  const { h } = A, r = seriesSummary(A.engine().S, A.index(), { itemIds: ids, startedAt: s.startedAt, skipped: s.skipped });
  const minutes = Math.max(1, Math.round((Date.parse(s.finishedAt ?? new Date().toISOString()) - Date.parse(s.startedAt)) / 60000));
  const c = h.card(h.el('span', 'eyebrow', 'SESIUNE ÎNCHEIATĂ'), h.el('h2', '', s.title),
    h.el('p', '', `Ai răspuns la ${r.answered} din ${r.total} exerciții` + (r.skipped ? ` (sărite: ${r.skipped})` : '') + ` în aproximativ ${minutes} min.`),
    h.el('p', '', `Corecte: ${r.correct} · de revizuit: ${r.incorrect} · scrise, autoevaluate: ${r.selfAssessed}.`),
    h.el('p', '', 'Acuratețe la exercițiile evaluate automat: ' + pct(r.accuracy) + '.'), A.progressBar(r.accuracy == null ? 0 : r.accuracy * 100));
  c.classList.add('series-result');
  if (r.bySection.length) {
    c.append(h.el('h3', '', 'Pe secțiuni'));
    for (const x of r.bySection) c.append(h.box('section-row', h.el('span', '', (x.volume ? x.volume.replace(/ — .*/, '') + ' › ' : '') + x.title), h.el('small', '', `${x.answered} răspunsuri · ${x.graded ? x.correct + ' din ' + x.graded + ' corecte' : 'doar autoevaluări'}`)));
  }
  c.append(h.el('small', '', 'Răspunsurile intră automat în recapitulările din „Astăzi” și în calculul stăpânirii competențelor. Rezultatul unei singure sesiuni nu înseamnă stăpânire.'));
  const acts = h.box('actions');
  if (r.wrongIds.length) acts.append(h.btn(`Repetă greșelile (${r.wrongIds.length})`, () => { const items = r.wrongIds.map(id => A.index().items.get(id)).filter(Boolean); A.seriesSave(newSeries(s.key, s.title.replace(/ — greșeli$/, '') + ' — greșeli', items, s.back)); A.render(); window.scrollTo(0, 0); }));
  acts.append(h.btn('Încă o serie', () => { A.seriesSave(null, s.key); A.render(); window.scrollTo(0, 0); }, 'secondary'), A.link('Alege alte secțiuni', 'practice/sesiune', 'secondary'), A.link('Progres pe secțiuni', 'progress', 'secondary'));
  c.append(acts); root.append(c);
}

// ---------------------------------------------------------------- choose the sections to train
export function sectionChooser(A, root) {
  const { h } = A, ix = A.index(), S = A.engine().S, prog = sectionProgress(S, ix);
  root.append(h.el('h2', '', 'Sesiune pe secțiuni'), h.el('p', '', 'Bifează volumele sau capitolele pe care vrei să le exersezi, alege tipul și numărul de exerciții. Exercițiile vin pe rând, amestecate între secțiuni: întâi cele neîncercate, apoi cele greșite.'));
  if (!prog.length) { root.append(A.empty('Biblioteca nu este instalată', 'Instalează biblioteca din Acasă sau din Setări.', A.link('Acasă', 'home'))); return; }
  const last = A.prefs('sections') ?? {}, chosen = new Set(arr(last.moduleIds)), boxes = [];
  const form = h.card();
  for (const v of prog) {
    const d = h.el('details', 'volume-pick'); d.open = v.chapters.some(c => chosen.has(c.id));
    const all = h.el('input'); all.type = 'checkbox'; all.setAttribute('aria-label', 'Tot ' + v.title);
    const sum = h.el('summary', ''); const lab = h.el('label', 'pick-volume'); lab.append(all, h.el('span', '', v.title)); sum.append(lab);
    d.append(sum, h.el('small', '', `${v.tried} din ${v.items} exerciții încercate · ${v.lessonsDone} din ${v.lessons} lecții parcurse`));
    const mine = [];
    for (const c of v.chapters) {
      if (!c.items) continue;
      const acc = A.chapterAccess(c.id), cb = h.el('input'); cb.type = 'checkbox'; cb.value = c.id; cb.checked = chosen.has(c.id) && acc.selectable; cb.disabled = !acc.selectable;
      const row = h.el('label', 'pick-chapter' + (acc.selectable ? '' : ' locked'));
      const name = h.box('pick-name', h.el('span', '', (acc.selectable ? '' : '🔒 ') + c.title));
      if (!acc.selectable) name.append(h.el('small', '', 'Blocat: ' + acc.reason));
      else if (acc.partial) name.append(h.el('small', '', 'Capitol încă blocat: doar exercițiile pe care le-ai început deja.'));
      row.append(cb, name, h.el('small', '', ` ${c.tried}/${c.items}`));
      cb.addEventListener('change', () => { all.checked = mine.length > 0 && mine.every(x => x.checked); });
      if (acc.selectable) mine.push(cb); boxes.push(cb); d.append(row);
    }
    all.checked = mine.length > 0 && mine.every(x => x.checked); all.disabled = !mine.length;
    all.addEventListener('change', () => { for (const x of mine) x.checked = all.checked; d.open = true; });
    all.addEventListener('click', e => e.stopPropagation());
    form.append(d);
  }
  const kind = h.el('select'); kind.setAttribute('aria-label', 'Tipul exercițiilor');
  for (const [k, label] of Object.entries(SECTION_KINDS)) { const o = h.el('option', '', label); o.value = k; o.selected = (last.kind ?? 'toate') === k; kind.append(o); }
  const count = h.el('select'); count.setAttribute('aria-label', 'Numărul de exerciții');
  for (const n of COUNTS) { const o = h.el('option', '', n + ' exerciții'); o.value = String(n); o.selected = (last.limit ?? 20) === n; count.append(o); }
  form.append(h.box('field', h.el('span', '', 'Ce exersezi'), kind), h.box('field', h.el('span', '', 'Câte exerciții'), count));
  form.append(h.box('actions', h.btn('Începe sesiunea', () => {
    const moduleIds = boxes.filter(b => b.checked && !b.disabled).map(b => b.value);
    if (!moduleIds.length) { h.notify('Bifează cel puțin un capitol sau un volum.'); return; }
    const opts = { moduleIds, kind: kind.value, limit: Number(count.value) };
    A.prefs('sections', opts);
    const items = A.openItems(sectionItems(A.engine().S, ix, { ...opts, limit: 500 })).slice(0, opts.limit);
    if (!items.length) { h.notify('Nu există exerciții pentru alegerea făcută (de exemplu, nu ai greșeli în aceste capitole). Alege „Toate exercițiile”.'); return; }
    A.seriesSave(newSeries('sectiuni', 'Antrenament: ' + (moduleIds.length === 1 ? ix.modules.get(moduleIds[0]).title : moduleIds.length + ' capitole'), items, 'practice/sesiune'));
    location.hash = 'practice/serie/sectiuni';
  }), h.btn('Bifează tot ce e deschis', () => { for (const b of boxes) b.checked = !b.disabled; for (const x of form.querySelectorAll('.pick-volume input')) x.checked = true; }, 'secondary')));
  root.append(form);
}

// ---------------------------------------------------------------- progress per section (Progress screen)
export function sectionProgressCard(A) {
  const { h } = A, prog = sectionProgress(A.engine().S, A.index());
  const c = h.card(h.el('h2', '', 'Progres pe secțiuni'), h.el('small', '', '„Încercate” = exerciții la care ai răspuns cel puțin o dată; „corecte” = ultimul răspuns corect sau autoevaluat. Calculat din răspunsurile salvate.'));
  c.classList.add('section-progress');
  if (!prog.length) { c.append(h.el('p', '', 'Biblioteca nu este instalată.')); return c; }
  for (const v of prog) {
    const d = h.el('details', 'volume-progress'); d.append(h.el('summary', '', `${v.title} — ${v.tried}/${v.items} exerciții · ${v.lessonsDone}/${v.lessons} lecții`));
    d.append(A.progressBar(v.items ? v.tried / v.items * 100 : 0));
    for (const ch of v.chapters) d.append(h.box('section-row', h.el('span', '', ch.title), h.el('small', '', `lecții ${ch.lessonsDone}/${ch.lessons} · exerciții încercate ${ch.tried}/${ch.items} · corecte ${ch.right}`), A.progressBar(ch.items ? ch.tried / ch.items * 100 : 0)));
    c.append(d);
  }
  c.append(h.box('actions', A.link('Antrenează secțiunile alese', 'practice/sesiune', '')));
  return c;
}

// ---------------------------------------------------------------- installing the library (G)
// Two sources, never mixed up:
//  • a library FILE kept by the owner (packs labelled «private»: personal use, not for public distribution) — the default;
//  • packs served with the app, installed from the site ONLY when they are labelled «public» (none at the moment).
// Either way the owner's approval for personal use is applied on the device, the pack is re-validated and installed through
// the existing importer; progress is never touched.
export function installCard(A, { status, installFromSite, installFromFile, compact = false }) {
  const { h } = A;
  const update = status?.needed?.length && status.needed.every(p => p.installed);
  const c = h.card(h.el('span', 'eyebrow', update ? 'ACTUALIZARE DISPONIBILĂ' : 'BIBLIOTECA LEARNINGAPP'), h.el('h2', '', update ? `Versiuni noi pentru ${status.needed.length} volume` : 'Instalează biblioteca'));
  c.classList.add('bundle-card');
  if (!compact) c.append(h.el('p', '', 'Biblioteca are șase volume: învățare, gândire critică, comunicare (cu Elocvența), negociere, leadership și excelență operațională. După instalare începi direct din „Astăzi”.'));
  c.append(h.el('p', 'notice', 'Ce instalezi: materiale scrise cu ajutorul unui model AI, cu surse academice verificate (rezumate și date de catalog), fără recenzie academică independentă. Cărțile nu au fost citite integral; ghidurile o spun explicit. Instalând, le aprobi pentru studiul tău personal. Progresul tău nu se modifică.'));
  const name = h.el('input'); name.maxLength = 120; name.autocomplete = 'name'; name.value = A.prefs('ownerName') ?? ''; name.setAttribute('aria-label', 'Numele tău pentru instalare');
  c.append(h.box('field', h.el('span', '', 'Numele tău (apare în aprobarea înregistrată pe acest telefon)'), name));
  const needName = () => { if (!name.value.trim()) { h.notify('Scrie-ți numele: aprobarea pentru uz personal se înregistrează pe numele tău.'); name.focus(); return null; } A.prefs('ownerName', name.value.trim()); return name.value.trim(); };
  if (status?.needed?.length) {
    const go = h.btn(update ? 'Actualizează' : 'Instalează și începe', async () => { const n = needName(); if (!n) return; go.disabled = true; go.textContent = 'Se instalează…'; if (!(await installFromSite(n))) { go.disabled = false; go.textContent = 'Încearcă din nou'; } });
    c.append(h.box('actions', go));
  }
  const file = h.el('input'); file.type = 'file'; file.accept = '.json,application/json'; file.setAttribute('aria-label', 'Fișierul bibliotecii');
  file.addEventListener('change', async () => { const f = file.files?.[0]; if (!f) return; const n = needName(); if (!n) { file.value = ''; return; } file.disabled = true; try { await installFromFile(f, n); } finally { file.value = ''; file.disabled = false; } });
  c.append(h.box('field', h.el('span', '', 'Fișierul bibliotecii (learningapp-biblioteca.json sau un volum)'), file),
    h.el('small', '', 'Volumele sunt marcate pentru uz personal, de aceea nu sunt publicate pe site: fișierul îl primești separat și îl păstrezi tu (de exemplu, în Google Drive). Se instalează o singură dată pe fiecare dispozitiv.'));
  return c;
}
