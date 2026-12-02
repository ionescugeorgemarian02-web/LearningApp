// The single access policy for content in modules that are not unlocked yet (docs/UX_SPECIFICATION.md §0.4).
// Every screen (library, lesson, training, daily session, diagnostic, progress) asks these functions; none decides alone.
//  • New content in a locked module cannot be started (lesson, new exercise, diagnostic, chapter in the section picker).
//  • What was already started stays reachable: a lesson completed or with attempts, an exercise already attempted,
//    a diagnostic already begun. History and progress are never removed.
//  • Unlocking itself is decided by mastery.js (evidence of prerequisite competencies), never by lessons opened.
// Pure functions: (state, index, availability) in, decisions out. `availability` is moduleAvailability() (Map).

const arr = x => (Array.isArray(x) ? x : []);

// A module is open when the engine says so. Modules unknown to the engine (v1 material) are not restricted.
export function moduleOpen(availability, moduleId) {
  const av = availability?.get?.(moduleId);
  return !av || av.available !== false;
}

export function lessonStarted(state, lessonId) {
  return arr(state?.completed).some(c => c.id === lessonId) || arr(state?.attempts).some(a => a.lessonId === lessonId);
}

// {open, started, reason}: reason is the engine's explanation when the lesson cannot be started.
export function lessonAccess(state, index, availability, lessonId) {
  const l = index?.lessons?.get?.(lessonId);
  if (!l) return { open: false, started: false, reason: 'Lecția nu există în biblioteca activă.' };
  const started = lessonStarted(state, lessonId);
  if (moduleOpen(availability, l.moduleId) || started) return { open: true, started, reason: null };
  return { open: false, started, reason: availability.get(l.moduleId)?.explanation ?? 'Capitolul nu este deblocat încă.' };
}

function lessonOf(index) {
  const m = new Map();
  for (const l of index?.lessons?.values?.() ?? []) for (const id of arr(l.itemIds)) if (!m.has(id)) m.set(id, l);
  return m;
}

// An exercise can be practised when its lesson's module is open, when its lesson was started, or when the exercise
// itself was already attempted (mistakes, mixed review and scheduled reviews keep working after a module locks again).
export function itemAccessChecker(state, index, availability) {
  const lo = lessonOf(index), tried = new Set(arr(state?.attempts).map(a => a.itemId));
  return item => {
    const id = typeof item === 'string' ? item : item?.id;
    if (tried.has(id)) return true;
    const l = lo.get(id);
    if (!l) return false;                       // diagnostic-only items are reached through the diagnostic flow
    return moduleOpen(availability, l.moduleId) || lessonStarted(state, l.id);
  };
}
export function openItems(state, index, availability, items) {
  const ok = itemAccessChecker(state, index, availability);
  return arr(items).filter(ok);
}

// A chapter in the section picker: open, or locked but with exercises already started (only those can be practised).
export function chapterAccess(state, index, availability, moduleId) {
  if (moduleOpen(availability, moduleId)) return { selectable: true, partial: false, reason: null };
  const m = index?.modules?.get?.(moduleId), ok = itemAccessChecker(state, index, availability);
  const started = arr(m?.lessonIds).flatMap(lid => arr(index.lessons.get(lid)?.itemIds)).some(ok);
  return { selectable: started, partial: started, reason: availability.get(moduleId)?.explanation ?? 'Capitolul nu este deblocat încă.' };
}

// A diagnostic can be started only in an open module; one already begun can always be finished and read.
export function diagnosticAccess(state, availability, module) {
  if (!module) return { open: false, reason: 'Modulul nu există.' };
  const begun = arr(state?.diagnostics).some(d => d.moduleId === module.id);
  if (moduleOpen(availability, module.id) || begun) return { open: true, reason: null };
  return { open: false, reason: availability.get(module.id)?.explanation ?? 'Capitolul nu este deblocat încă.' };
}
