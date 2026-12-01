import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {simulationScores, validateSimulation} from '../practice.js';

for (const id of ['salariu', 'echipa']) {
  test(id + ' has distinct endings after three decisions', async () => {
    const scenario = validateSimulation(JSON.parse(await readFile(new URL('../simulations/' + id + '.json', import.meta.url))));
    const route = index => {
      const decisions = [];
      let node = scenario.nodes.get(scenario.startId);
      while (node.choices.length) {
        const choice = node.choices[index];
        decisions.push(choice);
        node = scenario.nodes.get(choice.nextId);
      }
      assert.equal(decisions.length, 3);
      return [node.id, simulationScores(decisions)];
    };
    assert.notEqual(route(0)[0], route(1)[0]);
    assert.notDeepEqual(route(0)[1], route(1)[1]);
  });
}
