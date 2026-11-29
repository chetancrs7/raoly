# @pm/eslint-config

Shared ESLint 9 flat configs for the monorepo. Every ESLint plugin lives in this package, so apps only depend on `@pm/eslint-config` and set their own `tsconfig.json` in `eslint.config.mjs`.

**`@pm/eslint-config/base`**: the foundation for every package. It enables `@eslint/js` recommended rules, `typescript-eslint`'s type-aware `strictTypeChecked` preset, `simple-import-sort` for import and export ordering, Node and browser globals, and `eslint-config-prettier` so formatting is left to Prettier. It ignores `dist/`, `.next/`, `node_modules/`, `coverage/` and `.turbo/`, and turns off type-aware rules for plain JS config files. Use it directly for framework-free TypeScript libraries such as `packages/shared`.

**`@pm/eslint-config/nextjs`**: `base` plus `@next/eslint-plugin-next` with its recommended and Core Web Vitals rules. It adds no React or a11y plugins. Use it for Next.js apps such as `apps/web`.

**`@pm/eslint-config/nestjs`**: `base` plus `eslint-plugin-n`'s recommended Node.js rules, targeting Node 22. It allows decorated empty classes (Nest modules), and it turns off the `n` import-resolution rules that tsc and webpack already cover. Use it for NestJS or other Node services such as `apps/api`.
