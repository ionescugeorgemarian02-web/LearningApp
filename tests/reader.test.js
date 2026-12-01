import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankState, validateState} from '../core.js';
import {normalizeSearch} from '../reader.js';

test('search matches Romanian diacritics and capitalization', () => {
  assert.equal(normalizeSearch('  ComuniCĂRI ȘI ÎNVĂȚARE  '), 'comunicari si invatare');
});

test('reader notes and bookmarks survive validation as plain text', () => {
  const state = {...blankState(), bookmarks:['lesson-1'], notes:{'lesson-1':'<b>Idee</b>'}};
  assert.deepEqual(validateState(state), state);
  assert.throws(() => validateState({...state, bookmarks:['lesson-1','lesson-1']}));
});
