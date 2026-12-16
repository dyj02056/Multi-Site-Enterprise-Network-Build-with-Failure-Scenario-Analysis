import { test, expect, type Page } from '@playwright/test';

const NODES = ['hq-r', 'br1-r', 'br2-r', 'isp-r', 'hq-sw', 'br1-sw', 'br2-sw', 'hq-h10', 'hq-h20', 'hq-srv30', 'br1-h10', 'br1-h20', 'br2-h10', 'br2-h20'];
const IDS = ['F1', 'F2', 'F3', 'F4', 'F5'];
const PAGES = ['/', '/topology', '/ip-plan', '/devices', '/devices/hq-r', '/devices/hq-h10', '/scenarios', ...IDS.map((i) => `/scenarios/${i}`)];

// Collect console errors and uncaught page errors for the test's page.
test.beforeEach(async ({ page }) => {
  const errs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  (page as Page & { __errs: string[] }).__errs = errs;
});
test.afterEach(async ({ page }, info) => {
  // 404 pages legitimately log a failed-resource console error; skip those.
  if (info.title.includes('404')) return;
  expect((page as Page & { __errs: string[] }).__errs).toEqual([]);
});

test('home: title, 5 scenario links with status', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('3개 거점 가상망');
  const cards = page.getByTestId('scenario-card');
  await expect(cards).toHaveCount(5);
  for (const id of IDS) await expect(page.locator(`a[href="/scenarios/${id}"]`)).toHaveCount(1);
  for (const c of await cards.all()) await expect(c).toContainText(/실행됨|미실행/);
});

test('topology: svg, 14 nodes, legend', async ({ page }) => {
  await page.goto('/topology');
  await expect(page.getByTestId('topology-svg')).toBeVisible();
  for (const n of NODES) await expect(page.locator(`[data-node="${n}"]`).first()).toBeAttached();
  await expect(page.locator('ul.legend')).toContainText('OSPF Area 0');
});

test('ip-plan: key subnets', async ({ page }) => {
  await page.goto('/ip-plan');
  for (const s of ['10.1.10.0/24', '198.51.100.0/30', '172.16.1.0/30']) await expect(page.getByText(s).first()).toBeVisible();
});

test('device hq-r: configs listed and downloadable', async ({ page, request }) => {
  await page.goto('/devices/hq-r');
  for (const f of ['frr.conf', 'swanctl.conf', 'nftables.conf']) {
    await expect(page.getByRole('heading', { level: 3, name: f })).toBeVisible();
    const href = await page.locator(`a[download][href$="/${f}"]`).getAttribute('href');
    expect(href).toBe(`/downloads/hq-r/${f}`);
    expect((await request.get(href!)).status()).toBe(200);
  }
});

test('device hq-h10 shows hosts/setup.sh', async ({ page }) => {
  await page.goto('/devices/hq-h10');
  await expect(page.getByText('hosts/setup.sh').first()).toBeVisible();
});

test('scenario F1: not-run state and analysis headings', async ({ page }) => {
  await page.goto('/scenarios/F1');
  await expect(page.getByText('미실행').first()).toBeVisible();
  await expect(page.getByText('make scenarios').first()).toBeVisible();
  for (const h of ['근본 원인', '복구', '재발 방지']) await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
});

test('404: unknown scenario (Korean)', async ({ page }) => {
  const res = await page.goto('/scenarios/F9');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('페이지를 찾을 수 없습니다');
});

test('404: unknown device (Korean)', async ({ page }) => {
  const res = await page.goto('/devices/nope');
  expect(res?.status()).toBe(404);
  await expect(page.getByText('페이지를 찾을 수 없습니다')).toBeVisible();
});

test('keyboard: Tab reaches first nav link with visible focus outline', async ({ page }) => {
  await page.goto('/');
  const first = page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link').first();
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab');
    if (await first.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(first).toBeFocused();
  const style = await first.evaluate((el) => { const s = getComputedStyle(el); return { style: s.outlineStyle, width: s.outlineWidth }; });
  expect(style.style).not.toBe('none');
  expect(parseFloat(style.width)).toBeGreaterThan(0);
});

test('nav links present', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  for (const t of ['개요', '구성도', 'IP 계획', '장비·설정', '장애 시나리오']) await expect(nav.getByRole('link', { name: t })).toBeVisible();
});

test.describe('mobile 375x812', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  for (const p of ['/', '/topology', '/ip-plan', '/devices', '/devices/hq-r', '/scenarios', '/scenarios/F1']) {
    test(`no horizontal page overflow ${p}`, async ({ page }) => {
      await page.goto(p);
      const o = await page.evaluate(() => ({ sw: document.scrollingElement!.scrollWidth, iw: window.innerWidth }));
      expect(o.sw).toBeLessThanOrEqual(o.iw + 1);
    });
  }
});

test('a11y smoke: h1, lang, accessible names, no console errors on all pages', async ({ page }) => {
  for (const p of PAGES) {
    await page.goto(p);
    await expect(page.locator('h1'), p).toHaveCount(1);
    expect(await page.locator('html').getAttribute('lang'), p).toBe('ko');
    const bad = await page.evaluate(() => {
      const out: string[] = [];
      document.querySelectorAll('img').forEach((el) => {
        if (el.getAttribute('aria-hidden') === 'true') return;
        if (!(el.getAttribute('alt') ?? el.getAttribute('aria-label'))) out.push('img');
      });
      document.querySelectorAll('svg').forEach((el) => {
        if (el.getAttribute('aria-hidden') === 'true') return;
        const lb = el.getAttribute('aria-labelledby');
        const named = el.getAttribute('aria-label') || (lb && lb.split(/\s+/).every((id) => document.getElementById(id)?.textContent?.trim())) || el.querySelector(':scope > title')?.textContent?.trim();
        if (!named) out.push('svg');
      });
      return out;
    });
    expect(bad, `${p} unnamed images/svg`).toEqual([]);
  }
});
