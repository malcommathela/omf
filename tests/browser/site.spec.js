import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('filters, reset, pagination and empty state',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 await expect(page.locator('.mission-card')).toHaveCount(6);await expect(page.locator('#result-count')).toContainText('24 missions');
 await page.getByRole('button',{name:'Show more missions'}).click();await expect(page.locator('.mission-card')).toHaveCount(12);
 await page.getByLabel('Your skill').selectOption('Translation');await expect(page.locator('.mission-card')).toHaveCount(4);
 await page.getByLabel('Search missions',{exact:true}).fill('Spanish');await expect(page.locator('.mission-card')).toHaveCount(1);
 await page.getByRole('button',{name:'Clear filters'}).click();await expect(page.locator('.mission-card')).toHaveCount(6);
 await page.getByLabel('Availability').selectOption('In person');await expect(page.locator('#empty')).toBeVisible();
 await page.getByRole('button',{name:'Clear filters'}).click();await expect(page.locator('#contribution-count')).toHaveText('0');await expect(page.locator('#partner-count')).toHaveText('0');
 expect(errors).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});
test('WCAG automated accessibility scan',async({page})=>{await page.goto('/');await expect(page.locator('.mission-card')).toHaveCount(6);expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);});
test('keyboard skip link, safe search and load error fallback',async({page})=>{
 await page.goto('/');await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to content'})).toBeFocused();
 await page.getByLabel('Search missions',{exact:true}).fill('<img src=x onerror=alert(1)>');await expect(page.locator('#empty')).toBeVisible();expect(await page.locator('#mission-grid img').count()).toBe(0);
 await page.route('**/data/missions.json',route=>route.abort());await page.reload();await expect(page.locator('#result-count')).toContainText('could not be loaded');await expect(page.locator('#empty a')).toHaveAttribute('href',/github.com/);
});
test('JavaScript-free fallback',async({browser})=>{const context=await browser.newContext({javaScriptEnabled:false});const page=await context.newPage();await page.goto('http://127.0.0.1:4173');await expect(page.getByRole('link',{name:'browse all beginner tasks on GitHub'})).toBeVisible();await context.close();});

async function tabUntil(page, locator) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await locator.evaluate(element => element === document.activeElement).catch(() => false)) return;
    await page.keyboard.press('Tab');
  }
  await expect(locator).toBeFocused();
}

async function expectVisibleFocus(locator) {
  await expect(locator).toBeFocused();
  await expect(locator).toBeVisible();
  await expect(locator).toBeInViewport();
  const outline = await locator.evaluate(element => {
    const style = getComputedStyle(element);
    return { width: style.outlineWidth, style: style.outlineStyle, color: style.outlineColor, offset: style.outlineOffset };
  });
  expect(outline).toEqual({ width: '3px', style: 'solid', color: 'rgb(163, 77, 36)', offset: '4px' });
}

test('keyboard-only journey from skip link through filters to a mission task', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.mission-card')).toHaveCount(6);
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await tabUntil(page, skip);
  await expectVisibleFocus(skip);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  const nonCoderPath = page.getByRole('link', { name: 'I don’t code', exact: true });
  await tabUntil(page, nonCoderPath);
  await expectVisibleFocus(nonCoderPath);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#non-coders$/);
  const skill = page.getByLabel('Your skill');
  await tabUntil(page, skill);
  await expectVisibleFocus(skill);
  await page.keyboard.press('t');
  await expect(skill).toHaveValue('Translation');
  const response = await page.request.get('/data/missions.json');
  expect(response.ok()).toBe(true);
  const tasks = await response.json();
  const total = tasks.filter(task => task.skill === 'Translation').length;
  const shown = Math.min(total, 6);
  await expect(page.locator('.mission-card')).toHaveCount(shown);
  await expect(page.locator('#result-count')).toHaveText(`${total} missions match · showing ${shown}`);
  await expect(skill).toBeFocused();
  const task = page.getByRole('link', { name: 'View task on GitHub: Translate the interface into Spanish' });
  await tabUntil(page, task);
  await expectVisibleFocus(task);
  const taskUrl = 'https://github.com/onemealforward/omf/issues/2';
  await expect(task).toHaveAttribute('href', taskUrl);
  await page.route(taskUrl, route => route.fulfill({ contentType: 'text/html', body: '<title>Task</title>Mission task' }));
  await Promise.all([page.waitForURL(taskUrl), page.keyboard.press('Enter')]);
  await expect(page).toHaveURL(taskUrl);
});

test('keyboard reaches the contribution guidance from How to contribute', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.mission-card')).toHaveCount(6);
  const contribute = page.getByRole('link', { name: 'How to contribute', exact: true });
  await tabUntil(page, contribute);
  await expectVisibleFocus(contribute);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#contribute$/);
  const guide = page.getByRole('link', { name: 'Read the browser-only guide' });
  await tabUntil(page, guide);
  await expectVisibleFocus(guide);
  const guideUrl = 'https://github.com/onemealforward/omf/blob/main/docs/first-contribution.md';
  await expect(guide).toHaveAttribute('href', guideUrl);
  await page.route(guideUrl, route => route.fulfill({ contentType: 'text/html', body: '<title>Guide</title>Contribution guide' }));
  await Promise.all([page.waitForURL(guideUrl), page.keyboard.press('Enter')]);
  await expect(page).toHaveURL(guideUrl);
});

