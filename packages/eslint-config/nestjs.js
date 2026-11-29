import n from 'eslint-plugin-n';

import base from './base.js';

/**
 * NestJS / Node services: the base preset plus eslint-plugin-n's recommended
 * Node.js rules, with overrides for decorator-heavy NestJS code.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  ...base,
  n.configs['flat/recommended'],
  {
    settings: {
      node: {
        version: '>=22.0.0',
        // Resolve extensionless TypeScript imports (./app.module -> ./app.module.ts).
        tryExtensions: ['.ts', '.js', '.json', '.node'],
      },
    },
    rules: {
      // Node 22 ships APIs we rely on (process.loadEnvFile, import.meta.dirname)
      // that eslint-plugin-n still labels experimental on 22.x; allow them.
      'n/no-unsupported-features/node-builtins': ['error', { allowExperimental: true }],
      // Nest modules are empty classes whose behaviour lives in @Module() metadata.
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      // The app is bundled by webpack and imports are typechecked by tsc, which
      // handles TS paths and workspace packages better than eslint-plugin-n can.
      'n/no-missing-import': 'off',
      // Build tooling (webpack config) legitimately imports devDependencies.
      'n/no-unpublished-require': 'off',
      'n/no-unpublished-import': 'off',
    },
  },
];
