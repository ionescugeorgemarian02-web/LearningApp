import {renderPersonalDeck} from './personal-deck.js';
import {activeWeek, availableCards, mistakesFor, nextLesson} from './study-plan.js';
import {normalizeSearch, readerTools} from './reader.js';
import {renderPractice, resetPractice} from './practice-ui.js';
import {skillLabels} from './practice.js';
import {blankLearning, createSession, diagnosticItems, dueQuestions, evaluateAnswer, lessonItems, rateCard, resumeLessonSession, sessionDuration, validateLearning} from './engine.js';
import {topics,goals,blankState,validateState,validateCatalog,metrics,dayKey,scheduleReview} from './core.js';
import {initializeData, updateState, updateLearning, downloadJSON, addCatalog} from './storage.js';
import {renderSettings} from './settings.js';
const $=s=>document.querySelector(s),root=$('#main');
let learning = blankLearning(), learningSession = null, savingLearning = false, cardDraft = '';
let state=blankState(), catalog=validateCatalog({version:1,modules:[],sources:[],lessons:[],cards:[]}), bundled=catalog, ready=false, libraryError='', timerStart=null,timerAccum=0, toastId, lessonSession=null, reviewId=null,revealed=false;
const icons={home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',library:'M4 4h6v16H4z M14 4h6v16h-6z M6 8h2 M16 8h2',train:'M12 2v3 M12 19v3 M2 12h3 M19 12h3 M6 6l2 2 M16 16l2 2 M6 18l2-2 M16 8l2-2 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',progress:'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',journal:'M5 3h14v18H5z M9 7h6 M9 11h6 M9 15h4',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',check:'M4 12l5 5L20 6'};
function el(tag,cls='',text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function icon(name){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','nav-icon');svg.setAttribute('aria-hidden','true');p.setAttribute('d',icons[name]||icons.library);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.65');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.append(p);return svg;}
function box(cls,...children){const d=el('div',cls);d.append(...children);return d;}
function btn(text,fn,kind=''){const b=el('button','btn '+kind,text);b.type='button';b.addEventListener('click',fn);return b;}
function link(text,route,kind='secondary'){const a=el('a','btn '+kind,text);a.href='#'+route;return a;}
function heading(k,title,sub){return box('heading',el('span','eyebrow',k),el('h1','',title),el('p','',sub));}
function card(...children){return box('card',...children);}
function empty(title,body,action){return box('card empty',icon('library'),el('h2','',title),el('p','',body),...(action?[action]:[]));}
function notify(msg){$('#toast').textContent=msg;clearTimeout(toastId);toastId=setTimeout(()=>$('#toast').textContent='',6000);}
async function commit(change) {
  try {
    const previousTheme = state.theme;
    state = await updateState(change);
    if (state.theme !== previousTheme) syncTheme();
    return true;
  } catch (error) {
    notify(error.name === 'QuotaExceededError' ? 'Spațiul de stocare este plin.' : 'Nu s-au salvat datele: ' + error.message);
    return false;
  }
}

