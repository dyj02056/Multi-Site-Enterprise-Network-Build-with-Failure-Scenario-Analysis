import { test as base, expect, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const NODES = ['hq-r', 'br1-r', 'br2-r', 'isp-r', 'hq-sw', 'br1-sw', 'br2-sw', 'hq-h10', 'hq-h20', 'hq-srv30', 'br1-h10', 'br1-h20', 'br2-h10', 'br2-h20'];
const IDS = ['F1', 'F2', 'F3', 'F4', 'F5'];
const PAGES = ['/', '/topology', '/ip-plan', '/devices', '/devices/hq-r', '/devices/hq-h10', '/scenarios', ...IDS.map((i) => `/scenarios/${i}`)];

// Typed fixture: collects console errors and uncaught page errors per test and asserts none at the end.
// For 404 navigations Chromium may log "Failed to load resource ... 404" for the document itself;
// only that message (matching the navigated URL) is filtered, never pageerror or other console errors.
const test = base.extend<{ errs: string[] }>({
  errs: [async ({ page }, use) => {
    const errs: string[] = [];
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      if (/Failed to load resource.*404/.test(m.text()) && expectedNotFound.has(new URL(m.location().url).pathname)) return;
      errs.push(`console: ${m.text()} @ ${m.location().url}`);
    });
    page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
    await use(errs);
    expect(errs).toEqual([]);
  }, { auto: true }],
});
const expectedNotFound = new Set<string>();
const goto404 = async (page: Page, path: string) => {
  expectedNotFound.add(new URL(path, 'http://localhost').pathname);
  const res = await page.goto(path);
  return res;
};

test('home: title, 5 scenario links with status', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/3개 거점 가상망 랩/);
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

test('scenario F1: evidence state and analysis headings', async ({ page }) => {
  await page.goto('/scenarios/F1');
  // Evidence-aware: with evidence/F1.json the real run is shown, without it the 미실행 hint is shown.
  const hasEvidence = existsSync(join(process.cwd(), 'evidence', 'F1.json'));
  if (hasEvidence) {
    await expect(page.getByText('1. 정상 기준선 (baseline)').first()).toBeVisible();
    await expect(page.getByText('미실행')).toHaveCount(0);
  } else {
    await expect(page.getByText('미실행').first()).toBeVisible();
    await expect(page.getByText('make scenarios').first()).toBeVisible();
  }
  for (const h of ['근본 원인', '복구', '재발 방지']) await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
});

test('404: unknown scenario (Korean)', async ({ page }) => {
  const res = await goto404(page, '/scenarios/F9');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('페이지를 찾을 수 없습니다');
});

test('404: unknown device (Korean)', async ({ page }) => {
  const res = await goto404(page, '/devices/nope');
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
      // /topology passes because the SVG scrolls inside its own overflow region, not the page.
      expect(o.sw).toBeLessThanOrEqual(o.iw + 1);
    });
  }
});

for (const p of PAGES) {
  test(`a11y smoke ${p}: one h1, lang=ko, named svg/img`, async ({ page }) => {
    await page.goto(p);
    await expect(page.locator('h1')).toHaveCount(1);
    expect(await page.locator('html').getAttribute('lang')).toBe('ko');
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
    expect(bad).toEqual([]);
  });
}

test('security headers are set on pages', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(h['permissions-policy']).toContain('camera=()');
});
