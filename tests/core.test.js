import test from 'node:test';import assert from 'node:assert/strict';import {blankState,validateState,validateCatalog,metrics,scheduleReview,dueCards,shuffle} from '../core.js';
const empty={version:1,modules:[],lessons:[],sources:[],cards:[]};
test('empty content is legitimate',()=>{assert.equal(validateCatalog(empty),empty);assert.equal(dueCards(empty,blankState()).length,0)});
test('bad IDs and incompatible versions rejected',()=>{assert.throws(()=>validateCatalog({...empty,modules:[{id:'bad id'}]}));assert.throws(()=>validateCatalog({...empty,version:2}));assert.throws(()=>validateState({...blankState(),goal:5}));});
test('state roundtrip',()=>assert.deepEqual(validateState(blankState()),blankState()));
test('metrics start at zero',()=>assert.deepEqual(metrics(blankState()),{todaySeconds:0,totalSeconds:0,streak:0,completed:0}));
test('review bounds',()=>{assert.equal(scheduleReview('x',null,'again',0).due,new Date(600000).toISOString());assert.equal(scheduleReview('x',{step:6},'easy',0).step,6);});
test('shuffle preserves input',()=>{const a=[1,2,3];assert.deepEqual(shuffle(a,()=>0),[2,3,1]);assert.deepEqual(a,[1,2,3]);});

test('onboarding preferences survive validation and legacy state is upgraded', () => {
  const legacy = {version:1,theme:'midnight',goal:45,journal:[],sessions:[],completed:[],reviews:[]};
  assert.deepEqual(validateState(legacy), {...blankState(),goal:45});
  const personalized = {...blankState(),goal:10,onboardDone:true,topics:['Negociere']};
  assert.deepEqual(validateState(personalized), personalized);
  assert.throws(() => validateState({...personalized,topics:['Necunoscut']}));
});

test('daily minutes roll over at local midnight and a missed day resets the streak', () => {
  const local = (day, hour, minute) => new Date(2026, 11, day, hour, minute);
  const state = {...blankState(), sessions:[{at:local(1,23,59).toISOString(), seconds:120}]};
  assert.equal(metrics(state, local(1,23,59)).todaySeconds,120);
  assert.equal(metrics(state, local(2,0,0)).todaySeconds,0);
  assert.equal(metrics(state, local(2,0,0)).streak,1);
  assert.equal(metrics(state, local(3,0,0)).streak,0);
});

test('a review becomes due at the exact saved instant', () => {
  const now = new Date(2026, 11, 1, 23, 50).getTime();
  const review = scheduleReview('card', null, 'again', now);
  const catalog = {...empty, cards: [{id:'card',lessonId:'lesson'}]};
  const state = {...blankState(), completed:[{id:'lesson',at:new Date(now).toISOString()}], reviews:[review]};
  const due = Date.parse(review.due);
  assert.equal(dueCards(catalog, state, due - 1).length, 0);
  assert.equal(dueCards(catalog, state, due).length, 1);
});
