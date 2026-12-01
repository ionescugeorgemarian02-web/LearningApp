// Study plan helpers recovered from the previously published version (pure functions, v2 state).
import { dayKey } from './core.js';

// Next lesson: the one in progress (recentLesson), else a bookmarked unfinished one, else the first unfinished.
export function nextLesson(lessons, state) {
  const done = new Set(state.completed.map(r => r.id)), pending = lessons.filter(l => !done.has(l.id));
  const resumed = pending.find(l => l.id === state.recentLesson);
  return { lesson: resumed ?? pending.find(l => state.bookmarks.includes(l.id)) ?? pending[0] ?? null, resumed: !!resumed };
}

// Monday-first week with the days on which something was studied (sessions, lessons, exercises, simulations, missions).
export function activeWeek(state, now = Date.now()) {
  const today = new Date(now), monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const active = new Set([...state.sessions.map(x => x.at), ...state.completed.map(x => x.at), ...state.attempts.map(x => x.at), ...state.simulationRuns.map(x => x.updatedAt), ...state.missions.filter(m => m.status === 'done').map(m => m.day + 'T12:00:00')].map(dayKey));
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); const key = dayKey(d); return { key, active: active.has(key), today: key === dayKey(today), date: d }; });
}

// Cards due for review: catalog cards of completed lessons (spaced) plus personal cards. Returns uniform {id, front, back, kind}.
export function dueAll(catalog, state, now = Date.now(), dueCards) {
  const cat = dueCards(catalog, state, now).map(c => ({ id: c.id, front: c.front, back: c.back, kind: 'catalog' }));
  const own = Object.values(state.personalCards).filter(c => !c.review || Date.parse(c.review.due) <= now).map(c => ({ id: c.id, front: c.front, back: c.back, kind: 'personal' }));
  return [...cat, ...own];
}
