/**
 * Keeps only the scenario files that MEMLAB_SCENARIOS names, separated by commas and without the
 * extension. scripts/ci/deployed-suite.sh loads it before tests/memory-leak/run-memlab-tests.js, so
 * the gate itself stays the one of every other run. A name without a file stops the run.
 */
const path = require('node:path');

const ScenarioFinder = require('../../tests/memory-leak/utils/scenario-finder');

const wanted = (process.env.MEMLAB_SCENARIOS ?? '').split(',').filter(Boolean);
const findAll = ScenarioFinder.prototype.find;
const nameOf = (file) => path.basename(file, path.extname(file));

ScenarioFinder.prototype.find = function findSelected(testsDir) {
  const files = findAll.call(this, testsDir);
  const missing = wanted.filter((name) => !files.some((file) => nameOf(file) === name));

  if (wanted.length === 0) throw new Error('MEMLAB_SCENARIOS names no scenario');
  if (missing.length > 0) throw new Error(`No memory leak scenario: ${missing.join(', ')}`);

  return files.filter((file) => wanted.includes(nameOf(file)));
};
