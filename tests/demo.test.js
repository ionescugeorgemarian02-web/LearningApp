import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {blankState, dueCards, validateCatalog} from '../core.js';

test('the offline example supports a full lesson, quiz and flashcard flow', async () => {
  const data = await readFile(new URL('../content/demo.json', import.meta.url), 'utf8');
  const catalog = validateCatalog(JSON.parse(data));
  const [lesson] = catalog.lessons;
  assert.ok(lesson.questions.length >= 2);
  const completed = [{id: lesson.id, at: new Date(0).toISOString()}];
  assert.ok(dueCards(catalog, {...blankState(), completed}).length);
});