test('Show more missions is keyboard-operable and moves focus to the first new mission', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.mission-card')).toHaveCount(6);
  const more = page.getByRole('button', { name: 'Show more missions' });
  await tabUntil(page, more);
  await expectVisibleFocus(more);
  await page.keyboard.press('Enter');
  await expect(page.locator('.mission-card')).toHaveCount(12);
  const firstNew = page.getByRole('link', { name: 'View task on GitHub: Review mobile usability on a real Android device' });
  await expectVisibleFocus(firstNew);
});

test('tabbing through the page has no focus traps or positive tabindex', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.mission-card')).toHaveCount(6);
  expect(await page.evaluate(() => [...document.querySelectorAll('[tabindex]')].filter(element => element.tabIndex > 0).length)).toBe(0);
  const funding = page.getByRole('link', { name: 'Funding research', exact: true });
  await expect(funding).toBeVisible();
  await expect(funding).toHaveAttribute('href', 'https://github.com/onemealforward/omf/blob/main/docs/funding-and-support.md');

  // Every visible control on this page should be reached once in DOM order.
  const controls = page.locator('a[href], button:enabled, input:enabled, select:enabled, textarea:enabled, summary, [tabindex="0"]')
    .filter({ visible: true });
  for (const control of await controls.all()) {
    await page.keyboard.press('Tab');
    await expectVisibleFocus(control);
  }

  // Tab may visit browser chrome before returning to the first link.
  await page.keyboard.press('Tab');
  if (!await page.evaluate(() => document.hasFocus())) {
    await page.keyboard.press('Tab');
  }
  await expectVisibleFocus(page.getByRole('link', { name: 'Skip to content' }));
});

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
  await expect(ids).toHaveText(Array(5).fill(title));
  await expect(cards.locator('[data-mission-action]')).toHaveCount(1);
  await expect(cards.locator('[data-mission-action]')).toHaveAttribute('href', missions[0].url);
  await verification.selectOption('verified');
  await expect(cards).toHaveCount(1);
  await expect(ids).toHaveAttribute('id', 'mission-accent-test-0');
  await verification.selectOption('pending');
  await expect(cards).toHaveCount(1);
  await expect(ids).toHaveAttribute('id', 'mission-accent-test-2');
  await expect(cards.locator('[data-mission-action]')).toHaveCount(0);
  await verification.selectOption('expired');
  await expect(cards.locator('.badge.expired')).toHaveCount(3);
  await expect(cards.locator('[data-mission-action]')).toHaveCount(0);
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
  await page.getByLabel('Your skill').selectOption('Design');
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

function keyboardMissions() {
  return [
    searchFixture('Keyboard stays visible mission', 0),
    searchFixture('Keyboard expires first mission', 1, { verifiedAt: '2026-12-01', expiresAt: searchDate }),
    searchFixture('Keyboard also stays mission', 2),
  ];
}

async function selectVerifiedByKeyboard(page, verification) {
  await tabUntil(page, verification);
  await page.keyboard.press('r');
  await expect(verification).toHaveValue('verified');
}

test('filtering keeps focus on the same mission when a re-render leaves it visible', async ({ page }) => {
  const { cards, headings, verification } = await openSearch(page, keyboardMissions());
  await selectVerifiedByKeyboard(page, verification);
  await expect(cards).toHaveCount(3);
  const staying = page.getByRole('link', { name: 'View task on GitHub: Keyboard stays visible mission' });
  await tabUntil(page, staying);
  await expectVisibleFocus(staying);
  await page.clock.runFor(12 * 60 * 60 * 1000 + 1000);
  await expect(headings).toHaveText(['Keyboard stays visible mission', 'Keyboard also stays mission']);
  await expect(page.locator('#result-count')).toContainText('2 missions match · showing 2');
  await expectVisibleFocus(staying);
});

test('focus moves to the result count when filtering removes the focused mission', async ({ page }) => {
  const { cards, headings, verification } = await openSearch(page, keyboardMissions());
  await selectVerifiedByKeyboard(page, verification);
  await expect(cards).toHaveCount(3);
  const expiring = page.getByRole('link', { name: 'View task on GitHub: Keyboard expires first mission' });
  await tabUntil(page, expiring);
  await expectVisibleFocus(expiring);
  const results = page.locator('#result-count');
  await expect(results).toHaveRole('status');
  await expect(results).toHaveAttribute('aria-live', 'polite');
  await page.clock.runFor(12 * 60 * 60 * 1000 + 1000);
  await expect(headings).toHaveText(['Keyboard stays visible mission', 'Keyboard also stays mission']);
  await expect(results).toHaveText('2 missions match · showing 2');
  await expect(results).toHaveAttribute('tabindex', '-1');
  await expect(results).toBeFocused();
  const staying = page.getByRole('link', { name: 'View task on GitHub: Keyboard stays visible mission' });
  await page.keyboard.press('Tab');
  await expect(staying).toBeFocused();
});