function syncTheme() {
  try { localStorage.setItem('learningapp.theme', state.theme); } catch { /* IndexedDB is authoritative. */ }
  applyTheme();
  for (const choice of document.querySelectorAll('[data-theme-choice]')) {
    choice.setAttribute('aria-pressed', String(choice.dataset.themeChoice === state.theme));
  }
}
const themeNames = {midnight: 'Midnight', obsidian: 'Obsidian', aurora: 'Aurora'};
function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const toggle = $('#theme-shortcut');
  toggle.setAttribute('aria-label', 'Schimbă tema. Tema curentă: ' + themeNames[state.theme]);
  toggle.title = themeNames[state.theme];
  $('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
function route(){const v=location.hash.slice(1)||'home';return v.startsWith('lesson/')?v:['home','library','train','progress','settings','journal','profile','quiz','diagnostic','practice','mistakes','deck'].includes(v)?v:'home';}
const nav = [['home','Astăzi'],['library','Bibliotecă'],['profile','Profil']];
function buildNav(){for(const id of ['desktop-nav','mobile-nav']){const node=document.getElementById(id);node.replaceChildren();for(const [r,label] of nav){const a=el('a','nav-item');a.href='#'+r;a.append(icon(r),el('span','',label));if(route()===r||(route().startsWith('lesson/')&&r==='library')||(['journal','progress','settings'].includes(route())&&r==='profile')||(['train','quiz','diagnostic','practice','mistakes','deck'].includes(route())&&r==='home'))a.setAttribute('aria-current','page');node.append(a);}}}
function stat(label,value,i){return card(icon(i),el('strong','stat',String(value)),el('small','',label));}
function progressBar(n){const bar=box('bar',el('span'));bar.firstChild.style.width=Math.max(0,Math.min(100,n))+'%';return bar;}
function starterButton(update = false) {
  const button = btn(update ? 'Completează traseul de start' : 'Încarcă lecția de test', async () => {
    button.disabled = true;
    try {
      const response = await fetch('./content/demo.json');
      if (!response.ok) throw Error('Traseul de start nu este disponibil.');
      useCatalog(await addCatalog(validateCatalog(await response.json()), bundled));
      if (route() === 'library' || route() === 'home') {
        render();
        root.focus();
      }
      notify('Traseul de start este disponibil în bibliotecă.');
    } catch (error) {
      notify(error.message);
      button.disabled = false;
    }
  });
  return button;
}

function libraryEmpty() {
  if (!ready) return empty('Se încarcă biblioteca', 'Verificăm conținutul disponibil pe dispozitiv.');
  const manage = link('Gestionează biblioteca', 'settings');
  const actions = catalog.modules.length || catalog.sources.length ? manage : box('actions', starterButton(), manage);
  return empty('Biblioteca este pregătită', 'Încearcă traseul de start cu trei lecții scurte sau importă un catalog din Setări.', actions);
}

function recommendedModules() {
  const match = module => state.topics.some(topic => normalizeSearch(module.title + ' ' + module.description).includes(normalizeSearch(topic)));
  return [...catalog.modules].sort((a, b) => Number(match(b)) - Number(match(a)));
}

function onboarding() {
  const dialog = el('dialog', 'onboarding');
  const title = el('h2', '', 'Configurează planul tău');
  title.id = 'onboarding-title';
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.addEventListener('cancel', event => event.preventDefault());

  const form = el('form');
  const time = el('fieldset');
  time.append(el('legend', '', 'Câte minute pe zi vrei să înveți?'));
  for (const minutes of [...new Set([10, 20, 30, state.goal])].sort((a, b) => a - b)) {
    const input = el('input');
    input.type = 'radio';
    input.name = 'goal';
    input.value = minutes;
    input.checked = state.goal === minutes;
    const label = el('label', 'choice');
    label.append(input, document.createTextNode(minutes + ' minute'));
    time.append(label);
  }

  const interests = el('fieldset');
  interests.append(el('legend', '', 'Domenii de interes (opțional)'));
  for (const topic of topics) {
    const input = el('input');
    input.type = 'checkbox';
    input.name = 'topics';
    input.value = topic;
    const label = el('label', 'choice');
    label.append(input, document.createTextNode(topic));
    interests.append(label);
  }

  const submit = el('button', 'btn', 'Salvează planul');
  form.append(time, interests, submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = new FormData(form);
    submit.disabled = true;
    if (!await commit(current => ({...current, onboardDone: true, goal: Number(data.get('goal')), topics: data.getAll('topics')}))) { submit.disabled = false; return; }
    dialog.close();
    dialog.remove();
    render();
    root.focus();
  });
  dialog.append(title, form);
  document.body.append(dialog);
  dialog.showModal();
}

function skillsCard() {
  const panel = card(el('h2', '', 'Progres competențe'));
  const answered = Object.values(learning.questions);
  if (answered.length) panel.append(el('p', '', 'Ultimul răspuns corect la ' + answered.filter(row => row.correct).length + ' din ' + answered.length + ' întrebări.'));
  if (state.simulations.length) {
    const scores = {};
    for (const result of state.simulations) {
      for (const [id, score] of Object.entries(result.scores)) scores[id] = (scores[id] ?? 0) + score;
    }
    panel.append(el('p', '', 'Rezultate din simulări: ' + Object.entries(scores).map(([id, score]) => skillLabels[id] + ' ' + (score >= 0 ? '+' : '') + score).join(', ') + '.'));
  }
  if (!answered.length && !state.simulations.length) panel.append(el('p', '', 'Exercițiile de evaluare vor apărea aici după ce le parcurgi.'));
  return panel;
}
function allStudyQuestions() {
  return [...catalog.lessons.flatMap(lessonItems), ...diagnosticItems];
}

function readyQuestions() {
  const studied = new Set(state.completed.map(row => row.id));
  const items = catalog.lessons.filter(lesson => studied.has(lesson.id)).flatMap(lessonItems);
  return dueQuestions([...items, ...(state.diagnosticDone ? diagnosticItems.filter(item => Object.hasOwn(learning.questions, item.key)) : [])], learning);
}

