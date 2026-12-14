import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validUtcDate, validateMissionData } from '../scripts/mission-data.js';

const now = new Date('2026-11-18T12:00:00.000Z');
const entry = {
  id: 'project-1', title: 'Write a guide', description: 'Document the public process',
  organization: 'OneMealForward', kind: 'project', location: 'Worldwide',
  skill: 'Writing', mode: 'Online', effort: '30–60 min', languages: ['English'],
  status: 'verified', verifiedAt: '2026-11-18', expiresAt: '2027-02-16',
  url: 'https://github.com/onemealforward/omf/issues/1',
  evidence: 'https://github.com/onemealforward/omf/issues/1', example: false
};

function failWith(change, pattern) {
  assert.throws(() => validateMissionData([{ ...entry, ...change }], now), pattern);
}

test('validates the actual published mission records', async () => {
  const missions = JSON.parse(await readFile('site/data/missions.json', 'utf8'));
  assert.equal(validateMissionData(missions), true);
});

test('strict UTC dates reject normalization of impossible calendar days', () => {
  for (const date of ['2026-02-30', '2026-13-01', '2026-11-31', '2026-1-8', 'yesterday']) {
    assert.equal(validUtcDate(date), false, date);
    failWith({ verifiedAt: date }, /real UTC dates/);
  }
  assert.equal(validUtcDate('2028-02-29'), true);
});

test('verification windows cannot exceed 90 days or run backwards', () => {
  assert.equal(validateMissionData([entry], now), true);
  failWith({ expiresAt: '2027-02-17' }, /within 90 days/);
  failWith({ expiresAt: '2026-11-18' }, /within 90 days/);
  failWith({ verifiedAt: '2026-11-19', expiresAt: '2026-12-01' }, /future/);
});

test('reject duplicate IDs, misleading project links, invalid status and examples', () => {
  assert.throws(() => validateMissionData([entry, entry], now), /duplicate mission id/);
  failWith({ id: 'project-2' }, /canonical issue/);
  failWith({ evidence: 'https://github.com/onemealforward/omf/issues/2' }, /canonical issue/);
  failWith({ url: 'https://evil.example/issues/1' }, /canonical issue/);
  failWith({ url: 'https://github.com/onemealforward/omf/issues/../issues/1' }, /canonical issue/);
  failWith({ status: 'approved' }, /invalid status/);
  failWith({ example: true }, /examples/);
  failWith({ id: 'not a slug' }, /lowercase slug/);
});

test('project records require the canonical issue in the transferred repository', () => {
  assert.equal(validateMissionData([entry], now), true);
  for (const url of [
    'https://github.com/gsel001/one-meal-forward/issues/1', // redirected, but not canonical
    'https://github.com/onemealforward/another-repo/issues/1',
    'https://github.com/another-owner/omf/issues/1',
    'https://github.com/onemealforward/omf/issues/01',
    'https://github.com/onemealforward/omf/pull/1',
    'https://github.com/onemealforward/omf/issues/1?tab=activity',
    'https://github.com/onemealforward/omf/issues/1#comment'
  ]) {
    failWith({ url, evidence: url }, /canonical issue/);
  }
});

test('partner missions require review, consent, and HTTPS links', () => {
  const partner = { ...entry, id: 'org-food-1', organization: 'Local Pantry',
    kind: 'organization', evidence: 'https://example.org/request',
    url: 'https://example.org/volunteer', reviewer: 'maintainer',
    consentEvidence: 'https://example.org/consent' };
  assert.equal(validateMissionData([partner], now), true);
  assert.throws(() => validateMissionData([{ ...partner, reviewer: '' }], now), /public consent/);
  assert.throws(() => validateMissionData([{ ...partner, consentEvidence: 'http://example.org/' }], now), /public consent/);
  assert.throws(() => validateMissionData([{ ...partner, url: 'javascript:alert(1)' }], now), /HTTPS/);
  assert.equal(validateMissionData([{ ...partner, status: 'pending', reviewer: '' }], now), true);
});

