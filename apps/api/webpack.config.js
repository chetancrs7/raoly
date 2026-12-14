// @pm/* workspace packages ship raw TypeScript (main: ./src/index.ts), which
// Node cannot load at runtime. Bundle them into dist/*.js instead of leaving
// them as external requires; every other dependency stays external.
const path = require('node:path');
const nodeExternals = require('webpack-node-externals');

module.exports = (options) => ({
  ...options,
  // dist/main.js — the API; dist/openapi.js — writes openapi.json from the
  // same compiled controllers (pnpm openapi:generate); dist/migrate.js —
  // applies the committed migrations (the production image's migrate step).
  entry: {
    main: options.entry,
    openapi: path.join(__dirname, 'src/openapi/generate.ts'),
    migrate: path.join(__dirname, 'src/migrate/run.ts'),
  },
  output: { ...options.output, filename: '[name].js' },
  externals: [nodeExternals({ allowlist: [/^@pm\//] })],
});
