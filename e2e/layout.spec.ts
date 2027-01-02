import { expect, test, type Page } from '@playwright/test';
import process from 'node:process';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';
import { BEEFIT_THEMES, APPEARANCE_KEY } from '../src/lib/appearance';

// Mobile layout regression: on every page, at common iPhone widths, nothing may spill past the screen,
// form controls may not overlap, and badges must sit inside the control they belong to.
const WIDTHS = [320, 375, 390, 402, 430];
const PAGES = ['dashboard', 'diary', 'training', 'progress', 'foods', 'recipes', 'planner', 'shopping', 'pantry', 'settings', 'more'];

function seedData() {
  const d = createDefaultData();
  d.body = [{ id: 'b1', date: '2026-11-01', weight: 85 }, { id: 'b2', date: '2026-11-20', weight: 84.2 }];
  d.workouts = [
    { id: 'w1', date: '2026-12-01', name: 'Push', exercises: [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 8, weight: 60 }] }] },
    { id: 'w2', date: '2026-12-08', name: 'Push', exercises: [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 5, weight: 70 }] }] },
  ];
  d.grocery = [
    { id: 'g1', name: 'Oats', category: 'grains', quantity: 500, unit: 'g', checked: false, source: 'manual' },
    { id: 'g2', name: 'Bananas', category: 'fruits', quantity: 6, unit: 'piece', checked: false, source: 'manual' },
  ];
  return d;
}

async function seed(page: Page, theme: string, mode: 'light' | 'dark') {
  const d = seedData();
  d.settings.theme = mode;
  await page.addInitScript(({ raw, key, akey, theme }) => {
    localStorage.setItem(key, raw);
    localStorage.setItem(akey, theme);
  }, { raw: JSON.stringify(d), key: STORAGE_KEY, akey: APPEARANCE_KEY, theme });
}

/** Returns human-readable layout problems for the current screen. */
async function audit(page: Page) {
  // Measure with the real font: the web font swaps in after first paint (and a wide fallback stays offline).
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const problems: string[] = [];
    const vw = window.innerWidth;
    const root = document.documentElement;
    if (root.scrollWidth > vw + 1) problems.push(`page scrolls sideways (${root.scrollWidth} > ${vw})`);
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.closest('.sr-only, .skip, [hidden], details:not([open]) > :not(summary)');
    };
    const name = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label')}]` : ''}${el.className && typeof el.className === 'string' ? `.${el.className.split(' ')[0]}` : ''} "${(el.textContent || (el as HTMLInputElement).value || '').trim().slice(0, 30)}"`;
    // Anything inside a horizontal scroller (the sub-navigation, tables) may scroll by design.
    const inScroller = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if (o === 'auto' || o === 'scroll' || o === 'hidden') return p !== document.body && p !== root;
      }
      return false;
    };
    // With a dialog open, only the dialog is usable; the page behind it is covered.
    const scope = document.querySelector('[role=dialog]') ?? document;
    const controls = [...scope.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, textarea, button, .badge, .field-label')].filter(visible);
    for (const el of controls) {
      if (inScroller(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1) problems.push(`${name(el)} outside screen (${Math.round(r.left)}–${Math.round(r.right)})`);
    }
    // Content stays inside its card or dialog.
    for (const box of scope.querySelectorAll('.panel, .modal, .menu-item, .food-row')) {
      if (!visible(box) || inScroller(box)) continue;
      const outer = box.getBoundingClientRect();
      for (const el of box.querySelectorAll(':scope > *, li')) {
        if (!visible(el) || inScroller(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.left < outer.left - 1 || r.right > outer.right + 1) { problems.push(`${name(el)} spills out of ${name(box).slice(0, 40)}`); break; }
      }
    }
    // Sub-navigation fits without hidden, sideways-scrolled tabs.
    // (Only judged with the real font; with a wider offline fallback the tabs scroll sideways by design.)
    if (document.fonts.check('600 14px Atkinson Hyperlegible')) for (const nav of scope.querySelectorAll('.subnav')) if (nav.scrollWidth > nav.clientWidth + 1) problems.push('sub-navigation is cut off');
    const fields = controls.filter((el) => el.matches('input, select, textarea'));
    for (let i = 0; i < fields.length; i++) {
      for (let j = i + 1; j < fields.length; j++) {
        const a = fields[i].getBoundingClientRect(); const b = fields[j].getBoundingClientRect();
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 1 && h > 1) problems.push(`${name(fields[i])} overlaps ${name(fields[j])}`);
      }
    }
    // Fields that share a row must line up: same top for labels, same height for the controls.
    for (const row of scope.querySelectorAll('.row-2, .pair, .body-form, .macro-grid')) {
      if (!visible(row)) continue;
      const kids = [...row.querySelectorAll(':scope > .field')].filter(visible);
      const byTop = new Map<number, Element[]>();
      for (const k of kids) {
        const t = Math.round(k.getBoundingClientRect().top);
        const key = [...byTop.keys()].find((x) => Math.abs(x - t) < 20) ?? t;
        byTop.set(key, [...(byTop.get(key) ?? []), k]);
      }
      for (const group of byTop.values()) {
        const inputs = group.map((k) => k.querySelector('input, select')).filter(Boolean) as Element[];
        const heights = inputs.map((x) => Math.round(x.getBoundingClientRect().height));
        const bottoms = inputs.map((x) => Math.round(x.getBoundingClientRect().bottom));
        if (Math.max(...heights) - Math.min(...heights) > 2) problems.push(`uneven field heights ${heights.join('/')} in ${name(row)}`);
        if (Math.max(...bottoms) - Math.min(...bottoms) > 2) problems.push(`misaligned fields ${bottoms.join('/')} in ${name(row)}`);
      }
    }
    for (const b of document.querySelectorAll('.badge')) {
      if (!visible(b)) continue;
      const host = b.closest('button')!.getBoundingClientRect(); const r = b.getBoundingClientRect();
      if (r.top < host.top - 1 || r.bottom > host.bottom + 1 || r.left < host.left - 1 || r.right > host.right + 1) problems.push(`badge "${b.textContent}" outside its button`);
    }
    // Exactly one bottom tab looks selected.
    const active = [...document.querySelectorAll('.sidebar .nav-item')].filter((n) => n.classList.contains('is-active'));
    if (active.length !== 1) problems.push(`${active.length} active tabs`);
    return problems;
  });
}

