// Read-only projection of stored content (v2 packs + optional legacy v1 catalog) into the shape the current UI renders.
// The stored packs are never modified or reduced; this only decides what the existing screens can show today.
// The legacy projection (`catalog`) only carries single-choice questions; every other item type, simulations, missions and
// rubrics are rendered from `index` by the exercise engine (F3C) and the pedagogical engine (F4). `info.deferred` only counts
// what the legacy projection itself does not carry; nothing is dropped from the stored pack.
import { urlProblem } from './tools/content/integrity.mjs';

const SEGMENT_LABEL = { text: 'Explicație', example: 'Exemplu', 'worked-example': 'Exemplu rezolvat', fiction: 'Exemplu fictiv', warning: 'Atenție', summary: 'Rezumat' };
const arr = x => (Array.isArray(x) ? x : []);
const live = e => e && typeof e === 'object' && e.status === 'approved';
const byId = rows => new Map(arr(rows).filter(e => e && typeof e.id === 'string').map(e => [e.id, e]));

export function projectPacks(packs) {
  const out = { version: 1, modules: [], lessons: [], sources: [], cards: [] };
  const info = { packs: [], deferred: { items: 0, simulations: 0, missions: 0, rubrics: 0 } };
  // Full approved entities by id (the exercise engine needs the real items, rubrics, simulations and missions, not the legacy projection).
  const index = { lessons: new Map(), items: new Map(), modules: new Map(), rubrics: new Map(), simulations: new Map(), missions: new Map(), competencies: new Map(), cards: new Map(), tracks: new Map(), sources: new Map(), concepts: new Map(), terms: new Map(), claims: new Map() };
  for (const pack of arr(packs)) {
    const sources = byId(pack.sources), claims = byId(pack.claims), items = byId(pack.items), cards = byId(pack.cards), lessons = byId(pack.lessons);
    for (const s of sources.values()) {
      if (!live(s)) continue;
      out.sources.push({ id: s.id, title: s.title, author: arr(s.authors).join('; ') || 'Autor nespecificat', license: s.rights?.license || 'Licență nespecificată', ...(s.url && !urlProblem(s.url) ? { url: s.url } : {}), origin: 'v2' });
    }
    for (const col of ['items', 'modules', 'rubrics', 'simulations', 'missions', 'competencies', 'cards', 'tracks', 'sources', 'concepts', 'terms', 'claims']) for (const e of arr(pack[col])) if (live(e)) index[col].set(e.id, { ...e, packId: pack.pack.id });
    const placed = new Set();
    for (const m of arr(pack.modules)) {
      if (!live(m)) continue;
      out.modules.push({ id: m.id, title: m.title, description: m.description, origin: 'v2' });
      for (const lid of arr(m.lessonIds)) {
        const l = lessons.get(lid);
        if (!live(l) || placed.has(lid)) continue;
        placed.add(lid); index.lessons.set(lid, { ...l, packId: pack.pack.id, moduleId: m.id });
        const refs = [], seen = new Set();
        for (const seg of arr(l.segments)) for (const cid of arr(seg.claimIds)) for (const sp of arr(claims.get(cid)?.support)) {
          if (sp?.relation !== 'supports' || !sources.has(sp.sourceId) || !live(sources.get(sp.sourceId))) continue;
          const k = sp.sourceId + '|' + sp.locator; if (!seen.has(k)) { seen.add(k); refs.push({ sourceId: sp.sourceId, locator: String(sp.locator) }); }
        }
        const questions = [];
        for (const iid of arr(l.itemIds)) {
          const it = items.get(iid);
          if (!live(it)) continue;
          if (it.type === 'single-choice') questions.push({ id: it.id, prompt: it.prompt, options: arr(it.options).map(o => ({ text: o.text, correct: o.correct === true, feedback: o.feedback })) });
          else info.deferred.items++;
        }
        out.lessons.push({ id: l.id, moduleId: m.id, title: l.title, minutes: l.minutes, origin: 'v2', rev: l.rev, packId: pack.pack.id, itemIds: arr(l.itemIds), simulationIds: arr(l.simulationIds), missionId: l.missionId ?? null,
          sections: arr(l.segments).map(seg => ({ heading: seg.heading ? `${SEGMENT_LABEL[seg.type] ?? 'Secțiune'}: ${seg.heading}` : (SEGMENT_LABEL[seg.type] ?? 'Secțiune'), text: seg.body })),
          references: refs, questions });
        for (const cid of arr(l.cardIds)) { const c = cards.get(cid); if (live(c)) out.cards.push({ id: c.id, lessonId: l.id, front: c.front, back: c.back }); }
      }
    }
    info.deferred.simulations += arr(pack.simulations).filter(live).length;
    info.deferred.missions += arr(pack.missions).filter(live).length;
    info.deferred.rubrics += arr(pack.rubrics).filter(live).length;
    info.packs.push({ id: pack.pack.id, version: pack.pack.version, title: pack.pack.title, lessons: out.lessons.filter(l => l.packId === pack.pack.id).length });
  }
  return { catalog: out, info, index };
}

// Legacy v1 material keeps working but is explicitly marked: it has NO verified academic status.
export function tagLegacy(c) {
  return { version: 1,
    modules: c.modules.map(m => ({ ...m, origin: 'v1' })), sources: c.sources.map(s => ({ ...s, origin: 'v1' })),
    lessons: c.lessons.map(l => ({ ...l, origin: 'v1' })), cards: c.cards.map(x => ({ ...x })) };
}

// v2 wins on any identifier clash (the import refuses clashes, so this only guards against pre-existing data).
export function mergeViews(legacy, v2) {
  if (!legacy) return v2;
  const taken = { modules: new Set(v2.modules.map(x => x.id)), lessons: new Set(v2.lessons.map(x => x.id)), sources: new Set(v2.sources.map(x => x.id)), cards: new Set(v2.cards.map(x => x.id)) };
  const keep = (rows, set) => rows.filter(x => !set.has(x.id));
  return { version: 1,
    modules: [...v2.modules, ...keep(legacy.modules, taken.modules)], lessons: [...v2.lessons, ...keep(legacy.lessons, taken.lessons)],
    sources: [...v2.sources, ...keep(legacy.sources, taken.sources)], cards: [...v2.cards, ...keep(legacy.cards, taken.cards)] };
}
