// Bundle budget: the gzipped size of every client chunk in a production
// build (.next/static/chunks), checked against BUDGET_KB. CI runs it after
// `pnpm build`, before the E2E job's slower steps.
//
// A canary, not a measure of first load: it sums every chunk, route-only
// and lazy ones included, so it's higher than what any one page downloads.
// What it catches is unintended growth. To see where bytes go, run
// `pnpm --filter @pm/web analyze`. See PERFORMANCE.md.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const STATIC_DIR = '.next/static/chunks';
// Measured at Branch 55: 871.8 KB, budget ~15% above it. If a change
// legitimately needs more, raise it here AND say why in PERFORMANCE.md.
const BUDGET_KB = 1000;

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

if (!statSync(STATIC_DIR, { throwIfNoEntry: false })) {
  console.error(`❌ ${STATIC_DIR} not found. Run \`pnpm --filter @pm/web build\` first.`);
  process.exit(1);
}

const sizes = walk(STATIC_DIR)
  .map((file) => ({
    file: relative(STATIC_DIR, file),
    gz: gzipSync(readFileSync(file)).byteLength,
  }))
  .sort((a, b) => b.gz - a.gz);
const totalKB = sizes.reduce((sum, s) => sum + s.gz, 0) / 1024;

console.log('Largest chunks (gzipped):');
for (const s of sizes.slice(0, 10)) {
  console.log(`  ${(s.gz / 1024).toFixed(1).padStart(7)} KB  ${s.file}`);
}
console.log(`\nTotal:  ${totalKB.toFixed(1)} KB across ${String(sizes.length)} chunks`);
console.log(`Budget: ${String(BUDGET_KB)} KB`);

if (totalKB > BUDGET_KB) {
  console.error(`\n❌ Over budget by ${(totalKB - BUDGET_KB).toFixed(1)} KB. See PERFORMANCE.md.`);
  process.exit(1);
}
console.log(`\n✓ Within budget (${(BUDGET_KB - totalKB).toFixed(1)} KB headroom)`);
