import {isId, isText, validateCatalog} from './core.js';
import {normalizeSearch} from './reader.js';

export const MAX_KNOWLEDGE_SIZE = 50 * 1024 * 1024;
const groups = ['sources', 'concepts', 'lessons'];
const safePath = /^(sources|concepts|lessons)\/(?:[a-zA-Z0-9][a-zA-Z0-9._-]*\/)*[a-zA-Z0-9][a-zA-Z0-9._-]*\.json$/;

function listedFiles(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw Error('Manifest KnowledgeBase invalid.');
  const entries = Array.isArray(manifest.files) ? manifest.files.map(entry => [null, entry]) :
    groups.flatMap(group => {
      const entries = (manifest.files ?? manifest)[group] ?? [];
      if (!Array.isArray(entries)) throw Error('Listă invalidă pentru ' + group + '.');
      return entries.map(entry => [group, entry]);
    });
  const result = new Map();
  if (!entries.length || entries.length > 10000) throw Error('Manifestul trebuie să indice între 1 și 10.000 de fișiere.');
  for (const [group, entry] of entries) {
    const path = typeof entry === 'string' ? entry : entry?.path;
    if (typeof path !== 'string' || path.length > 500 || !safePath.test(path)) throw Error('Cale JSON nevalidă în manifest.');
    const kind = path.split('/')[0];
    if ((group && group !== kind) || result.has(path)) throw Error('Cale duplicată sau categorie de fișier greșită: ' + path);
    result.set(path, kind);
  }
  return result;
}

function localized(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Document de conținut invalid.');
  const translations = value.localized ?? value.translations;
  const romanian = translations?.ro ?? translations?.['ro-RO'];
  if (romanian != null && (typeof romanian !== 'object' || Array.isArray(romanian))) throw Error('Traducerea în română este invalidă.');
  return romanian ? {...value, ...romanian, id:value.id, language:'ro'} : value;
}

function rows(value, field) {
  if (Array.isArray(value)) return value;
  return Array.isArray(value?.[field]) ? value[field] : [value];
}

function categoryId(name) {
  return 'topic-' + normalizeSearch(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
}

function moduleFor(record, modules) {
  const category = typeof record.category === 'object' && record.category ? localized(record.category) : record.category;
  const name = category?.title ?? category?.name ?? category ?? 'General';
  if (!isText(name, 180)) throw Error('Categoria lecției este invalidă: ' + record.id);
  const id = record.moduleId ?? category?.id ?? categoryId(name);
  if (!isId(id)) throw Error('ID de categorie invalid: ' + record.id);
  if (!modules.has(id)) modules.set(id, {id, title:name, description:category?.description ?? 'Lecții din categoria ' + name + '.'});
  return id;
}

function sourceRecord(value) {
  const source = localized(value);
  return {id:source.id, title:source.title ?? source.name, author:source.author, license:source.license,
    ...(source.url == null ? {} : {url:source.url})};
}

function lessonRecord(value, concept, modules) {
  const record = localized(value);
  const title = record.title ?? record.name;
  const text = record.text ?? record.summary;
  const sections = record.sections ?? (text ? [{heading:title, text}] : undefined);
  const references = (record.references ?? record.evidence ?? concept?.references ?? concept?.evidence ?? []).map(reference => ({
    sourceId:reference.sourceId, locator:reference.locator ?? reference.citation ?? reference.text,
  }));
  const evidence = record.evidence ?? concept?.evidence ?? [];
  const questions = (record.questions ?? []).map(question => ({
    ...(question.id == null ? {} : {id:question.id}), prompt:question.prompt,
    options:question.options?.map(option => ({
      text:option.text, correct:option.correct,
      feedback:option.feedback ?? question.explanation ??
        evidence.find(item => item.id === question.evidenceId)?.text,
    })),
  }));
  const lesson = {
    id:record.id, moduleId:moduleFor({...concept, ...record}, modules), title,
    minutes:record.minutes ?? 5, sections, references, questions,
  };
  if (record.language) lesson.language = record.language;
  return {lesson, cards:(record.cards ?? []).map(card => ({...card, lessonId:lesson.id}))};
}

function index(records, kind, value) {
  if (!isId(value.id) || records.has(value.id)) throw Error('ID invalid sau duplicat în ' + kind + ': ' + value.id);
  records.set(value.id, value);
}

export async function readKnowledgeBase(manifest, readJSON) {
  const sources = new Map();
  const concepts = new Map();
  const lessons = new Map();
  const cards = new Map();
  const modules = new Map();
  const rawLessons = new Map();
  for (const [path, kind] of listedFiles(manifest)) {
    const value = await readJSON(path);
    for (const entry of rows(value, kind)) {
      if (kind === 'sources') index(sources, kind, sourceRecord(entry));
      else index(kind === 'concepts' ? concepts : rawLessons, kind, localized(entry));
    }
  }
  const represented = new Set();
  for (const record of rawLessons.values()) {
    const concept = concepts.get(record.conceptId);
    if (record.conceptId && !concept) throw Error('Concept necunoscut: ' + record.conceptId);
    if (concept) represented.add(concept.id);
    addLesson(record, concept);
  }
  for (const concept of concepts.values()) {
    if (!represented.has(concept.id) && (concept.sections || concept.text || concept.summary)) addLesson(concept);
  }
  function addLesson(record, concept) {
    const {lesson, cards: newCards} = lessonRecord(record, concept, modules);
    index(lessons, 'lessons', lesson);
    for (const card of newCards) index(cards, 'cards', card);
  }
  return {version:1, modules:[...modules.values()], sources:[...sources.values()], lessons:[...lessons.values()], cards:[...cards.values()]};
}

export function mergeCatalogs(existing, incoming) {
  const merged = {version:1};
  for (const key of ['modules', 'sources', 'lessons', 'cards']) {
    const records = new Map(existing[key].map(value => [value.id, value]));
    for (const value of incoming[key]) records.set(value.id, value);
    merged[key] = [...records.values()];
  }
  return validateCatalog(merged);
}

export async function importKnowledgeFolder(files) {
  const list = [...files];
  if (!list.length || list.length > 15000 || list.reduce((sum, file) => sum + file.size, 0) > MAX_KNOWLEDGE_SIZE) {
    throw Error('Dosarul este gol sau depășește limita de 50 MB / 15.000 de fișiere.');
  }
  const byPath = new Map();
  for (const file of list) {
    const path = file.webkitRelativePath.split('/').slice(1).join('/');
    if (!path || byPath.has(path)) throw Error('Cale absentă sau duplicată în dosarul selectat.');
    byPath.set(path, file);
  }
  async function readJSON(path) {
    const file = byPath.get(path);
    if (!file) throw Error('Lipsește fișierul ' + path + '.');
    try { return JSON.parse(await file.text()); }
    catch { throw Error('JSON invalid în ' + path + '.'); }
  }
  return readKnowledgeBase(await readJSON('manifest.json'), readJSON);
}
