import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const formerRepository = /(?:^|[^a-z0-9.-])(?:(?:api\.)?github\.com\/(?:repos\/)?gsel001\/one-meal-forward(?:\.git)?|gsel001\.github\.io\/one-meal-forward)(?![a-z0-9_.-])/i;

test('the published build does not point to the former repository', async t => {
  const root = await mkdtemp(join(tmpdir(), 'omf-migration-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  for (const path of ['site', 'scripts', 'PRIVACY.md', 'package.json']) {
    await cp(path, join(root, path), { recursive: true });
  }

  const build = spawnSync(process.execPath, ['scripts/build.mjs'], {
    cwd: root, encoding: 'utf8', timeout: 10000
  });
  assert.ifError(build.error);
  assert.equal(build.status, 0, build.stderr);

  const dist = join(root, 'dist');
  const html = await readFile(join(dist, 'index.html'), 'utf8');
  assert.ok(html.includes('href="https://github.com/onemealforward/omf/issues/new?template=mission.yml"'),
    'the built homepage links directly to the organization mission form');

  const stale = [];
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    // The URLs are ASCII, so the same scan covers every file, including new asset types.
    if (formerRepository.test(await readFile(path, 'latin1'))) stale.push(relative(dist, path));
  }
  assert.deepEqual(stale.sort(), [], 'built files contain former repository links');
});

test('launch tasks link contributors to the organization guide', async () => {
  const tasks = JSON.parse(await readFile('scripts/launch-issues.json', 'utf8'));
  const guide = 'https://github.com/onemealforward/omf/blob/main/docs/first-contribution.md';
  assert.ok(tasks.length);
  for (const task of tasks) {
    assert.ok(task.body.includes(guide), task.title);
    assert.doesNotMatch(task.body, formerRepository);
  }
});
