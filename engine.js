import {validPersonalCard} from './study-plan.js';
import {isId, scheduleReview, shuffle} from './core.js';

export function blankLearning() {
  return {questions: {}, cards: {}, personalCards: {}, checkpoints: {}};
}

export function validateLearning(value) {
  const validMap = map => map && typeof map === 'object' && !Array.isArray(map);
  const validDate = date => typeof date === 'string' && Number.isFinite(Date.parse(date));
  if (!value || !validMap(value.questions) || !validMap(value.cards)) throw Error('Date de recapitulare invalide.');
  const {personalCards = {}, checkpoints = {}} = value;
  if (!validMap(personalCards) || !validMap(checkpoints)) throw Error('Fișe sau sesiuni invalide.');
  const personal = Object.entries(personalCards);
  const savedSessions = Object.entries(checkpoints);
  if (personal.length > 2000 || savedSessions.length > 10000) throw Error('Prea multe fișe sau sesiuni.');
  for (const [id, row] of personal) {
    if (!validPersonalCard(row) || id !== row.id) throw Error('Fișă personală invalidă.');
  }
  for (const [id, rows] of savedSessions) {
    if (!isId(id) || !Array.isArray(rows) || rows.length > 10000 || !rows.every(row =>
      row && typeof row.key === 'string' && row.key.startsWith('lesson:' + id + ':') &&
      isId(row.key.slice(('lesson:' + id + ':').length)) && typeof row.correct === 'boolean') ||
      new Set(rows.map(row => row.key)).size !== rows.length) throw Error('Punct de reluare invalid.');
  }
  const questions = Object.entries(value.questions);
  const cards = Object.entries(value.cards);
  if (questions.length + cards.length > 100000) throw Error('Prea multe rezultate de recapitulare.');
  for (const [id, row] of questions) {
    if (!/^(lesson:[\w.-]{1,80}|diagnostic):[\w.-]{1,80}$/.test(id) || !row ||
        typeof row.correct !== 'boolean' || !validDate(row.at) || !validDate(row.due) ||
        !Number.isInteger(row.interval) || row.interval < 1 || row.interval > 90) {
      throw Error('Rezultat de întrebare invalid.');
    }
  }
  for (const [id, row] of cards) {
    if (!isId(id) || !row || row.id !== id || !validDate(row.due) ||
        !Number.isInteger(row.step) || row.step < 0 || row.step > 6) throw Error('Fișă de recapitulare invalidă.');
  }
  return {
    questions: Object.fromEntries(questions.map(([id, {correct, at, due, interval}]) => [id, {correct, at, due, interval}])),
    cards: Object.fromEntries(cards.map(([id, {due, step}]) => [id, {id, due, step}])),
    personalCards: Object.fromEntries(personal.map(([id, {front, back, review}]) =>
      [id, {id, front, back, review: review && {id, due:review.due, step:review.step}}])),
    checkpoints: Object.fromEntries(savedSessions.map(([id, rows]) =>
      [id, rows.map(({key, correct}) => ({key, correct}))])),

  };
}

export function lessonItems(lesson) {
  return lesson.questions.map((question, index) => ({
    ...question,
    key: 'lesson:' + lesson.id + ':' + (question.id ?? index),
  }));
}

export function dueQuestions(items, learning, now = Date.now()) {
  return items.filter(({key}) => {
    const row = Object.hasOwn(learning.questions, key) && learning.questions[key];
    return !row || Date.parse(row.due) <= now;
  }).sort((a, b) => Number(Object.hasOwn(learning.questions, b.key)) - Number(Object.hasOwn(learning.questions, a.key)));
}

export function createSession(items, now = Date.now()) {
  return {items: items.map(item => ({...item, options: shuffle(item.options)})), index: 0, selected: null, score: 0, startedAt: now};
}

export function resumeLessonSession(lesson, checkpoint, now = Date.now()) {
  const session = createSession(lessonItems(lesson), now);
  const saved = new Map((checkpoint ?? []).map(row => [row.key, row.correct]));
  session.answers = [];
  for (const item of session.items) {
    if (!saved.has(item.key)) break;
    session.answers.push({key:item.key, correct:saved.get(item.key)});
  }
  session.index = session.answers.length;
  session.score = session.answers.filter(row => row.correct).length;
  return session;
}

export function evaluateAnswer(item, index, previous, now = Date.now()) {
  const option = item.options[index];
  if (!option) throw Error('Răspuns invalid.');
  const interval = option.correct ? Math.min(90, (previous?.interval ?? 0.5) * 2) : 1;
  return {correct: option.correct, at: new Date(now).toISOString(), interval, due: new Date(now + interval * 86400000).toISOString()};
}

export function rateCard(learning, legacyReviews, id, rating, now = Date.now()) {
  const old = Object.hasOwn(learning.cards, id) ? learning.cards[id] : legacyReviews.find(row => row.id === id);
  return scheduleReview(id, old, rating, now);
}

export function sessionDuration(startedAt, finishedAt = Date.now()) {
  return Math.min(86400, Math.max(1, Math.floor((finishedAt - startedAt) / 1000)));
}

const diagnosticPrompts = [
  ['Cum verifici dacă îți amintești o idee?', 'O explic fără să consult notițele.', 'Recitesc până îmi pare familiară.', 'Recuperarea activă îți arată ce poți explica din memorie.'],
  ['Cum ai programa trei recapitulări?', 'În zile diferite, cu pauze între ele.', 'Toate imediat după lecție.', 'Pauzele îți dau ocazia să testezi ce ai reținut.'],
  ['Ce faci după un răspuns greșit?', 'Citesc explicația și încerc din nou mai târziu.', 'Rețin doar litera răspunsului corect.', 'Explicația te ajută să corectezi raționamentul.'],
  ['Care este un obiectiv verificabil pentru azi?', 'Explic un concept și dau un exemplu.', 'Învăț cât mai mult.', 'Un rezultat concret îți permite să verifici progresul.'],
  ['Cum verifici dacă poți aplica o idee?', 'O folosesc într-o situație nouă și notez rezultatul.', 'Copiez exemplul din lecție.', 'Aplicarea într-un context nou îți verifică înțelegerea.'],
];

export const diagnosticItems = diagnosticPrompts.map(([prompt, good, other, feedback], index) => ({
  key: 'diagnostic:' + index,
  prompt,
  options: [{text: good, correct: true, feedback}, {text: other, correct: false, feedback}],
}));
