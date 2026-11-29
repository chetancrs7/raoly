import nestjs from '@pm/eslint-config/nestjs';

export default [
  ...nestjs,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { project: './tsconfig.json', tsconfigRootDir: import.meta.dirname },
    },
  },
];
