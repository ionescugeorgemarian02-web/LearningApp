import {normalizeSearch, readerTools, stopSpeech} from './reader.js';
import {renderPractice, resetPractice} from './practice-ui.js';
import {skillLabels} from './practice.js';
import {blankLearning, createSession, diagnosticItems, dueQuestions, evaluateAnswer, lessonItems, rateCard, sessionDuration} from './engine.js';
import {topics,goals,blankState,validateState,validateCatalog,metrics,dayKey,dueCards} from './core.js';
import {readState,writeState,readCatalog,saveCatalog,clearCatalog,parseFile,downloadJSON,readLearning,writeLearning} from './storage.js';
const $=s=>document.querySelector(s),root=$('#main');
const initial=readState();let learning = blankLearning(), learningSession = null, savingLearning = false;
let state=initial.state, catalog=validateCatalog({version:1,modules:[],sources:[],lessons:[],cards:[]}), bundled=catalog, ready=false, libraryError='', timerStart=null,timerAccum=0, toastId, lessonSession=null, reviewId=null,revealed=false;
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
function commit(next){try{if(typeof next==='function')next=next(state);writeState(next);state=next;applyTheme();return true;}catch(e){notify('Nu s-au salvat datele: '+e.message);return false;}}
const themeNames = {midnight: 'Midnight', obsidian: 'Obsidian', aurora: 'Aurora'};
function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const toggle = $('#theme-shortcut');
  toggle.setAttribute('aria-label', 'Schimbă tema. Tema curentă: ' + themeNames[state.theme]);
  toggle.title = themeNames[state.theme];
  $('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
function route(){const v=location.hash.slice(1)||'home';return v.startsWith('lesson/')?v:['home','library','train','progress','settings','journal','profile','quiz','diagnostic','practice'].includes(v)?v:'home';}
const nav = [['home','Astăzi'],['library','Bibliotecă'],['profile','Profil']];
function buildNav(){for(const id of ['desktop-nav','mobile-nav']){const node=document.getElementById(id);node.replaceChildren();for(const [r,label] of nav){const a=el('a','nav-item');a.href='#'+r;a.append(icon(r),el('span','',label));if(route()===r||(route().startsWith('lesson/')&&r==='library')||(['journal','progress','settings'].includes(route())&&r==='profile')||(['train','quiz','diagnostic','practice'].includes(route())&&r==='home'))a.setAttribute('aria-current','page');node.append(a);}}}
function stat(label,value,i){return card(icon(i),el('strong','stat',String(value)),el('small','',label));}
function progressBar(n){const bar=box('bar',el('span'));bar.firstChild.style.width=Math.max(0,Math.min(100,n))+'%';return bar;}
function libraryEmpty(){return empty(ready?'Biblioteca este pregătită':'Se încarcă biblioteca',ready?'Nu există lecții publicate. Conținutul va fi adăugat după audit. Poți importa un pachet valid din setări.':'Verificăm conținutul disponibil pe dispozitiv.',ready?link('Gestionează biblioteca','settings'):null);}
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
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    if (!commit({...state, onboardDone: true, goal: Number(data.get('goal')), topics: data.getAll('topics')})) return;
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
  panel.append(link('Simulări și misiuni', 'practice'));
  return panel;
}
function home(){const recommended = recommendedModules();
const firstLesson = recommended.map(module => catalog.lessons.find(lesson => lesson.moduleId === module.id)).find(Boolean);
const m=metrics(state),p=Math.round(m.todaySeconds/(state.goal*60)*100),done=catalog.lessons.filter(l=>state.completed.some(x=>x.id===l.id)).length;const ring=box('ring',box('ring-inner',el('strong','',Math.min(p,100)+'%'),el('small','','Obiectiv zilnic')));ring.style.setProperty('--percent',Math.min(p,100)+'%');ring.setAttribute('role','img');ring.setAttribute('aria-label','Obiectiv zilnic '+p+' la sută');
root.append(heading('Astăzi','Bun venit la LearningApp!', state.topics.length ? 'Interese: ' + state.topics.join(', ') : 'Obiectiv: ' + state.goal + ' min/zi.'),box('hero',box('',el('span','eyebrow','FOCUS / ASTĂZI'),el('h2','','Antrenamentul tău începe aici'),el('p','',Math.floor(m.todaySeconds/60)+' din '+state.goal+' minute de concentrare înregistrate.'),link('Începe sesiune', firstLesson ? 'lesson/' + firstLesson.id : 'train','')),ring),box('stats',stat('Zile consecutive',m.streak,'train'),stat('Lecții parcurse',done,'check'),stat('Minute studiate',Math.floor(m.totalSeconds/60),'clock')),skillsCard(),...(!state.diagnosticDone ? [card(el('h2','','Autoevaluare opțională'), el('p','','Cinci întrebări despre obiceiurile de învățare.'), link('Începe diagnosticul','diagnostic'), btn('Omite diagnosticul', () => { if (commit({...state, diagnosticDone: true})) render(); }, 'secondary'))] : []),box('section-title',el('h2','','Traseul tău')),catalog.lessons.length?moduleCards(recommended.slice(0,4)):libraryEmpty(),box('grid two',card(icon('journal'),el('h3','','Jurnal de reflecție'),el('p','','Documentează deciziile și observațiile tale.'),link('Deschide jurnalul','journal')),card(icon('progress'),el('h3','','Analiza progresului'),el('p','','Urmărește efortul real, fără punctaje inventate.'),link('Vezi progresul','progress'))));}
function moduleCards(modules, query = '') {
  const grid = el('ul', 'grid two catalog-list');
  for (const module of modules) {
    const lessons = catalog.lessons.filter(lesson => lesson.moduleId === module.id);
    const done = lessons.filter(lesson => state.completed.some(item => item.id === lesson.id)).length;
    const panel = el('li', 'card');
    panel.append(icon('library'), el('h3', '', module.title), el('p', '', module.description),
      el('small', '', done + ' / ' + lessons.length + ' lecții'), progressBar(lessons.length ? done / lessons.length * 100 : 0));
    const showAll = !query || normalizeSearch(module.title + ' ' + module.description).includes(query);
    for (const lesson of lessons) {
      if (!showAll && !normalizeSearch(lesson.title).includes(query)) continue;
      const marked = state.bookmarks.includes(lesson.id);
      panel.append(link(lesson.title + (marked ? ' · Marcată' : ''), 'lesson/' + lesson.id));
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
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Caută un curs, o lecție sau o sursă';
  const label = el('label', 'field', 'Caută în bibliotecă');
  label.append(search);
  const results = el('div', 'catalog-results');
  const count = el('p', 'muted');
  count.setAttribute('role', 'status');
  function filter() {
    const query = normalizeSearch(search.value);
    const rows = recommendedModules().filter(module =>
      normalizeSearch(module.title + ' ' + module.description).includes(query) ||
      catalog.lessons.some(lesson => lesson.moduleId === module.id && normalizeSearch(lesson.title).includes(query)));
    const sources = catalog.sources.filter(source => normalizeSearch(source.title + ' ' + source.author).includes(query));
    count.textContent = query ? rows.length + ' module, ' + sources.length + ' surse.' : '';
    results.replaceChildren();
    if (rows.length) results.append(moduleCards(rows, query));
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
    if (!rows.length && !sources.length) results.append(empty('Nu s-au găsit rezultate.', 'Schimbă termenul căutat.'));
  }
  search.addEventListener('input', filter);
  filter();
  root.append(label, count, results);
}
function seconds(){return Math.min(86400,Math.floor((timerAccum+(timerStart===null?0:Date.now()-timerStart))/1000));}
function updateClock(){const t=$('#timer');if(t){const n=seconds();t.textContent=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}}
function train(){const t=el('div','timer','00:00');t.id='timer';root.append(heading('Training','Sesiune de concentrare','Cronometrează studiul sau practica. Sesiunea nu se înregistrează până când o salvezi.'),card(el('span','eyebrow','CRONOMETRU'),t,box('actions',btn(timerStart===null?'Pornește':'Pauză',()=>{if(timerStart===null)timerStart=Date.now();else{timerAccum+=Date.now()-timerStart;timerStart=null;}render();}),btn('Salvează sesiunea',()=>{const n=seconds();if(!n){notify('Pornește mai întâi cronometrul.');return;}if(commit({...state,sessions:[...state.sessions,{at:new Date().toISOString(),seconds:n}]})){timerStart=null;timerAccum=0;render();notify('Sesiune salvată.');}},'secondary'),btn('Resetează',()=>{timerStart=null;timerAccum=0;render();},'secondary'))),card(icon('journal'),el('h2','','Jurnal practic'),el('p','','Notează ce ai aplicat și ce ai observat.'),link('Deschide jurnalul','journal')));updateClock();root.append(link('Simulări și misiuni', 'practice'));
const items = dueQuestions(catalog.lessons.filter(l => state.completed.some(x => x.id === l.id)).flatMap(lessonItems), learning);
if (items.length) root.append(link('Exersează întrebările (' + items.length + ')', 'quiz'));
const due=dueCards(catalog,{...state,reviews:[...state.reviews.filter(row => !Object.hasOwn(learning.cards, row.id)), ...Object.values(learning.cards)]});root.append(el('h2','','Recapitulare spațiată'));if(!due.length){root.append(empty('Nicio fișă disponibilă','Fișele devin active după parcurgerea lecțiilor asociate.'));return;}let c=due.find(x=>x.id===reviewId)||due[0];if(reviewId!==c.id){reviewId=c.id;revealed=false;}const d=card(el('small','',due.length+' fișe disponibile'),el('h3','',c.front));if(revealed){d.append(el('p','lesson-text',c.back),box('actions',...([['again','Repetă'],['good','Bine'],['easy','Ușor']].map(([r,n])=>btn(n, async () => {
    const entry = rateCard(learning, state.reviews, c.id, r);
    if (await saveLearning({...learning, cards: {...learning.cards, [c.id]: entry}})) {
      revealed = false;
      reviewId = null;
      render();
    }
  },'secondary')))));}else d.append(btn('Arată răspunsul',()=>{revealed=true;render();}));root.append(d);}
function journal(){const input=el('textarea');input.id='journal-input';input.maxLength=10000;input.placeholder='Ce am observat? Ce aș face diferit?';const label=el('label','','Reflecția ta');label.htmlFor=input.id;root.append(heading('Reflecție','Jurnal personal','Intrările rămân pe dispozitivul tău. Evită datele sensibile despre alte persoane.'),card(box('field',label,input),btn('Salvează reflecția',()=>{const value=input.value.trim();if(!value){notify('Scrie mai întâi o reflecție.');return;}if(commit({...state,journal:[{id:crypto.randomUUID(),at:new Date().toISOString(),text:value},...state.journal]})){render();notify('Reflecție salvată.');}})));if(!state.journal.length)root.append(empty('Jurnalul este gol','Prima ta reflecție va apărea aici.'));for(const entry of state.journal)root.append(card(el('small','',new Date(entry.at).toLocaleString('ro-RO')),el('p','journal-text',entry.text),btn('Șterge',()=>{if(confirm('Ștergi această reflecție?')&&commit({...state,journal:state.journal.filter(x=>x.id!==entry.id)}))render();},'danger')));}
function progress(){const m=metrics(state);const days=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);days.push({date:d,seconds:state.sessions.filter(s=>dayKey(s.at)===dayKey(d)).reduce((a,s)=>a+s.seconds,0)});}const max=Math.max(state.goal*60,...days.map(d=>d.seconds));const week=box('week');for(const d of days){const bar=box('week-track',el('span'));bar.firstChild.style.height=d.seconds/max*100+'%';week.append(box('week-day',el('span','',Math.floor(d.seconds/60)+'m'),bar,el('span','',d.date.toLocaleDateString('ro-RO',{weekday:'short'}))));}root.append(heading('Statistici','Progresul tău','Indicatori calculați exclusiv din activitatea înregistrată.'),box('stats',stat('Minute totale',Math.floor(m.totalSeconds/60),'clock'),stat('Sesiuni',state.sessions.length,'train'),stat('Reflecții',state.journal.length,'journal')),card(el('h2','','Ultimele 7 zile'),week,el('p','','Minute de concentrare salvate; nu reprezintă o măsură a competenței.')),card(el('h2','','Activitate recentă'),...(state.sessions.length?[...state.sessions].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,10).map(s=>el('p','',new Date(s.at).toLocaleString('ro-RO')+' · '+Math.floor(s.seconds/60)+' min '+s.seconds%60+' sec')):[el('p','','Nu există sesiuni salvate.')])))}
function fileField(label,fn){const i=el('input');i.type='file';i.accept='.json,application/json';i.setAttribute('aria-label',label);i.addEventListener('change',async()=>{i.disabled=true;try{const v=await parseFile(i.files[0]);await fn(v);}catch(e){notify(e.message||'Import eșuat.');}finally{i.value='';i.disabled=false;}});return box('field',el('span','',label),i);}
function settings(){const themes=box('grid');for(const [id,n] of Object.entries(themeNames)){const b=btn(n,()=>{if(commit({...state,theme:id}))render();},'secondary theme-choice');b.setAttribute('aria-pressed',String(state.theme===id));themes.append(b);}const goal=el('select');goal.id='daily-goal';for(const n of goals){const o=el('option','',n+' minute');o.value=String(n);goal.append(o);}goal.value=String(state.goal);goal.addEventListener('change',()=>{if(commit({...state,goal:Number(goal.value)}))notify('Obiectiv actualizat.');});const label=el('label','','Obiectiv zilnic');label.htmlFor=goal.id;
root.append(heading('Preferințe','Configurează academia','Date locale, accesibilitate și control asupra conținutului.'),card(el('h2','','Aspect'),themes,box('field',label,goal)),card(el('h2','','Bibliotecă locală'),el('p','','Importă numai un pachet normalizat, verificat. Importul înlocuiește biblioteca locală, nu publică nimic pe internet.'),fileField('Import catalog JSON',async v=>{validateCatalog(v);if(!confirm('Înlocuiești catalogul local? Progresul rămâne separat.'))return;await saveCatalog(v);catalog=v;lessonSession=null;learningSession=null;render();notify('Catalog importat.');}),box('actions',btn('Export catalog',()=>downloadJSON(catalog,'learningapp-catalog.json'),'secondary'),btn('Elimină catalogul local',async()=>{if(!confirm('Elimini catalogul importat?'))return;try{await clearCatalog();catalog=bundled;lessonSession=null;learningSession=null;render();notify('Catalog local eliminat.');}catch(e){notify(e.message);}},'secondary'))),card(el('h2','','Backup și confidențialitate'),el('p','','Progresul și jurnalul se păstrează în browser. Exportă o copie înainte de a șterge datele sau de a schimba dispozitivul.'),btn('Exportă progresul',()=>downloadJSON(state,'learningapp-progress.json')),fileField('Restaurează progres JSON',async v=>{const next=validateState(v);if(confirm('Înlocuiești progresul curent cu backup-ul?')&&commit(next)){render();notify('Backup restaurat.');}}),btn('Șterge progresul local',()=>{if(confirm('Ștergi definitiv progresul și jurnalul local?')&&commit({...blankState(),theme:state.theme,goal:state.goal})){render();notify('Progres resetat.');}},'danger')),card(el('h2','','Instalare pe telefon'),el('p','','În Safari: Partajare → Adaugă pe ecranul principal. În Chrome: meniul browserului → Instalează aplicația / Adaugă pe ecranul principal, dacă opțiunea este disponibilă.'),el('small','','Necesită HTTPS. Disponibilitatea offline depinde de stocarea browserului și de încărcarea inițială.')));}
async function saveLearning(next) {
  if (savingLearning) return false;
  savingLearning = true;
  try {
    await writeLearning(next);
    learning = next;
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
      const row = evaluateAnswer(item, index, learning.questions[item.key]);
      if (!await saveLearning({...learning, questions: {...learning.questions, [item.key]: row}})) return;
      session.selected = index;
      session.score += Number(row.correct);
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

function finishQuiz(session, {lessonId, diagnostic = false} = {}) {
  const at = new Date().toISOString();
  const next = {
    ...state,
    diagnosticDone: state.diagnosticDone || diagnostic,
    sessions: [...state.sessions, {at, seconds: sessionDuration(session.startedAt)}],
    completed: lessonId && !state.completed.some(row => row.id === lessonId) ? [...state.completed, {id: lessonId, at}] : state.completed,
  };
  if (!commit(next)) return;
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
  root.append(heading('Training', diagnostic ? 'Diagnostic inițial' : 'Recapitulare întrebări',
    'Răspunde în ritmul tău. Poți continua după orice răspuns.'));
  if (!ready) return;
  if (learningSession?.kind !== kind) {
    const items = diagnostic ? diagnosticItems : dueQuestions(
      catalog.lessons.filter(l => state.completed.some(row => row.id === l.id)).flatMap(lessonItems), learning);
    learningSession = {...createSession(items), kind};
  }
  const session = learningSession;
  if (!session.items.length) root.append(empty('Nicio întrebare disponibilă', 'Întrebările apar după parcurgerea unei lecții.'));
  else root.append(session.index < session.items.length ? quizCard(session) : quizEnd(session, {diagnostic}));
}

function lesson(id) {
  const lesson = catalog.lessons.find(item => item.id === id);
  if (!lesson) {
    root.append(empty('Lecție indisponibilă', 'Lecția nu există în catalogul activ.', link('Bibliotecă', 'library')));
    return;
  }
  if (lessonSession?.id !== id) lessonSession = {...createSession(lessonItems(lesson)), id};
  const session = lessonSession;
  const [tools, notes, audioStatus] = readerTools({lesson,state,el,btn,card,commit,notify});
  root.append(heading('Lecție', lesson.title, 'Durată estimată: ' + lesson.minutes + ' min'), link('Înapoi la bibliotecă', 'library'), tools);
  if (audioStatus) root.append(audioStatus);
  for (const section of lesson.sections) root.append(card(el('h2', '', section.heading), el('p', 'lesson-text', section.text)));
  if (session.index < session.items.length) root.append(quizCard(session));
  else if (session.items.length) root.append(quizEnd(session, {lessonId: id}));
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
function render(){stopSpeech();buildNav();root.replaceChildren();if(libraryError)root.append(el('p','notice',libraryError));const r=route();if(r.startsWith('lesson/'))lesson(r.slice(7));else ({home,library,train,progress,settings,journal,profile,quiz:() => quizScreen('quiz'),diagnostic:() => quizScreen('diagnostic'),practice:() => renderPractice({root,el,btn,card,heading,link,notify,render,state,commit,day:dayKey(Date.now())})}[r]||home)();}
function connectivity(){$('#connection').textContent=navigator.onLine?'● Online':'○ Offline';}
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();root.focus();});
applyTheme();$('#date-label').textContent=new Date().toLocaleDateString('ro-RO',{weekday:'long',day:'numeric',month:'long'});$('#theme-shortcut').addEventListener('click',() => {
  const names = Object.keys(themeNames);
  if (commit({...state, theme: names[(names.indexOf(state.theme) + 1) % names.length]}) && route() === 'settings') render();
});window.addEventListener('online',connectivity);window.addEventListener('offline',connectivity);window.addEventListener('hashchange',()=>{root.classList.remove('reader-background');if(route()!=='practice')resetPractice();if(!['quiz','diagnostic'].includes(route()))learningSession=null;if(!route().startsWith('lesson/'))lessonSession=null;render();root.focus();window.scrollTo(0,0);});setInterval(updateClock,250);connectivity();render();if(initial.warning)notify(initial.warning);if(!state.onboardDone)onboarding();
(async()=>{try{const r=await fetch('./content/catalog.json');if(!r.ok)throw Error('Catalogul implicit nu a putut fi încărcat.');bundled=validateCatalog(await r.json());catalog=bundled;}catch(e){libraryError=e.message;}try{learning=await readLearning();const local=await readCatalog();if(local){catalog=local;libraryError='';}}catch(e){libraryError='Stocarea bibliotecii locale indisponibilă: '+e.message;}ready=true;render();})();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>notify('Modul offline nu a putut fi activat.'));