function dailyPlan(next, resumed) {
  const list = el('ul', 'study-plan');
  function add(name, description, target, action) {
    const row = el('li', 'plan-row');
    row.append(box('', el('h3', '', name), el('p', '', description)), link(action, target));
    list.append(row);
  }
  if (next) add(resumed ? 'Continuă lecția' : 'Următoarea lecție', next.title + ' · ' + next.minutes + ' min', 'lesson/' + next.id, resumed ? 'Continuă' : 'Deschide lecția');
  else if (!catalog.lessons.length) add('Lecții scurte', 'Încarcă traseul de test din Bibliotecă.', 'library', 'Vezi biblioteca');
  const reviews = readyQuestions().length;
  const cards = availableCards(catalog, state, learning).length;
  const mistakes = mistakesFor(allStudyQuestions(), learning).length;
  if (mistakes) add('Corectează greșelile', mistakes + (mistakes === 1 ? ' întrebare de reluat' : ' întrebări de reluat'), 'mistakes', 'Reexersează');
  if (reviews || cards) add('Recapitulare', reviews + ' întrebări și ' + cards + ' fișe disponibile', 'train', 'Recapitulează');
  add('Exersare practică', 'Alege o simulare sau o misiune de astăzi.', 'practice', 'Vezi exercițiile');
  return card(el('h2', '', 'Planul de astăzi'), list);
}

function weekCard() {
  const days = activeWeek(state);
  const count = days.filter(day => day.active).length;
  const list = el('ul', 'activity-days');
  const names = new Intl.DateTimeFormat('ro-RO', {weekday:'short'});
  const dates = new Intl.DateTimeFormat('ro-RO', {weekday:'long', day:'numeric', month:'long'});
  for (const day of days) {
    const item = el('li', day.active ? 'active-day' : '');
    if (day.today) item.setAttribute('aria-current', 'date');
    const text = el('span', '', names.format(day.date));
    text.setAttribute('aria-hidden', 'true');
    const label = el('span', 'visually-hidden', dates.format(day.date) + (day.active ? ', activitate înregistrată' : ', fără activitate'));
    item.append(text, label);
    list.append(item);
  }
  return card(el('h2', '', 'Ritm săptămânal'), el('p', '', count + (count === 1 ? ' zi activă' : ' zile active') + ' în această săptămână.'), list);
}

function home() {
  const recommended = recommendedModules();
  const byModule = new Map(recommended.map((module, index) => [module.id, index]));
  const ordered = [...catalog.lessons].sort((a, b) => byModule.get(a.moduleId) - byModule.get(b.moduleId));
  const {lesson: next, resumed} = nextLesson(ordered, state);
  const m = metrics(state);
  const minutes = Math.floor(m.todaySeconds / 60);
  const percent = Math.min(100, Math.round(m.todaySeconds / (state.goal * 60) * 100));
  const done = ordered.filter(lesson => state.completed.some(item => item.id === lesson.id)).length;
  const ring = box('ring', box('ring-inner', el('strong', '', percent + '%'), el('small', '', 'Obiectiv zilnic')));
  ring.style.setProperty('--percent', percent + '%');
  ring.setAttribute('role', 'img');
  ring.setAttribute('aria-label', 'Obiectiv zilnic ' + percent + ' la sută');
  root.append(
    heading('Astăzi', 'Bun venit la LearningApp!', state.topics.length ? 'Interese: ' + state.topics.join(', ') : 'Obiectiv: ' + state.goal + ' min/zi.'),
    box('hero', box('', el('h2', '', 'Obiectivul tău de azi'),
      el('p', '', minutes + ' din ' + state.goal + ' minute înregistrate.'),
      link(resumed ? 'Continuă lecția' : 'Începe sesiune', next ? 'lesson/' + next.id : 'train', '')), ring),
    box('stats', stat('Zile consecutive', m.streak, 'train'), stat('Lecții parcurse', done, 'check'),
      stat('Minute studiate', Math.floor(m.totalSeconds / 60), 'clock')),
    dailyPlan(next, resumed), weekCard(), skillsCard(),
  );
  if (!state.diagnosticDone) root.append(card(el('h2', '', 'Autoevaluare opțională'),
    el('p', '', 'Cinci întrebări despre obiceiurile de învățare.'),
    box('actions', link('Începe diagnosticul', 'diagnostic'), btn('Omite diagnosticul', async () => {
      if (await commit(current => ({...current, diagnosticDone:true}))) render();
    }, 'secondary'))));
  root.append(el('h2', '', 'Traseul tău'),
    ordered.length ? moduleCards(recommended.slice(0, 4)) : libraryEmpty(),
    box('grid two',
      card(el('h3', '', 'Jurnal de reflecție'), link('Deschide jurnalul', 'journal')),
      card(el('h3', '', 'Analiza progresului'), link('Vezi progresul', 'progress'))));
}

