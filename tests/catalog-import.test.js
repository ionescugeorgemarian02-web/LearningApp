import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mergeCatalogs, readKnowledgeBase} from '../catalog-import.js';

const manifest = {files:{sources:['sources/a.json'], concepts:['concepts/a.json'], lessons:['lessons/a.json']}};
const docs = {
  'sources/a.json': [{id:'s',title:'Sursă de test',author:'Echipă QA',license:'Conținut sintetic'}],
  'concepts/a.json': {id:'c',category:'Comunicare', evidence:[{id:'e',sourceId:'s',locator:'Exemplu',text:'Ascultă înainte de a răspunde.'}]},
  'lessons/a.json': {id:'l',conceptId:'c',title:'Sample',language:'en',text:'Example',
    localized:{ro:{title:'Întrebări deschise',text:'Oferă timp interlocutorului.'}},
    questions:[{prompt:'Ce faci?',evidenceId:'e',options:[{text:'Ascult',correct:true},{text:'Întrerup',correct:false}]}]},
};
const empty = {modules:[],sources:[],lessons:[],cards:[]};

test('maps sources, inherited category, evidence and Romanian content', async () => {
  const incoming = await readKnowledgeBase(manifest, async path => docs[path]);
  const catalog = mergeCatalogs(empty, incoming);
  assert.equal(catalog.modules[0].title,'Comunicare');
  assert.equal(catalog.lessons[0].title,'Întrebări deschise');
  assert.equal(catalog.lessons[0].language,'ro');
  assert.equal(catalog.lessons[0].references[0].sourceId,'s');
  assert.equal(catalog.lessons[0].questions[0].options[0].feedback,'Ascultă înainte de a răspunde.');
});

test('incremental imports retain existing records and reject invalid paths and references', async () => {
  const incoming = await readKnowledgeBase(manifest, async path => docs[path]);
  const existing = {...empty,sources:[{id:'other',title:'Altă sursă',author:'Echipă QA',license:'Conținut sintetic'}]};
  const merged = mergeCatalogs(existing, incoming);
  assert.equal(merged.sources.length, 2);
  assert.deepEqual(mergeCatalogs(merged, incoming), merged);
  assert.throws(() => mergeCatalogs(empty,{...incoming,sources:[]}), /Lecție invalidă/);
  await assert.rejects(readKnowledgeBase({files:['lessons/../outside.json']}, () => assert.fail()), /Cale JSON/);
});
