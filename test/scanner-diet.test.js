import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanRepository, applyContextDiet } from '../src/index.js';

function createBloatedFixtureRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokenguard-repo-'));
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'fixtures'), { recursive: true });

  fs.writeFileSync(
    path.join(dir, 'src', 'app.js'),
    'export function greet(name) { return `Hello, ${name}!`; }\n'.repeat(20)
  );
  // Bloat 1: lockfile
  fs.writeFileSync(
    path.join(dir, 'package-lock.json'),
    JSON.stringify({ lockfileVersion: 3, packages: Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`pkg-${i}`, { version: '1.0.0', resolved: 'https://registry.npmjs.org/pkg-' + i }])) })
  );
  // Bloat 2: minified bundle in dist/
  fs.writeFileSync(
    path.join(dir, 'dist', 'app.min.js'),
    'var a=1,b=2;function f(x){return x+a+b;}'.repeat(1200)
  );
  // Bloat 3: oversized JSON data fixture
  fs.writeFileSync(
    path.join(dir, 'fixtures', 'dump.json'),
    JSON.stringify(Array.from({ length: 900 }, (_, i) => ({ id: i, payload: 'x'.repeat(50) })))
  );
  return dir;
}

test('scanRepository separates high-signal code from lockfile/dist/fixture bloat', () => {
  const dir = createBloatedFixtureRepo();
  try {
    const report = scanRepository(dir);
    assert.equal(report.summary.signalFiles, 1);
    assert.equal(report.summary.bloatFiles, 3);
    assert.ok(report.summary.bloatPercent > 90);
    assert.ok(report.healthScore < 25);

    const diet = applyContextDiet(report, { targets: ['claude', 'cursor'], dryRun: false });
    assert.equal(diet.written.length, 2);
    const ignoreText = fs.readFileSync(path.join(dir, '.claudeignore'), 'utf8');
    assert.ok(ignoreText.includes('package-lock.json'));
    assert.ok(ignoreText.includes('dist/'));
    assert.ok(ignoreText.includes('fixtures/dump.json'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
