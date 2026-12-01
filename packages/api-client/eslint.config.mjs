import base from '@pm/eslint-config/base';
import { globalIgnores } from 'eslint/config';

export default [
  ...base,
  // Written by orval (pnpm codegen) — never edited by hand, so not linted.
  globalIgnores(['src/generated/']),
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { project: './tsconfig.json', tsconfigRootDir: import.meta.dirname },
    },
  },
];