function moduleCards(modules, query = '', selection = null) {
  const grid = el('ul', 'grid two catalog-list');
  for (const module of modules) {
    const lessons = catalog.lessons.filter(lesson => lesson.moduleId === module.id);
    const done = lessons.filter(lesson => state.completed.some(item => item.id === lesson.id)).length;
    const panel = el('li', 'card');
    panel.append(icon('library'), el('h3', '', module.title), el('p', '', module.description),
      el('small', '', done + ' / ' + lessons.length + ' lecții'), progressBar(lessons.length ? done / lessons.length * 100 : 0));
    const showAll = !query || normalizeSearch(module.title + ' ' + module.description).includes(query);
    for (const lesson of lessons) {
      if ((selection && !selection.has(lesson.id)) || (!showAll && !normalizeSearch(lesson.title).includes(query))) continue;
      const marked = state.bookmarks.includes(lesson.id);
      const label = lesson.title + (marked ? ' · Marcată' : '');
      panel.append(link(label, 'lesson/' + lesson.id));
    }
    grid.append(panel);
  }
  return grid;
}

function library() {
  root.append(heading('Bibliotecă', 'Cursuri și surse', 'Caută în catalogul de pe dispozitiv.'),
    box('stats', stat('Module', catalog.modules.length, 'library'), stat('Lecții', catalog.lessons.length, 'check'), stat('Surse', catalog.sources.length, 'library')));
  if (!catalog.modules.length && !catalog.sources.length) {
    root.append(libraryEmpty());
    return;
  }
  if (catalog.lessons.some(lesson => lesson.id === 'demo-open-questions') &&
      !catalog.lessons.some(lesson => lesson.id === 'demo-feedback')) {
    root.append(card(el('h2', '', 'Traseul tău de start are lecții noi'), starterButton(true)));
  }
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Caută un curs, o lecție sau o sursă';
  const label = el('label', 'field', 'Caută în bibliotecă');
  label.append(search);
  const view = el('select');
  for (const [value, name] of [['all','Toate materialele'], ['saved','Salvate'], ['todo','De parcurs'], ['done','Parcurse']]) {
    const option = el('option', '', name);
    option.value = value;
    view.append(option);
  }
  const viewLabel = el('label', 'field', 'Filtrează biblioteca');
  viewLabel.append(view);
  const results = el('div', 'catalog-results');
  const count = el('p', 'muted');
  count.setAttribute('role', 'status');
  function filter() {
    const query = normalizeSearch(search.value);
    const completed = new Set(state.completed.map(row => row.id));
    const saved = new Set(state.bookmarks);
    const selection = view.value === 'all' ? null : new Set(catalog.lessons.filter(lesson => ({
      saved: saved.has(lesson.id), todo: !completed.has(lesson.id), done: completed.has(lesson.id),
    })[view.value]).map(lesson => lesson.id));
    const rows = recommendedModules().filter(module => {
      const match = normalizeSearch(module.title + ' ' + module.description).includes(query);
      const lessons = catalog.lessons.filter(lesson => lesson.moduleId === module.id && (!selection || selection.has(lesson.id)));
      return (match && (!selection || lessons.length > 0)) || lessons.some(lesson => normalizeSearch(lesson.title).includes(query));
    });
    const sources = selection ? [] : catalog.sources.filter(source => normalizeSearch(source.title + ' ' + source.author).includes(query));
    count.textContent = query || selection ? rows.length + ' module, ' + sources.length + ' surse.' : '';
    results.replaceChildren();
    if (rows.length) results.append(moduleCards(rows, query, selection));
    if (sources.length) results.append(el('h2', '', 'Surse bibliografice'));
    for (const source of sources) {
      const panel = card(el('h3', '', source.title), el('p', '', source.author), el('small', '', 'Licență: ' + source.license));
      if (source.url) {
        const a = el('a', 'btn secondary', 'Deschide sursa');
        a.href = source.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        panel.append(a);
      }
      results.append(panel);
    }
    if (!rows.length && !sources.length) results.append(empty(view.value === 'saved' && !query ? 'Nicio lecție salvată' : 'Nu s-au găsit rezultate.', view.value === 'saved' && !query ? 'Marchează o lecție ca să o regăsești aici.' : 'Schimbă termenul căutat sau filtrul.'));
  }
  search.addEventListener('input', filter);
  view.addEventListener('change', filter);
  filter();
  root.append(box('grid two', label, viewLabel), count, results);
}
function progress(){const m=metrics(state);const days=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);days.push({date:d,seconds:state.sessions.filter(s=>dayKey(s.at)===dayKey(d)).reduce((a,s)=>a+s.seconds,0)});}const max=Math.max(state.goal*60,...days.map(d=>d.seconds));const week=box('week');for(const d of days){const bar=box('week-track',el('span'));bar.firstChild.style.height=d.seconds/max*100+'%';week.append(box('week-day',el('span','',Math.floor(d.seconds/60)+'m'),bar,el('span','',d.date.toLocaleDateString('ro-RO',{weekday:'short'}))));}root.append(heading('Statistici','Progresul tău','Indicatori calculați exclusiv din activitatea înregistrată.'),box('stats',stat('Minute totale',Math.floor(m.totalSeconds/60),'clock'),stat('Sesiuni',state.sessions.length,'train'),stat('Reflecții',state.journal.length,'journal')),card(el('h2','','Ultimele 7 zile'),week,el('p','','Minute de concentrare salvate; nu reprezintă o măsură a competenței.')),card(el('h2','','Activitate recentă'),...(state.sessions.length?[...state.sessions].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,10).map(s=>el('p','',new Date(s.at).toLocaleString('ro-RO')+' · '+Math.floor(s.seconds/60)+' min '+s.seconds%60+' sec')):[el('p','','Nu există sesiuni salvate.')])))}
function seconds() {
  return Math.floor((timerAccum + (timerStart === null ? 0 : Date.now() - timerStart)) / 1000);
}
function updateClock() {
  const timer = $('#timer');
  const duration = seconds();
  if (timer) timer.textContent = String(Math.floor(duration / 60)).padStart(2, '0') + ':' + String(duration % 60).padStart(2, '0');
}
function train() {
  const timer = el('div', 'timer', '00:00');
  timer.id = 'timer';
  const save = btn('Salvează sesiunea', async () => {
    const duration = Math.min(86400, seconds());
    if (!duration) { notify('Pornește mai întâi cronometrul.'); return; }
    save.disabled = true;
    const at = new Date().toISOString();
    if (await commit(current => ({...current, sessions: [...current.sessions, {at, seconds: duration}]}))) {
      timerStart = null;
      timerAccum = 0;
      render();
      notify('Sesiune salvată.');
    } else save.disabled = false;
  }, 'secondary');
  root.append(heading('Training', 'Sesiune de concentrare', 'Cronometrează studiul sau practica și salvează sesiunea pentru a o include în progres.'),
    card(timer, box('actions', btn(timerStart === null ? 'Pornește' : 'Pauză', () => {
      if (timerStart === null) timerStart = Date.now();
      else { timerAccum += Date.now() - timerStart; timerStart = null; }
      render();
    }), save, btn('Resetează', () => { timerStart = null; timerAccum = 0; render(); }, 'secondary'))),
    box('actions', link('Deschide jurnalul','journal'), link('Simulări și misiuni','practice')));
  updateClock();
  const items = readyQuestions();
  const mistakes = mistakesFor(allStudyQuestions(), learning);
  const practice = box('actions', link('Fișele mele', 'deck'));
  if (items.length) practice.append(link('Exersează întrebările (' + items.length + ')', 'quiz'));
  if (mistakes.length) practice.append(link('Reexersează greșelile (' + mistakes.length + ')', 'mistakes'));
  root.append(practice, el('h2', '', 'Recapitulare spațiată'));
  const due = availableCards(catalog, state, learning);
  if (!due.length) {
    root.append(empty('Nicio fișă disponibilă', 'Fișele devin active după parcurgerea lecțiilor asociate.'));
    return;
  }
  const keyOf = item => item.kind + ':' + item.id;
  const review = due.find(item => keyOf(item) === reviewId) ?? due[0];
  if (reviewId !== keyOf(review)) { reviewId = keyOf(review); revealed = false; }
  const panel = card(el('small', '', due.length + ' fișe disponibile'), el('h3', '', review.front));
  if (revealed) {
    panel.append(el('p', 'lesson-text', review.back), box('actions', ...
      [['again','Repetă'], ['good','Bine'], ['easy','Ușor']].map(([rating, label]) => btn(label, async () => {
        if (await saveLearning(current => {
          if (review.kind === 'catalog') {
            return {...current, cards: {...current.cards, [review.id]: rateCard(current, state.reviews, review.id, rating)}};
          }
          if (!Object.hasOwn(current.personalCards, review.id)) return current;
          const previous = current.personalCards[review.id];
          const scheduled = scheduleReview(review.id, previous.review, rating);
          return {...current, personalCards: {...current.personalCards, [review.id]:{...previous, review:scheduled}}};
        })) {
          revealed = false;
          reviewId = null;
          render();
        }
      }, 'secondary'))));
  } else panel.append(btn('Arată răspunsul', () => { revealed = true; render(); }));
  root.append(panel);
}

