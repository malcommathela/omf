import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('filters, reset, pagination and empty state',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 await expect(page.locator('.mission-card')).toHaveCount(6);await expect(page.locator('#result-count')).toHaveText('24 open · 0 pending · 6 shown');
 await page.getByRole('button',{name:'Show more missions'}).click();await expect(page.locator('.mission-card')).toHaveCount(12);
 await page.getByRole('combobox',{name:'Your skill',exact:true}).selectOption('Translation');await expect(page.locator('.mission-card')).toHaveCount(4);
 await page.getByLabel('Search missions',{exact:true}).fill('Spanish');await expect(page.locator('.mission-card')).toHaveCount(1);
 await page.getByRole('button',{name:'Clear filters'}).click();await expect(page.locator('.mission-card')).toHaveCount(6);
 await page.getByLabel('Availability').selectOption('In person');
 await expect(page.locator('#empty')).toBeVisible();
 await expect(page.locator('#empty')).toHaveText('No missions match your search or filters. Try changing your search or clearing the filters.');
 await page.getByRole('button',{name:'Clear filters'}).click();
 await expect(page.getByLabel('Availability')).toHaveValue('');
 await expect(page.locator('.mission-card')).toHaveCount(6);
 await expect(page.locator('#empty')).toBeHidden();
 await expect(page.locator('#contribution-count')).toHaveText('0');await expect(page.locator('#partner-count')).toHaveText('0');
 expect(errors).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});
test('WCAG automated accessibility scan',async({page})=>{await page.goto('/');await expect(page.locator('.mission-card')).toHaveCount(6);expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);});
test('keyboard skip link, safe search and load error fallback',async({page})=>{
 await page.goto('/');await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to content'})).toBeFocused();
 await page.keyboard.press('Enter');await expect(page.locator('#main')).toBeFocused();
 await page.getByLabel('Search missions',{exact:true}).fill('<img src=x onerror=alert(1)>');await expect(page.locator('#empty')).toHaveText('No missions match your search or filters. Try changing your search or clearing the filters.');expect(await page.locator('#mission-grid img').count()).toBe(0);
 await page.route('**/data/missions.json', route => route.fulfill({ status: 503, body: 'Unavailable' }), { times: 1 });
 await page.reload();
 await expect(page.locator('#result-count')).toHaveText('Mission data could not be loaded.');
 await expect(page.locator('#filters')).toBeHidden();
 await expect(page.locator('.mission-card')).toHaveCount(0);
 await expect(page.getByRole('link', { name: 'browse real tasks on GitHub' })).toHaveAttribute('href',
   'https://github.com/onemealforward/omf/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22');
 await page.getByRole('button', { name: 'Try again' }).click();
 await expect(page.locator('#result-count')).toHaveText('24 open · 0 pending · 6 shown');
 await expect(page.locator('#empty')).toBeHidden();
 await expect(page.locator('#filters')).toBeVisible();
 await expect(page.locator('.mission-card')).toHaveCount(6);
});
test('JavaScript-free fallback',async({browser})=>{const context=await browser.newContext({javaScriptEnabled:false});const page=await context.newPage();await page.goto('http://127.0.0.1:4173');await expect(page.getByRole('link',{name:'browse all beginner tasks on GitHub'})).toBeVisible();await context.close();});

const searchDate = '2026-12-05';
const searchExpires = '2026-12-31';

function searchFixture(title, index, overrides = {}) {
  return {
    id: `accent-test-${index}`, title, description: 'Synthetic search fixture',
    organization: 'OneMealForward', kind: 'project', skill: 'Writing', location: 'Worldwide',
    languages: ['English'], mode: 'Online', effort: '30–60 min', status: 'verified',
    verifiedAt: searchDate, expiresAt: searchExpires, example: false,
    url: `https://example.test/mission/${index}`, evidence: 'https://example.test/evidence',
    ...overrides,
  };
}

