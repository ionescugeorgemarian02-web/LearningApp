#!/usr/bin/env node
// CLI: node tools/content/validate.mjs <pack.json> [--mode catalog|authoring] [--json] [--fingerprints] [--today YYYY-MM-DD]
// Default mode is "catalog" (the strict boundary). --fingerprints prints the id/rev/fingerprint of every entity: review records must quote them.
// Exit codes: 0 valid, 1 invalid, 2 usage / unreadable file.
import { readFileSync } from 'node:fs';
import { validatePack, computeFingerprints, MODES } from './contract.mjs';

const args = process.argv.slice(2);
const flag = n => args.includes(n);
const val = n => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const valueFlags = new Set(['--mode', '--today']);
const file = args.find((a, i) => !a.startsWith('--') && !valueFlags.has(args[i - 1]));
const mode = val('--mode') ?? 'catalog';
if (!file || !MODES.includes(mode)) {
  console.error('Utilizare: node tools/content/validate.mjs <pack.json> [--mode catalog|authoring] [--json] [--fingerprints] [--today YYYY-MM-DD]');
  process.exit(2);
}
let pack;
try {
  const raw = readFileSync(file);
  if (raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) { console.error('Fișierul are BOM UTF-8; salvează-l fără BOM.'); process.exit(1); }
  pack = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
} catch (e) { console.error(`Nu pot citi ${file}: ${e.message}`); process.exit(2); }

if (flag('--fingerprints')) { console.log(JSON.stringify(computeFingerprints(pack), null, 2)); process.exit(0); }
const r = validatePack(pack, { mode, ...(val('--today') ? { today: val('--today') } : {}) });
if (flag('--json')) console.log(JSON.stringify(r, null, 2));
else {
  console.log(`Mod: ${mode} | entități: ${JSON.stringify(r.stats)}`);
  for (const e of r.errors) console.log(`EROARE  ${e.path}: ${e.msg}`);
  for (const w of r.warnings) console.log(`AVERTISMENT  ${w.path}: ${w.msg}`);
  console.log(r.ok ? `VALID (${r.warnings.length} avertismente)` : `INVALID: ${r.errors.length} erori, ${r.warnings.length} avertismente`);
}
process.exit(r.ok ? 0 : 1);
