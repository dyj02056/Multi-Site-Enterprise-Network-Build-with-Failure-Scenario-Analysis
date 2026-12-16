import { test as base, expect, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const NODES = ['hq-r', 'br1-r', 'br2-r', 'isp-r', 'hq-sw', 'br1-sw', 'br2-sw', 'hq-h10', 'hq-h20', 'hq-srv30', 'br1-h10', 'br1-h20', 'br2-h10', 'br2-h20'];
const IDS = ['F1', 'F2', 'F3', 'F4', 'F5'];
const PAGES = ['/', '/topology', '/ip-plan', '/devices', '/devices/hq-r', '/devices/hq-h10', '/scenarios', '/monitor', ...IDS.map((i) => `/scenarios/${i}`)];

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
  for (const id of IDS) await expect(cards.locator(`a[href="/scenarios/${id}"]`)).toHaveCount(1);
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
  for (const t of ['개요', '구성도', 'IP 계획', '장비·설정', '장애 시나리오', '관제']) await expect(nav.getByRole('link', { name: t })).toBeVisible();
});

test.describe('mobile 375x812', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  for (const p of ['/', '/topology', '/ip-plan', '/devices', '/devices/hq-r', '/scenarios', '/scenarios/F1', '/scenarios/F3', '/monitor']) {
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

// ---- N-2 monitor. The E2E server reads SIMULATED fixtures: M1, M2 present, M3 absent (see playwright.config.ts).
test.describe('monitor dashboard', () => {
  const tab = (page: Page, id: string) => page.getByRole('button', { name: new RegExp(`^${id} `) });

  test('shows the three elements on one screen', async ({ page }) => {
    await page.goto('/monitor');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('관제 대시보드');
    await expect(page.getByRole('heading', { level: 2, name: '회선 상태' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: /트래픽 상위/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: '알림', exact: true })).toBeVisible();
    await expect(page.getByTestId('link-card')).toHaveCount(5);
  });

  test('M1 replay: baseline is clean, step 3 fires link-down on br1, step 4 clears', async ({ page }) => {
    await page.goto('/monitor');
    await expect(page.getByTestId('alerts-empty')).toBeVisible(); // baseline
    const range = page.locator('#step-range');
    await range.fill('2'); // alert
    await expect(page.getByTestId('step-label')).toContainText('알림 발생');
    await expect(page.getByTestId('alert-list')).toContainText('회선 다운');
    await expect(page.getByTestId('alert-list')).toContainText('발생 중');
    await expect(page.locator('[data-link="br1-wan"]')).toContainText('다운');
    await expect(page.locator('[data-link="hq-wan"]')).toContainText('정상');
    await range.fill('3'); // recovered
    await expect(page.getByTestId('alert-list')).toContainText('해제됨');
    await range.fill('4'); // cleared
    await expect(page.getByTestId('alerts-empty')).toBeVisible();
  });

  test('slider is keyboard operable', async ({ page }) => {
    await page.goto('/monitor');
    await page.locator('#step-range').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('step-label')).toContainText('2/5');
  });

  test('M2: flooding host is top talker and utilisation is shown as a number', async ({ page }) => {
    await page.goto('/monitor');
    await tab(page, 'M2').click();
    await page.locator('#step-range').fill('2');
    await expect(page.getByTestId('top-list').locator('li').first()).toContainText('10.2.10.10');
    await expect(page.locator('[data-link="br1-wan"]')).toContainText('이용률 100%');
    await expect(page.getByTestId('alert-list')).toContainText('이용률 90% 이상');
  });

  test('M3 has no evidence: 미실행 is shown and no values are invented', async ({ page }) => {
    await page.goto('/monitor');
    await tab(page, 'M3').click();
    await expect(page.getByTestId('not-run')).toContainText('미실행');
    await expect(page.getByTestId('alerts-empty')).toHaveText('미실행');
    await expect(page.locator('#step-range')).toHaveCount(0);
    for (const c of await page.getByTestId('link-card').all()) await expect(c).toContainText('알 수 없음');
  });

  test('simulated fixtures are labelled as such on the page', async ({ page }) => {
    await page.goto('/monitor');
    await expect(page.getByText('test-fixture (simulated lab, NOT real evidence)')).toBeVisible();
  });
});

// ---- visuals and cross links (E2E reads simulated monitor fixtures: M1, M2 present, M3 absent)
test.describe('visual summaries and links', () => {
  test('home: result matrix has 5 fault + 3 monitor rows, monitor summary and links', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('matrix-row')).toHaveCount(8);
    await expect(page.getByRole('region', { name: '시나리오별 실행 결과 표' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: '관제 요약' })).toBeVisible();
    await expect(page.locator('a[href="/monitor"]').first()).toBeVisible();
    await expect(page.locator('a[href="/monitor#M1"]')).toHaveCount(1);
  });

  test('fault pages F1 and F3 link to their monitor scenario, F2 does not', async ({ page }) => {
    await page.goto('/scenarios/F1');
    await expect(page.getByTestId('monitor-link')).toContainText('M1');
    await expect(page.getByTestId('monitor-link')).toContainText('해제됨'); // simulated M1 fixture
    await page.goto('/scenarios/F3');
    await expect(page.getByTestId('monitor-link')).toContainText('미실행'); // M3 fixture absent
    await page.goto('/scenarios/F2');
    await expect(page.getByTestId('monitor-link')).toHaveCount(0);
  });

  test('monitor link opens the matching scenario via hash', async ({ page }) => {
    await page.goto('/scenarios/F1');
    await page.getByTestId('monitor-link').getByRole('link').click();
    await expect(page).toHaveURL(/\/monitor#M1$/);
    await expect(page.getByRole('button', { name: /^M1 / })).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/monitor#M2');
    await expect(page.getByRole('button', { name: /^M2 / })).toHaveAttribute('aria-pressed', 'true');
  });

  test('monitor: utilisation chart and alert timeline are drawn from the snapshots', async ({ page }) => {
    await page.goto('/monitor#M2');
    const chart = page.getByTestId('util-chart');
    await expect(chart.locator('svg[role="img"]')).toHaveAttribute('aria-label', /최대 100%/);
    await expect(chart.locator('path')).toHaveCount(5);
    const tl = page.getByRole('region', { name: '알림 단계별 표' });
    await expect(tl).toContainText('이용률 90% 이상');
    await expect(tl.locator('.tl.firing').first()).toBeVisible();
    await expect(tl.locator('.tl.cleared').first()).toBeVisible();
  });

  test('monitor M3 (no evidence) draws no chart', async ({ page }) => {
    await page.goto('/monitor#M3');
    await expect(page.getByTestId('not-run')).toBeVisible();
    await expect(page.getByTestId('util-chart')).toHaveCount(0);
  });
});