function journal() {
  const input = el('textarea');
  input.id = 'journal-input';
  input.maxLength = 10000;
  input.placeholder = 'Ce am observat? Ce aș face diferit?';
  const label = el('label', '', 'Reflecția ta');
  label.htmlFor = input.id;
  const save = btn('Salvează reflecția', async () => {
    const text = input.value.trim();
    if (!text) { notify('Scrie mai întâi o reflecție.'); return; }
    save.disabled = true;
    const entry = {id: crypto.randomUUID(), at: new Date().toISOString(), text};
    if (await commit(current => ({...current, journal: [entry, ...current.journal]}))) {
      render();
      notify('Reflecție salvată.');
    } else save.disabled = false;
  });
  root.append(heading('Reflecție', 'Jurnal personal', 'Intrările rămân pe dispozitivul tău.'), card(box('field', label, input), save));
  if (!state.journal.length) root.append(empty('Jurnalul este gol', 'Prima ta reflecție va apărea aici.'));
  for (const entry of state.journal) {
    root.append(card(el('small', '', new Date(entry.at).toLocaleString('ro-RO')), el('p', 'journal-text', entry.text),
      btn('Șterge', async () => {
        if (confirm('Ștergi această reflecție?') &&
            await commit(current => ({...current, journal: current.journal.filter(row => row.id !== entry.id)}))) render();
      }, 'danger')));
  }
}