async function openSearch(page, missions, now = `${searchDate}T12:00:00.000Z`) {
  // Pause before navigation. Start slightly earlier so the clock cannot
  // advance past the requested pause time while the runner sets it up.
  await page.clock.install({ time: new Date(Date.parse(now) - 60_000) });
  await page.clock.pauseAt(new Date(now));
  await page.route('**/data/missions.json', route => route.fulfill({ json: missions }));
  await page.goto('/');
  const cards = page.locator('#mission-grid .mission-card');
  return {
    search: page.getByLabel('Search missions', { exact: true }),
    cards,
    headings: cards.getByRole('heading'),
    verification: page.getByLabel('Verification', { exact: true }),
  };
}

test('an expired-only board hides filters and keeps a useful next step', async ({ page }) => {
  const expired = searchFixture('Expired listing', 0, {
    verifiedAt: '2026-12-01', expiresAt: '2026-12-04',
  });
  const { cards } = await openSearch(page, [expired]);
  await expect(cards).toHaveCount(0);
  await expect(page.locator('#filters')).toBeHidden();
  await expect(page.locator('#empty')).toHaveText('No verified opportunities are listed right now. Please check back later.');
  await expect(page.getByRole('link', { name: 'Browse all beginner tasks on GitHub' })).toBeVisible();
});

test('filters hide and focus moves to results when the last opportunity expires', async ({ page }) => {
  const lastOpportunity = searchFixture('Last opportunity', 0, {
    verifiedAt: '2026-09-06', expiresAt: searchDate,
  });
  const { search, cards } = await openSearch(page, [lastOpportunity], `${searchDate}T23:59:59.999Z`);
  const filters = page.locator('#filters');
  await expect(cards).toHaveCount(1);
  await expect(filters).toBeVisible();
  await search.focus();
  await page.clock.runFor(1);
  await expect(cards).toHaveCount(0);
  await expect(filters).toBeHidden();
  await expect(page.locator('#result-count')).toBeFocused();
});

async function loadSearchFixtures(page, titles) {
  const missions = titles.map((title, index) => searchFixture(title, index));
  const ui = await openSearch(page, missions);
  // Route fixtures bypass the build's mission-data validation. Check the
  // rendered state before testing search so expired matches cannot pass.
  const visible = missions.slice(0, 6);
  await expect(ui.cards).toHaveCount(visible.length);
  for (const [index, mission] of visible.entries()) {
    const card = ui.cards.nth(index);
    await expect(card.locator('.badge.verified')).toBeVisible();
    await expect(card.locator('[data-mission-action]')).toHaveAttribute('href', mission.url);
  }
  return ui;
}

test('identically titled search results respect verification and task links', async ({ page }) => {
  const title = 'Misión útil';
  const missions = [
    searchFixture(title, 0, { verifiedAt: '2026-09-06', expiresAt: searchDate }), // 90 days
    searchFixture(title, 1, { verifiedAt: '2026-09-05', expiresAt: searchDate }), // 91 days
    searchFixture(title, 2, { status: 'pending' }),
    searchFixture(title, 3, { verifiedAt: '2026-12-01', expiresAt: '2026-12-04' }),
    searchFixture(title, 4, { example: true }),
    searchFixture(title, 5, { verifiedAt: '2026-12-06' }),
  ];
  const { search, cards, verification } = await openSearch(page, missions);
  const ids = cards.getByRole('heading');
  await search.fill('MISIO\u0301N UTIL');
  await expect(ids).toHaveText([title, title]);
  await expect(cards.locator('[data-mission-action]')).toHaveCount(1);
  await expect(cards.locator('[data-mission-action]')).toHaveAttribute('href', missions[0].url);
  await verification.selectOption('verified');
  await expect(cards).toHaveCount(1);
  await expect(ids).toHaveAttribute('id', 'mission-accent-test-0');
  await verification.selectOption('pending');
  await expect(cards).toHaveCount(1);
  await expect(ids).toHaveAttribute('id', 'mission-accent-test-2');
  await expect(cards.locator('[data-mission-action]')).toHaveCount(0);
  await verification.selectOption('');
  await expect(ids).toHaveText([title, title]);
  await expect(cards.locator('.badge.expired')).toHaveCount(0);
  await expect(verification.getByRole('option', { name: 'Expired', exact: true })).toHaveCount(0);
});

