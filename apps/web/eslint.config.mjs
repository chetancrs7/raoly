import nextjs from '@pm/eslint-config/nextjs';

export default [
  ...nextjs,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { project: './tsconfig.json', tsconfigRootDir: import.meta.dirname },
    },
  },
];
