// Local storage of the team (qualifications, timesheet days, shift plans). A separate IndexedDB database, so it never
// touches the progress or the content library, and it is NOT part of the learning backup: the data is about colleagues,
// it stays on this phone and leaves it only when the user exports it explicitly.
import { createIdbBackend } from './idb.js';
import { normalizeTeam, TeamError } from './team.js';
import { StoreError, classifyError } from './store.js';

export const TEAM_DB = { name: 'learningapp.team.v1', version: 1, stores: ['team'] };

export class TeamStore {
  constructor(backend = createIdbBackend(TEAM_DB)) { this.backend = backend; }

  // null when nothing is saved. A damaged record is kept aside (never overwritten) and reported.
  async read() {
    if (!this.backend.available) throw new StoreError('UNAVAILABLE', 'Stocarea offline nu este disponibilă.');
    let raw;
    try { raw = await this.backend.transact('r', t => t.get('team', 'current')); } catch (e) { throw classifyError(e); }
    if (raw === undefined || raw === null) return null;
    try { return normalizeTeam(raw); }
    catch (e) {
      try { await this.backend.transact('rw', async t => { if ((await t.get('team', 'quarantine')) === undefined) await t.put('team', 'quarantine', raw); }); } catch { /* best effort */ }
      throw new TeamError('Datele echipei de pe acest telefon nu mai pot fi citite. Le-am pus deoparte, nu le-am șters. Importă din nou fișierul de calificări sau o echipă salvată.');
    }
  }

  // Validated before writing; the previous version is kept for «Anulează ultima modificare». One atomic transaction.
  async save(team) {
    const valid = normalizeTeam(team);
    if (!this.backend.available) throw new StoreError('UNAVAILABLE', 'Stocarea offline nu este disponibilă.');
    try {
      await this.backend.transact('rw', async t => {
        const cur = await t.get('team', 'current');
        if (cur !== undefined) await t.put('team', 'previous', cur);
        await t.put('team', 'current', valid);
      });
    } catch (e) { throw classifyError(e); }
    return valid;
  }

  async hasPrevious() {
    try { return (await this.backend.transact('r', t => t.get('team', 'previous'))) !== undefined; } catch { return false; }
  }

  async undo() {
    try {
      return await this.backend.transact('rw', async t => {
        const prev = await t.get('team', 'previous');
        if (prev === undefined) throw new TeamError('Nu există o versiune anterioară.');
        const valid = normalizeTeam(prev);
        await t.put('team', 'current', valid); await t.delete('team', 'previous');
        return valid;
      });
    } catch (e) { if (e instanceof TeamError) throw e; throw classifyError(e); }
  }

  // Deletes everything about the team on this device (current, previous and any damaged copy).
  async clear() {
    try { await this.backend.transact('rw', async t => { await t.delete('team', 'current'); await t.delete('team', 'previous'); await t.delete('team', 'quarantine'); }); }
    catch (e) { throw classifyError(e); }
  }
}