test('a board with only pending and expired listings offers no recruitment actions', async ({ page }) => {
  const records = [
    searchFixture('Pending listing', 0, { status: 'pending', kind: 'organization' }),
    searchFixture('Expired listing', 1, {
      expiresAt: '2026-12-04', verifiedAt: '2026-12-01', evidence: 'https://example.test/mission/1',
    }),
    searchFixture('Example listing', 2, { example: true }),
  ];
  const { cards, search, verification } = await openSearch(page, records);
  await expect(cards.locator('.badge')).toHaveText(['Pending review']);
  await expect(cards.locator('[data-mission-action]')).toHaveCount(0);
  await expect(cards.getByText('Not accepting volunteers')).toHaveCount(1);
  const pending = page.getByRole('article', { name: 'Pending listing' });
  const expired = page.getByRole('article', { name: 'Expired listing' });
  await expect(pending.getByText(/waiting for verification.*maintainer verifies it and publishes.*No opening date is set/)).toBeVisible();
  await expect(expired).toHaveCount(0);
  await expect(page.locator(`#mission-grid a[href="${records[1].url}"]`)).toHaveCount(0);
  await expect(page.locator('#result-count')).toHaveText('0 open · 1 pending · 1 shown');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('#partner-count')).toHaveText('0');
  await expect(page.locator('#empty')).toBeVisible();
  await expect(page.locator('#empty')).toHaveText('No verified opportunities are listed right now. Please check back later.');
  await expect(page.getByRole('link', { name: 'Browse all beginner tasks on GitHub' })).toBeVisible();
  await verification.selectOption('verified');
  await expect(cards).toHaveCount(0);
  const empty = page.locator('#empty');
  await expect(empty).toHaveText('No verified opportunities are listed right now. Please check back later.');
  await verification.selectOption('');
  await search.fill('Expired listing');
  await expect(cards).toHaveCount(0);
  await expect(empty).toHaveText('No verified opportunities are listed right now. Please check back later.');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.clock.runFor(1);
  await expect(verification).toHaveValue('');
  await expect(cards.locator('.badge')).toHaveText(['Pending review']);
  await expect(cards.locator('[data-mission-action]')).toHaveCount(0);
  await expect(expired).toHaveCount(0);

  // Publishing one verified listing creates a real filter-miss case.
  Object.assign(records[0], { status: 'verified', reviewer: 'Fixture reviewer', consentEvidence: 'https://example.test/consent' });
  await page.reload();
  await expect(pending.locator('[data-mission-action]')).toHaveAttribute('href', records[0].url);
  await expect(pending.getByText(/waiting for verification/)).toHaveCount(0);
  await expect(expired).toHaveCount(0);
  await expect(empty).toBeHidden();
  await search.fill('missing');
  await expect(empty).toHaveText('No missions match your search or filters. Try changing your search or clearing the filters.');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.clock.runFor(1);
  await expect(pending.locator('[data-mission-action]')).toHaveAttribute('href', records[0].url);
  await expect(expired).toHaveCount(0);
  await expect(empty).toBeHidden();
});

test('an active normalized query stays applied when one match expires at midnight UTC', async ({ page }) => {
  const title = 'Misión útil';
  const missions = [
    searchFixture(title, 0, { expiresAt: searchDate, verifiedAt: '2026-12-01' }),
    searchFixture(title, 1),
    searchFixture('Different active title', 2),
  ];
  const { search, cards, verification } = await openSearch(page, missions, `${searchDate}T23:59:59.999Z`);
  await search.fill('MISION UTIL');
  await verification.selectOption('verified');
  await expect(cards.locator('[data-mission-action]')).toHaveCount(2);
  await page.clock.runFor(1);
  await expect(search).toHaveValue('MISION UTIL');
  await expect(verification).toHaveValue('verified');
  await expect(cards).toHaveCount(1);
  await expect(cards.locator('[data-mission-action]')).toHaveAttribute('href', missions[1].url);
});

