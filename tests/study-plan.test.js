import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankState} from '../core.js';
import {blankLearning, resumeLessonSession, validateLearning} from '../engine.js';
import {activeWeek, availableCards, mistakesFor, nextLesson} from '../study-plan.js';

const lesson = {id:'one',questions:[
  {id:'a',options:[{correct:true},{correct:false}]},
  {id:'b',options:[{correct:true},{correct:false}]},
]};
const local = (day, hour = 12) => new Date(2026, 11, day, hour);

test('the plan prioritizes the last unfinished lesson, then a saved lesson', () => {
  const lessons = [lesson, {id:'two'}, {id:'three'}];
  const state = {...blankState(), recentLesson:'two', bookmarks:['three']};
  assert.deepEqual(nextLesson(lessons, state), {lesson:lessons[1],resumed:true});
  assert.deepEqual(nextLesson(lessons, {...state,completed:[{id:'two'}]}), {lesson:lessons[2],resumed:false});
});

test('the quiz recovers its position and score with stable question IDs', () => {
  const previous = [{key:'lesson:one:a',correct:false}];
  const session = resumeLessonSession(lesson, previous, 0);
  assert.equal(session.items[session.index].key,'lesson:one:b');
  assert.equal(session.score,0);
  assert.equal(resumeLessonSession(lesson, [{key:'lesson:one:b',correct:true}]).index,0);
  assert.deepEqual(validateLearning({cards:{},questions:{}}), blankLearning());
  assert.deepEqual(validateLearning({...blankLearning(),checkpoints:{one:previous}}).checkpoints.one, previous);
  assert.throws(() => validateLearning({...blankLearning(),checkpoints:{two:previous}}));
});

test('personal cards join the due queue without using the catalog card schedule', () => {
  const personal = {id:'same',front:'Întrebare',back:'Răspuns',review:null};
  const learning = validateLearning({...blankLearning(),personalCards:{same:personal},cards:{
    same:{id:'same',due:local(3).toISOString(),step:0},
  }});
  const catalog = {cards:[{id:'same',lessonId:'one'}]};
  const state = {...blankState(),completed:[{id:'one'}]};
  assert.deepEqual(availableCards(catalog, state, learning, local(2)).map(card => card.kind), ['personal']);
  assert.deepEqual(availableCards(catalog, state, learning, local(4)).map(card => card.kind), ['catalog','personal']);
});

test('mistakes use only the last answer and the weekly tracker counts unique local days', () => {
  const learning = {...blankLearning(),questions:{
    a:{correct:false,at:local(1)}, b:{correct:true,at:local(2)}, c:{correct:false,at:local(3)},
  }};
  assert.deepEqual(mistakesFor([{key:'a'},{key:'b'},{key:'c'},{key:'missing'}], learning), [{key:'c'},{key:'a'}]);
  const state = {...blankState(),sessions:[{at:local(1)},{at:local(1,18)},{at:local(2)}]};
  assert.equal(activeWeek(state, local(3)).filter(day => day.active).length,2);
  assert.equal(activeWeek(state, local(3))[0].date.getDay(),1);
});