function useCatalog(value) {
  catalog = value ?? bundled;
  lessonSession = learningSession = null;
  reviewId = null;
  revealed = false;
}

function applyData(data) {
  state = validateState(data.state);
  learning = validateLearning(data.learning);
  cardDraft = '';
  useCatalog(data.catalog);
  resetPractice();
  syncTheme();
}

function settings() {
  renderSettings({
    root, el, btn, card, box, heading, state, themeNames, commit, notify, bundled, offlineStatus,
    useCatalog(value) {
      if (value === 'download') { downloadJSON(catalog, 'learningapp-catalog.json'); return; }
      useCatalog(value);
      render();
    },
    restore(data, reset) {
      applyData(data);
      timerStart = null;
      timerAccum = 0;
      if (reset) location.hash = 'home';
      render();
      if (!state.onboardDone) onboarding();
    },
  });
}
async function saveLearning(next) {
  if (savingLearning) return false;
  savingLearning = true;
  try {
    learning = await updateLearning(next);
    return true;
  } catch (error) {
    notify('Recapitularea nu a putut fi salvată: ' + error.message);
    return false;
  } finally {
    savingLearning = false;
  }
}

function quizCard(session) {
  const item = session.items[session.index];
  const panel = card(el('p', '', 'Întrebarea ' + (session.index + 1) + ' din ' + session.items.length),
    el('h2', '', item.prompt));
  for (const [index, option] of item.options.entries()) {
    const choice = btn(option.text, async () => {
      const nextAnswer = {key:item.key, correct:option.correct};
      const answers = session.answers ? [...session.answers, nextAnswer] : null;
      if (!await saveLearning(current => {
        const questions = {...current.questions, [item.key]: evaluateAnswer(item, index, current.questions[item.key])};
        if (!answers || session.retake) return {...current, questions};
        const old = Object.hasOwn(current.checkpoints, session.id) ? current.checkpoints[session.id] : [];
        const extendsSameQuiz = old.length > answers.length && answers.every((row, i) => row.key === old[i].key);
        return {...current, questions, checkpoints:{...current.checkpoints, [session.id]: extendsSameQuiz ? old : answers}};
      })) return;
      if (answers) session.answers = answers;
      session.selected = index;
      session.score += Number(option.correct);
      render();
      $('#quiz-feedback')?.focus();
    }, 'option');
    choice.disabled = session.selected !== null;
    choice.setAttribute('aria-pressed', String(session.selected === index));
    panel.append(choice);
  }
  if (session.selected !== null) {
    const option = item.options[session.selected];
    const feedback = el('p', 'notice', (option.correct ? 'Corect. +1 punct. ' : 'Greșit. 0 puncte. ') + option.feedback);
    feedback.id = 'quiz-feedback';
    feedback.tabIndex = -1;
    panel.append(feedback, btn('Continuă', () => {
      session.index++;
      session.selected = null;
      render();
      root.focus();
    }));
  }
  return panel;
}

async function finishQuiz(session, {lessonId, diagnostic = false} = {}) {
  if (session.saving || session.saved) return;
  session.saving = true;
  const at = new Date().toISOString();
  const seconds = sessionDuration(session.startedAt);
  const saved = await commit(current => ({
    ...current,
    diagnosticDone: current.diagnosticDone || diagnostic,
    sessions: [...current.sessions, {at, seconds}],
    completed: lessonId && !current.completed.some(row => row.id === lessonId) ?
      [...current.completed, {id: lessonId, at}] : current.completed,
  }));
  session.saving = false;
  if (!saved) return;
  session.saved = true;
  render();
  notify('Sesiune salvată.');
}

