// Fails if any source file references the upstream repository or its release URLs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN = [
  'IamRamgarhia/Free-GST-Billing-Software',
  'api.github.com/repos/IamRamgarhia',
  'raw.githubusercontent.com/IamRamgarhia',
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'release-build') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(js|jsx|mjs|cjs|ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = [
  ...walk(path.resolve('src')),
  ...walk(path.resolve('electron')),
  path.resolve('server.js'),
];

const hits = [];
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  for (const pattern of FORBIDDEN) {
    if (content.includes(pattern)) {
      hits.push(`${path.relative(process.cwd(), file)}: contains "${pattern}"`);
    }
  }
}

assert.equal(hits.length, 0, `Upstream repo references found:\n${hits.join('\n')}`);
console.log('no-upstream-test: PASS');