test('search handles accented and non-Latin input without changing displayed titles', async ({ page }) => {
  const titles = ['Misión de apoyo', 'Año de prueba', 'Ano de prueba', 'किताब', 'कतब'];
  const { search, headings } = await loadSearchFixtures(page, titles);
  await expect(headings).toHaveText(titles);
  for (const [query, title] of [
    ['misión', titles[0]], ['mision', titles[0]], ['misio\u0301n', titles[0]],
    ['año', titles[1]], ['ano', titles[2]], ['किताब', titles[3]], ['कतब', titles[4]],
  ]) {
    await search.fill(query);
    await expect(headings, query).toHaveText([title]);
  }
  await search.fill('mision');
  await page.getByRole('combobox', { name: 'Your skill', exact: true }).selectOption('Design');
  await expect(headings).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.clock.runFor(1);
  await expect(headings).toHaveText(titles);
});


test('all Spanish letters and accented variants work in the search input', async ({ page }) => {
  const alphabet = [...'abcdefghijklmnñopqrstuvwxyz'];
  const accented = [...'áéíóú'];
  const vowels = [...'aeiou'];
  const token = character => `qx${character}xz`;
  const letters = [...alphabet, ...accented, 'ü'];
  const { search, headings } = await loadSearchFixtures(page, letters.map(token));

  for (const [index, character] of letters.entries()) {
    const plain = vowels[accented.indexOf(character)] ?? character;
    const variant = accented[vowels.indexOf(plain)];
    const expected = [token(plain), ...(variant ? [token(variant)] : [])];
    const title = token(character);
    for (const query of new Set([title, title.toUpperCase(), title.normalize('NFD'), title.toUpperCase().normalize('NFD')])) {
      await search.fill(query);
      await expect(headings, `letter ${index + 1}: ${query}`).toHaveText(expected);
    }
  }
});

test('search and rendering keep punctuation, symbols and emoji literal', async ({ page }) => {
  const asciiPunctuation = [[33, 47], [58, 64], [91, 96], [123, 126]]
    .flatMap(([first, last]) => Array.from({ length: last - first + 1 },
      (_, index) => String.fromCharCode(first + index)));
  const symbols = [...asciiPunctuation, '¿', '¡', '«', '»', '“', '”', '‘', '’', '–', '—',
    '€', '£', '…', '×', '✓', '🙂', '👩‍💻', '✈️', '✈', '<img src=x>'];
  const token = symbol => `qx${symbol}xz`;
  const { search, headings } = await loadSearchFixtures(page, symbols.map(token));
  for (const symbol of symbols) {
    const query = token(symbol);
    await search.fill(query);
    await expect(headings, query).toHaveText([query]);
  }
  await search.fill(token('<img src=x>'));
  await expect(page.locator('#mission-grid img')).toHaveCount(0);
});

test('Spanish and English special characters also work together in one query', async ({ page }) => {
  const title = '¿Misión? "Año" & ¡Pingüino!';
  const { search, headings } = await loadSearchFixtures(page, [title]);
  for (const query of [title, title.normalize('NFD'), '¿MISION? "AÑO" & ¡PINGÜINO!']) {
    await search.fill(query);
    await expect(headings, query).toHaveText([title]);
  }
  for (const query of [title.replace('ñ', 'n'), title.replace('ü', 'u'), title.replace('&', '+')]) {
    await search.fill(query);
    await expect(headings, query).toHaveCount(0);
  }
});

test.describe('Turkish browser locale', () => {
  test.use({ locale: 'tr-TR' });

  test('search keeps the same casing and narrow accent rules', async ({ page }) => {
    const titles = ['Istanbul', 'Misión útil', 'Año', 'Pingüino'];
    const { search, headings } = await loadSearchFixtures(page, titles);
    await expect(headings).toHaveText(titles);
    for (const [query, title] of [
      ['istanbul', 'Istanbul'], ['ISTANBUL', 'Istanbul'],
      ['MISION UTIL', 'Misión útil'], ['misio\u0301n u\u0301til', 'Misión útil'],
      ['AÑO', 'Año'], ['PINGÜINO', 'Pingüino'],
    ]) {
      await search.fill(query);
      await expect(headings, query).toHaveText([title]);
    }
    for (const query of ['ıstanbul', 'ano', 'pinguino']) {
      await search.fill(query);
      await expect(headings, query).toHaveCount(0);
    }
  });
});