function quizEnd(session, options) {
  const panel = card(el('h2', '', 'Rezultat'),
    el('p', '', 'Răspunsuri corecte: ' + session.score + ' / ' + session.items.length + '.'));
  if (!session.saved) panel.append(btn('Salvează sesiunea', () => finishQuiz(session, options)));
  else panel.append(link('Înapoi la Astăzi', 'home'));
  return panel;
}

function quizScreen(kind) {
  const diagnostic = kind === 'diagnostic';
  const mistakes = kind === 'mistakes';
  const title = diagnostic ? 'Diagnostic inițial' : mistakes ? 'Exersează greșelile' : 'Recapitulare întrebări';
  root.append(heading('Training', title, 'Răspunde în ritmul tău. Poți continua după orice răspuns.'));
  if (!ready) return;
  if (learningSession?.kind !== kind) {
    const items = diagnostic ? diagnosticItems : mistakes ? mistakesFor(allStudyQuestions(), learning) : readyQuestions();
    learningSession = {...createSession(items.slice(0, 8)), kind};
  }
  const session = learningSession;
  if (!session.items.length) {
    root.append(empty('Nicio întrebare disponibilă', mistakes ?
      'Ultimele răspunsuri greșite vor apărea aici.' : 'Întrebările apar după parcurgerea unei lecții.'));
  } else root.append(session.index < session.items.length ? quizCard(session) : quizEnd(session, {diagnostic}));
}

function personalDeck() {
  const draft = cardDraft;
  cardDraft = '';
  renderPersonalDeck({root, el, btn, card, heading, link, notify, learning, saveLearning, render, draft});
}

function rememberLesson() {
  const id = route().startsWith('lesson/') ? route().slice(7) : null;
  if (id && id !== state.recentLesson && catalog.lessons.some(lesson => lesson.id === id)) {
    commit(current => ({...current, recentLesson:id}));
  }
}

function lesson(id) {
  const lesson = catalog.lessons.find(item => item.id === id);
  if (!lesson) {
    root.append(empty('Lecție indisponibilă', 'Lecția nu există în catalogul activ.', link('Bibliotecă', 'library')));
    return;
  }
  const completed = state.completed.some(row => row.id === id);
  if (lessonSession?.id !== id) {
    const checkpoint = Object.hasOwn(learning.checkpoints, id) ? learning.checkpoints[id] : [];
    lessonSession = {...resumeLessonSession(lesson, checkpoint), id, saved:completed};
    if (completed) lessonSession.index = lessonSession.items.length;
  }
  const session = lessonSession;
  const [tools, notes] = readerTools({lesson,state,el,btn,card,commit, createCard(text) {
    cardDraft = text.slice(0, 5000);
    location.hash = 'deck';
  }});
  root.append(heading('Lecție', lesson.title, 'Durată estimată: ' + lesson.minutes + ' min'), link('Înapoi la bibliotecă', 'library'), tools);
  const language = lesson.language ?? 'ro';
  if (language.split('-')[0] !== 'ro') {
    let name = language;
    try { name = new Intl.DisplayNames(['ro'], {type:'language'}).of(language); } catch { /* Display the language tag on older browsers. */ }
    root.append(el('p', 'notice', 'Traducerea în română nu este disponibilă. Limba materialului: ' + name + '.'));
  }
  for (const section of lesson.sections) {
    const text = card(el('h2', '', section.heading), el('p', 'lesson-text', section.text));
    text.lang = language;
    root.append(text);
  }
  if (session.index < session.items.length) root.append(quizCard(session));
  else if (session.items.length) {
    if (completed && session.saved && !session.retake) {
      root.append(card(el('h2', '', 'Lecție parcursă'), btn('Reia quizul', () => {
        lessonSession = {...resumeLessonSession(lesson, []), id, retake:true};
        render();
        root.focus();
      }, 'secondary')));
    } else root.append(quizEnd(session, {lessonId: id}));
  }
  else {
    const done = state.completed.some(row => row.id === id);
    const mark = btn(done ? 'Parcursă' : 'Marchează ca parcursă', () => finishQuiz(session, {lessonId: id}));
    mark.disabled = done;
    root.append(mark);
  }
  const refs = card(el('h2', '', 'Referințe'));
  for (const reference of lesson.references) {
    const source = catalog.sources.find(item => item.id === reference.sourceId);
    refs.append(el('p', '', source.author + ' — ' + source.title + ' · ' + reference.locator));
  }
  root.append(notes, refs);
}
function profile() {
  root.append(heading('Cont local', 'Profil', 'Preferințele și activitatea ta pe acest dispozitiv.'),
    box('grid two',
      card(el('h2', '', 'Progres'), link('Vezi progresul', 'progress')),
      card(el('h2', '', 'Setări'), link('Deschide setările', 'settings')),
      card(el('h2', '', 'Jurnal'), link('Deschide jurnalul', 'journal'))));
}
function render(){buildNav();root.replaceChildren();if(libraryError)root.append(el('p','notice',libraryError));const r=route();if(r.startsWith('lesson/'))lesson(r.slice(7));else ({home,library,train,progress,settings,journal,profile,deck:personalDeck,mistakes:() => quizScreen('mistakes'),quiz:() => quizScreen('quiz'),diagnostic:() => quizScreen('diagnostic'),practice:() => renderPractice({root,el,btn,card,heading,link,notify,render,state,commit,day:dayKey(Date.now())})}[r]||home)();}
let workerReady = false;
let storageReady = false;
let offlineCheck = 0;

