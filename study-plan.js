import {dayKey, dueCards, isId, isText} from './core.js';

export function availableCards(catalog, state, learning, now = Date.now()) {
  const reviews = [
    ...state.reviews.filter(row => !Object.hasOwn(learning.cards, row.id)),
    ...Object.values(learning.cards),
  ];
  const catalogCards = dueCards(catalog, {...state, reviews}, now);
  const personal = Object.values(learning.personalCards).filter(card => !card.review || Date.parse(card.review.due) <= now);
  return [
    ...catalogCards.map(card => ({...card, kind:'catalog'})),
    ...personal.map(card => ({...card, kind:'personal'})),
  ];
}

export function mistakesFor(items, learning) {
  return items.filter(({key}) => learning.questions[key]?.correct === false)
    .sort((a, b) => Date.parse(learning.questions[b.key].at) - Date.parse(learning.questions[a.key].at));
}

export function nextLesson(lessons, state) {
  const done = new Set(state.completed.map(row => row.id));
  const pending = lessons.filter(lesson => !done.has(lesson.id));
  const resumed = pending.find(lesson => lesson.id === state.recentLesson);
  return {
    lesson: resumed ?? pending.find(lesson => state.bookmarks.includes(lesson.id)) ?? pending[0],
    resumed: Boolean(resumed),
  };
}

export function validPersonalCard(row) {
  return row && isId(row.id) && isText(row.front, 500) && isText(row.back, 5000) &&
    (row.review === null || (row.review && row.review.id === row.id &&
      Number.isFinite(Date.parse(row.review.due)) && typeof row.review.due === 'string' &&
      Number.isInteger(row.review.step) && row.review.step >= 0 && row.review.step <= 6));
}

export function activeWeek(state, now = Date.now()) {
  const today = new Date(now);
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const active = new Set([...state.sessions, ...state.completed].map(row => dayKey(row.at)));
  return Array.from({length:7}, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const key = dayKey(date);
    return {key, active:active.has(key), today:key === dayKey(today), date};
  });
}
