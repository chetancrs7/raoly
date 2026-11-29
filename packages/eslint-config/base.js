import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import { globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Universal rules for every package: type-aware TypeScript (strictTypeChecked),
 * sorted imports, and Prettier compatibility. Consumers set
 * `parserOptions.project` / `tsconfigRootDir` in their own eslint.config.mjs.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  globalIgnores(['**/dist/', '**/.next/', '**/node_modules/', '**/coverage/', '**/.turbo/']),

  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,

  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    plugins: {
      'simple-import-sort': simpleImportSort,
    },
    rules: {
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },

  // Plain JS config files (eslint/postcss/webpack configs) are not part of any
  // tsconfig, so type-aware rules cannot run on them.
  {
    files: ['**/*.{js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ['**/*.cjs', '**/webpack.config.js'],
    languageOptions: { sourceType: 'commonjs' },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },

  // Must stay last: turns off every rule that conflicts with Prettier.
  prettier,
];