// Chromium by default; LAYOUT_BROWSER=webkit runs the same checks in Safari's engine, which draws
// its own date and number controls (CI installs Chromium only).
test.use({ isMobile: true, hasTouch: true, browserName: process.env.LAYOUT_BROWSER === 'webkit' ? 'webkit' : 'chromium' });

for (const width of WIDTHS) {
  test(`mobile layout at ${width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 800 });
    const theme = BEEFIT_THEMES[WIDTHS.indexOf(width) % BEEFIT_THEMES.length].id;
    await seed(page, theme, width % 2 ? 'light' : 'dark');
    const found: string[] = [];
    for (const p of PAGES) {
      await page.goto(`/#/${p}`);
      await page.locator('.page').first().waitFor();
      found.push(...(await audit(page)).map((x) => `${p}: ${x}`));
    }
    // Dialogs and forms that only appear after a tap.
    await page.goto('/#/diary');
    await page.getByRole('button', { name: 'Add breakfast' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Add custom food' }).click();
    found.push(...(await audit(page)).map((x) => `custom food: ${x}`));
    for (const [route, button, label] of [['foods', 'Add food', 'food editor'], ['recipes', 'New recipe', 'recipe editor']]) {
      await page.goto(`/#/${route}`);
      await page.getByRole('button', { name: button, exact: true }).click();
      await page.getByRole('dialog').waitFor();
      found.push(...(await audit(page)).map((x) => `${label}: ${x}`));
    }
    await page.goto('/#/training');
    await page.getByRole('button', { name: /^Start / }).first().click();
    found.push(...(await audit(page)).map((x) => `workout: ${x}`));
    await page.getByRole('button', { name: 'Add exercises' }).click();
    found.push(...(await audit(page)).map((x) => `exercise picker: ${x}`));
    expect(found).toEqual([]);
  });
}

test('tapping tabs leaves only the current tab highlighted', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, 'iron-hive', 'dark');
  await page.goto('/#/dashboard');
  const nav = page.getByRole('navigation', { name: 'Main' });
  const colors = () => nav.locator('.nav-item').evaluateAll((els) => els.map((e) => getComputedStyle(e).color));
  for (const tab of ['Train', 'Progress', 'More', 'Today']) {
    await nav.getByRole('button', { name: new RegExp(`^${tab}`) }).tap();
    const c = await colors();
    const activeIndex = ['Today', 'Nutrition', 'Train', 'Progress', 'More'].indexOf(tab);
    const others = c.filter((_, i) => i !== activeIndex);
    expect(new Set(others).size, `inactive tabs differ after tapping ${tab}: ${c.join(', ')}`).toBe(1);
    expect(others[0]).not.toBe(c[activeIndex]);
  }
  // A control left "hovered" by the last tap (iOS keeps it) must not look like the current tab.
  await nav.getByRole('button', { name: /^Train/ }).hover();
  await page.evaluate(() => { location.hash = '#/progress'; });
  await expect(nav.getByRole('button', { name: /^Progress/ })).toHaveAttribute('aria-current', 'page');
  const c = await colors();
  expect(c[2], `Train looks selected on Progress: ${c.join(', ')}`).toBe(c[0]);
  expect(c[3]).not.toBe(c[0]);
  await page.evaluate(() => { location.hash = '#/more'; });
  // The shopping count sits on the More tab and on its menu row, never at the top of the screen.
  for (const b of await page.locator('.badge').all()) expect((await b.boundingBox())!.y).toBeGreaterThan(40);
});
