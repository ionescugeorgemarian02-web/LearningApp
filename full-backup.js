// Full backup: progress + imported library (v2 record, v1 catalog, and the untouched records of the previously published version).
// Restoring is "library first, then progress, with the library rolled back if the progress restore fails": a failure never
// leaves a half-restored state. Backups made by F2 (progress only) keep working through the old path.
import { buildFullBackup, buildBackup, BackupError } from './backup.js';
import { validateCatalog } from './core.js';
import { StoreError } from './store.js';
import { PUBLISHED_STATE_KEY, PUBLISHED_LEARNING_KEY } from './published.js';

export async function collectLibrary({ library, catalogStore, published }) {
  let v2 = null, v1 = null;
  try { v2 = await library.read(); } catch (e) {
    throw new StoreError('LIBRARY_INVALID', 'Biblioteca importată nu a putut fi verificată, deci nu a fost inclusă în backup ca să nu salveze date deteriorate. Poți exporta doar progresul sau reveni la copia anterioară din Setări.', { cause: e });
  }
  try { v1 = await catalogStore.read(); } catch (e) {
    throw new StoreError('LIBRARY_INVALID', 'Catalogul v1 importat nu a putut fi verificat, deci nu a fost inclus în backup. Poți exporta doar progresul.', { cause: e });
  }
  const pub = published?.found && published.raw ? { state: published.raw, learning: published.learning ?? null } : null;
  return { v2, v1, published: pub };
}

export async function exportBackupFile(state, parts) {
  const hasLibrary = parts.v2 || parts.v1 || parts.published;
  return hasLibrary ? buildFullBackup(state, parts) : buildBackup(state);
}

// Describes (and checks) the library section of a parsed full backup. Throws BackupError INVALID_DATA with a Romanian message.
export async function checkFullBackup(parsed, { library }) {
  const L = parsed.library, lines = [];
  try {
    if (L.v2 !== null) { await library.verifyRecord(L.v2); lines.push(`${L.v2.packs.length} pachete v2 (${L.v2.packs.reduce((n, p) => n + (p.pack.lessons?.length ?? 0), 0)} lecții)`); }
    if (L.v1 !== null) { validateCatalog(L.v1); lines.push(`catalog v1 (${L.v1.lessons.length} lecții, neverificat academic)`); }
    if (L.published !== null) lines.push('datele păstrate din versiunea publicată anterior');
  } catch (e) { throw new BackupError('INVALID_DATA', 'Biblioteca din backup nu este validă: ' + (e?.message || e) + ' Nu s-a modificat nimic.'); }
  return lines;
}

export async function restoreFullBackup(parsed, { progress, library, catalogStore }) {
  await checkFullBackup(parsed, { library });
  const oldRecord = await library.getRaw('v2:library').catch(() => undefined), oldActive = await library.getRaw('active').catch(() => undefined);
  const L = parsed.library, extra = [];
  for (const [k, v] of [[PUBLISHED_STATE_KEY, L.published?.state], [PUBLISHED_LEARNING_KEY, L.published?.learning]]) {
    if (v && (await library.getRaw(k)) === undefined) extra.push([k, v]);          // never overwrite what the previous version wrote
  }
  // 1) library, in one transaction (v2 record + v1 catalog + preserved records)
  await library.replaceRecord(L.v2, { legacy: L.v1, extra });
  // 2) progress; on failure the library goes back to what it was
  try { await progress.restoreData(parsed.data); }
  catch (e) {
    let rolled = true;
    try { await library.replaceRecord(oldRecord ?? null, { legacy: oldActive === undefined ? null : oldActive }); } catch { rolled = false; }
    throw new StoreError(e?.code || 'WRITE_FAILED', (e?.message || 'Restaurarea progresului a eșuat.') + (rolled ? ' Biblioteca a fost readusă la starea anterioară; nimic nu s-a schimbat.' : ' ATENȚIE: biblioteca restaurată nu a putut fi anulată automat; poți reveni la copia anterioară din Setări.'), { cause: e });
  }
}
