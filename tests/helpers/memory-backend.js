// Test double for the IndexedDB backend. Mirrors the semantics that matter for data safety:
//  - a read-write transaction is atomic (all writes visible after commit, none if the callback throws),
//  - values are structured-cloned in and out, keys are returned sorted,
//  - failures can be injected per operation or at commit time; a second store instance on the same backend acts as another tab.
// It cannot prove real IndexedDB behaviour; tests/e2e/phase2.e2e.cjs covers that in a browser.

export const STORES = ['state', 'snapshots', 'quarantine', 'meta', 'packs', 'team'];

export function domError(name, message = name) { const e = new Error(message); e.name = name; return e; }

export class MemoryBackend {
  constructor() { this.stores = Object.fromEntries(STORES.map(s => [s, new Map()])); this.available = true; this.faults = []; this.commitFault = null; this.log = []; this._lock = Promise.resolve(); }

  // match: {op?, store?, key?: string|RegExp, mode?}; error thrown the first `times` matching times.
  failNext(match, error, times = 1) { this.faults.push({ match, error, times }); return this; }
  failAtCommit(error) { this.commitFault = error; return this; }
  clearFaults() { this.faults = []; this.commitFault = null; }
  _check(op, store, key, mode) {
    for (const f of this.faults) {
      const m = f.match; if (f.times <= 0) continue;
      if (m.op && m.op !== op) continue; if (m.store && m.store !== store) continue; if (m.mode && m.mode !== mode) continue;
      if (m.key !== undefined && !(m.key instanceof RegExp ? m.key.test(String(key)) : m.key === key)) continue;
      f.times--; throw f.error;
    }
  }

  // direct access for arranging/asserting test state (bypasses faults)
  raw(store, key) { const v = this.stores[store].get(key); return v === undefined ? undefined : structuredClone(v); }
  setRaw(store, key, value) { this.stores[store].set(key, structuredClone(value)); }
  keys(store) { return [...this.stores[store].keys()].sort(); }
  snapshot() { return JSON.stringify(Object.fromEntries(STORES.map(s => [s, [...this.stores[s].entries()].sort(([a], [b]) => (a < b ? -1 : 1))]))); }

  // Like IndexedDB, read-write transactions run one at a time, so each sees the previously committed data.
  transact(mode, fn) {
    if (mode !== 'rw') return this._run(mode, fn);
    const run = this._lock.then(() => this._run(mode, fn));
    this._lock = run.catch(() => {});
    return run;
  }

  async _run(mode, fn) {
    if (!this.available) throw domError('InvalidStateError', 'IndexedDB indisponibil');
    const rw = mode === 'rw';
    const working = rw ? Object.fromEntries(STORES.map(s => [s, new Map([...this.stores[s].entries()].map(([k, v]) => [k, structuredClone(v)]))])) : this.stores;
    this.log.push(mode);
    const t = {
      get: async (store, key) => { this._check('get', store, key, mode); const v = working[store].get(key); return v === undefined ? undefined : structuredClone(v); },
      keys: async store => { this._check('keys', store, undefined, mode); return [...working[store].keys()].sort(); },
      put: async (store, key, value) => { if (!rw) throw domError('ReadOnlyError'); this._check('put', store, key, mode); working[store].set(key, structuredClone(value)); },
      delete: async (store, key) => { if (!rw) throw domError('ReadOnlyError'); this._check('delete', store, key, mode); working[store].delete(key); },
    };
    const result = await fn(t);
    if (rw) {
      if (this.commitFault) { const e = this.commitFault; this.commitFault = null; throw e; }
      this.stores = working;
    }
    return result;
  }
}

export class MemoryLegacy {
  constructor(init = {}) { this.m = new Map(Object.entries(init)); this.writes = []; this.throwOnGet = false; }
  get(k) { if (this.throwOnGet) throw domError('SecurityError'); return this.m.has(k) ? this.m.get(k) : null; }
  set(k, v) { this.writes.push(k); this.m.set(k, v); }
}

export function makeClock(start = Date.UTC(2026, 0, 1, 12, 0, 0)) { let t = start; return { now: () => t, advance: ms => { t += ms; return t; } }; }
