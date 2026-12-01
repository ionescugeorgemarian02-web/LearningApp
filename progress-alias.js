// Non-destructive progress view: ids of retired lessons/cards are read as their replacement.
// The stored progress is never rewritten by a catalog update (so a rollback cannot lose anything); this only
// decides what counts as "already done" when the UI asks. An entry under the replacement's own id always wins.
export function applyAliases(state, aliases) {
  if (!aliases || aliases.size === 0) return state;
  const merge = rows => {
    const direct = new Map(), moved = new Map();
    for (const r of rows) {
      const to = aliases.get(r.id);
      if (to === undefined) direct.set(r.id, r);
      else if (!moved.has(to)) moved.set(to, { ...r, id: to });
    }
    for (const [id, r] of moved) if (!direct.has(id)) direct.set(id, r);
    return [...direct.values()];
  };
  return { ...state, completed: merge(state.completed), reviews: merge(state.reviews) };
}
