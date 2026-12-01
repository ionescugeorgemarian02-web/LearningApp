import {readFile, realpath, stat, writeFile} from 'node:fs/promises';
import {resolve, sep} from 'node:path';
import {MAX_KNOWLEDGE_SIZE, mergeCatalogs, readKnowledgeBase} from '../catalog-import.js';

async function main() {
  const [directory, output] = process.argv.slice(2);
  if (!directory || !output) throw Error('Utilizare: npm run import:knowledge -- /cale/KnowledgeBase-v2 /cale/catalog.json');
  const root = await realpath(directory);
  let bytes = 0;
  async function readJSON(path) {
    const file = await realpath(resolve(root, path));
    if (!file.startsWith(root + sep)) throw Error('Fișier în afara dosarului selectat: ' + path);
    const info = await stat(file);
    if (!info.isFile() || (bytes += info.size) > MAX_KNOWLEDGE_SIZE) throw Error('Pachetul depășește 50 MB sau conține un fișier nevalid.');
    try { return JSON.parse(await readFile(file, 'utf8')); }
    catch { throw Error('JSON invalid în ' + path + '.'); }
  }
  const incoming = await readKnowledgeBase(await readJSON('manifest.json'), readJSON);
  const catalog = mergeCatalogs({modules:[], sources:[], lessons:[], cards:[]}, incoming);
  await writeFile(output, JSON.stringify(catalog, null, 2) + '\n', {flag:'wx'});
  console.log(catalog.modules.length + ' module, ' + catalog.lessons.length + ' lecții, ' + catalog.sources.length + ' surse.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
