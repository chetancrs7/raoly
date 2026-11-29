// @pm/* workspace packages ship raw TypeScript (main: ./src/index.ts), which
// Node cannot load at runtime. Bundle them into dist/main.js instead of
// leaving them as external requires; every other dependency stays external.
const nodeExternals = require("webpack-node-externals");

module.exports = (options) => ({
  ...options,
  externals: [nodeExternals({ allowlist: [/^@pm\//] })],
});