test('a first-time non-coder can find a task and understand comment submission',async({page},testInfo)=>{
 await page.goto('/');
 await expect(page.getByText('No coding experience required to contribute.',{exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'I don’t code',exact:true})).toBeInViewport();
 await page.getByRole('link',{name:'I don’t code',exact:true}).click();
 const path=page.locator('#non-coders');
 await expect(path).toContainText('A free GitHub account is required to submit work.');
 await expect(path).toContainText('No terminal, installation, fork or pull request is required');
 await path.getByText('What to put in your comment').click();
 await expect(path.locator('pre')).toContainText('Public source URL and date checked:');
 await expect(path).toContainText('Do not include private contacts');
 await expect(path.getByRole('link',{name:'public information research'})).toHaveAttribute('href','https://github.com/onemealforward/omf/issues/6');
 await page.getByLabel('Your skill').selectOption('Research');
 await expect(page.locator('.mission-card')).toHaveCount(4);
 await expect(page.locator('.mission-card').first().getByRole('link',{name:/View task on GitHub/})).toHaveAttribute('href','https://github.com/onemealforward/omf/issues/6');
 await page.getByRole('button',{name:'Clear filters'}).click();
 await page.goto('/');await page.screenshot({path:testInfo.outputPath('participation.png')});
});

test('developer can locate source, checks and the independent-review gate',async({page})=>{
 await page.goto('/');const path=page.locator('#developers');
 await expect(path.getByRole('link',{name:'Website code: site/'})).toHaveAttribute('href','https://github.com/onemealforward/omf/tree/main/site');
 await expect(path.getByRole('link',{name:'Tests: tests/'})).toHaveAttribute('href','https://github.com/onemealforward/omf/tree/main/tests');
 await expect(path.getByRole('link',{name:'CI results'})).toHaveAttribute('href','https://github.com/onemealforward/omf/actions');
 await expect(path.getByRole('link',{name:'Read the contributor guide'})).toHaveAttribute('href','https://github.com/onemealforward/omf/blob/main/CONTRIBUTING.md');
 await expect(path).toContainText('Founder-authored PRs need another authorized reviewer.');
 await expect(path).toContainText(/staff acceptance and actual use are separate/i);
});

async function expectSelectOptionsFit(page) {
  const fits = await page.evaluate(() => {
    const probe = document.createElement('span');
    document.body.appendChild(probe);
    const result = [...document.querySelectorAll('#filters select')].map(select => {
      probe.style.font = getComputedStyle(select).font;
      let widestWidth = 0;
      for (const option of select.options) {
        probe.textContent = option.textContent;
        widestWidth = Math.max(widestWidth, probe.getBoundingClientRect().width);
      }
      return widestWidth <= select.clientWidth - 50;
    });
    probe.remove();
    return result;
  });
  expect(fits).toEqual([true, true, true, true, true, true]);
}

async function expectNavWithinViewport(page) {
  const within = await page.evaluate(() => [...document.querySelectorAll('.header nav a')].every(link => {
    const rect = link.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth;
  }));
  expect(within).toBe(true);
}

test('320px reflow keeps contribution instructions and filters usable',async({page})=>{
 await page.setViewportSize({width:320,height:800});await page.goto('/');
 await expect(page.locator('.mission-card')).toHaveCount(6);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await expectNavWithinViewport(page);
 await expectSelectOptionsFit(page);
 expect(await page.evaluate(() => getComputedStyle(document.querySelector('#filters')).gridTemplateColumns.split(' ').length)).toBe(1);
 await page.getByLabel('Your skill').selectOption('Writing');
 await expect(page.locator('.mission-card')).toHaveCount(5);
 await page.getByRole('button',{name:'Clear filters'}).click();await expect(page.locator('.mission-card')).toHaveCount(6);
 await page.getByLabel('Verification',{exact:true}).selectOption('verified');
 await expectSelectOptionsFit(page);
 await expect(page.locator('.mission-card').first()).toBeVisible();
 await page.getByRole('button',{name:'Clear filters'}).click();await expect(page.locator('.mission-card')).toHaveCount(6);
});

test('800px width reached at 200% zoom keeps filter values readable',async({page})=>{
 await page.setViewportSize({width:800,height:900});await page.goto('/');
 await expect(page.locator('.mission-card')).toHaveCount(6);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await expectNavWithinViewport(page);
 await expectSelectOptionsFit(page);
 expect(await page.evaluate(() => getComputedStyle(document.querySelector('#filters')).gridTemplateColumns.split(' ').length)).toBe(3);
 await page.getByLabel('Your skill').selectOption('Translation');
 await expect(page.locator('.mission-card')).toHaveCount(4);
 await page.getByRole('button',{name:'Clear filters'}).click();await expect(page.locator('.mission-card')).toHaveCount(6);
 await page.setViewportSize({width:640,height:900});await page.reload();
 await expect(page.locator('.mission-card')).toHaveCount(6);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await expectSelectOptionsFit(page);
});