function offlineStatus() {
  if (!('serviceWorker' in navigator)) return 'Browserul nu poate pregăti accesul offline.';
  if (workerReady && storageReady) return 'Offline pregătit';
  if (!storageReady && ready) return 'Stocarea locală nu este disponibilă în acest browser.';
  return 'Offline în pregătire. Dacă ai actualizat aplicația, închide și redeschide fila.';
}

async function checkOffline() {
  const requestId = ++offlineCheck;
  const controller = navigator.serviceWorker?.controller;
  const available = controller ? await new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = available => {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(available);
    };
    const timeout = setTimeout(() => finish(false), 1500);
    channel.port1.onmessage = event => finish(event.data === true);
    try { controller.postMessage('learningapp-offline-check', [channel.port2]); }
    catch { channel.port2.close(); finish(false); }
  }) : false;
  if (requestId !== offlineCheck) return;
  workerReady = available;
  const indicator = $('#offline-status');
  if (indicator) indicator.textContent = offlineStatus();
}

function connectivity(){$('#connection').textContent=navigator.onLine?'● Online':'○ Offline';}
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();root.focus();});
try {
  const cachedTheme = localStorage.getItem('learningapp.theme');
  if (Object.hasOwn(themeNames, cachedTheme)) state.theme = cachedTheme;
} catch { /* IndexedDB also stores the theme. */ }
applyTheme();
let displayedDay;
function updateDay() {
  const now = new Date();
  const day = dayKey(now);
  if (day === displayedDay) return;
  displayedDay = day;
  $('#date-label').textContent = now.toLocaleDateString('ro-RO', {weekday:'long', day:'numeric', month:'long'});
  if (ready && ['home', 'progress', 'train'].includes(route())) render();
}
updateDay();
$('#theme-shortcut').addEventListener('click', () => {
  const names = Object.keys(themeNames);
  commit(current => ({...current, theme: names[(names.indexOf(current.theme) + 1) % names.length]}));
});
window.addEventListener('online', connectivity);
window.addEventListener('offline', connectivity);
window.addEventListener('hashchange', () => {
  root.classList.remove('reader-background');
  if (route() !== 'practice') resetPractice();
  if (!['quiz','diagnostic','mistakes'].includes(route())) learningSession = null;
  if (!route().startsWith('lesson/')) lessonSession = null;
  if (ready) { render(); rememberLesson(); }
  root.focus();
  window.scrollTo(0,0);
});
setInterval(updateClock, 250);
setInterval(updateDay, 5000);
window.addEventListener('focus', updateDay);
connectivity();
buildNav();
const loading = el('p', '', 'Se încarcă LearningApp…');
loading.setAttribute('role', 'status');
root.append(loading);

async function initialize() {
  try {
    const response = await fetch('./content/catalog.json');
    if (!response.ok) throw Error('Catalogul implicit nu a putut fi încărcat.');
    bundled = validateCatalog(await response.json());
  } catch (error) { libraryError = error.message; }
  catalog = bundled;
  let initialized = false;
  try {
    const data = await initializeData();
    applyData(data);
    if (data.catalog) libraryError = '';
    if (data.warning) notify(data.warning);
    initialized = true;
    storageReady = true;
  } catch (error) {
    libraryError = 'Stocarea locală nu este disponibilă: ' + error.message;
  }
  ready = true;
  render();
  if (storageReady) rememberLesson();
  if (initialized && !state.onboardDone) onboarding();
}
initialize();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', checkOffline);
  checkOffline();
  navigator.serviceWorker.register('./sw.js').catch(() => notify('Modul offline nu a putut fi activat.'));
}
