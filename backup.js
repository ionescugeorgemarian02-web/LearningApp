import {blankState, validateCatalog, validateState} from './core.js';
import {blankLearning, validateLearning} from './engine.js';

export function makeBackup({state = blankState(), learning = blankLearning(), catalog = null} = {}) {
  return {format: 'learningapp-backup', version: 1, state, learning, catalog};
}

export function validateBackup(value) {
  try {
    if (value?.format === undefined) return {state: validateState(value), legacy: true};
    if (value.format !== 'learningapp-backup' || value.version !== 1 || !Object.hasOwn(value, 'catalog') ||
        !value.state || !value.learning) throw Error();
    return makeBackup({
      state: validateState(value.state),
      learning: validateLearning(value.learning),
      catalog: value.catalog === null ? null : validateCatalog(value.catalog),
    });
  } catch {
    throw Error('Fișier invalid sau incompatibil.');
  }
}
