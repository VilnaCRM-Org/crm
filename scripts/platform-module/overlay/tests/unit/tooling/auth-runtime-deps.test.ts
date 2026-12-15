import fs from 'fs';
import path from 'path';

import PlatformBoundGroupSuite from './platform-bound-group-suite';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const suite = new PlatformBoundGroupSuite('auth-runtime-deps');
const BINDING_IMPORTS = [
  "from 'react-router'",
  "from 'react-redux'",
  "from '@reduxjs/toolkit'",
  "from 'redux'",
];

const bindingImports = (source: string): string[] =>
  BINDING_IMPORTS.filter((binding) => source.includes(binding));

suite.describe();

describe('shared UI stays decoupled from router and redux bindings', () => {
  it.each(suite.paths())('%s imports neither react-router nor a redux binding', (file) => {
    expect(bindingImports(fs.readFileSync(path.join(repoRoot, file), 'utf-8'))).toEqual([]);
  });

  it('fails a source that imports the router or a redux binding, naming each', () => {
    const source = [
      "import { Link } from 'react-router';",
      "import { useSelector } from 'react-redux';",
      "import { createSlice } from '@reduxjs/toolkit';",
    ].join('\n');

    expect(bindingImports(source)).toEqual([
      "from 'react-router'",
      "from 'react-redux'",
      "from '@reduxjs/toolkit'",
    ]);
  });
});
