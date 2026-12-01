import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeBackup, validateBackup} from '../backup.js';
import {blankState} from '../core.js';

test('full backup round trips and accepts old progress-only exports', () => {
  const data = makeBackup({state: {...blankState(), notes:{lesson:'<b>text</b>'}}});
  assert.deepEqual(validateBackup(data), data);
  assert.deepEqual(validateBackup(blankState()), {state:blankState(), legacy:true});
});

test('rejects invalid components before the restore can write', () => {
  const data = makeBackup();
  assert.throws(() => validateBackup({...data, catalog:{version:2}}), /Fișier invalid/);
  assert.throws(() => validateBackup({...data, learning:{cards:{}, questions:{invalid:{}}}}), /Fișier invalid/);
  assert.throws(() => validateBackup({...data, state:{}}), /Fișier invalid/);
});
