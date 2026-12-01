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

// Pure. Returns { ok:true, state, extras:[labels] } or { ok:false, why }.
export function mapPublishedState(raw) {
  if (!isObj(raw)) return { ok: false, why: 'înregistrarea nu este un obiect' };
  if (Number.isInteger(raw.version) && raw.version > 1) return { ok: false, why: 'versiune mai nouă decât cea suportată' };
  const base = blankState();
  let goal = raw.goal;
  if (Number.isInteger(goal) && !GOALS.includes(goal)) goal = GOALS.find(g => g >= goal) ?? GOALS[GOALS.length - 1];   // the published app also offered 10 minutes
  const candidate = { ...base, version: 1, theme: raw.theme, goal, journal: raw.journal, sessions: raw.sessions, completed: raw.completed, reviews: raw.reviews };
  let state;
  try { state = validateState(candidate); } catch (e) { return { ok: false, why: e?.message || String(e) }; }
  const extras = [];
  for (const [k, label] of Object.entries(EXTRA_LABELS)) {
    const v = raw[k];
    if (v === undefined || v === null || v === false || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length)) continue;
    extras.push(label);
  }
  return { ok: true, state, extras, goalAdjusted: goal !== raw.goal };
}

// Read-only. `backend` is the library database backend. Never throws.
export async function readPublished(backend) {
  const out = { found: false, ok: false, raw: null, state: null, extras: [], why: null, learning: null };
  try {
    if (!backend?.available) return out;
    const { state, learning } = await backend.transact('r', async t => ({ state: await t.get('packs', PUBLISHED_STATE_KEY), learning: await t.get('packs', PUBLISHED_LEARNING_KEY) }));
    if (state === undefined) return out;
    out.found = true; out.raw = state; out.learning = learning ?? null;
    const m = mapPublishedState(state);
    if (m.ok) { out.ok = true; out.state = m.state; out.extras = m.extras; out.goalAdjusted = m.goalAdjusted; } else out.why = m.why;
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
  return published.extras.length ? 'Din versiunea anterioară rămân păstrate (dar nu sunt încă afișate): ' + published.extras.join(', ') + '.' : null;
}
