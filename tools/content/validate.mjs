#!/usr/bin/env node
// CLI: node tools/content/validate.mjs <pack.json> [--mode catalog|authoring] [--json]
// Exit codes: 0 valid, 1 invalid, 2 usage / unreadable file.
import { readFileSync } from 'node:fs';
import { validatePack } from './contract.mjs';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--mode');
const mode = args.includes('--mode') ? args[args.indexOf('--mode') + 1] : 'catalog';
if (!file || !['catalog', 'authoring'].includes(mode)) {
  console.error('Utilizare: node tools/content/validate.mjs <pack.json> [--mode catalog|authoring] [--json]');
  process.exit(2);
}
let pack;
try {
  const raw = readFileSync(file);
  if (raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) { console.error('Fișierul are BOM UTF-8; salvează-l fără BOM.'); process.exit(1); }
  pack = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
} catch (e) { console.error(`Nu pot citi ${file}: ${e.message}`); process.exit(2); }

const r = validatePack(pack, { mode });
if (args.includes('--json')) console.log(JSON.stringify(r, null, 2));
else {
  console.log(`Mod: ${mode} | entități: ${JSON.stringify(r.stats)}`);
  for (const e of r.errors) console.log(`EROARE  ${e.path}: ${e.msg}`);
  for (const w of r.warnings) console.log(`AVERTISMENT  ${w.path}: ${w.msg}`);
  console.log(r.ok ? `VALID (${r.warnings.length} avertismente)` : `INVALID: ${r.errors.length} erori, ${r.warnings.length} avertismente`);
}
process.exit(r.ok ? 0 : 1);
