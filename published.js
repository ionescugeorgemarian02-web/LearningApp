// Migration of data written by the version published from the `gh-pages` branch (cache "v11").
// That version kept progress INSIDE the library database: learningapp.library.v1 / store `packs` / keys `state`, `learning`, `active`,
// and removed the old localStorage copy after its first run. The F2 store only looked at its own database and at localStorage,
// so that progress would have been invisible after switching the site to this code. This module reads it (read-only) and offers it
// to ProgressStore as if it were the legacy copy. The original records are never modified or deleted.
import { validateState, blankState } from './core.js';
import { LEGACY_KEY } from './store.js';

export const PUBLISHED_STATE_KEY = 'state';
export const PUBLISHED_LEARNING_KEY = 'learning';
const GOALS = [15, 20, 30, 45, 60];
// Fields of the published state that this version has no screens for yet. They stay in the original record.
const EXTRA_LABELS = { notes: 'note personale', bookmarks: 'semne de carte', missions: 'misiuni', simulations: 'simulări', topics: 'teme alese', diagnosticDone: 'diagnostic', onboardDone: 'bun venit', recentLesson: 'ultima lecție' };

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);

// Pure. Returns { ok:true, state, carried:[labels], left:[labels], partial } or { ok:false, why }.
// Everything the published version stored is carried into the v2 progress state (notes, bookmarks, missions, simulations, topics,
// flags, personal cards, old review data). If the extras fail validation, only the core progress is mapped and the extras stay in the original record.
export function mapPublishedState(raw, learning = null) {
  if (!isObj(raw)) return { ok: false, why: 'înregistrarea nu este un obiect' };
  if (Number.isInteger(raw.version) && raw.version > 1) return { ok: false, why: 'versiune mai nouă decât cea suportată' };
  let goal = raw.goal;
  if (Number.isInteger(goal) && !GOALS.includes(goal)) goal = GOALS.find(g => g >= goal) ?? GOALS[GOALS.length - 1];   // the published app also offered 10 minutes
  const core = { ...blankState(), theme: raw.theme, goal, journal: raw.journal, sessions: raw.sessions, completed: raw.completed, reviews: raw.reviews };
  const l = isObj(learning) ? learning : null;
  const full = { ...core, onboardDone: raw.onboardDone ?? false, diagnosticDone: raw.diagnosticDone ?? false, topics: raw.topics ?? [], recentLesson: raw.recentLesson ?? null,
    bookmarks: raw.bookmarks ?? [], notes: raw.notes ?? {}, missions: raw.missions ?? [], simulations: raw.simulations ?? [],
    personalCards: l?.personalCards ?? {}, legacyLearning: l && isObj(l.questions) && isObj(l.cards) ? { questions: l.questions, cards: l.cards, checkpoints: isObj(l.checkpoints) ? l.checkpoints : {} } : null };
  const present = [];
  for (const [k, label] of Object.entries(EXTRA_LABELS)) {
    const v = raw[k];
    if (v === undefined || v === null || v === false || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length)) continue;
    present.push(label);
  }
  if (l && isObj(l.personalCards) && Object.keys(l.personalCards).length) present.push('fișe personale');
  try { return { ok: true, state: validateState(full), carried: present, left: [], partial: false, goalAdjusted: goal !== raw.goal }; } catch { /* try the core only */ }
  try { return { ok: true, state: validateState(core), carried: [], left: present, partial: true, goalAdjusted: goal !== raw.goal }; }
  catch (e) { return { ok: false, why: e?.message || String(e) }; }
}

// Read-only. `backend` is the library database backend. Never throws.
export async function readPublished(backend) {
  const out = { found: false, ok: false, raw: null, state: null, carried: [], left: [], why: null, learning: null };
  try {
    if (!backend?.available) return out;
    const { state, learning } = await backend.transact('r', async t => ({ state: await t.get('packs', PUBLISHED_STATE_KEY), learning: await t.get('packs', PUBLISHED_LEARNING_KEY) }));
    if (state === undefined) return out;
    out.found = true; out.raw = state; out.learning = learning ?? null;
    const m = mapPublishedState(state, out.learning);
    if (m.ok) { out.ok = true; out.state = m.state; out.carried = m.carried; out.left = m.left; out.goalAdjusted = m.goalAdjusted; } else out.why = m.why;
  } catch (e) { out.why = e?.message || String(e); }
  return out;
}

// Wraps the localStorage adapter: when it has no legacy copy, the published progress is offered instead (as JSON text).
export function legacyWithPublished(base, published) {
  const offered = published?.ok ? JSON.stringify(published.state) : null;
  return { get: k => { const v = base.get(k); return v !== null || k !== LEGACY_KEY ? v : offered; }, set: (k, v) => base.set(k, v) };
}

export function publishedNotice(published) {
  if (!published?.found) return null;
  if (!published.ok) return 'Datele din versiunea publicată anterior nu au putut fi citite (' + published.why + '). Au rămas neatinse pe dispozitiv.';
  if (published.left?.length) return 'Din versiunea anterioară s-au preluat progresul de bază; ' + published.left.join(', ') + ' nu au putut fi validate și au rămas neatinse în stocarea veche.';
  return published.carried?.length ? 'Din versiunea anterioară s-au preluat și: ' + published.carried.join(', ') + '.' : null;
}