test('missing names, languages and malformed records fail validation', () => {
  failWith({ title: '   ' }, /blank title/);
  assert.throws(() => validateMissionData({}, now), /must be an array/);
  assert.throws(() => validateMissionData([null], now), /record must be an object/);
});

test('language labels are unique after case, spacing, and canonical Unicode normalization', () => {
  for (const languages of [
    ['English', 'english'],
    ['English', ' English '],
    ['English', '\tENGLISH\n'],
    ['Español', 'ESPAÑOL'],
    ['Français', ' FRANC\u0327AIS '],
    ['American Sign Language', ' american  sign language '],
    ['English', 'Brazilian Portuguese', 'français canadien', 'BRAZILIAN\tPORTUGUESE'],
    ['Modern Standard Arabic', 'modern\u00a0standard\u202farabic'],
    [],
    ['  '],
    new Array(1),
    ['English', null]
  ]) {
    failWith({ languages }, /languages must be nonempty, distinct strings/);
  }

  const labels = ['English', 'Espanol', 'Español', 'Ａ', 'A', 'العربية', '中文'];
  const languages = Object.freeze([...labels]);
  assert.equal(validateMissionData([{ ...entry, languages }], now), true);
  assert.deepEqual(languages, labels);
});

test('duplicate language errors identify both list positions without echoing labels', () => {
  const languages = ['English', 'Brazilian Portuguese', 'العربية', ' BRAZILIAN  PORTUGUESE '];
  assert.throws(() => validateMissionData([{ ...entry, languages }], now), {
    message: 'Mission #1: languages must be nonempty, distinct strings; entries #2 and #4 are duplicates'
  });
});

test('language uniqueness is scoped to each mission', () => {
  const secondUrl = 'https://github.com/onemealforward/omf/issues/2';
  const missions = [
    { ...entry, languages: ['Español', 'Français', 'American Sign Language', 'Brazilian Portuguese'] },
    {
      ...entry,
      id: 'project-2',
      url: secondUrl,
      evidence: secondUrl,
      languages: ['ESPAÑOL', 'français', ' american sign language ', 'BRAZILIAN PORTUGUESE']
    }
  ];
  assert.equal(validateMissionData(missions, now), true);
});

test('publish build rejects duplicate languages before creating or replacing dist', async t => {
  const root = await mkdtemp(join(tmpdir(), 'omf-language-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const file of ['site', 'scripts', 'PRIVACY.md', 'package.json']) {
    await cp(file, join(root, file), { recursive: true });
  }

  const source = join(root, 'site/data/missions.json');
  const output = join(root, 'dist/data/missions.json');
  const build = () => spawnSync(process.execPath, ['scripts/build.mjs'], {
    cwd: root, encoding: 'utf8', timeout: 10000
  });
  const languages = ['English', 'Español', 'العربية', 'American Sign Language'];
  const valid = JSON.stringify([{ ...entry, languages }]);
  const invalid = JSON.stringify([{ ...entry, languages: [...languages, ' american\tsign language '] }]);
  const runBuild = () => {
    const result = build();
    assert.ifError(result.error);
    return result;
  };
  const assertRejected = result => {
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /entries #4 and #5 are duplicates/);
  };

  await writeFile(source, invalid);
  assertRejected(runBuild());
  await assert.rejects(stat(join(root, 'dist')), { code: 'ENOENT' });

  await writeFile(source, valid);
  const firstBuild = runBuild();
  assert.equal(firstBuild.status, 0, firstBuild.stderr);
  const previous = await readFile(output, 'utf8');
  await assert.rejects(stat(join(root, 'dist/mission-data.js')), { code: 'ENOENT' });
  for (const shared of ['filters.js', 'review-window.js']) {
    assert.deepEqual(await readFile(join(root, 'dist', shared)),
      await readFile(join(root, 'site', shared)));
  }

  await writeFile(source, invalid);
  assertRejected(runBuild());
  assert.equal(await readFile(output, 'utf8'), previous);

  await writeFile(source, valid);
  const recoveredBuild = runBuild();
  assert.equal(recoveredBuild.status, 0, recoveredBuild.stderr);
  assert.equal(await readFile(output, 'utf8'), valid);
});
