import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankLearning, createSession, diagnosticItems, dueQuestions, evaluateAnswer, validateLearning} from '../engine.js';

test('wrong answers reset the interval and correct answers increase it', () => {
  const [item] = diagnosticItems;
  const good = evaluateAnswer(item, 0, {interval: 3}, 0);
  assert.equal(good.interval, 6);
  assert.equal(good.correct, true);
  const bad = evaluateAnswer(item, 1, good, 0);
  assert.equal(bad.interval, 1);
  assert.equal(bad.correct, false);
  const saved = validateLearning({...blankLearning(), questions: {[item.key]: bad}});
  assert.deepEqual(dueQuestions([item], saved, 0), []);
  assert.deepEqual(dueQuestions([item], saved, 86400000), [item]);
});

test('quiz shuffles a copy and starts without an answer', () => {
  const session = createSession(diagnosticItems, 123);
  assert.equal(session.items.length, 5);
  assert.notEqual(session.items[0].options, diagnosticItems[0].options);
  assert.equal(session.selected, null);
  assert.equal(session.startedAt, 123);
});
