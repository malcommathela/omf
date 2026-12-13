import { test, expect } from '@playwright/test';
import { readdir } from 'node:fs/promises';

const home = new URL('https://onemealforward.dev/');
const repo = 'https://github.com/onemealforward/omf';

test.describe('published files', () => {
  test.use({ javaScriptEnabled: false });

  test('the initial homepage identifies one indexable page', async ({ page, request }) => {
    expect((await page.goto('/')).status()).toBe(200);
    const head = page.locator('head');
    const singletonMetadata = [
      'title',
      'link[rel~="canonical" i]',
      'meta[name="description" i]',
      'meta[name="twitter:card" i]',
      ...['type', 'site_name', 'title', 'description', 'url', 'image',
        'image:type', 'image:width', 'image:height', 'image:alt']
        .map(property => `meta[property="og:${property}" i]`)
    ];
    for (const selector of singletonMetadata) {
      await expect(page.locator(selector), selector).toHaveCount(1);
      await expect(head.locator(selector), selector).toHaveCount(1);
    }
    await expect(page).toHaveTitle(/\S/);
    await expect(head.locator('link[rel~="canonical" i]')).toHaveAttribute('href', home.href);
    await expect(head.locator('meta[property="og:url"]')).toHaveAttribute('content', home.href);
    await expect(head.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');
    await expect(head.locator('meta[property="og:image:type"]')).toHaveAttribute('content', 'image/png');
    const description = head.locator('meta[name="description" i]');
    await expect(description).toHaveAttribute('content', /\S/);
    await expect(head.locator('meta[property="og:title"]')).toHaveAttribute('content', await page.title());
    await expect(head.locator('meta[property="og:description"]')).toHaveAttribute('content', await description.getAttribute('content'));
    await expect(head.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary');
    const robots = await head.locator('meta[name="robots" i],meta[name="googlebot" i]').evaluateAll(tags => tags.map(tag => tag.content));
    expect(robots.join(',')).not.toMatch(/\b(noindex|none)\b/i);
    await expect(page.locator('html')).toHaveAttribute('lang', /\S/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/\S/);

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const entries = await page.evaluate(xml => {
      const root = new DOMParser().parseFromString(xml, 'application/xml').documentElement;
      const ns = 'http://www.sitemaps.org/schemas/sitemap/0.9';
      if (root.localName !== 'urlset' || root.namespaceURI !== ns) return [];
      return Array.from(root.children, url => url.localName === 'url' && url.namespaceURI === ns
        ? Array.from(url.getElementsByTagNameNS(ns, 'loc'), loc => loc.textContent.trim()) : []);
    }, await sitemap.text());
    expect(entries).toEqual([[home.href]]);

    const robotsFile = await request.get('/robots.txt');
    expect(robotsFile.status()).toBe(200);
    expect((await robotsFile.text()).trim().split(/\r?\n/)).toEqual([
      'User-agent: *',
      'Disallow:',
      'Sitemap: https://onemealforward.dev/sitemap.xml'
    ]);

    // Review each new HTML route before including it in the Pages artifact.
    const files = await readdir('dist', { recursive: true });
    expect(files.filter(file => /\.html?$/i.test(file))).toEqual(['index.html']);
  });

  test('the homepage declares one WebSite name and canonical URL', async ({ page }) => {
    await page.goto('/');
    const website = page.locator('script[type="application/ld+json"]');
    await expect(website).toHaveCount(1);
    const metadata = JSON.parse(await website.textContent());
    expect(metadata).toEqual({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'One Meal Forward',
      url: home.href
    });
    await expect(page.locator('head link[rel~="canonical" i]')).toHaveAttribute('href', metadata.url);
    await expect(page.locator('head meta[property="og:site_name"]')).toHaveAttribute('content', metadata.name);
  });

  test('navigation and preview assets resolve from the custom domain', async ({ page, request }) => {
    await page.goto('/');
    const brokenFragments = await page.locator('a[href^="#"]').evaluateAll(links =>
      links.map(link => link.hash.slice(1)).filter(id => !document.getElementById(id)));
    expect(brokenFragments).toEqual([]);
    await expect(page.locator(`a[href="${repo}/blob/main/docs/first-contribution.md"]`)).toBeVisible();
    const intake = page.getByRole('link', { name: 'Suggest an organization task' });
    await expect(intake).toBeVisible();
    await expect(intake).toHaveAttribute('href', repo + '/issues/new?template=mission.yml');
    await expect(page.getByText(/the GitHub form is public and requires sign-in/i)).toBeVisible();
    const beginner = page.getByRole('link', { name: 'Browse all beginner tasks on GitHub' });
    await expect(beginner).toBeVisible();
    const issues = new URL(await beginner.getAttribute('href'));
    expect(issues.origin + issues.pathname).toBe(repo + '/issues');
    expect(issues.searchParams.get('q')).toBe('is:issue is:open label:"good first issue"');
    await expect(page.locator('#filters')).toBeHidden();

    const image = page.locator('meta[property="og:image"]');
    await expect(image).toHaveAttribute('content', new URL('shared-plate.png', home).href);
    const preview = await image.getAttribute('content');
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', /\S/);
    const resources = await page.locator('script[src],link[rel="stylesheet"],link[rel~="icon"],img[src]').evaluateAll(
      elements => elements.map(el => el.getAttribute('src') || el.getAttribute('href')));
    expect(resources).toEqual(expect.arrayContaining(['./favicon.svg', './styles.css', './app.js']));
    for (const ref of resources) expect(ref).toMatch(/^\.\//);
    for (const ref of [...resources, preview]) {
      const url = new URL(ref, home);
      expect(url.origin, ref).toBe(home.origin);
      expect(url.pathname.startsWith(home.pathname), ref).toBe(true);
      const assetPath = '/' + url.pathname.slice(home.pathname.length);
      expect((await request.get(assetPath)).status(), ref).toBe(200);
      if (ref === preview) {
        const dimensions = await page.evaluate(async path => {
          const img = new Image();
          img.src = path;
          await img.decode();
          return [img.naturalWidth, img.naturalHeight];
        }, assetPath);
        for (const [index, key] of ['width', 'height'].entries()) {
          await expect(page.locator(`meta[property="og:image:${key}"]`)).toHaveAttribute('content', String(dimensions[index]));
        }
      }
    }
  });
});

test('volunteer and organization routes survive a missing app module', async ({ page }) => {
  await page.route('**/app.js', route => route.abort());
  await page.goto('/');
  const beginner = page.getByRole('link', { name: 'browse all beginner tasks on GitHub' });
  await expect(beginner).toBeVisible();
  const destination = new URL(await beginner.getAttribute('href'));
  expect(destination.origin + destination.pathname).toBe(repo + '/issues');
  expect(destination.searchParams.get('q')).toContain('label:"good first issue"');
  await expect(page.locator('a[href*="template=mission.yml"]')).toBeVisible();
  await expect(page.locator('#filters')).toBeHidden();
  await expect(page.locator('#contribution-count')).not.toHaveText('0');
});

test('an empty board offers a next step without unusable filters', async ({ page }) => {
  await page.route('**/data/missions.json', route => route.fulfill({ json: [] }));
  await page.goto('/');
  await expect(page.locator('#result-count')).toHaveText('0 open · 0 pending · 0 shown');
  await expect(page.locator('.mission-card')).toHaveCount(0);
  await expect(page.locator('#empty')).toBeVisible();
  await expect(page.locator('#empty')).toHaveText('No verified opportunities are listed right now. Please check back later.');
  await expect(page.locator('#filters')).toBeHidden();
  await expect(page.getByRole('link', { name: 'browse all beginner tasks on GitHub' })).toBeVisible();
});
