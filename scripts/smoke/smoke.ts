/*
 * Drives the built app in Chrome, by day and by night, through what must keep
 * working: map, bars, position button, search, buoyage, my maps, tracks.
 * Nothing leaves the machine: map servers are answered with nothing.
 *
 *   npm run build && npm run smoke
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { Browser, BrowserContext, Page } from 'playwright-core';
import { chromium } from 'playwright-core';
import { PMTiles } from 'pmtiles';

const URL = process.argv[2] ?? 'http://localhost:11105/';
const failures: string[] = [];

function check(theme: string, name: string, ok: boolean): void {
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${theme} · ${name}\n`);
  if (!ok) failures.push(`${theme} · ${name}`);
}

// A GPS the test drives: `fakeGps(lat, lon, heading)`, boat at 3 m/s.
const FAKE_GPS = `
  const watchers = [];
  navigator.geolocation.watchPosition = (success) => {
    watchers.push(success);
    return watchers.length;
  };
  navigator.geolocation.clearWatch = () => undefined;
  window.fakeGps = (latitude, longitude, heading) => {
    for (const success of watchers) {
      success({
        timestamp: Date.now(),
        coords: { latitude, longitude, heading, speed: 3, accuracy: 5 },
      });
    }
  };
`;

const PHONE = { width: 390, height: 844 };
/** X full screen, in CSS pixels: 1280 x 800 pixels, 1.275 to the CSS pixel. */
const X_FULL = { width: 1004, height: 627 };

/**
 * Reload, on the map: NavIn opens again on the screen it was on (rule E3),
 * so the way there is forgotten first.
 * @param page - The page.
 * @param options - As for `page.reload`.
 * @param options.waitUntil - When the reload is done.
 */
async function reloadOnMap(
  page: Page,
  options?: { waitUntil: 'load' },
): Promise<void> {
  await page.evaluate(() => {
    localStorage.removeItem('ldb.navPath');
  });
  await page.reload(options);
}

/**
 * The buttons around the map come in packets that a swipe turns (upright
 * left and right, sideways up and down): before a touch on one of them, the
 * swipes that bring its packet on the screen, as a finger would.
 * @param page - The page.
 * @param selector - What is about to be touched.
 */
async function bringRailOf(page: Page, selector: string): Promise<void> {
  /* eslint-disable no-await-in-loop -- one swipe after the other */
  for (let turn = 0; turn < 4; turn += 1) {
    const moved = await page.evaluate((wanted) => {
      let element: Element | null = null;
      try {
        element = document.querySelector(wanted);
      } catch {
        return false;
      }
      const rail = element?.closest(
        '#clock, #searchBtn, #gearBtn, .top-tab, .side-rail-left > *, .rail-btn',
      );
      if (!element || !rail) return false;
      const box = element.getBoundingClientRect();
      const width = globalThis.innerWidth;
      const height = globalThis.innerHeight;
      let dx = 0;
      let dy = 0;
      if (box.left >= width) dx = -120;
      else if (box.right <= 0) dx = 120;
      else if (box.top >= height) dy = -120;
      else if (box.bottom <= 0) dy = 120;
      else return false;
      const shown = [
        ...document.querySelectorAll('#clock, #searchBtn, .rail-btn'),
      ].find((item) => {
        const here = item.getBoundingClientRect();
        return (
          here.width > 0 &&
          here.left >= 0 &&
          here.right <= width &&
          here.top >= 0 &&
          here.bottom <= height
        );
      });
      if (!shown) return false;
      const here = shown.getBoundingClientRect();
      const x = here.left + here.width / 2;
      const y = here.top + here.height / 2;
      const fire = (type: string, at: [number, number]) =>
        shown.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            clientX: at[0],
            clientY: at[1],
          }),
        );
      fire('pointerdown', [x, y]);
      fire('pointermove', [x + dx / 2, y + dy / 2]);
      fire('pointerup', [x + dx, y + dy]);
      return true;
    }, selector);
    if (!moved) return;
    // The packet slides in, and the click a swipe swallows is past.
    await page.waitForTimeout(600);
  }
  /* eslint-enable no-await-in-loop */
}

/** What a finger does on a located element. */
const TOUCHES = new Set<string | symbol>([
  'click',
  'dispatchEvent',
  'boundingBox',
  'hover',
  'tap',
]);

const NAVIN = 'header.topbar nav.topnav .top-tab[data-view="tracker"]';
/** The boat button; it shares its place with NavIn (rule G13). */
const BOAT = '.rail-boat';
/** Two touches closer than this turn the shared button. */
const TWICE_MS = 2000;

/**
 * Around the map (X, T, P) the boat and NavIn share one button, two touches
 * within 2 s turning it (rule G13): before a touch on one of them, the face
 * wanted is brought, as a finger would, and two touches meant as two are
 * kept apart.
 * @param page - The page.
 * @param selector - What is about to be touched.
 * @param key - What the finger does.
 * @param last - When the shared button was last touched (ms), kept.
 * @param last.at - That time.
 */
async function sharedFace(
  page: Page,
  selector: string,
  key: string | symbol,
  last: { at: number },
): Promise<void> {
  const boat = selector === BOAT;
  if (!boat && selector !== NAVIN) return;
  // A measure is no touch; the long press measures before it presses.
  if (key !== 'click' && key !== 'tap' && !(key === 'boundingBox' && !boat)) {
    return;
  }
  const shared = await page.evaluate(
    () =>
      globalThis.matchMedia(
        '(orientation: landscape) and (min-width: 560px), (orientation: portrait)',
      ).matches,
  );
  if (!shared) return;
  const wait = async () => {
    const since = Date.now() - last.at;
    if (since <= TWICE_MS) await page.waitForTimeout(TWICE_MS + 150 - since);
  };
  const navinShown = await page.evaluate(() =>
    document.body.classList.contains('rail-navin'),
  );
  if (navinShown === boat) {
    // The other face: two touches on it turn the button.
    const other = page.mainFrame().locator(boat ? NAVIN : BOAT);
    await wait();
    await other.click();
    await page.waitForTimeout(250);
    await other.click();
    await page.waitForTimeout(400);
  }
  await wait();
  last.at = Date.now();
}

/**
 * The page, its touches on a button of the rails preceded by the swipes
 * that show it.
 * @param page - The page.
 * @returns The same page.
 */
function railAware(page: Page): Page {
  const locate = page.locator.bind(page);
  const lastShared = { at: 0 };
  page.locator = (selector: string, options?: object) => {
    const located = locate(selector, options);
    const wrap = (target: typeof located): typeof located =>
      new Proxy(target, {
        get(object, key, receiver) {
          const value = Reflect.get(object, key, receiver) as unknown;
          if (TOUCHES.has(key)) {
            return async (...args: unknown[]) => {
              await bringRailOf(page, selector);
              await sharedFace(page, selector, key, lastShared);
              return (value as (...rest: unknown[]) => unknown).apply(
                object,
                args,
              );
            };
          }
          if (key === 'first' || key === 'last') {
            return () => wrap((value as () => typeof located).call(object));
          }
          return typeof value === 'function' ? value.bind(object) : value;
        },
      });
    return wrap(located);
  };
  return page;
}

async function open(
  browser: Browser,
  theme: string,
  viewport: { width: number; height: number } = PHONE,
  touch = false,
): Promise<{
  context: BrowserContext;
  page: Page;
  errors: string[];
}> {
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    locale: 'fr-CH',
    serviceWorkers: 'block',
  });
  await context.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  const page = railAware(await context.newPage());
  page.setDefaultTimeout(10_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(FAKE_GPS);
  await page.goto(URL, { waitUntil: 'load' });
  await page.locator('.map-locate-btn').waitFor({ state: 'attached' });
  await page.waitForTimeout(1500);
  // The help bubbles of a first start would catch the taps.
  await page.addStyleTag({
    content: '#toast { pointer-events: none !important; }',
  });
  // Each pass shows its theme whatever the hour (night mode comes on its own
  // after dusk).
  await page.evaluate(
    (shown) => {
      document.documentElement.dataset.theme = shown;
    },
    theme === 'night' ? 'night' : 'day',
  );
  return { context, page, errors };
}

/** Buttons on top of each other keep at least this gap, in pixels. */
const LEAST_GAP_PX = 8;

/**
 * The rule of the layouts: two buttons one above the other never touch
 * (the same gap as in the menus). Lists the pairs too close.
 * @param page - The page shown.
 * @returns The pairs closer than {@link LEAST_GAP_PX}.
 */
async function tightButtons(page: Page): Promise<string[]> {
  return page.evaluate((least) => {
    const boxes = [
      ...document.querySelectorAll(
        'main#view .btn, main#view button.lw-row, main#view .site-link-pill',
      ),
    ]
      .map((element) => ({ element, box: element.getBoundingClientRect() }))
      .filter(
        ({ element, box }) =>
          box.width > 0 &&
          box.height > 0 &&
          // Inside a folded volet (`details`), a button is not shown even
          // though the browser still gives it a box.
          element.checkVisibility() &&
          !element.closest('.help-i, .swipe-row, .sw-menu'),
      );
    const tight: string[] = [];
    for (const upper of boxes) {
      let below: (typeof boxes)[number] | null = null;
      for (const other of boxes) {
        if (other === upper || upper.element.contains(other.element)) continue;
        if (other.element.contains(upper.element)) continue;
        const overlap =
          Math.min(upper.box.right, other.box.right) -
          Math.max(upper.box.left, other.box.left);
        if (overlap < 20 || other.box.top < upper.box.bottom - 2) continue;
        if (!below || other.box.top < below.box.top) below = other;
      }
      if (below && below.box.top - upper.box.bottom < least) {
        const name = (element: Element) =>
          (element.textContent ?? '').trim().slice(0, 24);
        tight.push(`${name(upper.element)} / ${name(below.element)}`);
      }
    }
    return tight;
  }, LEAST_GAP_PX);
}

/** Least size of a touch target, both ways (docs/STYLE.md, rule F2). */
const LEAST_TOUCH_PX = 48;

/**
 * The touch targets of the page smaller than {@link LEAST_TOUCH_PX}: a
 * button, a link that is not inside a sentence, a field (its label when it
 * has one). The ⓘ keeps its look: its invisible square of 48 px takes the
 * finger.
 * @param page - The page shown.
 * @returns The targets too small, with their size.
 */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate((least) => {
    const found: string[] = [];
    const seen = new Set<Element>();
    for (const element of document.querySelectorAll(
      'main#view :is(button, a[href], [role=button], select, summary, input:not([type=hidden]))',
    )) {
      const target =
        element.tagName === 'INPUT'
          ? (element.closest('label') ?? element)
          : element;
      if (seen.has(target)) continue;
      seen.add(target);
      if (target.closest('.leaflet-container, [aria-hidden=true], .help-i')) {
        continue;
      }
      if (target.tagName === 'A' && target.closest('p, .help, small, li')) {
        continue;
      }
      const box = target.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      if (box.width < least - 0.5 || box.height < least - 0.5) {
        const words = (
          target.textContent ||
          target.getAttribute('aria-label') ||
          ''
        )
          .trim()
          .slice(0, 24);
        found.push(
          `« ${words} » ${Math.round(box.width)}×${Math.round(box.height)}`,
        );
      }
    }
    return found;
  }, LEAST_TOUCH_PX);
}

/**
 * The rule of the ways to Paramétrages: in a page, the button to
 * Paramétrages is always the last one, at the bottom.
 * @param page - The page shown.
 * @returns The buttons found below it.
 */
async function belowSettings(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const exit = document.querySelector('main#view [data-settings-exit]');
    if (!exit) return [];
    const bottom = exit.getBoundingClientRect().bottom;
    return [
      ...document.querySelectorAll(
        'main#view .btn, main#view button, main#view a, main#view .site-link-pill',
      ),
    ]
      .filter((element) => {
        if (element === exit || exit.contains(element)) return false;
        if (element.closest('.help-i, .swipe-row, .sw-menu')) return false;
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && box.top >= bottom - 2;
      })
      .map((element) => (element.textContent ?? '').trim().slice(0, 24));
  });
}

/**
 * The rule of the « Actualiser » buttons: every one is the shared button,
 * whose look says the refresh is running once touched.
 * @param page - The page shown.
 * @returns The « Actualiser » buttons that are not.
 */
async function plainRefresh(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('main#view button')]
      .filter((button) =>
        /Actualis|^↻/u.test((button.textContent ?? '').trim()),
      )
      .filter((button) => !button.classList.contains('refresh-btn'))
      .map((button) => (button.textContent ?? '').trim().slice(0, 24)),
  );
}

// data and the settings: under Météo sideways (the phone turns its column
// until they show), in the row upright (it is swiped until they show).
async function showRow(page: Page): Promise<void> {
  const height = page.viewportSize()?.height ?? 0;
  const width = page.viewportSize()?.width ?? 0;
  /* eslint-disable no-await-in-loop -- one touch after the other */
  for (let touch = 0; touch < 3; touch++) {
    const gear = await page.locator('#gearBtn').boundingBox();
    if (
      gear &&
      (await page.locator('#gearBtn').isVisible()) &&
      gear.y >= 0 &&
      gear.y + gear.height <= height &&
      gear.x >= 0 &&
      gear.x + gear.width <= width
    ) {
      return;
    }
    if (gear && (gear.y < 0 || gear.y + gear.height > height)) {
      // The phone sideways: a swipe on the column turns it a packet.
      const box = await page.locator('#clock').boundingBox();
      const x = (box?.x ?? 10) + (box?.width ?? 60) / 2;
      const y = height / 2;
      const dy = gear.y < 0 ? 150 : -150;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + dy / 2, { steps: 3 });
      await page.mouse.move(x, y + dy, { steps: 3 });
      await page.mouse.up();
      await page.waitForTimeout(450);
      continue;
    }
    // Upright: in the row, a swipe brings its packet (rule H1).
    await bringRailOf(page, '#gearBtn');
  }
  /* eslint-enable no-await-in-loop */
}

async function openGear(page: Page): Promise<void> {
  await showRow(page);
  await page.locator('#gearBtn').click();
}

// data goes back one step at each touch inside its menu: touch it until its
// home (the tiles) shows.
async function openData(page: Page): Promise<void> {
  /* eslint-disable no-await-in-loop -- one touch after the other */
  for (let touch = 0; touch < 5; touch++) {
    if ((await page.locator('[data-tile]').count()) > 0) return;
    await showRow(page);
    await page.locator('.top-tab.tab-data').click();
    await page.waitForTimeout(300);
  }
  /* eslint-enable no-await-in-loop */
}

// The way through the screens survives a reload (E3), and the back of
// Android steps back as the back button (E4).
async function pathKept(page: Page, theme: string): Promise<void> {
  await openData(page);
  await page.locator('[data-tile="sites"]').click();
  await page.locator('.sites-list').waitFor({ state: 'attached' });
  await page.reload({ waitUntil: 'load' });
  await page.locator('.sites-list').waitFor({ state: 'attached' });
  check(
    theme,
    'a reload opens the last screen again, its back named after data',
    (await page.locator('#navBack .nav-back-name').textContent()) === 'Données',
  );
  await page.goBack();
  await page.waitForTimeout(500);
  check(
    theme,
    'the back of Android goes back one step, to the tiles of data',
    (await page.locator('[data-tile="sites"]').count()) === 1 &&
      (await page.locator('.sites-list').count()) === 0,
  );
  await reloadOnMap(page, { waitUntil: 'load' });
  await page.locator('.map-locate-btn').waitFor({ state: 'attached' });
  await page.waitForTimeout(800);
}

/**
 * The title of the screen shown, less its ⓘ, its sort button and its ✎;
 * `null` on the map (an entry that lays something on it).
 * @param page - The page.
 * @returns The words of the title, spaces left out.
 */
async function shownTitle(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const title = [...document.querySelectorAll<HTMLElement>('h1')].find(
      (one) => one.offsetParent !== null && !one.closest('.leaflet-container'),
    );
    if (!title) return null;
    const copy = title.cloneNode(true) as HTMLElement;
    for (const extra of copy.querySelectorAll('button, .help-i, .ck-count')) {
      extra.remove();
    }
    return (copy.textContent ?? '').replaceAll(/\s+/gu, '');
  });
}

/**
 * Touch every entry of a menu, one after the other, and keep those whose
 * screen is not titled as the entry, sign and words (rule E9).
 * @param page - The page.
 * @param where - Name of the menu, for the message.
 * @param openMenu - Opens the menu again before each entry.
 * @returns What differs: « menu › entry → title ».
 */
async function titlesOf(
  page: Page,
  where: string,
  openMenu: () => Promise<void>,
): Promise<string[]> {
  const wrong: string[] = [];
  await openMenu();
  const count = await page.locator('#view .menu-entry').count();
  /* eslint-disable no-await-in-loop -- one entry after the other */
  for (let index = 0; index < count; index++) {
    await openMenu();
    const entry = page.locator('#view .menu-entry').nth(index);
    const label = await entry.evaluate((button) =>
      `${button.querySelector('.menu-entry-ico')?.textContent ?? ''}${button.querySelector('.menu-entry-text b')?.textContent ?? ''}`.replaceAll(
        /\s+/gu,
        '',
      ),
    );
    await entry.click();
    await page.waitForTimeout(350);
    const title = await shownTitle(page);
    if (title !== null && title !== label) {
      wrong.push(`${where} › ${label} → ${title}`);
    }
    // Two buttons one above the other never touch, « Partager » at the foot
    // of the page too (Corban, 13/12).
    for (const pair of await tightButtons(page)) {
      wrong.push(`${where} › ${label} : boutons collés ${pair}`);
    }
  }
  /* eslint-enable no-await-in-loop */
  return wrong;
}

/**
 * A touch on a button opens a screen titled exactly as the button, sign and
 * words: « 🛰 Toutes les traces » opens « 🛰 Toutes les traces » (rule E9,
 * Corban 6/12/2026). Every entry of Données, Météo, Paramétrages and of a
 * cruise is touched.
 * @param page - The page, on the map.
 * @param theme - Theme checked.
 */
async function titlesAsButtons(page: Page, theme: string): Promise<void> {
  const toMap = async () => {
    await page.locator(NAVIN).click();
    await page.waitForTimeout(200);
  };
  const wrong = [
    ...(await titlesOf(page, 'Données', async () => {
      await toMap();
      await openData(page);
    })),
    ...(await titlesOf(page, 'Météo', async () => {
      await toMap();
      await page.locator('.rail-weather').first().click();
      await page.waitForTimeout(400);
    })),
    ...(await titlesOf(page, 'Paramétrages', async () => {
      await toMap();
      await openGear(page);
      await page.waitForTimeout(400);
    })),
  ];
  // A cruise, its tiles.
  await toMap();
  await openData(page);
  await page.locator('[data-tile="voyages"]').click();
  await page.locator('[data-voyadd="new"]').click();
  await page.locator('[data-voynew="ok"]').click();
  await page.waitForTimeout(600);
  const cruise = await page
    .locator('.voy-tile.voy-active')
    .first()
    .evaluate((tile) => (tile as HTMLElement).dataset.voyopen ?? null)
    .catch(() => null);
  wrong.push(
    ...(await titlesOf(page, 'Croisière', async () => {
      await toMap();
      await openData(page);
      await page.locator('[data-tile="voyages"]').click();
      await page.waitForTimeout(300);
      if (cruise) await page.locator(`[data-voyopen="${cruise}"]`).click();
      await page.waitForTimeout(500);
    })),
  );
  check(
    theme,
    `every entry opens a screen titled as itself (E9), its buttons apart${wrong.length > 0 ? `: ${wrong.join(' ; ')}` : ''}`,
    wrong.length === 0,
  );
  await toMap();
}

/**
 * Texts that do not fit: the page scrolling sideways, or a button whose text
 * is wider than the button (rule A6).
 * @param page - The page.
 * @returns What overflows.
 */
async function overflowing(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const wide = document.documentElement.scrollWidth;
    if (wide > globalThis.innerWidth + 1) {
      found.push(`the page, ${wide} px wide`);
    }
    for (const button of document.querySelectorAll<HTMLElement>(
      'main#view button, main#view .btn',
    )) {
      if (button.offsetParent === null) continue;
      const cut =
        globalThis.getComputedStyle(button).textOverflow === 'ellipsis';
      if (!cut && button.scrollWidth > button.clientWidth + 2) {
        found.push(`« ${(button.textContent ?? '').trim().slice(0, 30)} »`);
      }
    }
    return found;
  });
}

// The size of the texts (A6): A+ up to 130 %, nothing overflows on
// Paramétrages and Données, A− back to 100 %. The panels of a screen come
// back as they were left (E1).
async function textSizes(page: Page, theme: string): Promise<void> {
  await openGear(page);
  await page.locator('button[data-sec="text"]').click();
  /* eslint-disable no-await-in-loop -- one touch after the other */
  while (await page.locator('#textBigger').isEnabled()) {
    await page.locator('#textBigger').click();
    await page.waitForTimeout(150);
  }
  const now = (await page.locator('#textScaleNow').textContent()) ?? '';
  const over: string[] = [];
  await page.locator('#navBack').click();
  await page.waitForTimeout(500);
  for (const item of await overflowing(page)) {
    over.push(`Paramétrages: ${item}`);
  }
  await openData(page);
  await page.waitForTimeout(500);
  for (const item of await overflowing(page)) over.push(`data: ${item}`);
  check(
    theme,
    `text size: A+ up to 130 %, nothing overflows${over.length > 0 ? ` (${over.join(' · ')})` : ''}`,
    now.includes('130') && over.length === 0,
  );
  await openGear(page);
  await page.locator('button[data-sec="text"]').click();
  while (await page.locator('#textSmaller').isEnabled()) {
    await page.locator('#textSmaller').click();
    await page.waitForTimeout(150);
  }
  await page.locator('#textBigger').click();
  /* eslint-enable no-await-in-loop */
  check(
    theme,
    'text size: A− down to 85 %, then back to 100 %',
    ((await page.locator('#textScaleNow').textContent()) ?? '').includes(
      '100',
    ) &&
      (await page.evaluate(() =>
        globalThis
          .getComputedStyle(document.documentElement)
          .getPropertyValue('--fs-scale')
          .trim(),
      )) === '1',
  );
  await openData(page);
  await page.locator('[data-tile="rules"]').click();
  const summaries = page.locator('details.rules > summary');
  await summaries.first().waitFor({ state: 'attached' });
  await summaries.nth(1).click();
  await page.waitForTimeout(200);
  const left = await page.$$eval('details.rules', (all) =>
    all.map((item) => (item as HTMLDetailsElement).open),
  );
  await page.locator('#navBack').click();
  await page.waitForTimeout(500);
  await page.locator('[data-tile="rules"]').click();
  await summaries.first().waitFor({ state: 'attached' });
  const back = await page.$$eval('details.rules', (all) =>
    all.map((item) => (item as HTMLDetailsElement).open),
  );
  check(
    theme,
    'the panels of a screen come back as they were left',
    left[1] === true && JSON.stringify(back) === JSON.stringify(left),
  );
  await reloadOnMap(page, { waitUntil: 'load' });
  await page.locator('.map-locate-btn').waitFor({ state: 'attached' });
  await page.waitForTimeout(800);
}

// A short message stands clear of every button of the map (F5).
async function messageClear(page: Page, theme: string): Promise<void> {
  const covered = await page.evaluate(() => {
    const bubble = document.querySelector('#toast');
    if (!bubble) return ['no #toast'];
    bubble.textContent = 'Trace supprimée';
    bubble.classList.add('show');
    const box = bubble.getBoundingClientRect();
    const found: string[] = [];
    for (const button of document.querySelectorAll<HTMLElement>(
      'button, .btn, [role="button"]',
    )) {
      if (button.closest('#toast') || button.offsetParent === null) continue;
      const near = button.getBoundingClientRect();
      if (
        near.width > 0 &&
        near.left < box.right &&
        near.right > box.left &&
        near.top < box.bottom &&
        near.bottom > box.top
      ) {
        found.push(button.id || button.className.slice(0, 30));
      }
    }
    bubble.classList.remove('show');
    return found;
  });
  check(
    theme,
    `a short message never covers a button of the map${covered.length > 0 ? ` (${covered.join(', ')})` : ''}`,
    covered.length === 0,
  );
}

async function bars(page: Page, theme: string): Promise<void> {
  // Upright: the white figures always in the bottom row, five at a time.
  const figures = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('#trkDash [data-dash]')].map(
        (cell) => (cell as HTMLElement).dataset.dash ?? '',
      ),
    );
  const dash = await page.locator('#trkDash').boundingBox();
  const firstFive = await figures();
  check(
    theme,
    'T upright: the white figures in the bottom row, five, no handle',
    dash !== null &&
      dash.y + dash.height > (page.viewportSize()?.height ?? 0) - 60 &&
      firstFive.length === 5 &&
      firstFive.includes('depth') &&
      !(await page.locator('#hBot').isVisible()),
  );
  const swipe = async (selector: string, dx: number, dy = 0) => {
    const box = await page.locator(selector).first().boundingBox();
    if (!box) return;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 });
    await page.mouse.move(x + dx, y + dy, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(450);
  };
  await swipe('#trkDash [data-dash="depth"]', -150);
  const nextFive = await figures();
  check(
    theme,
    'T upright: a swipe left on the figures shows the five others',
    nextFive.length === 5 && !nextFive.some((key) => firstFive.includes(key)),
  );
  await swipe('#trkDash [data-dash]', 150);
  const againFive = await figures();
  check(
    theme,
    'T upright: a swipe right on the figures brings the first five back',
    againFive.join(' ') === firstFive.join(' '),
  );
  const rowOf = (selectors: string[]) =>
    page.evaluate((wanted) => {
      const width = globalThis.innerWidth;
      return wanted.map((selector) => {
        const box = document.querySelector(selector)?.getBoundingClientRect();
        if (!box) return 'absent';
        if (box.left >= width - 1 || box.right <= 1) return 'away';
        return box.top < 60 ? `${Math.round(box.left)}` : 'elsewhere';
      });
    }, selectors);
  const first = [
    '#clock',
    '.rail-boat',
    '.rail-start',
    '.rail-pin',
    '.rail-ruler',
  ];
  const second = [
    '#searchBtn',
    '.rail-photo',
    '.rail-weather',
    '.side-rail-left .rail-comm',
    '.top-tab.tab-sos',
  ];
  const shownFirst = await rowOf(first);
  const awaySecond = await rowOf(second);
  check(
    theme,
    'T upright: the top row, clock, arrow, START, mark, dividers; the others to their right',
    shownFirst.every((left) => /^\d+$/.test(left)) &&
      awaySecond.every((left) => left === 'away'),
  );
  await swipe('.rail-pin', -150);
  const shownSecond = await rowOf(second);
  const awayFirst = await rowOf(first);
  check(
    theme,
    'T upright: a swipe left shows magnifier, photo, Météo, phone or VHF, SOS at the same places',
    shownSecond.join(' ') === shownFirst.join(' ') &&
      awayFirst.every((left) => left === 'away'),
  );
  await swipe('.rail-photo', 150);
  const back = await rowOf(first);
  check(
    theme,
    'T upright: a swipe right brings the first five back',
    back.join(' ') === shownFirst.join(' '),
  );
  // A finger that slides slowly turns the buttons one by one.
  const pin = await page.locator('.rail-pin').boundingBox();
  if (pin) {
    const y = pin.y + pin.height / 2;
    await page.mouse.move(pin.x + pin.width / 2, y);
    await page.mouse.down();
    for (const dx of [-20, -40, -60, -pin.width - 12]) {
      // eslint-disable-next-line no-await-in-loop -- a slow slide
      await page.mouse.move(pin.x + pin.width / 2 + dx, y);
      // eslint-disable-next-line no-await-in-loop -- idem
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(200);
    await page.mouse.up();
    await page.waitForTimeout(450);
  }
  check(
    theme,
    'T upright: a slow slide turns the buttons by one',
    (await page.evaluate(() => document.documentElement.dataset.railStart)) ===
      '1',
  );
  await swipe('.rail-ruler', 150);
  check(
    theme,
    'T upright: a big swipe back shows the first ones again',
    (await page.evaluate(() => document.documentElement.dataset.railStart)) ===
      '0',
  );
  await page.locator('.rail-boat').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'T upright: − then ＋ one under the other under the arrow, full size',
    await page.evaluate(() => {
      // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the page
      const box = (selector: string) =>
        document.querySelector(selector)?.getBoundingClientRect();
      const [arrow, plus, minus] = [
        '.rail-boat',
        '.rail-zoom-in',
        '.rail-zoom-out',
      ].map(box);
      if (!arrow || !plus || !minus) return false;
      return (
        minus.top >= arrow.bottom &&
        plus.top >= minus.bottom &&
        Math.abs(plus.left - minus.left) < 2 &&
        plus.height >= arrow.height - 2
      );
    }),
  );
  // As on X (Corban, 17/12/2026): the boat and NavIn share one button,
  // two touches within 2 s turn it (rule G13); NavIn unrolls ＋ and − only.
  await page.locator(NAVIN).click();
  // The button touched sinks in a moment (pressFeedback): wait it is back.
  await page.waitForTimeout(1100);
  check(
    theme,
    'T upright: NavIn on the place of the boat, ＋ and − under it, no row of the phone',
    await page.evaluate(() => {
      const boat = document.querySelector('.rail-boat');
      const navin = document.querySelector('.top-tab[data-view="tracker"]');
      const plus = document.querySelector('.rail-zoom-in');
      if (!boat || !navin || !plus) return false;
      const at = boat.getBoundingClientRect();
      const here = navin.getBoundingClientRect();
      return (
        document.body.classList.contains('rail-navin') &&
        globalThis.getComputedStyle(boat).visibility === 'hidden' &&
        globalThis.getComputedStyle(navin).visibility === 'visible' &&
        Math.abs(here.left + here.width / 2 - at.left - at.width / 2) < 2 &&
        Math.abs(here.top + here.height / 2 - at.top - at.height / 2) < 2 &&
        plus.getBoundingClientRect().top >= here.bottom - 1 &&
        document.querySelector('.navin-row') === null
      );
    }),
  );
  // Two touches within 2 s on NavIn bring the boat back.
  const raw = page.mainFrame();
  await page.waitForTimeout(2200);
  await raw.locator(NAVIN).click();
  await page.waitForTimeout(250);
  await raw.locator(NAVIN).click();
  await page.waitForTimeout(400);
  check(
    theme,
    'T upright: two touches on NavIn bring the boat back',
    !(await page.evaluate(() =>
      document.body.classList.contains('rail-navin'),
    )) && (await page.locator('.rail-boat').isVisible()),
  );
}

async function layers(page: Page, theme: string): Promise<void> {
  check(
    theme,
    'no layer menu on the map: it is in my maps',
    !(await page.locator('.leaflet-control-layers').isVisible()),
  );
  const names = await page.evaluate(() =>
    [...document.querySelectorAll('.leaflet-control-layers-base label')].map(
      (label) => label.textContent?.trim() ?? '',
    ),
  );
  check(
    theme,
    'OpenStreetMap first, national map last',
    names[0] === 'Plan OpenStreetMap' &&
      names.at(-1) === 'Carte nationale suisse',
  );
  check(
    theme,
    'no simulated chart',
    !names.some((name) => /simul/i.test(name)),
  );
  const checked = await page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLInputElement>(
        '.leaflet-control-layers-selector',
      ),
    ]
      .filter((input) => input.checked)
      .map((input) => input.parentElement?.textContent?.trim() ?? ''),
  );
  check(
    theme,
    'OpenStreetMap and OpenSeaMap by default',
    checked.includes('Plan OpenStreetMap') &&
      checked.includes('Balisage OpenSeaMap'),
  );
  check(
    theme,
    'without tiles, the note says so',
    await page.evaluate(
      () => !document.querySelector<HTMLElement>('.map-missing')?.hidden,
    ),
  );
}

async function search(page: Page, theme: string): Promise<void> {
  await page.locator('#searchBtn').click();
  check(
    theme,
    'the magnifier opens one field at once, and blinks while open',
    (await page.locator('#searchInput').count()) === 1 &&
      ((await page.locator('#searchBtn').getAttribute('class')) ?? '').includes(
        'search-open',
      ),
  );
  await page.locator('#searchInput').fill('alarme');
  check(
    theme,
    'on the map it looks only on the map: no function',
    (await page.locator('.search-hit[data-hit=function]').count()) === 0,
  );
  await page.locator('#searchInput').fill('chillon');
  const firstGroup = await page.locator('.search-group').first().textContent();
  check(
    theme,
    'on the map, the places of the map',
    firstGroup?.includes('Lieux') === true,
  );
  await page.locator('.search-hit', { hasText: 'Chillon' }).first().click();
  await page.waitForTimeout(800);
  check(
    theme,
    'a place shows on the map',
    (await page.locator('.leaflet-tooltip').count()) > 0,
  );
}

async function buoyage(page: Page, theme: string): Promise<void> {
  // Map servers answer nothing here: the buoyage of the app must take over.
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const box = document.querySelector('.leaflet-control-zoom-in');
    (box as HTMLElement | null)?.click();
  });
  await page.waitForTimeout(800);
  const dot = await page.evaluate(() => {
    const seen = [...document.querySelectorAll('.vec-port')].find((item) => {
      const { x, y } = item.getBoundingClientRect();
      return x > 60 && x < 330 && y > 200 && y < 700;
    });
    const box = seen?.getBoundingClientRect();
    return box ? [box.x + box.width / 2, box.y + box.height / 2] : null;
  });
  check(theme, 'without network the buoyage shows', dot !== null);
  if (!dot) return;
  await page.mouse.click(dot[0] as number, dot[1] as number);
  await page.waitForTimeout(400);
  const text = await page.evaluate(
    () => document.querySelector('.leaflet-popup-content')?.textContent ?? '',
  );
  check(
    theme,
    'a tap names the mark, not the depth',
    text !== '' && !text.includes('Profondeur'),
  );
  await page.keyboard.press('Escape');
}

// A real vector tile, from a map file of the fixtures: the stand-in of the
// tiles of OpenFreeMap when the plan downloads a sheet.
async function fixtureTile(): Promise<Buffer> {
  const bytes = await readFile(
    path.join(import.meta.dirname, 'fixtures', 'porquerolles.pmtiles'),
  );
  const reader = new PMTiles({
    getKey: () => 'fixture',
    getBytes: async (offset, length) => ({
      data: bytes.buffer.slice(
        bytes.byteOffset + offset,
        bytes.byteOffset + offset + length,
      ),
    }),
  });
  const header = await reader.getHeader();
  const zoom = header.maxZoom;
  const count = 2 ** zoom;
  const x = Math.floor(((header.centerLon + 180) / 360) * count);
  const sin = Math.sin((header.centerLat * Math.PI) / 180);
  const y = Math.floor(
    (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * count,
  );
  const tile = await reader.getZxy(zoom, x, y);
  if (!tile) throw new Error('no fixture tile');
  return Buffer.from(tile.data);
}

// « Fonds de cartes » › Plan des cartes: the plan over the whole screen, a
// touch lists what covers the place, a sheet downloads into a map file of
// this device, nothing overflows.
async function mapPlan(page: Page, theme: string): Promise<void> {
  const tile = await fixtureTile();
  const cors = { 'access-control-allow-origin': '*' };
  await page.route(/tiles\.openfreemap\.org/u, (route) =>
    route.request().url().endsWith('/planet')
      ? route.fulfill({
          json: {
            tiles: ['https://tiles.openfreemap.org/planet/t/{z}/{x}/{y}.pbf'],
          },
          headers: cors,
        })
      : route.fulfill({ body: tile, headers: cors }),
  );
  await openGear(page);
  await page.waitForTimeout(300);
  await openData(page);
  await page.waitForTimeout(300);
  await page.locator('[data-tile="cartes"]').click();
  await page.waitForTimeout(500);
  await page.locator('#mapPlanOpen').click();
  await page.locator('#mapPlanMap.leaflet-container').waitFor();
  await page.waitForTimeout(800);
  const plan = await page.locator('#mapPlan').boundingBox();
  check(
    theme,
    'map plan: over the whole screen',
    plan?.width === page.viewportSize()?.width &&
      plan?.height === page.viewportSize()?.height,
  );
  const shown = await page.locator('#mapPlanMap').boundingBox();
  if (!shown) throw new Error('no plan');
  await page.mouse.click(
    shown.x + shown.width * 0.3,
    shown.y + shown.height * 0.45,
  );
  await page.waitForTimeout(500);
  check(
    theme,
    'map plan: a touch offers the large and the detailed sheet',
    (await page.locator('#mapPlanHere [data-download]').count()) === 2,
  );
  const sheet =
    (await page
      .locator('[data-download^="Grande carte"]')
      .getAttribute('data-download')) ?? '';
  await page.locator('[data-download^="Grande carte"]').click();
  await page.locator('#mapPlanJob').waitFor({ state: 'detached' });
  await page.waitForTimeout(500);
  check(
    theme,
    'map plan: the large sheet is now on this device',
    (await page.locator(`[data-plan-map="${sheet}"]`).count()) === 1,
  );
  check(
    theme,
    'map plan: nothing overflows',
    await page.evaluate(() =>
      [...document.querySelectorAll('#mapPlan *')].every(
        (element) =>
          element.closest('.leaflet-container') !== null ||
          element.scrollWidth <= element.clientWidth + 1,
      ),
    ),
  );
  await page.locator(`[data-plan-show="${sheet}"]`).click();
  check(
    theme,
    'map plan: a map of this device can be hidden',
    (await page
      .locator(`[data-plan-show="${sheet}"]`)
      .getAttribute('aria-pressed')) === 'false',
  );
  await page.locator('#mapPlanClose').click();
  await page.waitForTimeout(500);
  check(
    theme,
    'map plan: the sheet is listed with the maps of this device',
    (await page.locator(`[data-offline-map="${sheet}"]`).count()) === 1,
  );
}

async function myMaps(page: Page, theme: string): Promise<void> {
  await openGear(page);
  await page.waitForTimeout(300);
  check(
    theme,
    'my maps and my marks are not in the settings',
    (await page.locator('[data-go="cartes"], [data-go="marks"]').count()) === 0,
  );
  await openData(page);
  await page.waitForTimeout(300);
  check(
    theme,
    'all my marks are in data (each cruise or outing has its own)',
    (await page.locator('[data-tile="marks"]').count()) === 1,
  );
  await page.locator('[data-tile="cartes"]').click();
  await page.waitForTimeout(500);
  const title =
    (await page.locator('#navTitle h1, main h1').first().textContent()) ?? '';
  check(theme, 'data leads to my maps', title.includes('Fonds de cartes'));
  check(
    theme,
    'my maps list the background and layers of the map',
    (await page.locator('#mapLayers input[type=radio]').count()) >= 1 &&
      (await page.locator('#mapLayers input[type=checkbox]').count()) >= 1,
  );
  await page.locator('#mapLayers label', { hasText: 'OpenSeaMap' }).click();
  await page.locator('#mapLayers label', { hasText: 'OpenSeaMap' }).click();
  await page.setInputFiles('#offlineFile', {
    name: 'notes.pmtiles',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('pas une carte'),
  });
  await page.waitForTimeout(500);
  const failure = (await page.locator('#offlineFailure').textContent()) ?? '';
  check(
    theme,
    'a refused map import says why, under the button',
    failure.includes('notes.pmtiles') && failure.includes('pas une carte'),
  );
  // The fixed title line: ◀ back to data, the title, no Sortir nor magnifier.
  const back = await page.locator('#navBack').boundingBox();
  const heading = await page.locator('#navTitle h1').boundingBox();
  check(
    theme,
    'the title line holds ◀ and the title of the page, nothing else',
    back !== null &&
      heading !== null &&
      heading.x >= back.x + back.width &&
      !(await page.locator('#navExit').isVisible()) &&
      !(await page.locator('#navSearch').isVisible()),
  );
}

// How far the boat is from the middle of the map, in pixels.
const boatOffCentre = (page: Page) =>
  page.evaluate(() => {
    const boat = document.querySelector('.trk-arrow')?.getBoundingClientRect();
    const map = document.querySelector('#trkMap')?.getBoundingClientRect();
    if (!boat || !map) return Number.POSITIVE_INFINITY;
    return Math.hypot(
      boat.x + boat.width / 2 - (map.x + map.width / 2),
      boat.y + boat.height / 2 - (map.y + map.height / 2),
    );
  });

// The way the map is turned, in degrees.
const mapTurn = (page: Page) =>
  page.evaluate(() => {
    const pane = document.querySelector<HTMLElement>('.leaflet-rotate-pane');
    const matrix = new DOMMatrix(pane?.style.transform);
    return (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI;
  });

async function follow(page: Page, theme: string): Promise<void> {
  const sail = (lat: number, lon: number, heading: number) =>
    page.evaluate(
      (point) => {
        (
          globalThis as unknown as {
            fakeGps: (lat: number, lon: number, heading: number) => void;
          }
        ).fakeGps(point.lat, point.lon, point.heading);
      },
      { lat, lon, heading },
    );
  await sail(46.45, 6.6, 0);
  await page.waitForTimeout(300);
  // The GPS, the real zone, is active only once the boat arrow is touched.
  await page.locator('.rail-boat').click();
  await page.waitForTimeout(800);
  for (let step = 1; step <= 3; step++) {
    // eslint-disable-next-line no-await-in-loop -- one GPS point per second
    await sail(46.45 + step * 0.0001, 6.6, 0);
    // eslint-disable-next-line no-await-in-loop -- one GPS point per second
    await page.waitForTimeout(1000);
  }
  await page.waitForTimeout(1300);
  check(
    theme,
    'the boat stays in the middle of the map',
    (await boatOffCentre(page)) < 3,
  );
  check(
    theme,
    'the map opens north up',
    (await page.locator('.leaflet-container.course-up').count()) === 0,
  );
  // A long press on the arrow turns the map to the course.
  await longPress(page, '.rail-boat');
  await page.waitForTimeout(400);
  check(
    theme,
    'the arrow puts the course up',
    (await page.locator('.leaflet-container.course-up').count()) > 0,
  );
  const turns: number[] = [];
  await sail(46.4504, 6.6, 90);
  for (let step = 0; step < 8; step++) {
    // eslint-disable-next-line no-await-in-loop -- sampling the turn
    await page.waitForTimeout(150);
    // eslint-disable-next-line no-await-in-loop -- sampling the turn
    turns.push(await mapTurn(page));
  }
  const between = turns.filter((turn) => turn < -5 && turn > -85);
  check(theme, 'the map turns gradually, without a jump', between.length >= 2);
  check(
    theme,
    'the course reaches the top within 1.5 s',
    Math.abs((turns.at(-1) ?? 0) + 90) < 2,
  );
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(700);
  check(
    theme,
    'turning the phone keeps the boat in the middle',
    (await boatOffCentre(page)) < 3,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  check(theme, 'turning it back too', (await boatOffCentre(page)) < 3);
  // On a phone the map often gets its final size after the turn of the screen.
  await page.evaluate(() => {
    document
      .querySelector<HTMLElement>('#trkMap')
      ?.style.setProperty('height', '320px', 'important');
  });
  await page.waitForTimeout(700);
  check(
    theme,
    'a late change of the map size keeps the boat in the middle',
    (await boatOffCentre(page)) < 3,
  );
  await page.evaluate(() => {
    localStorage.setItem('ldb.mapOrientation', 'north');
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await reloadOnMap(page, { waitUntil: 'load' });
  await page.locator('.map-locate-btn').waitFor({ state: 'attached' });
  await page.waitForTimeout(1000);
  await page.addStyleTag({
    content: '#toast { pointer-events: none !important; }',
  });
  // Each pass shows its theme whatever the hour (night mode comes on its own
  // after dusk).
  await page.evaluate(
    (shown) => {
      document.documentElement.dataset.theme = shown;
    },
    theme === 'night' ? 'night' : 'day',
  );
}

async function recenter(page: Page, theme: string): Promise<void> {
  await page.evaluate(() => {
    (
      globalThis as unknown as {
        fakeGps: (lat: number, lon: number, heading: number) => void;
      }
    ).fakeGps(46.45, 6.6, 0);
  });
  await page.waitForTimeout(500);
  const box = await page.locator('#trkMap').boundingBox();
  if (!box) return;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const followed = () =>
    page.locator('.map-locate-btn.on').count().then(Boolean);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y - 60, { steps: 6 });
  await page.mouse.move(x - 120, y - 120, { steps: 6 });
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForTimeout(5000);
  check(
    theme,
    'a map moved by hand stays there for a while',
    (await boatOffCentre(page)) > 50 && !(await followed()),
  );
  await page.waitForTimeout(16_000);
  check(
    theme,
    'without a track it does not come back to the boat by itself',
    (await boatOffCentre(page)) > 50 && !(await followed()),
  );
}

async function crewCard(page: Page, theme: string): Promise<void> {
  const button = page.locator('#navOk');
  const name = page.locator('#fPrenom');
  const shown = async () => {
    const text = await button.textContent();
    return text?.trim();
  };
  const isPencil = async () =>
    (await button.getAttribute('aria-label')) === 'Modifier' &&
    (await button.locator('svg').count()) === 1 &&
    (await shown()) === '';
  await openData(page);
  await page.locator('[data-tile="people"]').click();
  await page.locator('#mNew').click();
  check(theme, 'a new crew card has the green tick', (await shown()) === '✔');
  check(theme, 'it can be typed in', !(await name.getAttribute('readonly')));
  await name.fill('Marie');
  await page.locator('#view details.section:not(.cv-sec) > summary').click();
  await page.locator('[data-k="nationalite"]').fill('Suisse');
  await button.click();
  await page.waitForTimeout(300);
  check(
    theme,
    'validated, the tick becomes a pencil, without text',
    await isPencil(),
  );
  check(
    theme,
    'and the card is read-only',
    (await name.getAttribute('readonly')) !== null,
  );
  const labels = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('#view .cf label')]
        .filter((item) => item.offsetParent !== null)
        .map((item) => item.textContent.trim().replaceAll(' *', '')),
    );
  check(
    theme,
    'read-only, only what is filled shows',
    JSON.stringify(await labels()) === '["Prénom","Nationalité"]',
  );
  check(
    theme,
    'no empty photo section',
    !(await page.locator('.f-photos').isVisible()),
  );
  await page.locator('#navBack').click();
  await page.waitForTimeout(300);
  await page.locator('[data-fiche]').first().click();
  await page.waitForTimeout(300);
  check(
    theme,
    'it opens read-only again',
    (await name.getAttribute('readonly')) !== null,
  );
  await button.click();
  await page.waitForTimeout(300);
  check(
    theme,
    'the pencil makes it editable, with the tick back',
    (await name.getAttribute('readonly')) === null && (await shown()) === '✔',
  );
  const editing = await labels();
  check(theme, 'editing shows every field again', editing.length > 5);
  await name.fill('Marie-Claire');
  const address = page.locator('[data-k="adresse"]');
  await address.fill(
    'Chemin de la très longue adresse postale 123, 1000 Lausanne, Suisse romande',
  );
  await button.click();
  await page.waitForTimeout(1800);
  check(
    theme,
    'read-only, a long text scrolls',
    await address.evaluate((field) => field.scrollLeft > 0),
  );
  check(
    theme,
    'the change is kept',
    (await name.inputValue()) === 'Marie-Claire' &&
      (await name.getAttribute('readonly')) !== null,
  );
}

async function crewAndBoat(page: Page, theme: string): Promise<void> {
  const button = page.locator('#navOk');
  const isPencil = async () =>
    (await button.getAttribute('aria-label')) === 'Modifier';
  // A crew: built, then read-only.
  await openData(page);
  await page.locator('[data-tile="crews"]').click();
  await page.locator('#csNew').click();
  await page.locator('[data-cem]').first().click();
  await page.waitForTimeout(200);
  await button.click();
  await page.waitForTimeout(300);
  check(theme, 'a validated crew is read-only', await isPencil());
  check(
    theme,
    'it lists its members, without the pick list',
    (await page.locator('.crew-read-line').count()) === 1 &&
      (await page.locator('[data-cem]').count()) === 0,
  );
  await button.click();
  await page.waitForTimeout(300);
  check(
    theme,
    'the pencil opens the crew for editing',
    (await page.locator('[data-cem]').count()) > 0 && !(await isPencil()),
  );
  await button.click();
  await page.waitForTimeout(300);
  check(
    theme,
    'the tick brings the crew back to reading',
    (await page.locator('#ceRead').count()) === 1 && (await isPencil()),
  );
  // A boat: filled, then only what is filled.
  await openData(page);
  await page.locator('[data-tile="boats"]').click();
  await page.locator('#addBoat').click();
  await page.waitForTimeout(300);
  const details = page.locator('#boatList [data-k="boat"]').first();
  await details.fill('Savannah');
  const before = await page.locator('#boatList .cf:visible').count();
  await button.click();
  await page.waitForTimeout(300);
  const after = await page.locator('#boatList .cf:visible').count();
  check(theme, 'a validated boat shows a pencil', await isPencil());
  check(
    theme,
    'and only what is filled',
    after > 0 && after < before && (await details.inputValue()) === 'Savannah',
  );
  check(
    theme,
    'and no delete button',
    !(await page.locator('[data-del]').first().isVisible()),
  );
  await button.click();
  await page.waitForTimeout(300);
  check(
    theme,
    'the pencil opens the boat for editing',
    (await page.locator('#boatList .cf:visible').count()) === before,
  );
}

// The sheets of the ports (rule F18): those of the cruising areas come « À
// vérifier », a sheet unrolls with its statuses and sources, and a block
// pasted fills a port, to check again until « Vérifiée ».
async function portSheets(page: Page, theme: string): Promise<void> {
  const button = page.locator('#navOk');
  await openData(page);
  await page.locator('[data-tile="ports"]').click();
  await page.waitForTimeout(800);
  check(
    theme,
    'the ports of the cruising areas are in the list, to check',
    (await page
      .locator('[data-port="seed-saint-malo"] [data-port-ai="todo"]')
      .count()) === 1 &&
      (await page.locator('[data-port-ai="todo"]').count()) >= 14,
  );
  // Each port is a label: name, then place, region and country (13/12).
  check(
    theme,
    'a port is a label with its region and its country',
    ((await page
      .locator('[data-port="seed-binic"] > summary small')
      .textContent()) ?? '') === 'Bretagne Nord · France',
  );
  await page.locator('[data-port="seed-st-peter-port"] > summary').click();
  const sheet = page.locator('[data-port-sheet="seed-st-peter-port"]');
  await sheet.locator('summary').click();
  await page.waitForTimeout(200);
  check(
    theme,
    'a sheet unrolls with the status of its basins and its sources',
    (await sheet.locator('.port-status').count()) > 0 &&
      (await sheet.locator('a.port-cite[href^="https://"]').count()) > 0,
  );
  const small = await smallTargets(page);
  check(
    theme,
    `the ports: 48 px to touch (${small.join(', ')})`,
    small.length === 0,
  );
  const over = await overflowing(page);
  check(
    theme,
    `the ports: nothing overflows (${over.join(', ')})`,
    over.length === 0,
  );
  await button.click();
  await page.waitForTimeout(400);
  await page.locator('[data-port="seed-binic"] > summary').click();
  const ask = page.locator('[data-port-ask="seed-binic"]');
  check(
    theme,
    'a port being changed asks its sheet of an AI',
    (await ask
      .locator('button', { hasText: 'Demander la fiche à une IA' })
      .count()) === 1,
  );
  await ask.locator('textarea').fill('Pas une fiche');
  check(
    theme,
    'a text that is not a sheet says so',
    (await ask.locator('[data-port-wrong]').count()) === 1,
  );
  await ask
    .locator('textarea')
    .fill(
      'FICHE NAVIN 1\nNom : Binic\nTarifs :\n- 33 € (2026) [1]\nSources :\n[1] Port — https://example.org\nFIN FICHE NAVIN',
    );
  await page.waitForTimeout(300);
  const checked = page.locator('[data-port-checked="seed-binic"]');
  check(
    theme,
    'the block pasted fills the port, to check again',
    (await page.locator('#pt-seed-binic-tarifs').inputValue()) ===
      '- 33 € (2026) [1]' &&
      (await checked.getAttribute('aria-pressed')) === 'false',
  );
  await checked.click();
  await button.click();
  await page.waitForTimeout(400);
  check(
    theme,
    '« Vérifiée » marks the sheet checked',
    (await page
      .locator('[data-port="seed-binic"] [data-port-ai="ok"]')
      .count()) === 1,
  );
}

async function boatPolar(page: Page, theme: string): Promise<void> {
  // The polar of a boat, found in the ORC certificates kept with the site.
  await openData(page);
  await page.locator('[data-tile="boats"]').click();
  await page.waitForTimeout(300);
  const polar = page.locator('[data-polar]').first();
  if (!(await polar.isVisible())) {
    await page.locator('#boatList summary').first().click();
    await page.waitForTimeout(300);
  }
  await polar.click();
  await page.waitForTimeout(300);
  await page.locator('#polSearch').fill('Hanse 325 2011');
  await page.locator('#polSearchBtn').click();
  const first = page.locator('#polFound li').first();
  await first.waitFor({ timeout: 10_000 });
  const found = (await first.textContent()) ?? '';
  check(
    theme,
    'Bateaux › polaire: the ORC certificates find the Hanse 325',
    found.startsWith('Hanse 325'),
  );
  await page.locator('.pol-take').first().click();
  await page.waitForTimeout(300);
  const digest = (await page.locator('.pol-digest').textContent()) ?? '';
  const rows = await page.locator('#polTable tbody tr').count();
  check(
    theme,
    'and keeps its polar, at 85 % for a cruise',
    /85 %.*près [\d,]+ nd à \d+°/.test(digest) && rows > 8,
  );
  // The sails of the boat, and those up for the real polar.
  await page.locator('#sailAdd').fill('Code 0');
  await page.locator('#sailAddBtn').click();
  await page.waitForTimeout(300);
  await page.locator('#sailHead').selectOption('Code 0');
  await page.waitForTimeout(200);
  check(
    theme,
    'a sail of the boat is added and set up',
    (await page.locator('#sailsExtra li').count()) === 1 &&
      (await page.locator('#sailHead').inputValue()) === 'Code 0',
  );
  const last = (await page.locator('#view .btn').last().textContent()) ?? '';
  check(theme, 'and Partager comes last', last.includes('Partager'));
  await page.locator('#navBack').click();
  await page.waitForTimeout(300);
  const button = (await polar.textContent()) ?? '';
  check(theme, 'the boat shows its polar', button.includes('Hanse 325'));
}

async function swipeMenu(page: Page, theme: string): Promise<void> {
  await openData(page);
  await page.locator('[data-tile="people"]').click();
  await page.waitForTimeout(300);
  const row = page.locator('[data-fiche]').first();
  check(
    theme,
    'no bin on the rows',
    (await page.locator('.row-delete').count()) === 0,
  );
  const box = await row.boundingBox();
  if (!box) return;
  check(theme, 'rows keep their full width', box.width > 300);
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 60, y, { steps: 4 });
  await page.mouse.move(box.x + box.width - 140, y, { steps: 4 });
  await page.mouse.move(-10, y, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const back = await row.boundingBox();
  check(theme, 'the row slides back', back?.x === box.x);
  check(
    theme,
    'swiping left opens the menu: share, delete (no 👁: a touch on the band shows it)',
    (await page.locator('.sw-menu').isVisible()) &&
      (await page.locator('.sw-menu [data-swview]').count()) === 0 &&
      (await page.locator('.sw-menu .share-btn').count()) === 1 &&
      (await page.locator('.sw-menu [data-swdel]').count()) === 1,
  );
  // A tap on the trash deletes nothing: only a long press does.
  await page.locator('.sw-menu [data-swdel]').click();
  check(
    theme,
    'a tap on the trash keeps the row',
    (await page.locator('[data-fiche]').count()) > 0,
  );
  // A touch elsewhere closes the menu.
  await page.locator('h1, .page-title').first().click({ force: true });
  await page.waitForTimeout(200);
  check(
    theme,
    'a touch elsewhere closes the menu',
    (await page.locator('.sw-menu').count()) === 0,
  );
}

async function marksShare(page: Page, theme: string): Promise<void> {
  await page.evaluate(() => {
    localStorage.setItem(
      'ldb.marks',
      JSON.stringify([
        {
          id: 'mk1',
          n: 1,
          name: 'M001',
          lat: 46.45,
          lon: 6.6,
          at: '2026-11-14T10:00:00Z',
        },
      ]),
    );
  });
  await reloadOnMap(page);
  // The numbering gives the mark its code a moment after (F16).
  await page.waitForTimeout(2500);
  // « Marques » opens from a long press on the pin of the rail.
  await longPress(page, '.rail-pin');
  check(
    theme,
    'marks: one « Tout partager » only, no list row beside it',
    (await page.locator('[data-mk="gpx"], [data-mk="txt"]').count()) === 0 &&
      (await page.locator('[data-lxpub="marks"]').count()) === 1,
  );
  await page.locator('[data-lxpub="marks"]').click();
  await page.waitForTimeout(200);
  check(
    theme,
    'marks: Tout partager goes straight to the network or the PDF, no GPX',
    (await page.locator('.lx-pub [data-share-kind]').count()) === 0 &&
      (await page.locator('.lx-pub [data-share-fmt]').count()) === 2,
  );
  await page.locator('h1, .page-title').first().click({ force: true });
  await page.waitForTimeout(200);
  await longPress(page, '.mark-item .mark-head');
  await page.locator('[data-mk="text"]').fill('Bouée verte');
  await page.locator('[data-mk="text"]').press('Enter');
  await page.waitForTimeout(300);
  check(
    theme,
    'marks: no chevron, a long press changes the text in place, its code kept (F16)',
    (await page.locator('.mark-item summary').count()) === 0 &&
      /^H\d\d M\d+ · Bouée verte$/u.test(
        (await page.locator('.mark-item .b-nm').first().textContent()) ?? '',
      ),
  );
  await page.locator('.mark-item .mark-head').first().click();
  await page.waitForTimeout(800);
  check(
    theme,
    'marks: a touch shows the mark on the map',
    await page.evaluate(() => document.body.classList.contains('trk-mode')),
  );
  // « Marques » opens from a long press on the pin of the rail.
  await longPress(page, '.rail-pin');
  await page.locator('[data-lxpub="marks"]').click();
  await page.waitForTimeout(200);
  // Rule of the layout: Envoyer has the height of the action buttons
  // (« Partager » before it), never the height of a menu tile.
  await page.locator('.lx-pub [data-share-fmt]').first().click();
  await page.waitForTimeout(300);
  check(
    theme,
    'marks: Envoyer as tall as the action buttons around it',
    await page.evaluate(() => {
      // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the page
      const height = (selector: string) =>
        document.querySelector(selector)?.getBoundingClientRect().height ?? -1;
      const send = height('.share-send');
      const share = height('[data-lxpub]');
      return send > 0 && Math.abs(send - share) <= 1;
    }),
  );
}

/**
 * The rule of the layouts on the menus and their pages: two buttons one
 * above the other never touch (Météorologie and its pages, data,
 * Paramétrages and each of its sections).
 * @param page - The page.
 * @param theme - Theme checked.
 */
async function layoutGaps(page: Page, theme: string): Promise<void> {
  const tight: string[] = [];
  const look = async (where: string) => {
    await page.waitForTimeout(500);
    for (const pair of await tightButtons(page)) {
      tight.push(`${where}: ${pair}`);
    }
    for (const below of await belowSettings(page)) {
      tight.push(`${where}: « ${below} » below the way to Paramétrages`);
    }
    for (const plain of await plainRefresh(page)) {
      tight.push(`${where}: « ${plain} » without the look of a refresh`);
    }
    for (const small of await smallTargets(page)) {
      tight.push(`${where}: ${small} under 48 px`);
    }
  };
  /* eslint-disable no-await-in-loop -- one page after the other */
  for (const entry of ['', 'forecast', 'lightning']) {
    await page.locator(NAVIN).click();
    await page.waitForTimeout(500);
    await page.locator('.rail-weather').first().click();
    await page.waitForTimeout(500);
    if (entry) {
      await page.locator(`[data-wx="${entry}"]`).click();
      await page.waitForTimeout(800);
    }
    await look(entry || 'Météorologie');
  }
  await openData(page);
  await look('data');
  await openGear(page);
  await look('Paramétrages');
  const sections = await page
    .locator('button[data-sec]')
    .evaluateAll((items) =>
      items.map((item) => (item as HTMLElement).dataset.sec ?? ''),
    );
  for (const section of sections) {
    // Back on the menu of Paramétrages by its ◀ (twice from a section of Alertes).
    while ((await page.locator('.set-menu').count()) === 0) {
      await page.locator('#navBack').click();
      await page.waitForTimeout(400);
    }
    await page.locator(`button[data-sec="${section}"]`).click();
    await look(`Paramétrages › ${section}`);
    // Alertes holds its own sections: each one looked at too.
    const subs = await page
      .locator('.set-page button[data-sec]')
      .evaluateAll((items) =>
        items.map((item) => (item as HTMLElement).dataset.sec ?? ''),
      );
    for (const sub of subs) {
      if ((await page.locator(`button[data-sec="${sub}"]`).count()) === 0) {
        await page.locator('#navBack').click();
        await page.waitForTimeout(400);
      }
      await page.locator(`button[data-sec="${sub}"]`).click();
      await look(`Paramétrages › ${section} › ${sub}`);
    }
  }
  await page.locator(NAVIN).click();
  await page.waitForTimeout(400);
  /* eslint-enable no-await-in-loop */
  check(
    theme,
    `layouts: buttons one above the other never touch, every touch target of 48 px at least, the way to Paramétrages last${tight.length > 0 ? ` (${tight.join(' · ')})` : ''}`,
    tight.length === 0,
  );
}

/**
 * How the Beaufort and Douglas labels of the table are laid (rule F27).
 * @param page - The page, on the Beaufort et Douglas screen.
 * @returns « column » or « row », or « overflow » when a pair is wider than
 * its cell.
 */
async function bdLabels(page: Page): Promise<string> {
  return page.evaluate(() => {
    const cells = [...document.querySelectorAll('.bd-tbl td.bd-cell')];
    const ways = new Set(
      cells.map((cell) => {
        const chip = cell.querySelector('.bd-chip');
        return chip ? globalThis.getComputedStyle(chip).flexDirection : 'none';
      }),
    );
    const wide = cells.filter(
      (cell) =>
        (cell.querySelector('.bd-chip')?.getBoundingClientRect().right ?? 0) >
        cell.getBoundingClientRect().right,
    );
    return cells.length === 13 && wide.length === 0
      ? [...ways].join(',')
      : 'overflow';
  });
}

/**
 * The rule of the scales: in French and in English, the same columns, the
 * same fonts and sizes; nothing moves when the language changes. Opened from
 * the forecast of Météo, their ◀ comes back to it.
 * @param page - The page.
 * @param theme - Theme checked.
 */
async function scalesSteady(page: Page, theme: string): Promise<void> {
  const layout = () =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.scale-tbl th, .scale-tbl tr:nth-child(2) td',
        ),
      ]
        .map((cell) => {
          const box = cell.getBoundingClientRect();
          const style = globalThis.getComputedStyle(cell);
          return `${Math.round(box.left)}:${Math.round(box.width)}:${style.fontSize}:${style.fontFamily}`;
        })
        .join('|'),
    );
  // A clean start, on the map.
  await reloadOnMap(page);
  await page.waitForTimeout(1500);
  await page.locator('.rail-weather').click();
  await page.waitForTimeout(400);
  await page.locator('[data-wx="forecast"]').click();
  await page.waitForTimeout(600);
  check(
    theme,
    'Prévisions: one bulletin, Avis, Situation, Sources in that order (the Observations and the forecast between Situation and Sources once read)',
    await page.evaluate(() => {
      const order = [
        '.bl [data-bl="avis"]',
        '.bl [data-bl="situation"]',
        '.bl [data-bl="pied"]',
      ].map((selector) => document.querySelector(selector));
      for (let at = 1; at < order.length; at += 1) {
        const before = order[at - 1];
        const section = order[at];
        if (!before || !section) return false;
        if (
          !(
            before.compareDocumentPosition(section) &
            Node.DOCUMENT_POSITION_FOLLOWING
          )
        ) {
          return false;
        }
      }
      return order[0] !== null;
    }),
  );
  check(
    theme,
    'Prévisions: one GoNoGo, the analysis of the place of the zone or of the GPS folded in Situation (no list of zones; versions by date, refresh, rerun), the official bulletin of the zone in Avis; no fixed alerts here',
    (await page.locator('[data-page-link="gonogo"]').count()) === 1 &&
      (await page
        .locator('[data-bl="analysis"] [data-analysis-point]')
        .count()) === 1 &&
      (await page.locator('[data-analysis="refresh"]').count()) === 1 &&
      (await page.locator('[data-analysis="rerun"]').count()) === 1 &&
      (await page.locator('[data-analysis-zone]').count()) === 0 &&
      (await page.locator('[data-page-link="analysis-offline"]').count()) +
        (await page.locator('[data-analysis-none]').count()) ===
        1 &&
      (await page
        .locator(
          '[data-bl="avis"] [data-site-link="wx-bms-manche"], [data-bl="avis"] [data-site-link="wx-bms-provence"], [data-bl="avis"] [data-site-link="wx-meteoswiss"]',
        )
        .count()) === 1 &&
      (await page.locator('[data-page-link="fixed"]').count()) === 0,
  );
  for (const view of ['beaufort']) {
    /* eslint-disable no-await-in-loop -- one scale after the other */
    await page.locator(`[data-page-link="${view}"]`).click();
    await page.waitForTimeout(400);
    check(
      theme,
      `${view}: the combined reading says at which point`,
      (await page.locator('[data-bd-point]').count()) === 1,
    );
    // Rule F27: « 5 Bft » over « 4 Dss » on the phone, side by side on the
    // tablet, never wider than the first column.
    const onPhone = await bdLabels(page);
    const phone = page.viewportSize();
    await page.setViewportSize(X_FULL);
    await page.waitForTimeout(400);
    const onTablet = await bdLabels(page);
    if (phone) await page.setViewportSize(phone);
    await page.waitForTimeout(400);
    check(
      theme,
      `${view}: the number large, Bft or Dss small, one over the other on the phone, side by side on X (${onPhone} / ${onTablet})`,
      onPhone === 'column' &&
        onTablet === 'row' &&
        (await page.locator('.bd-tbl .bd-label .bd-n').count()) === 26 &&
        (await page.locator('.bd-tbl .bd-label .bd-scale').count()) === 26,
    );
    await page.locator('[data-slang="fr"]').click();
    await page.waitForTimeout(200);
    const french = await layout();
    await page.locator('[data-slang="en"]').click();
    await page.waitForTimeout(200);
    const english = await layout();
    await page.locator('[data-slang="fr"]').click();
    check(
      theme,
      `${view}: the same columns and fonts in French and in English`,
      french.length > 0 && french === english,
    );
    await page.locator('#navBack').click();
    await page.waitForTimeout(400);
    check(
      theme,
      `${view}: its ◀ comes back to the forecast it was opened from`,
      (await page.locator('.bl [data-bl="pied"]').count()) === 1,
    );
    /* eslint-enable no-await-in-loop */
  }
  // The fixed alerts: from the forecast to the zone on the map, and from the
  // zone back to the list, its alert blinking.
  await page.locator('.rail-weather').click();
  await page.waitForTimeout(400);
  await page.locator('[data-wx="fixed"]').click();
  await page.waitForTimeout(400);
  check(
    theme,
    'Météo › Alertes fixes: the seas and their alerts',
    (await page.locator('[data-fixed-sea]').count()) === 4 &&
      (await page.locator('[data-fixed]').count()) > 20,
  );
  check(
    theme,
    'Alertes fixes: no 🗺 on the bands, the map is in the swipe',
    (await page.locator('[data-fixed-map]').count()) === 0,
  );
  check(
    theme,
    'Alertes fixes: no ⚠ on the bands, the name alone, where opens first',
    (await page
      .locator('[data-fixed] .mk-pin, [data-fixed] .mk-text small')
      .count()) === 0,
  );
  // The GPS sort: the whole list from the nearest zone (Saint-Quay here).
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (success) => {
      success({
        timestamp: Date.now(),
        coords: { latitude: 48.65, longitude: -2.83, accuracy: 5 },
      } as GeolocationPosition);
    };
  });
  // One button turns A → Z, by use, GPS.
  check(
    theme,
    'Alertes fixes: one sort button at the right of the title',
    (await page.locator('h1 .menu-sort').count()) === 1,
  );
  await page.locator('[data-fixed-gps]').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'Alertes fixes: the first touch turns to the order of use',
    (await page.locator('[data-fixed-order="use"]').count()) === 1,
  );
  await page.locator('[data-fixed-gps]').click();
  await page.waitForTimeout(400);
  check(
    theme,
    'Alertes fixes › GPS: one list, the bay of Saint-Brieuc first',
    (await page.locator('[data-fixed-sea]').count()) === 1 &&
      (await page
        .locator('[data-fixed-sea="gps"] [data-fixed]')
        .first()
        .getAttribute('data-fixed')) === 'st-brieuc',
  );
  await page.locator('[data-fixed-gps]').click();
  await page.waitForTimeout(400);
  check(
    theme,
    'Alertes fixes: the third touch comes back to A → Z, sea by sea',
    (await page.locator('[data-fixed-order="alpha"]').count()) === 1 &&
      (await page.locator('[data-fixed-sea]').count()) === 4,
  );
  const bandRow = page.locator('[data-sw-id="fixed:raz-blanchard"]');
  await bandRow.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const band = await bandRow.boundingBox();
  if (band) {
    const y = band.y + band.height / 2;
    await page.mouse.move(band.x + band.width - 20, y);
    await page.mouse.down();
    await page.mouse.move(band.x + band.width - 60, y, { steps: 4 });
    await page.mouse.move(band.x + band.width - 140, y, { steps: 4 });
    await page.mouse.move(-10, y, { steps: 2 });
    await page.mouse.up();
    await page.waitForTimeout(300);
  }
  await page.locator('.sw-menu [data-swview]').click();
  await page.waitForTimeout(1500);
  check(
    theme,
    'a fixed alert touched: its zone on the map',
    (await page.locator('path.fixed-zone').count()) === 1,
  );
  await page.locator('path.fixed-zone').dispatchEvent('click');
  await page.waitForTimeout(1000);
  check(
    theme,
    'its zone touched: back to the list, the alert blinking, its card open',
    (await page
      .locator('[data-sw-id="fixed:raz-blanchard"].band-blink')
      .count()) === 1 &&
      (await page.locator('[data-fixed-card="raz-blanchard"]').count()) === 1,
  );
  // The GoNoGo: in Prévisions only (no more in the Météo menu), its own page,
  // the boat asked for (out of a cruise) or shown.
  await page.locator('.rail-weather').click();
  await page.waitForTimeout(400);
  check(
    theme,
    'Météo: no GoNoGo in the menu, it is in Prévisions',
    (await page.locator('[data-wx="gonogo"]').count()) === 0,
  );
  await page.locator('[data-wx="forecast"]').click();
  await page.waitForTimeout(600);
  await page.locator('[data-page-link="gonogo"]').click();
  await page.waitForTimeout(800);
  check(
    theme,
    'Prévisions › GoNoGo: the point, and the boat asked for or shown',
    (await page.locator('[data-gng="page"] [data-gng-point]').count()) === 1 &&
      (await page.locator('[data-gng="choose"], [data-gng="boat"]').count()) ===
        1,
  );
  // The lightning alert: its own page in the Météo menu (the button of
  // Météo climbs one level at a time: GoNoGo, Prévisions, the menu).
  check(
    theme,
    'GoNoGo: the Météo button comes back to Prévisions first',
    await (async () => {
      await page.locator('.rail-weather').click();
      await page.waitForTimeout(400);
      return (await page.locator('[data-page-link="gonogo"]').count()) === 1;
    })(),
  );
  await page.locator('.rail-weather').click();
  await page.waitForTimeout(400);
  await page.locator('[data-wx="lightning"]').click();
  await page.waitForTimeout(400);
  check(
    theme,
    'Météo › Alerte orage: the map, a look now and the way to its settings',
    (await page.locator('[data-lightning="map"]').count()) === 1 &&
      (await page.locator('[data-lightning="settings"]').count()) === 1 &&
      (await page.locator('[data-lightning-radius]').count()) === 0,
  );
  // The rule of the « Actualiser » buttons: touched, the look « en cours ».
  await page.locator('[data-lightning="look"]').click();
  await page.waitForTimeout(150);
  check(
    theme,
    'Météo › Alerte orage: « Actualiser maintenant » touched shows the refresh running',
    (await page.locator('[data-lightning="look"].refreshing').count()) === 1,
  );
  const lightningTight = await tightButtons(page);
  check(
    theme,
    `Météo › Alerte orage: the buttons one above the other never touch${lightningTight.length > 0 ? ` (${lightningTight.join(', ')})` : ''}`,
    lightningTight.length === 0,
  );
  await page.locator('[data-lightning="settings"]').click();
  await page.waitForTimeout(500);
  check(
    theme,
    'Alerte orage: its switch, its four comebacks and its four distances',
    (await page.locator('[data-lightning="toggle"]').count()) === 1 &&
      (await page.locator('[data-reon]').count()) === 4 &&
      (await page.locator('[data-lightning-radius]').count()) === 4,
  );
  // Back to the map, Paramétrages left.
  await page.locator(NAVIN).click();
  await page.waitForTimeout(500);
}

/**
 * Alerts coming together (wind, lightning, warning lights) never pile up:
 * their bubbles come one after the other, each at a touch on the one before.
 * @param page - The page.
 * @param theme - Theme checked.
 */
async function alertsInTurn(page: Page, theme: string): Promise<void> {
  await openGear(page);
  await page.waitForTimeout(500);
  await page.locator('.set-entry[data-sec="alerts"]').click();
  await page.waitForTimeout(400);
  await page.locator('.set-entry[data-sec="tests"]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-alerts="in-turn"]').click();
  const seen: string[] = [];
  /* eslint-disable no-await-in-loop -- one bubble after the other */
  for (let turn = 0; turn < 4; turn++) {
    await page.waitForTimeout(1200);
    const shown = await page
      .locator('.wind-pop')
      .evaluateAll((pops) => pops.map((pop) => pop.id));
    seen.push(shown.join('+') || 'none');
    if (shown.length > 0) {
      await page.locator('.wind-pop .wp-close').first().click();
    }
  }
  /* eslint-enable no-await-in-loop */
  check(
    theme,
    'alerts together come one after the other, never piled up',
    seen.join(' ') === 'windPop lightningPop lakeWarnPop none',
  );
}

// Where the side buttons of the tablet stand, to the pixel.
const TABLET_BUTTONS = [
  '#clock',
  '.top-tab[data-view="tracker"]',
  '.top-tab.tab-sos',
  '#searchBtn',
  '.side-rail-left .rail-btn',
  '.rail-pin',
  '.rail-boat',
  '.rail-ruler',
  '.rail-photo',
  '.rail-weather',
];

async function tabletPlaces(page: Page): Promise<string> {
  const places: string[] = [];
  for (const selector of TABLET_BUTTONS) {
    // eslint-disable-next-line no-await-in-loop -- one button after the other
    const box = await page.locator(selector).first().boundingBox();
    places.push(
      box
        ? `${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.width)}`
        : 'absent',
    );
  }
  return places.join(' ');
}

/**
 * The rule of the landscape tablet: on every screen the clock, the boat and
 * the pin stand on the left, SOS, settings, NavIn, magnifier, VHF and data on
 * the right, at the
 * same places, and the page stays between the two columns.
 */
/**
 * The rule of the menu buttons: the one of the open menu blinks between the
 * yellow of PréP and white by day (never on a dark face), on PréP's night
 * colour at night.
 * @param page - The page, a menu just opened.
 * @param theme - Theme checked.
 * @param name - The menu.
 */
async function menuBlink(page: Page, theme: string, name: string) {
  // The theme shown: after dusk the day pass is in night mode on its own.
  const { face, night } = await page.evaluate(() => {
    const button = document.querySelector('.menu-here');
    return {
      face: button
        ? globalThis.getComputedStyle(button).backgroundColor
        : 'absent',
      night: document.documentElement.dataset.theme === 'night',
    };
  });
  check(
    theme,
    `the ${name} button blinks on ${night ? 'its night face' : 'white'}`,
    night ? face !== 'absent' : face === 'rgb(255, 255, 255)',
  );
}

/**
 * By day the data button is never grey: black writing on white; it is not
 * lit on a menu of another button.
 * @param page - The page.
 * @param theme - Theme checked.
 * @param name - The screen shown.
 */
async function dataFace(page: Page, theme: string, name: string) {
  if (name === 'settings') {
    // The settings have their own button: data does not stay lit.
    check(
      theme,
      'data is not lit on the settings',
      !(await page.locator('.top-tab.tab-data.active').count()),
    );
  }
  if (theme === 'night') return;
  const face = await page.evaluate(() => {
    const tab = document.querySelector('.top-tab.tab-data');
    if (!tab) return 'absent';
    const style = globalThis.getComputedStyle(tab);
    return `${style.backgroundColor} ${style.color}`;
  });
  check(
    theme,
    `data is black on white on ${name}`,
    face === 'rgb(255, 255, 255) rgb(0, 0, 0)',
  );
}

const longPress = async (page: Page, selector: string) => {
  const box = await page.locator(selector).boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  await page.waitForTimeout(1500);
};

const zoneChosen = (page: Page) =>
  page.evaluate(() => localStorage.getItem('ldb.zoneSim'));

/**
 * The zones of NavIn on the tablet: the Swiss map gives way to OpenStreetMap
 * out of Switzerland; after the boat arrow (GPS on Lake Geneva) a long press
 * on NavIn goes to sea.
 * @param page - The tablet page, on the map.
 * @param theme - Theme checked.
 */
/**
 * The next zone of navigation, from the settings (as the long press on
 * NavIn), then back to the map.
 * @param page - The tablet page.
 */
async function nextZoneX(page: Page): Promise<void> {
  if (!(await page.locator('#gearBtn').isVisible())) {
    await page.locator(NAVIN).click();
    await page.waitForTimeout(400);
  }
  await openGear(page);
  await page.waitForTimeout(500);
  // Paramétrages is a menu: the section of the zone opens on its own page.
  await page.locator('.set-entry[data-sec="zone"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-zonesim]').click();
  await page.waitForTimeout(300);
  await page.locator(NAVIN).click();
  await page.waitForTimeout(1200);
}

async function zones(page: Page, theme: string): Promise<void> {
  // The theme chosen, as kept: the one shown follows dusk on its own.
  const night = () =>
    page.evaluate(
      () =>
        (
          JSON.parse(localStorage.getItem('ldb.settings') ?? '{}') as {
            theme?: string;
          }
        ).theme,
    );
  const before = await night();
  await longPress(page, '#searchBtn');
  const after = await night();
  await longPress(page, '#searchBtn');
  check(
    theme,
    'tablet: a long press on the magnifier turns night and day',
    before !== after &&
      (await night()) === before &&
      // One sign, bottom right: the moon by day, the sun at night (H6).
      (await page
        .locator(
          '#searchBtn .lp-mark-bottom-right .lp-moon, #searchBtn .lp-mark-bottom-right .lp-sun',
        )
        .count()) === 1,
  );
  const logo = () => page.locator(NAVIN).innerHTML();
  const logo0 = await logo();
  await longPress(page, NAVIN);
  const logo1 = await logo();
  await longPress(page, NAVIN);
  const logo2 = await logo();
  await longPress(page, NAVIN);
  const logo3 = await logo();
  check(
    theme,
    'tablet: a long press on NavIn turns Atlantique, Méditerranée, Lacs, each with its logo',
    new Set([logo1, logo2, logo3]).size === 3 && logo3 === logo0,
  );
  if ((await zoneChosen(page)) !== 'lac') await nextZoneX(page);
  if ((await zoneChosen(page)) !== 'lac') await nextZoneX(page);
  await page.evaluate(() => {
    const label = [
      ...document.querySelectorAll('.leaflet-control-layers label'),
    ].find((one) => one.textContent?.includes('nationale suisse'));
    label?.querySelector('input')?.click();
  });
  const checked = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.leaflet-control-layers label')]
        .filter((one) => one.querySelector('input')?.checked)
        .map((one) => one.textContent?.trim())
        .join('|'),
    );
  const onLake = await checked();
  check(
    theme,
    'tablet: on the lake the Swiss map can be chosen',
    onLake.includes('nationale suisse'),
  );
  await nextZoneX(page);
  const background = await checked();
  check(
    theme,
    'tablet: at sea the Swiss map gives way to OpenStreetMap',
    background.includes('Plan OpenStreetMap') &&
      !background.includes('nationale'),
  );
  await page.evaluate(() => {
    (
      globalThis as unknown as {
        fakeGps: (lat: number, lon: number, heading: number) => void;
      }
    ).fakeGps(46.45, 6.6, 0);
  });
  await page.waitForTimeout(500);
  await page.locator('.rail-boat').click();
  await page.waitForTimeout(1200);
  check(
    theme,
    'tablet: the boat arrow goes back to the GPS',
    (await zoneChosen(page)) === 'auto',
  );
}

/**
 * The boat and NavIn share one button (rule G13), on X and, since
 * 17/12/2026, on T and P. Two touches within 2 s turn it, the sign at its
 * top left says into what and blinks on NavIn.
 * @param page - The page, sideways, on the map.
 * @param theme - Theme checked.
 * @param where - The screen, at the head of each check.
 */
async function sharedButton(
  page: Page,
  theme: string,
  where: string,
): Promise<void> {
  const raw = page.mainFrame();
  const face = () =>
    page.evaluate(() => {
      // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the page
      const seen = (selector: string) => {
        const element = document.querySelector(selector);
        return element
          ? globalThis.getComputedStyle(element).visibility === 'visible'
          : false;
      };
      return {
        navin: document.body.classList.contains('rail-navin'),
        boatSeen: seen('.rail-boat'),
        navinSeen: seen('.top-tab[data-view="tracker"]'),
      };
    });
  await page.waitForTimeout(2200);
  const first = await face();
  if (first.navin) {
    await raw.locator(NAVIN).click();
    await page.waitForTimeout(250);
    await raw.locator(NAVIN).click();
    await page.waitForTimeout(2200);
  }
  check(
    theme,
    `${where}: the boat shows the mast and sail of NavIn top left, the red upright arrow bottom right`,
    (await raw
      .locator('.rail-boat .lp-mark-top-left:not(.lp-blink) .lp-navin')
      .count()) === 1 &&
      (await raw
        .locator('.rail-boat .lp-mark-bottom-right .lp-boat-up')
        .count()) === 1 &&
      (await raw.locator('.lp-north').count()) === 0,
  );
  await raw.locator(BOAT).click();
  await page.waitForTimeout(2300);
  await raw.locator(BOAT).click();
  await page.waitForTimeout(400);
  const apart = await face();
  check(
    theme,
    `${where}: two touches more than 2 s apart leave the boat`,
    !apart.navin && apart.boatSeen && !apart.navinSeen,
  );
  await raw.locator(BOAT).click();
  await page.waitForTimeout(400);
  const turned = await face();
  check(
    theme,
    `${where}: two touches within 2 s turn the boat into NavIn, its arrow blinking top left, ＋ and − beside it`,
    turned.navin &&
      !turned.boatSeen &&
      turned.navinSeen &&
      (await raw
        .locator(`${NAVIN} .lp-mark-top-left.lp-blink .lp-boat`)
        .count()) === 1 &&
      (await raw.locator('.rail-zoom-in').count()) === 1,
  );
  // The logo of NavIn at its size before 12/12, the top left corner free
  // for the arrow (Corban 13/12/2026).
  const logo = await page.evaluate((navin) => {
    const button = document.querySelector(navin)?.getBoundingClientRect();
    const svg = document
      .querySelector(`${navin} svg.tb-navin`)
      ?.getBoundingClientRect();
    return button && svg ? svg.width / button.width : 1;
  }, NAVIN);
  check(
    theme,
    `${where}: the logo of NavIn leaves its top left corner to the arrow`,
    logo < 0.8,
  );
  await page.waitForTimeout(2200);
  await raw.locator(NAVIN).click();
  await page.waitForTimeout(250);
  await raw.locator(NAVIN).click();
  await page.waitForTimeout(400);
  const back = await face();
  check(
    theme,
    `${where}: two touches on NavIn bring the boat back, ＋ and − at its right`,
    !back.navin &&
      back.boatSeen &&
      !back.navinSeen &&
      (await raw.locator('.rail-zoom-in').count()) === 1,
  );
}

async function tablet(page: Page, theme: string): Promise<void> {
  const home = await tabletPlaces(page);
  check(theme, 'tablet: every side button is shown', !home.includes('absent'));
  // One column on the left: the buttons of the right one under the others,
  // in their order, and SOS alone at the very bottom.
  const column = await page.evaluate(() =>
    [
      '#clock',
      '.rail-boat',
      '.rail-start',
      '.side-rail #routesBtn',
      '.rail-pin',
      '.rail-ruler',
      '#searchBtn',
      '.rail-photo',
      '.rail-weather',
      '.side-rail-left .rail-comm',
      '.top-tab.tab-data',
      '#gearBtn',
      '.top-tab.tab-sos',
    ].map((selector) => {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      return box ? { x: box.x, y: box.y, bottom: box.bottom } : null;
    }),
  );
  const sos = column.at(-1);
  // Taller than a phone sideways: X, whatever its height (1004 x 627 full
  // screen, 543 under the bars of Android).
  const tall = (page.viewportSize()?.height ?? 0) > 520;
  check(
    theme,
    `X landscape: ${tall ? 'one column on the left, in order, SOS at the very bottom' : 'the phone sideways keeps its two columns'}`,
    !tall ||
      (column.every((box) => box !== null && box.x < 40) &&
        // The column turns when it does not fit: the buttons on screen.
        column
          .filter((box) => (box?.y ?? 0) < (page.viewportSize()?.height ?? 0))
          .every(
            (box, index, shown) =>
              index === 0 || (box?.y ?? 0) > (shown[index - 1]?.y ?? 0),
          ) &&
        sos !== null &&
        sos !== undefined &&
        sos.bottom > (page.viewportSize()?.height ?? 0) - 30),
  );
  // NavIn on the place of the boat, one button for both (rule G13): on X,
  // and on the phone sideways too since 17/12/2026.
  const shared = await page.evaluate(() => {
    // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the page
    const box = (selector: string) =>
      document.querySelector(selector)?.getBoundingClientRect();
    const boat = box('.rail-boat');
    const navin = box('.top-tab[data-view="tracker"]');
    const search = box('#searchBtn');
    if (!boat || !navin || !search) return 'absent';
    if (Math.abs(navin.y - boat.y) < 2 && Math.abs(navin.x - boat.x) < 4) {
      return 'shared';
    }
    return navin.y > search.y ? 'own' : 'elsewhere';
  });
  const where = tall ? 'X landscape' : 'phone sideways';
  check(
    theme,
    `${where}: NavIn on the place of the boat, one button for both`,
    shared === 'shared',
  );
  check(
    theme,
    'tablet: data and the settings always shown, under Météo',
    (await page.locator('.top-tab.tab-data').isVisible()) &&
      (await page.locator('#gearBtn').isVisible()),
  );
  if (tall) {
    const start = await page.locator('.rail-start').boundingBox();
    const routes = await page.locator('#routesBtn').boundingBox();
    check(
      theme,
      'tablet: Routes in the column under START, no tab of the menus',
      start !== null &&
        routes !== null &&
        Math.abs(routes.x - start.x) < 2 &&
        routes.y > start.y + start.height &&
        (await page.locator('.menus-tab').count()) === 0 &&
        (await page.locator('#routesBtn').count()) === 1,
    );
    await page.locator('#routesBtn').click();
    await page.waitForTimeout(800);
    check(
      theme,
      'tablet: Routes draws a new route at once, nothing unrolls beside it',
      (await page.locator('#rtList, #rtgSaved, #rtgNoRoute').count()) === 0 &&
        (await page.locator('.route-panel').isVisible()) &&
        (await page.locator('.rail-routes-line .rail-btn').count()) === 1,
    );
    await page.waitForTimeout(1500);
    await page.locator('#routesBtn').click();
    await page.waitForTimeout(500);
    check(
      theme,
      'tablet: a second touch after 2 s leaves the route',
      (await page.locator('.route-panel').count()) === 0,
    );
    await page.locator(NAVIN).click();
    await page.waitForTimeout(400);
    await page.locator(NAVIN).click();
    await page.waitForTimeout(400);
  } else {
    // No tab any more (rule H1): Routes in the column with the others.
    check(
      theme,
      'phone sideways: no tab of the menus, Routes in the column',
      (await page.locator('.menus-tab').count()) === 0 &&
        (await page.locator('.side-rail-left #routesBtn').count()) === 1,
    );
  }
  await page.locator(NAVIN).click();
  await page.waitForTimeout(400);
  check(
    theme,
    `${where}: the phone stands under Météo, NavIn unrolls nothing but ＋ and −`,
    (await page.locator('.navin-row').count()) === 0 &&
      (await page.locator('.side-rail-left .rail-comm').count()) === 1,
  );
  check(
    theme,
    'tablet: a touch on NavIn shows ＋ beside the boat too, its small arrow top right',
    (await page.locator('.rail-zoom-in').count()) === 1 &&
      (await page.locator(`${NAVIN} .navin-unroll .lp-unroll`).isVisible()),
  );
  await page.locator('.rail-boat').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'tablet: the arrow shows ＋ at its right',
    await page.locator('.rail-zoom-in').isVisible(),
  );
  await page.waitForTimeout(2400);
  check(
    theme,
    'tablet: ＋ still fully shown at 2,7 s',
    (await page.locator('.rail-zoom-in').count()) === 1 &&
      (await page.locator('.rail-zoom-in.fading').count()) === 0,
  );
  await page.waitForTimeout(900);
  check(
    theme,
    'tablet: ＋ fades out from 3 s',
    (await page.locator('.rail-zoom-in.fading').count()) === 1,
  );
  await page.waitForTimeout(2700);
  check(
    theme,
    'tablet: ＋ goes away after 3 s shown and 3 s fading',
    (await page.locator('.rail-zoom-in').count()) === 0,
  );
  await sharedButton(page, theme, where);
  const screens: Array<[string, string]> = [
    ['data', '.top-tab.tab-data'],
    ['SOS', '.top-tab.tab-sos'],
    ['settings', '#gearBtn'],
  ];
  for (const [name, opener] of screens) {
    /* eslint-disable no-await-in-loop -- one screen after the other */
    if (!(await page.locator(opener).isVisible())) await showRow(page);
    const at = await page.locator(opener).boundingBox();
    const tall = page.viewportSize()?.height ?? 0;
    // The phone sideways: data and the settings on the next packet of the
    // column, touched there without turning it (the places stay compared).
    if (at && at.y + at.height > tall) {
      await page.locator(opener).dispatchEvent('click');
    } else {
      await page.locator(opener).click();
    }
    // The button touched sinks in a moment (pressFeedback): wait it is back.
    await page.waitForTimeout(1100);
    const here = await tabletPlaces(page);
    check(theme, `tablet: same side buttons on ${name}`, here === home);
    if (name !== 'SOS') await menuBlink(page, theme, name);
    await dataFace(page, theme, name);
    const view = await page.locator('main#view').boundingBox();
    const left = await page.locator('#clock').boundingBox();
    const width = page.viewportSize()?.width ?? 0;
    /* eslint-enable no-await-in-loop */
    check(
      theme,
      `tablet: the ${name} page stays beside the column`,
      view !== null &&
        left !== null &&
        view.x >= left.x + left.width &&
        view.x + view.width <= width,
    );
  }
  // NavIn away from the map: back on the map.
  await page.locator(NAVIN).click();
  await page.waitForTimeout(800);
  check(
    theme,
    'tablet: NavIn brings the map back',
    await page.locator('#trkMap').isVisible(),
  );
}

/**
 * The 💬 pill touched with a finger opens its window, which stays open: the
 * click a finger makes as it lifts once closed it at once.
 * @param page - A page with a touch screen.
 * @param theme - Theme checked.
 * @param where - Phone or tablet.
 */
async function remarkPill(
  page: Page,
  theme: string,
  where: string,
): Promise<void> {
  const pill = await page.locator('#remPill').boundingBox();
  check(theme, `${where}: the 💬 pill is shown`, pill !== null);
  if (!pill) return;
  await page.touchscreen.tap(pill.x + pill.width / 2, pill.y + pill.height / 2);
  await page.waitForTimeout(800);
  check(
    theme,
    `${where}: a finger on the 💬 pill opens its window`,
    await page.locator('.rem-modal textarea').isVisible(),
  );
}

/**
 * A short tap on the map lays the cross of four logos; the map slid under it
 * leaves it in its place; a logo opens its menu; a tap beside closes it.
 * @param page - A page with a touch screen.
 * @param theme - Theme checked.
 * @param where - Phone or tablet.
 */
async function tapCross(
  page: Page,
  theme: string,
  where: string,
): Promise<void> {
  const map = await page.locator('.trk-map').boundingBox();
  if (!map) {
    check(theme, `${where}: the map is shown for the cross`, false);
    return;
  }
  // A finger is drawn to the nearest port or mark: those are set aside here.
  await page.addStyleTag({
    content:
      '.leaflet-marker-icon:not(.tap-cross) { visibility: hidden !important; pointer-events: none !important; }',
  });
  // A bare place of the map: not the boat, a port or a mark.
  const spot = await page.evaluate(
    (box) => {
      // Near the middle: the logos stand 13 cm around the point.
      for (const fy of [0.5, 0.55, 0.45, 0.6, 0.4]) {
        for (const fx of [0.5, 0.45, 0.55, 0.4, 0.6]) {
          const px = Math.round(box.x + box.width * fx);
          const py = Math.round(box.y + box.height * fy);
          const element = document.elementFromPoint(px, py);
          if (element?.closest('.leaflet-marker-icon, .leaflet-control')) {
            continue;
          }
          if (element?.closest('.trk-map')) return { x: px, y: py };
        }
      }
      return null;
    },
    { x: map.x, y: map.y, width: map.width, height: map.height },
  );
  if (!spot) {
    check(theme, `${where}: a bare place on the map for the cross`, false);
    return;
  }
  const { x, y } = spot;
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(500);
  check(
    theme,
    `${where}: a tap on the map lays the cross of four logos`,
    (await page.locator('.tap-cross .tap-logo').count()) === 4,
  );
  check(
    theme,
    `${where}: the logos of the cross are on screen`,
    await page.locator('.tap-logo-info').isVisible(),
  );
  await page.locator('.tap-logo-info').tap();
  await page.waitForTimeout(500);
  check(
    theme,
    `${where}: a logo of the cross opens its menu with the position`,
    (await page.locator('.lp-pop [data-lp="send"]').count()) === 1,
  );
  await page.touchscreen.tap(x, Math.round(map.y + map.height - 160));
  await page.waitForTimeout(400);
  check(
    theme,
    `${where}: a tap beside closes the menu`,
    (await page.locator('.lp-pop, .tap-cross').count()) === 0,
  );
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(500);
  const laid = (await page.locator('.tap-cross').count()) === 1;
  await page.waitForTimeout(3600);
  check(
    theme,
    `${where}: the cross goes away 3 s after the map last moved`,
    laid && (await page.locator('.tap-cross').count()) === 0,
  );
}

// Whether a map file draws at the middle of the map (its tiles are canvases).
const offlineDrawn = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('#trkMap')?.getBoundingClientRect();
    if (!box) return false;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2 + 40;
    return [...document.querySelectorAll('.leaflet-layer canvas')].some(
      (tile) => {
        const canvas = tile as HTMLCanvasElement;
        const rect = canvas.getBoundingClientRect();
        if (x < rect.left || x >= rect.right) return false;
        if (y < rect.top || y >= rect.bottom) return false;
        const pixel = canvas
          .getContext('2d')
          ?.getImageData(
            Math.floor(((x - rect.left) * canvas.width) / rect.width),
            Math.floor(((y - rect.top) * canvas.height) / rect.height),
            1,
            1,
          ).data;
        return (pixel?.[3] ?? 0) > 0;
      },
    );
  });

/** A blue square, the radar tile the test answers. */
const RAIN_TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * LiveMétéo on the map of the tablet: buttons of the size of Météo at its
 * right, no band, the rain of the radar on the zone, the page never
 * scrolls (SOS stays in its place), the buttons fade when left alone.
 * Routes unrolls Nouvelle route and Routage météo; the map has no route
 * button of its own.
 * @param page - The tablet page, on the map.
 * @param theme - Day or night.
 */
async function liveButtons(page: Page, theme: string): Promise<void> {
  await page.route('https://api.rainviewer.com/**', (route) =>
    route.fulfill({
      json: {
        host: 'https://tilecache.rainviewer.com',
        radar: {
          past: [{ time: Math.floor(Date.now() / 1000), path: '/v2/radar/1' }],
        },
      },
    }),
  );
  await page.route('https://tilecache.rainviewer.com/**', (route) =>
    route.fulfill({ body: RAIN_TILE, contentType: 'image/png' }),
  );
  await page.locator(NAVIN).click();
  await page.waitForTimeout(800);
  check(
    theme,
    'map: no route button of its own on the map',
    (await page.locator('.trk-map .route-btn').count()) === 0,
  );
  const weather = await page.locator('.rail-weather').boundingBox();
  if (!weather) {
    check(theme, 'LiveMétéo: Météo is shown', false);
    return;
  }
  await page.mouse.move(
    weather.x + weather.width / 2,
    weather.y + weather.height / 2,
  );
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  await page.waitForTimeout(2500);
  const settled =
    (await page.locator('.rail-weather').boundingBox()) ?? weather;
  const slots = await page.evaluate(() =>
    [...document.querySelectorAll('.live-slot')].map((slot) => {
      const box = slot.getBoundingClientRect();
      return { x: box.x, y: box.y, w: box.width, h: box.height };
    }),
  );
  const [zoneSlot, ...column] = slots;
  const screenWidth = page.viewportSize()?.width ?? 0;
  check(
    theme,
    `LiveMétéo: the zone button at the right of Météo, the others in a column at the right edge, of its size (${slots.length})`,
    slots.length >= 5 &&
      zoneSlot !== undefined &&
      Math.abs(zoneSlot.y - settled.y) < 1 &&
      zoneSlot.x > settled.x &&
      slots.every(
        (slot) =>
          Math.abs(slot.w - settled.width) < 1 &&
          Math.abs(slot.h - settled.height) < 1,
      ) &&
      column.every(
        (slot, index) =>
          slot.x + slot.w > screenWidth - settled.width - 30 &&
          (index === 0 || slot.y > (column[index - 1]?.y ?? 0)),
      ),
  );
  check(
    theme,
    'LiveMétéo: no band of stations nor bar of layers',
    (await page.locator('.live-chip, .wx-bar').count()) === 0,
  );
  check(
    theme,
    'LiveMétéo: no button for the stations and buoys (the hour now only)',
    (await page.locator('.live-layer[data-layer="stations"]').count()) === 0,
  );
  const rain = await page.evaluate(() => {
    const tiles = [
      ...document.querySelectorAll<HTMLImageElement>(
        '.leaflet-wxRain-pane img',
      ),
    ];
    const inside = tiles.filter((tile) =>
      tile.closest('.leaflet-rotatePane-pane, .leaflet-rotate-pane'),
    );
    const seen = tiles.filter((tile) => {
      const box = tile.getBoundingClientRect();
      return (
        box.right > 0 &&
        box.left < globalThis.innerWidth &&
        box.bottom > 0 &&
        box.top < globalThis.innerHeight
      );
    });
    return { all: tiles.length, inside: inside.length, seen: seen.length };
  });
  check(
    theme,
    `LiveMétéo: the rain of the radar lies on the zone, turning with the map (${JSON.stringify(rain)})`,
    rain.all > 0 && rain.inside === rain.all && rain.seen > 0,
  );
  check(
    theme,
    'LiveMétéo: the page does not scroll, SOS stays at the bottom',
    await page.evaluate(
      () =>
        (document.scrollingElement?.scrollHeight ?? 0) <=
        globalThis.innerHeight + 1,
    ),
  );
  await page.locator('.live-step').first().click();
  await page.waitForTimeout(300);
  check(
    theme,
    'LiveMétéo: an hour ahead, the stations and the lightning are hidden',
    (await page.locator('.trk-map.live-ahead').count()) === 1,
  );
  await page.locator('.live-hour').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'LiveMétéo: back at the hour now, they are shown again',
    (await page.locator('.trk-map.live-ahead').count()) === 0,
  );
  await page.waitForTimeout(9800);
  check(
    theme,
    'LiveMétéo: left alone, its buttons stay (no fading)',
    (await page.locator('.live-btns.live-shown').count()) === 1,
  );
  await page.locator('.live-radius-btn').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'LiveMétéo: the zone button takes it away',
    (await page.locator('.live-btns').count()) === 0,
  );
  // Routes: Nouvelle route and Tous les routages at one place, two touches
  // within 2 s turn one into the other (rule G14).
  const routesFace = () =>
    page.evaluate(
      () => document.querySelector<HTMLElement>('#routesBtn')?.dataset.face,
    );
  check(
    theme,
    'Routes: Nouvelle route shown, Tous les routages small top left, the list bottom right, no arrow',
    (await routesFace()) === 'route' &&
      (await page
        .locator('#routesBtn .lp-mark-top-left .routes-other-routing')
        .count()) === 1 &&
      (await page.locator('#routesBtn .rail-list-sign').count()) === 1 &&
      (await page.locator('#routesBtn .lp-unroll').count()) === 0,
  );
  await page.locator('#routesBtn').click();
  await page.waitForTimeout(2300);
  check(
    theme,
    'Routes: a touch draws a new route on the map, the red cross on Routes',
    (await page.locator('.route-panel').isVisible()) &&
      (await page.locator('#routesBtn.routing-on .routes-x').isVisible()),
  );
  await page.locator('#routesBtn').click();
  await page.waitForTimeout(400);
  check(
    theme,
    'Routes: the red cross leaves the route mode',
    (await page.locator('.route-panel').count()) === 0 &&
      (await page.locator('#routesBtn.routing-on').count()) === 0,
  );
  await page.waitForTimeout(2200);
  await page.locator('#routesBtn').click();
  await page.waitForTimeout(250);
  await page.locator('#routesBtn').click();
  await page.waitForTimeout(700);
  check(
    theme,
    'Routes: two touches within 2 s, Tous les routages opens, Nouvelle route blinking top left',
    (await routesFace()) === 'routing' &&
      (await page.locator('#rtgForm, #rtgNoRoute').count()) === 1 &&
      (await page.locator('.route-panel').count()) === 0 &&
      (await page
        .locator('#routesBtn .lp-mark-top-left.lp-blink .routes-other-route')
        .count()) === 1,
  );
  await page.locator(NAVIN).click();
  await page.waitForTimeout(2300);
  await page.locator('#routesBtn').click();
  await page.waitForTimeout(250);
  await page.locator('#routesBtn').click();
  await page.waitForTimeout(800);
  check(
    theme,
    'Routes: two touches again, Nouvelle route on the map',
    (await routesFace()) === 'route' &&
      (await page.locator('.route-panel').isVisible()),
  );
  await page.locator('.route-panel [data-rp="done"]').click();
  await page.waitForTimeout(300);
  await page.unroute('https://api.rainviewer.com/**');
  await page.unroute('https://tilecache.rainviewer.com/**');
}

/**
 * A route across Porquerolles, the map file of the island on the device:
 * « Contourner la terre » bends it round the island, at the margin.
 * @param page - The page shown, the map files imported.
 * @param theme - Day or night.
 */
async function routeAround(page: Page, theme: string): Promise<void> {
  await page.evaluate(() => {
    const now = new Date().toISOString();
    localStorage.setItem(
      'ldb.routes',
      JSON.stringify([
        {
          id: 'smoke-porquerolles',
          name: 'Travers de Porquerolles',
          at: now,
          mod: now,
          points: [
            { lat: 43.03, lon: 6.2 },
            { lat: 42.975, lon: 6.2 },
          ],
          speed: 6.5,
        },
      ]),
    );
  });
  await reloadOnMap(page, { waitUntil: 'load' });
  await page.locator('.map-locate-btn').waitFor({ state: 'attached' });
  await page.waitForTimeout(800);
  // Routes has its own button with the others; its list is reached from
  // Routages météo, by the blue sign.
  check(
    theme,
    'Routes is not a tile of data',
    (await page.locator('[data-tile="routes"]').count()) === 0,
  );
  await openRoutings(page);
  await page.locator('#rtNavGo[data-to="routes"]').click();
  await page.waitForTimeout(500);
  await page.locator('#rtList .mark-head').first().click();
  await page.waitForTimeout(1500);
  check(
    theme,
    'a route of the Mediterranean opened: NavIn changes to its zone',
    await page.evaluate(
      () =>
        (
          JSON.parse(localStorage.getItem('ldb.settings') ?? '{}') as {
            seaBasin?: string;
          }
        ).seaBasin === 'med' && localStorage.getItem('ldb.zoneSim') === 'mer',
    ),
  );
  // ✓ Terminer rounds the land first (Paramétrages › Routages).
  await page.locator('.route-panel [data-rp="done"]').click();
  await page.waitForFunction(
    () => !document.querySelector<HTMLElement>('.rp-msg')?.hidden,
    null,
    { timeout: 30_000 },
  );
  const said = (await page.locator('.rp-msg').textContent()) ?? '';
  const laid = await page.locator('.route-pt').count();
  check(
    theme,
    `a route across Porquerolles goes round the island (${laid} points)`,
    said.includes('contourné') && laid > 2,
  );
  check(
    theme,
    'the way round says rocks and shallows are not avoided',
    said.includes('hauts-fonds'),
  );
}

// Two map files side by side, network gone: both show where the boat sails.
async function offlineFiles(page: Page, theme: string): Promise<void> {
  await openGear(page);
  await page.waitForTimeout(300);
  await openData(page);
  await page.waitForTimeout(300);
  await page.locator('[data-tile="cartes"]').click();
  await page.waitForTimeout(500);
  /* eslint-disable no-await-in-loop -- one file after the other */
  for (const name of ['porquerolles', 'port-cros']) {
    await page.setInputFiles(
      '#offlineFile',
      path.join(import.meta.dirname, 'fixtures', `${name}.pmtiles`),
    );
    await page.waitForTimeout(1500);
  }
  /* eslint-enable no-await-in-loop */
  check(
    theme,
    'two map files are imported',
    (await page.locator('[data-offline-map]').count()) === 2,
  );
  await reloadOnMap(page, { waitUntil: 'load' });
  await page.locator('.map-locate-btn').waitFor({ state: 'attached' });
  await page.evaluate(
    (shown) => {
      document.documentElement.dataset.theme = shown;
    },
    theme === 'night' ? 'night' : 'day',
  );
  await page.evaluate(() => {
    (
      window as unknown as {
        fakeGps: (lat: number, lon: number, heading: number) => void;
      }
    ).fakeGps(43, 6.2, 90);
  });
  await page.waitForTimeout(500);
  // On the GPS (the boat arrow), the map follows the boat.
  await page.locator('.rail-boat').click();
  await page.waitForTimeout(3000);
  const ticked = await page.evaluate(() =>
    [...document.querySelectorAll('.leaflet-control-layers-overlays label')]
      .filter((label) => label.textContent?.includes('Hors ligne'))
      .map((label) => label.querySelector('input')?.checked),
  );
  check(
    theme,
    'every map file is ticked in the layer menu by default',
    ticked.length === 2 && ticked.every(Boolean),
  );
  check(
    theme,
    'without network the map file shows under the boat',
    await offlineDrawn(page),
  );
  await page.evaluate(() => {
    (
      window as unknown as {
        fakeGps: (lat: number, lon: number, heading: number) => void;
      }
    ).fakeGps(43, 6.42, 90);
  });
  await page.waitForTimeout(3000);
  check(
    theme,
    'sailing on, the next map file shows too',
    await offlineDrawn(page),
  );
}

// Tablet track button: short touches only; the pause holds until its button
// is touched again (a tap on the map does nothing); FIN beside it, in two
// touches; the tick shows on the button, not on NavIn.
async function trackButton(page: Page, theme: string): Promise<void> {
  const has = (selector: string) =>
    page.evaluate((query) => document.querySelector(query) !== null, selector);
  await longPress(page, '.rail-start');
  const title = await page.locator('h1, .page-title').first().textContent();
  check(
    theme,
    'tablet: a long press on START opens Toutes les routes',
    title?.includes('Toutes les routes') === true && !(await has('.rail-run')),
  );
  await page.locator(NAVIN).click();
  await page.waitForTimeout(1200);
  await page.locator('.rail-start').click();
  await page.waitForTimeout(800);
  check(
    theme,
    'tablet: a short touch on START records',
    await has('.rail-run'),
  );
  check(
    theme,
    'tablet: Amarrage stands at the right of START during a track',
    await has('.rail-depart .rail-moor'),
  );
  check(
    theme,
    'tablet: during a track Météo and the phone keep their own buttons',
    (await page.locator('.rail-weather').count()) === 1 &&
      (await page.locator('.side-rail-left .rail-comm').count()) === 1,
  );
  await page.locator('.rail-track').click();
  await page.waitForTimeout(300);
  const box = await page.locator('#trkMap').boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + 200);
  await page.waitForTimeout(1500);
  check(
    theme,
    'tablet: the pause holds, whatever is touched beside',
    (await has('.rail-paused')) && (await has('.rail-fin')),
  );
  await page.locator('.rail-track').click();
  await page.waitForTimeout(300);
  check(theme, 'tablet: a touch on II resumes', await has('.rail-run'));
  await page.locator('.rail-track').click();
  await page.waitForTimeout(300);
  await page.locator('.rail-fin').click();
  await page.waitForTimeout(300);
  await page.locator('.rail-fin').click();
  await page.waitForTimeout(800);
  const navinFace = await page.locator('.top-tab').first().innerHTML();
  check(
    theme,
    'tablet: FIN in two touches ends the track, the tick on its button',
    (await has('.rail-done')) && !navinFace.includes('tb-done'),
  );
  await page.waitForTimeout(3500);
  check(theme, 'tablet: START comes back', await has('.rail-start'));
}

// Phone: the track has its own button on the map, with every step; NavIn
// keeps none of them.
async function phoneTrack(page: Page, theme: string): Promise<void> {
  const has = (selector: string) =>
    page.evaluate((query) => document.querySelector(query) !== null, selector);
  await page.locator('.side-rail-left .rail-start').click();
  await page.waitForTimeout(800);
  check(
    theme,
    'phone: START records at a short touch',
    await has('.side-rail-left .rail-run'),
  );
  const navin =
    (await page
      .locator('.top-tab[data-view="tracker"]')
      .getAttribute('aria-label')) ?? '';
  check(
    theme,
    'phone: NavIn does not turn into the track',
    !navin.includes('TRACK'),
  );
  await page.locator('.side-rail-left .rail-track').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'phone: the pause holds, FIN beside it',
    (await has('.side-rail-left .rail-paused')) &&
      (await has('.side-rail-left .rail-fin')),
  );
  await page.locator('.side-rail-left .rail-fin').click();
  await page.waitForTimeout(300);
  await page.locator('.side-rail-left .rail-fin').click();
  await page.waitForTimeout(800);
  check(
    theme,
    'phone: FIN ends the track, the tick on its button',
    await has('.side-rail-left .rail-done'),
  );
  await page.waitForTimeout(3500);
}

// The phone held upright has the buttons of T; sideways the column of X.
async function turnPhone(browser: Browser): Promise<void> {
  const context = await browser.newContext({ viewport: PHONE });
  await context.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  const page = railAware(await context.newPage());
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  check(
    'day',
    'an upright phone has the buttons of T, no notice to turn it',
    (await page.locator('.side-rail-left').count()) === 1 &&
      (await page.locator('.turn-phone').count()) === 0,
  );
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(800);
  check(
    'day',
    'a phone sideways has the column of X',
    (await page.locator('.side-rail-left').count()) === 1,
  );
  await context.close();
}

/**
 * A route drawn by hand: the route button of the map, three taps lay three
 * points (no cross), the panel gives the length, the Routes button keeps it,
 * and the Routes page lists it with Partager last.
 * @param page - The page shown.
 * @param theme - Day or night.
 */
// Routes › Routage météo: the route drawn, the boat and its polar, a wind
// of the west (Open-Meteo answered here), then the times of the routing.
async function shomSection(page: Page, theme: string): Promise<void> {
  await openGear(page);
  await page.waitForTimeout(400);
  await page.locator('button[data-sec="shom"]').click();
  await page.waitForTimeout(400);
  const href = (await page.locator('#shomBuy').getAttribute('href')) ?? '';
  const said = (await page.locator('#shomState').textContent()) ?? '';
  check(
    theme,
    'Paramétrages: Copernicus by default, a button to buy a SHOM subscription',
    href.includes('shom.fr') && said.includes('Copernicus'),
  );
  await page.locator(NAVIN).click();
  await page.waitForTimeout(400);
}

/**
 * A touch on a face of Routes (rule G14): out of a mode first (its red
 * cross), then one touch on the face shown, or two within 2 s on the other.
 * @param page - The page.
 * @param face - `route` (Nouvelle route) or `routing` (Tous les routages).
 */
async function touchRoutes(
  page: Page,
  face: 'route' | 'routing',
): Promise<void> {
  if ((await page.locator('#routesBtn.routing-on').count()) > 0) {
    await page.locator('#routesBtn').click();
    await page.waitForTimeout(2200);
  }
  const shown = await page.evaluate(
    () => document.querySelector<HTMLElement>('#routesBtn')?.dataset.face,
  );
  await page.locator('#routesBtn').click();
  if (shown !== face) {
    await page.waitForTimeout(250);
    await page.locator('#routesBtn').click();
  }
  await page.waitForTimeout(800);
}

/**
 * Open Tous les routages: the face of Routes (rule G14).
 * @param page - The page.
 */
async function openRoutings(page: Page): Promise<void> {
  await page.locator(NAVIN).click();
  await page.waitForTimeout(600);
  await touchRoutes(page, 'routing');
}

async function routingWeather(page: Page, theme: string): Promise<void> {
  await page.route(/api\.open-meteo\.com\/v1\/forecast/, async (route) => {
    const url = new globalThis.URL(route.request().url());
    const places = (url.searchParams.get('latitude') ?? '').split(',').length;
    const start = Math.floor(Date.now() / 3_600_000) * 3600 - 3600;
    const time = Array.from({ length: 72 }, (_, hour) => start + hour * 3600);
    const one = {
      hourly: {
        time,
        // eslint-disable-next-line camelcase -- name in the API
        wind_speed_10m: time.map(() => 12),
        // eslint-disable-next-line camelcase -- name in the API
        wind_direction_10m: time.map(() => 270),
        // eslint-disable-next-line camelcase -- name in the API
        wind_gusts_10m: time.map(() => 20),
        cape: time.map(() => 700),
      },
    };
    await route.fulfill({
      json: places > 1 ? Array.from({ length: places }, () => one) : one,
    });
  });
  await page.route(/marine-api\.open-meteo\.com\/v1\/marine/, async (route) => {
    const url = new globalThis.URL(route.request().url());
    const places = (url.searchParams.get('latitude') ?? '').split(',').length;
    const start = Math.floor(Date.now() / 3_600_000) * 3600 - 3600;
    const time = Array.from({ length: 72 }, (_, hour) => start + hour * 3600);
    const one = {
      hourly: {
        time,
        // eslint-disable-next-line camelcase -- name in the API
        wave_height: time.map(() => 1.5),
        // eslint-disable-next-line camelcase -- name in the API
        wave_direction: time.map(() => 300),
        // eslint-disable-next-line camelcase -- name in the API
        wave_period: time.map(() => 6),
        // eslint-disable-next-line camelcase -- name in the API
        ocean_current_velocity: time.map(() => 2),
        // eslint-disable-next-line camelcase -- name in the API
        ocean_current_direction: time.map(() => 90),
      },
    };
    await route.fulfill({
      json: places > 1 ? Array.from({ length: places }, () => one) : one,
    });
  });
  await openRoutings(page);
  check(
    theme,
    'Routages météo is its own page, apart from Routes',
    (await page.locator('#rtgForm').count()) === 1 &&
      (await page.locator('#rtList').count()) === 0,
  );
  await page.locator('#rtNavGo[data-to="routes"]').click();
  await page.waitForTimeout(500);
  check(
    theme,
    'the blue sign goes from Routages météo to Routes, no « Revenir » there',
    (await page.locator('#rtList').count()) === 1 &&
      !(await page.locator('#navBack').isVisible()) &&
      (await page.locator('#rtNavGo[data-to="routings"]').count()) === 1,
  );
  // Routes is a menu, not a mode: no ✕ in its title (E6), NavIn leaves it.
  check(
    theme,
    'no ✕ in the title of Routes, a menu (E6)',
    (await page.locator('.title-close').count()) === 0,
  );
  await page.locator(NAVIN).click();
  await page.waitForTimeout(500);
  check(
    theme,
    'NavIn leaves Routes for the map',
    (await page.locator('#rtList').count()) === 0 &&
      (await page.locator('.trk-map').isVisible()),
  );
  await openRoutings(page);
  await page.locator('#rtgRun').click();
  await page
    .locator('#rtgResult, #rtgMsg')
    .first()
    .waitFor({ timeout: 15_000 });
  const said =
    (await page.locator('#rtgResult, #rtgMsg').first().textContent()) ?? '';
  check(
    theme,
    `Routage: the arrival and the hours of the routing (${said.slice(0, 80)})`,
    said.includes('Arrivée') &&
      (await page.locator('#rtgSteps tbody tr').count()) > 0,
  );
  check(
    theme,
    'and it says whether the land was seen during the boards',
    ((await page.locator('#rtgLand').textContent()) ?? '').includes('Terre'),
  );
  check(
    theme,
    'and that the currents and waves were taken into account',
    ((await page.locator('#rtgSea').textContent()) ?? '').includes(
      'pris en compte',
    ),
  );
  const last =
    (await page.locator('#rtgResult .btn').last().textContent()) ?? '';
  check(theme, 'and Partager comes last', last.includes('Partager'));
  // Kept as soon as computed, in the list under the buttons that make a
  // routing; no « Enregistrer » (Corban 13/12/2026).
  check(
    theme,
    'the routing is kept at once in the list under the form, no button Enregistrer',
    (await page.locator('#rtgSave').count()) === 0 &&
      (await page.locator('#rtgSaved [data-routing]').count()) > 0 &&
      (await page.evaluate(() => {
        const form = document.querySelector('#rtgForm');
        const list = document.querySelector('#rtgSaved');
        return Boolean(
          form &&
          list &&
          form.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
        );
      })),
  );
  await page.locator('#rtgShow').click();
  await page.waitForTimeout(1500);
  check(
    theme,
    'Terminer shows the routing on the map, wind, current and waves along it',
    (await page.locator('.rtm').count()) > 0 &&
      (await page.locator('.rtm .wx-cur').count()) > 0 &&
      (await page.locator('.rtm .wx-dg').count()) > 0,
  );
  check(
    theme,
    'with the barbs and arrows of LiveMétéo and the angle to the apparent wind',
    (await page.locator('.rtm svg').count()) >= 3 &&
      (
        (await page.locator('.rtm .rtm-aw').first().textContent()) ?? ''
      ).includes('∡'),
  );
  check(
    theme,
    'only the route: ETD at the start, ETA at the end',
    (await page.locator('.rtm-end').count()) === 2 &&
      ((await page.locator('.rtm-end').last().textContent()) ?? '').includes(
        'ETA',
      ),
  );
  const label = (await page.locator('#rtgLabel').textContent()) ?? '';
  check(
    theme,
    'the label shows the sign of Paramétrages bottom right, its long press (G8)',
    (await page
      .locator('#rtgLabel .lp-mark-bottom-right .lp-settings')
      .count()) === 1,
  );
  check(
    theme,
    `a label gives the length, manoeuvres, wind, gusts, waves and storms (${label.slice(0, 160)})`,
    label.includes('Durée') &&
      label.includes('Distance') &&
      /De (?:nuit|jour)/u.test(label) &&
      label.includes('virement') &&
      label.includes('rafales 20 nd') &&
      label.includes('Vagues max') &&
      label.includes('Risque orageux possible'),
  );
  const etd = (await page.locator('#rtgInfo').textContent()) ?? '';
  check(
    theme,
    `the middle button gives the hour of departure (${etd.slice(0, 40)})`,
    etd.includes('Départ à'),
  );
  await page.locator('#rtgLater').click();
  await page.waitForTimeout(2000);
  const later = (await page.locator('#rtgInfo').textContent()) ?? '';
  check(
    theme,
    `▲ moves the ETD 30 min later, routed again (${later.slice(0, 40)})`,
    later !== etd &&
      later.includes('Départ à') &&
      (await page.locator('.rtm-end.rtm-blink').count()) === 0,
  );
  check(
    theme,
    'the routing labels are framed and tied to the track, with the speed',
    (await page.locator('.rtm-lead').count()) > 0 &&
      (
        (await page.locator('.rtm .rtm-tag').first().textContent()) ?? ''
      ).includes('nd'),
  );
  await page.locator('#rtgLabelX').click();
  await page.waitForTimeout(300);
  const hidden = (await page.locator('#rtgLabel').count()) === 0;
  await page.locator('.rtm-end:has([data-end="eta"])').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'its ✕ hides the label, a touch on the ETA shows it again',
    hidden && (await page.locator('#rtgLabel').isVisible()),
  );
  await page.locator('#rtgInfo').click();
  await page.waitForTimeout(2000);
  check(
    theme,
    'Départ imminent: the wind measured, the storms and the rain turn on, blue, and the routing plays',
    (await page.locator('#rtgBar.rtg-playing').count()) === 1 &&
      (await page.locator('#rtgOverlay.on[aria-pressed="true"]').count()) ===
        1 &&
      (await page.locator('#rtgRain.on[aria-pressed="true"]').count()) === 1 &&
      (await page.locator('.rtm-boat').count()) > 0 &&
      (await page.locator('.rtm-play').count()) > 0,
  );
  const first = (await page.locator('#rtgInfo').textContent()) ?? '';
  await page.waitForTimeout(1200);
  const then = (await page.locator('#rtgInfo').textContent()) ?? '';
  check(
    theme,
    `the blue boat runs along the routing, sped up (${first} → ${then})`,
    first !== then,
  );
  await page.locator('#rtgEarlier').click();
  await page.waitForTimeout(600);
  const paused = (await page.locator('#rtgInfo').textContent()) ?? '';
  await page.waitForTimeout(600);
  check(
    theme,
    'II pauses it',
    (await page.locator('#rtgEarlier[aria-pressed="true"]').count()) === 1 &&
      ((await page.locator('#rtgInfo').textContent()) ?? '') === paused,
  );
  await page.locator('#rtgInfo').click();
  await page.waitForTimeout(500);
  check(
    theme,
    '■ stops it: back to Départ imminent, ▼ greyed, the marks along again',
    ((await page.locator('#rtgInfo').textContent()) ?? '').includes(
      'Départ imminent',
    ) &&
      (await page.locator('#rtgEarlier[aria-disabled="true"]').count()) === 1 &&
      (await page.locator('.rtm-boat').count()) === 0 &&
      (await page.locator('.rtm:not(.rtm-play)').count()) > 0,
  );
  await page.locator('#rtgOverlay').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'the wind measured and the storms can be turned off',
    (await page.locator('#rtgOverlay[aria-pressed="false"]').count()) === 1,
  );
  const labelBox = await page.locator('#rtgLabel').boundingBox();
  if (labelBox) {
    await page.mouse.move(labelBox.x + 20, labelBox.y + 10);
    await page.mouse.down();
    await page.mouse.move(labelBox.x - 60, labelBox.y + 160, { steps: 6 });
    await page.mouse.up();
  }
  await page.waitForTimeout(300);
  const moved = await page.locator('#rtgLabel').boundingBox();
  check(
    theme,
    'the label moves with the finger',
    labelBox !== null &&
      moved !== null &&
      Math.abs(moved.y - labelBox.y - 150) < 12,
  );
  await page.evaluate(() => localStorage.removeItem('ldb.routingLabel'));
  const middleBox = await page.locator('#rtgInfo').boundingBox();
  if (middleBox) {
    await page.mouse.move(
      middleBox.x + middleBox.width / 2,
      middleBox.y + middleBox.height / 2,
    );
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
  }
  await page
    .locator('#rtgBar.rtg-green')
    .waitFor({ timeout: 20_000 })
    .catch(() => null);
  await page.waitForTimeout(500);
  check(
    theme,
    'a long press in the middle sorts the routings of the 6 next hours',
    (await page.locator('#rtgBar.rtg-green').count()) === 1 &&
      ((await page.locator('#rtgInfo').textContent()) ?? '').includes(
        'n° 1/',
      ) &&
      (await page.locator('#rtgLater[aria-disabled="true"]').count()) === 1,
  );
  if (middleBox) {
    await page.mouse.move(
      middleBox.x + middleBox.width / 2,
      middleBox.y + middleBox.height / 2,
    );
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
  }
  await page.waitForTimeout(300);
  const upBox = await page.locator('#rtgLater').boundingBox();
  if (upBox) {
    await page.mouse.move(
      upBox.x + upBox.width / 2,
      upBox.y + upBox.height / 2,
    );
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
  }
  await page.waitForTimeout(600);
  check(
    theme,
    'a long press on an arrow opens Paramétrages › Routages',
    await page.locator('#rtgShiftPrefs').isVisible(),
  );
  await page.locator('#rtgShiftPrefs [data-step="60"]').click();
  check(
    theme,
    'big buttons choose the step and the span of the sort, no ETA any more',
    (await page
      .locator('#rtgShiftPrefs [data-step="60"][aria-pressed="true"]')
      .count()) === 1 &&
      (await page.locator('#rtgShiftPrefs select').count()) === 0 &&
      (await page.locator('#rtgShiftPrefs [data-moves]').count()) === 0 &&
      (await page.locator('#rtgShiftPrefs [data-span="12"]').isVisible()),
  );
  await page.locator('#rtgShiftPrefs [data-step="30"]').click();
  await page.locator('#navBack').click();
  await page.waitForTimeout(600);
  check(
    theme,
    'and ◀ comes back to the routing on the map',
    await page.locator('#rtgBar').isVisible(),
  );
  check(
    theme,
    'Routes stays shown with a red cross on it',
    (await page.locator('#routesBtn.routing-on .routes-x').isVisible()) &&
      (await page.locator('#routesBtn.routing-on.menu-here').count()) === 0,
  );
  await page.locator('#routesBtn').click();
  await page.waitForTimeout(400);
  check(
    theme,
    'a tap on it leaves the routing, back to the map',
    (await page.locator('.rtm').count()) === 0 &&
      (await page.locator('#routesBtn.routing-on').count()) === 0 &&
      (await page.locator('#rtgBar').count()) === 0,
  );
  await openRoutings(page);
  // The numbering codes it a moment after it is kept (F16).
  await page.waitForTimeout(2000);
  check(
    theme,
    'and the routing is kept in Routages, coded after its route (« C26-01 R1.1 ») with its date (F16)',
    (await page.locator('#rtgSaved [data-routing]').count()) > 0 &&
      /^[CSH]\d\d(?:-\d\d)? R\d+\.\d+ · \d/u.test(
        (
          (await page
            .locator('#rtgSaved [data-routing] .b-nm')
            .first()
            .textContent()) ?? ''
        ).trim(),
      ) &&
      (
        (await page
          .locator('#rtgSaved [data-routing] small')
          .first()
          .textContent()) ?? ''
      ).includes('Arrivée'),
  );
  check(
    theme,
    'big buttons, no dropdown, to choose the route, the boat and the model',
    (await page.locator('#rtgForm select').count()) === 0 &&
      (await page.locator('#rtgModel [aria-pressed="true"]').count()) === 1,
  );
  await page.unroute(/api\.open-meteo\.com\/v1\/forecast/);
  await page.unroute(/marine-api\.open-meteo\.com\/v1\/marine/);
}

/**
 * What Open-Meteo answers in the smoke test of the bulletin of the zone.
 * @param marine - The marine model.
 * @returns The answer.
 */
function bulletinAnswer(marine: boolean) {
  const start = Math.floor(Date.now() / 3_600_000) * 3_600_000 - 3_600_000;
  const time = Array.from({ length: 120 }, (_, hour) =>
    new Date(start + hour * 3_600_000).toISOString().slice(0, 16),
  );
  const series = (value: (hour: number) => number) =>
    time.map((_, hour) => value(hour));
  /* eslint-disable camelcase -- names in the API */
  const hourly = marine
    ? {
        time,
        wave_height: series(() => 1.2),
        wave_period: series(() => 8),
        wind_wave_height: series(() => 0.5),
        wind_wave_period: series(() => 3),
        wind_wave_direction: series(() => 250),
        swell_wave_height: series(() => 1),
        swell_wave_period: series(() => 11),
        swell_wave_direction: series(() => 280),
        wave_direction: series(() => 270),
        ocean_current_velocity: series((hour) => 1 + (hour % 6) / 2),
        ocean_current_direction: series((hour) => (hour % 12 < 6 ? 60 : 240)),
      }
    : {
        time,
        wind_speed_10m: series((hour) => 10 + (hour % 12)),
        wind_direction_10m: series(() => 240),
        wind_gusts_10m: series((hour) => 16 + (hour % 12)),
        cape: series(() => 50),
        convective_inhibition: series(() => 0),
        pressure_msl: series((hour) => 1015 - hour / 10),
        precipitation: series((hour) => (hour % 10 === 0 ? 0.5 : 0)),
        temperature_2m: series(() => 11),
        dew_point_2m: series(() => 7),
      };

  return { utc_offset_seconds: 0, hourly };
  /* eslint-enable camelcase */
}

// Prévisions, the bulletin of the zone: Open-Meteo answered here, the four
// blocks in order, the three periods unrolled by steps of 2 h, the frieze
// of 24 h with its units, the official bulletin in Avis, the tendency to
// J+4, and no page wider than the screen in either view.
/**
 * F21, E3 (Corban, 30/12): NavIn opens again on a full analysis the site no
 * longer keeps: the newest of the place takes over, and without any the
 * title line keeps its way back, never the 404 page over the whole app.
 * @param page - The page.
 * @param theme - Day or night.
 */
async function analysisGone(page: Page, theme: string): Promise<void> {
  const GONE = '202601010000';
  const NEWEST = '202612300354';
  const FILES = /analyse\/v\/(?:index\.json|[\w-]+\/\d{12}\/)/u;
  await page.route(FILES, async (route) => {
    const asked = route.request().url();
    if (asked.endsWith('index.json')) {
      await route.fulfill({
        json: {
          zones: {
            rolle: {
              nom: 'Rolle',
              court: 'Rolle',
              lat: 46.46,
              lon: 6.338,
              versions: [
                {
                  id: NEWEST,
                  label: 'smoke',
                  at: new Date().toISOString(),
                  path: `rolle/${NEWEST}/index.html`,
                  auto: true,
                },
              ],
            },
          },
        },
      });
    } else if (asked.includes(`rolle/${NEWEST}/`)) {
      await route.fulfill({
        contentType: 'text/html',
        body: '<title>Analyse Rolle</title><p>Analyse</p>',
      });
    } else {
      await route.fulfill({
        status: 404,
        contentType: 'text/html',
        body: '<title>Page not found</title><h1>404</h1>',
      });
    }
  });
  const reopenOn = async (path: string) => {
    await page.evaluate((arg) => {
      localStorage.setItem(
        'ldb.navPath',
        JSON.stringify({
          view: 'weather',
          arg,
          history: ['tracker', 'weather'],
          args: [null, 'forecast'],
        }),
      );
    }, `analyse:${path}/${GONE}/index.html`);
    await page.reload();
    await page
      .locator('[data-analysis-screen] iframe, [data-analysis-missing="true"]')
      .first()
      .waitFor({ timeout: 10_000 })
      .catch(() => null);
  };
  await reopenOn('rolle');
  const shown = await page
    .locator('[data-analysis-screen] iframe')
    .getAttribute('src')
    .catch(() => null);
  await reopenOn('porquerolles');
  const covered = await page.locator('[data-analysis-screen]').count();
  await page.locator('#navBack').click();
  await page
    .locator('[data-bl="prevision"]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  check(
    theme,
    'Analyse complète: a version no longer kept gives way to the newest of the place, else NavIn stays there with its way back',
    !!shown?.endsWith(`rolle/${NEWEST}/index.html`) &&
      covered === 0 &&
      (await page.locator('[data-bl="prevision"]').count()) === 1,
  );
  await page.unroute(FILES);
}

async function zoneBulletinSmoke(page: Page, theme: string): Promise<void> {
  await page.route(
    /open-meteo\.com\/v1\/(?:forecast|marine)/,
    async (route) => {
      const url = new globalThis.URL(route.request().url());
      const places = (url.searchParams.get('latitude') ?? '').split(',').length;
      const one = bulletinAnswer(url.pathname.includes('marine'));
      await route.fulfill({
        json: places > 1 ? Array.from({ length: places }, () => one) : one,
      });
    },
  );
  // Lot 3: the analysis of the large scales near each test zone, and the
  // last run of the model as Open-Meteo publishes it.
  const madeAt = new Date(Date.now() - 2 * 3_600_000).toISOString();
  const zoneAt = (court: string, lat: number, lon: number) => ({
    nom: court,
    court,
    lat,
    lon,
    versions: [
      {
        id: 'smoke',
        label: 'smoke',
        at: madeAt,
        path: `${court}/smoke/index.html`,
        auto: true,
        jours: [],
        situation: {
          valid: madeAt,
          run: '2026120618',
          hemisphere: [
            `Courant-jet de 120 nd à 250 hPa (≈ 10 400 m) à 250 km de ${court}.`,
          ],
          europe: [`Dépression la plus proche 998 hPa à 600 km de ${court}.`],
          // Façon BMS (K8, K10): the centres followed, the altitude apart.
          altitude: [`Un talweg passe à 400 km à l’est de ${court}.`],
          evolution: [
            {
              type: 'D',
              mouvement: 'se décalant vers l’est',
              fin: false,
              suivi: [0, 6].map((hours) => ({
                valid: new Date(Date.now() + hours * 3_600_000)
                  .toISOString()
                  .slice(0, 19),
                hpa: 998,
                lat: lat + 5,
                lon: lon - 5 + hours / 2,
                ou: `à 600 km au nord-ouest de ${court}`,
                lieu: 'à 500 km à l’ouest de Cork',
              })),
            },
          ],
          centres: [],
        },
      },
    ],
  });
  await page.route(/analyse\/v\/index\.json/u, (route) =>
    route.fulfill({
      json: {
        zones: {
          'saint-quay': zoneAt('Saint-Quay', 48.652, -2.831),
          porquerolles: zoneAt('Porquerolles', 43, 6.202),
          rolle: zoneAt('Rolle', 46.46, 6.338),
        },
      },
    }),
  );
  // Lot 3c: the maps of the viewer, a plate carrée over the domain of NavIn
  // (any point of the test zones falls inside), and a tiny image for each.
  // H2 (11/12): the jet streams on each day of the hemisphere, the DWD
  // chart with its fronts at 00 UTC from the second day of Europe.
  const mapDays = (count: number, hour: number, layer?: 'jets' | 'fronts') =>
    Array.from({ length: count }, (_, day) => {
      const at = new Date(Date.now() + day * 86_400_000);
      at.setUTCHours(hour, 0, 0, 0);
      const tag = at.toISOString().slice(0, 13).replaceAll(/\D/gu, '');
      const other =
        layer === 'jets' || (layer === 'fronts' && day > 0)
          ? {
              layer: {
                kind: layer,
                img: `fig/${layer === 'jets' ? 'jet_nh' : 'dwd_tkb'}_${tag}.webp`,
                valid: new Date(
                  at.getTime() - (layer === 'fronts' ? 12 : 0) * 3_600_000,
                ).toISOString(),
                run: new Date(Date.now() - 6 * 3_600_000).toISOString(),
                geo: 0,
              },
            }
          : {};
      return {
        valid: at.toISOString(),
        annot: `fig/m_${tag}_annot.webp`,
        base: `fig/m_${tag}_base.webp`,
        geo: 0,
        ...other,
      };
    });
  // Lot 4: a regional wind of the zone that blows from the south-west, as
  // the forecast here, and its plan and section in two hours.
  const planAt = new Date(Date.now() + 2 * 3_600_000);
  planAt.setUTCMinutes(0, 0, 0);
  await page.route(/analyse\/v\/[^/]+\/smoke\/cartes\.json/u, (route) =>
    route.fulfill({
      json: {
        scales: {
          hemisphere: mapDays(5, 12, 'jets'),
          europe: mapDays(5, 12, 'fronts'),
          region: mapDays(3, 15),
          zone: mapDays(3, 15),
        },
        winds: [
          {
            id: 'vent-test',
            name: 'Vent de test',
            sector: [200, 280],
            rule: 'règle de test',
            none: 'Pas de plan et coupe ce jour-là : règle de test.',
          },
        ],
        plans: [
          {
            id: 'vent-test',
            name: 'Vent de test',
            sector: [200, 280],
            valid: planAt.toISOString(),
            strong: false,
            title: 'Vent de test modéré',
            lines: [
              'Source de l’air : anticyclone 1030 hPa, à 300 km au nord de Hambourg.',
              'Dépression 1005 hPa, à 200 km au sud de Gênes.',
            ],
            notes: ['ECMWF IFS 0,25° (≈ 25 km), run de test.'],
            plan: {
              annot: 'fig/vent_test_plan_annot.webp',
              base: 'fig/vent_test_plan_base.webp',
              geo: 0,
            },
            coupe: {
              annot: 'fig/vent_test_coupe_annot.webp',
              base: 'fig/vent_test_coupe_base.webp',
            },
          },
        ],
        geo: [
          {
            w: 750,
            h: 470,
            frame: [0, 0, 750, 470],
            lon0: -30,
            lat0: 25,
            dlon: 75,
            dlat: 47,
            nlon: 2,
            nlat: 2,
            x: [0, 750, 0, 750],
            y: [470, 470, 0, 0],
          },
        ],
      },
    }),
  );
  await page.route(/analyse\/v\/[^/]+\/smoke\/fig\/.+\.webp/u, (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAFElEQVR4nGM8cecDAwwwMSABFA4AX9gCmmGJYy0AAAAASUVORK5CYII=',
        'base64',
      ),
    }),
  );
  await page.route(/api\.open-meteo\.com\/data\/.+\/meta\.json/u, (route) =>
    route.fulfill({
      /* eslint-disable camelcase -- the names of the file of Open-Meteo */
      json: {
        last_run_initialisation_time: Math.floor(Date.now() / 1000) - 6 * 3600,
        last_run_availability_time: Math.floor(Date.now() / 1000) - 3 * 3600,
      },
      /* eslint-enable camelcase */
    }),
  );
  await page.locator('.rail-weather').click();
  await page.waitForTimeout(400);
  await page.locator('[data-wx="forecast"]').click();
  await page
    .locator('[data-bl="prevision"]')
    .waitFor({ timeout: 15_000 })
    .catch(() => null);
  await page
    .locator('[data-bl-run]')
    .waitFor({ timeout: 15_000 })
    .catch(() => null);
  check(
    theme,
    'Bulletin › Situation générale et évolution: at the ground first, the zone, the altitude last, with the analysis they come from (K8, K10)',
    await page.evaluate(() => {
      const lines = [
        ...document.querySelectorAll('[data-bl="situation"] [data-bl-scale]'),
      ];
      const scales = lines.map((line) => (line as HTMLElement).dataset.blScale);
      return (
        scales[0] === 'europe' &&
        /^Au sol À .*, dépression 998 hPa .*: prévue 998 hPa à /u.test(
          lines[0]?.textContent ?? '',
        ) &&
        scales.includes('zone') &&
        scales.at(-1) === 'hemisphere' &&
        (lines.at(-1)?.textContent ?? '').startsWith('En altitude Un talweg') &&
        !!document.querySelector('[data-bl="situation"] [data-bl-analysis]')
      );
    }),
  );
  // K9, C9 (Corban, 17/12 and 20/12/2026): the Observations; no station
  // here, so said so, and « Maintenant » with the air and the felt
  // temperature of the forecast, said « prévu ».
  await page
    .locator('[data-bl="observations"] [data-now-temp]')
    .filter({ hasNotText: 'lecture' })
    .waitFor({ timeout: 15_000 })
    .catch(() => null);
  check(
    theme,
    'Bulletin › Observations: no station said so, then « Maintenant », the air and the felt temperature (K9, C9)',
    (await page
      .locator('[data-bl="observations"] [data-bl-obs-none]')
      .count()) === 1 &&
      /^Maintenant : .*air −?\d+ °C, ressenti −?\d+ °C/u.test(
        (await page
          .locator('[data-bl="observations"] [data-now-temp]')
          .textContent()) ?? '',
      ),
  );
  check(
    theme,
    'Bulletin › Fiabilité et sources: forecast against measured and the hour of the run',
    (await page.locator('[data-bl="pied"] [data-bl-measured]').count()) === 1 &&
      (
        (await page.locator('[data-bl="pied"] [data-bl-run]').textContent()) ??
        ''
      ).includes('run de'),
  );
  // F2 to F6 (lot 5): « Complément IA » last in the bulletin before
  // « Partager » (G5, lot 7), two uses, the request copied and shown, never
  // the exact position; greyed off the network.
  const iaLast = await page.evaluate(() => {
    const foot = document.querySelector('[data-bl="pied"]');
    const share = foot?.lastElementChild;
    return (
      share?.matches('button[data-bl="share"]') === true &&
      share.previousElementSibling ===
        document.querySelector('[data-bl="pied"] > details[data-bl="ia"]')
    );
  });
  await page.locator('[data-bl="ia"] > summary').click();
  const uses = await page
    .locator('[data-bl="ia"] [data-ai-use]')
    .evaluateAll((buttons) =>
      buttons.map((button) => (button as HTMLElement).dataset.aiUse).join(','),
    );
  await page.locator('[data-ai-use="relire"]').click();
  const asked =
    (await page
      .locator('[data-ai-box="relire"] textarea')
      .inputValue()
      .catch(() => '')) ?? '';
  const claude =
    (await page
      .locator('[data-ai-box="relire"] a', { hasText: 'Claude' })
      .getAttribute('href')
      .catch(() => null)) ?? '';
  check(
    theme,
    'Bulletin › Complément IA: last in the bulletin before Partager, Relire and Chercher l’exceptionnel, the request copied without the exact position (F2, F3, F5, G5)',
    iaLast &&
      uses === 'relire,exceptionnel' &&
      asked.includes('Relis ce bulletin') &&
      asked.includes('(à 0,1° près)') &&
      !/\d[.,]\d{3}/u.test(asked) &&
      claude.startsWith('https://claude.ai/new?q='),
  );
  await page.context().setOffline(true);
  await page.waitForTimeout(200);
  check(
    theme,
    'Bulletin › Complément IA: off the network, the buttons greyed with the reason (F6)',
    (await page.locator('[data-ai-use="relire"]').isDisabled()) &&
      (await page.locator('[data-bl="ia"] [data-ai-offline]').count()) === 1 &&
      (await page.locator('[data-ai-box]').count()) === 0,
  );
  await page.context().setOffline(false);
  await page.waitForTimeout(200);
  await page.locator('[data-bl="ia"] > summary').click();
  const narrow = () =>
    page.evaluate(
      () =>
        (document.scrollingElement?.scrollWidth ?? 0) <=
        globalThis.innerWidth + 1,
    );
  check(
    theme,
    'Bulletin: Avis, Situation générale et évolution, Observations, Prévision, Fiabilité et sources, in that order (K1)',
    await page.evaluate(
      () =>
        [...document.querySelectorAll('.bl > section[data-bl]')]
          .map((block) => (block as HTMLElement).dataset.bl)
          .join(',') === 'avis,situation,observations,prevision,pied',
    ),
  );
  check(
    theme,
    'Bulletin: the official bulletin is one tap away in Avis',
    (await page
      .locator(
        '[data-bl="avis"] [data-site-link^="wx-bms"], [data-bl="avis"] [data-site-link="wx-meteoswiss"]',
      )
      .count()) === 1,
  );
  await page.locator('[data-bl-view="texte"]').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'Bulletin › Texte: three periods, day and night as the BMS, each line led by its rubric in bold, each unrolled hour by hour (K2, K11, Q7)',
    await page.evaluate(() => {
      const periods = [...document.querySelectorAll('[data-bl-period]')];
      return (
        periods.length === 3 &&
        periods.every(
          (one) =>
            /^(?:Journée de |Nuit de |Fin de )/u.test(
              (one as HTMLElement).dataset.blPeriod ?? '',
            ) &&
            one.querySelector('summary > .bl-line .bl-rubric')?.textContent ===
              'VENT :' &&
            one.querySelectorAll('.bl-steps li').length > 0,
        )
      );
    }),
  );
  check(
    theme,
    'Bulletin: the tendency, day by day, up to J+4, each light with its word (G4)',
    (await page.locator('[data-bl="days"] li').count()) >= 3 &&
      (await page.locator('[data-bl="days"] li').count()) ===
        (await page.locator('[data-bl="days"] li .bl-grav').count()) &&
      (await page.locator('[data-bl="list"] li').count()) ===
        (await page.locator('[data-bl="list"] li .bl-grav').count()),
  );
  check(
    theme,
    'Bulletin: each named wind has its ⓘ beside it, and the ⓘ does not open the line (11/12)',
    await page.evaluate(() => {
      const named =
        /(?<!\p{L})(?:bise|joran|vaudaire|vent blanc|séchard|bornan|môlan|rebat|morget|brise thermique de jour|brise de terre de nuit|mistral|labé|vent d[’']est|brise de mer)(?!\p{L})/iu;
      const lines = [
        ...document.querySelectorAll(
          '[data-bl="days"] li, [data-bl="list"] li, .bl-period summary > .bl-line, .bl-steps li',
        ),
      ];
      return lines.every(
        (line) =>
          !named.test(line.textContent ?? '') ||
          line.querySelector('.bl-wind-i') !== null,
      );
    }),
  );
  check(
    theme,
    'Bulletin: the list « Navigation » (D5), when there is one, is in Prévision, each day in bold',
    await page.evaluate(() =>
      [...document.querySelectorAll('[data-bl="nav"] li')].every(
        (line) =>
          line.closest('[data-bl="prevision"]') !== null &&
          line.firstElementChild?.tagName === 'B',
      ),
    ),
  );
  const pill = page.locator('.bl-wind-i:visible').first();
  if ((await pill.count()) > 0) {
    const before = page.url();
    await pill.click();
    await page.waitForTimeout(300);
    check(
      theme,
      'Bulletin: the ⓘ of a wind shows what it is in the bubble, the layer stays shut',
      ((await page.locator('#toast').textContent()) ?? '').includes(
        'NavIn le nomme',
      ) && page.url() === before,
    );
  }
  check(
    theme,
    'Bulletin › Texte: the page is no wider than the screen',
    await narrow(),
  );
  await page.locator('[data-bl-view="frise"]').click();
  await page.waitForTimeout(500);
  check(
    theme,
    'Bulletin › Frise: 24 hours, every row named with its unit, coloured by the light of the hour',
    await page.evaluate(() => {
      const table = document.querySelector('[data-bl="frise"] table');
      if (!table) return false;
      const names = [...table.querySelectorAll('tbody th.bl-fr-name')];
      return (
        table.querySelectorAll('thead th').length === 25 &&
        names.length >= 4 &&
        // C9: the air and the felt temperature, last rows of the frieze.
        names.at(-2)?.textContent === 'Air (°C)' &&
        names.at(-1)?.textContent === 'Ressenti (°C)' &&
        names.every((name) => /\(.+\)/u.test(name.textContent ?? '')) &&
        table.querySelectorAll('td[class^="bl-lt-"]').length > 0
      );
    }),
  );
  check(
    theme,
    'Bulletin › Frise: it scrolls inside its box, the page is no wider than the screen',
    await narrow(),
  );
  await page.locator('[data-bl-view="texte"]').click();
  await page.waitForTimeout(200);
  // Lot 3, H1: the wind of a period opens its « pourquoi », without
  // unrolling the period; the back button says where it goes.
  await page.locator('[data-bl-why^="p"]').first().click();
  await page
    .locator('[data-why="title"]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  check(
    theme,
    'Bulletin › a line of wind opens its « pourquoi »: the wind, what makes it, back to Prévisions',
    (await page.locator('[data-why="centres"] h2').count()) === 1 &&
      /^(?:Vent de |[A-ZÉ])/u.test(
        (await page.locator('#navtop h1').first().textContent()) ?? '',
      ) &&
      (await page.locator('#navBack .nav-back-name').textContent()) ===
        'Prévisions',
  );
  check(
    theme,
    'Bulletin › pourquoi: the page is no wider than the screen',
    await narrow(),
  );
  // Lot 4, H4: the plan and the section of the regional wind of the line,
  // whose back button goes up to the wind; the way under the title line
  // says « Prévisions › wind » and each step opens its layer (H3, E8).
  const whyTitle =
    (await page.locator('#navtop h1').first().textContent()) ?? '';
  await page
    .locator('[data-why-plan]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  check(
    theme,
    'Bulletin › pourquoi: the plan and the section of the regional wind are one tap away',
    (await page.locator('[data-why-plan="vent-test"]').count()) === 1,
  );
  const path = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('#navPath .nav-path-step')].map(
        (step) => step.textContent ?? '',
      ),
    );
  const whyPath = await path();
  await page.locator('[data-why-plan="vent-test"]').click();
  await page
    .locator('[data-plan="coupe"] [data-map] img')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  const planPath = await path();
  check(
    theme,
    'Bulletin › pourquoi › Plan et coupe: where the wind comes from, the plan, the section, both annotated; back to the wind',
    (await page.locator('#navtop h1').first().textContent()) ===
      'Vent de test : plan et coupe' &&
      (await page.locator('[data-plan="lines"] li').count()) === 2 &&
      (await page.locator('[data-plan="plan"] [data-map="annot"]').count()) ===
        1 &&
      (await page.locator('[data-plan="coupe"] [data-map="annot"]').count()) ===
        1 &&
      (await page.locator('#navBack .nav-back-name').textContent()) ===
        whyTitle,
  );
  check(
    theme,
    'Bulletin › pourquoi › Plan et coupe: the way « Météo › Prévisions › wind » under the title line',
    whyPath.slice(-2).join(' › ') === 'Météo › Prévisions' &&
      planPath.slice(-3).join(' › ') === `Météo › Prévisions › ${whyTitle}`,
  );
  check(
    theme,
    'Bulletin › Plan et coupe: the page is no wider than the screen',
    await narrow(),
  );
  // H5: on X sideways, the layer in the right column, the bulletin in the
  // left one, whose lines open their layer beside it.
  const phone = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 800 });
  // Both columns read their data again when the screen turns: the check waits
  // for them, a fixed 500 ms was too short on a busy machine (24/12/2026).
  await page
    .locator('[data-bl-beside="bulletin"] [data-bl="prevision"]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  await page
    .locator('[data-bl-beside="layer"] [data-plan="plan"]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  const beside = await page.evaluate(() => {
    const left = document.querySelector('[data-bl-beside="bulletin"]');
    const right = document.querySelector('[data-bl-beside="layer"]');
    if (!left || !right) return false;
    const a = left.getBoundingClientRect();
    const b = right.getBoundingClientRect();
    return (
      !!left.querySelector('[data-bl="prevision"]') &&
      !!right.querySelector('[data-plan="plan"]') &&
      // The back of the layer is the one of the nav bar, not a second one.
      [...right.querySelectorAll('button')].every(
        (button) =>
          !button.textContent?.trim().startsWith('◀') ||
          !button.checkVisibility(),
      ) &&
      a.right <= b.left + 1 &&
      a.width > 200 &&
      b.width > 200
    );
  });
  await page
    .locator('[data-bl-beside="bulletin"] [data-bl-why^="p"]')
    .first()
    .click();
  await page
    .locator('[data-bl-beside="layer"] [data-why="title"]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  check(
    theme,
    'Bulletin › X sideways: the layer in the right column, its back in the nav bar only, the bulletin beside it opens its lines there (H5)',
    beside &&
      (await page
        .locator('[data-bl-beside="layer"] [data-why="title"]')
        .count()) === 1 &&
      (await page
        .locator('[data-bl-beside="bulletin"] [data-bl="prevision"]')
        .count()) === 1,
  );
  if (phone) await page.setViewportSize(phone);
  await page.waitForTimeout(500);
  // Lot 3c: the regional map of the day of the wind, annotated, and the way
  // to the viewer, whose back button goes up one layer (H3).
  await page
    .locator('[data-why="map"] [data-map] img')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  check(
    theme,
    'Bulletin › pourquoi: the regional map of the day, annotated, opens the annotated maps',
    (await page.locator('[data-why="map"] [data-map="annot"]').count()) === 1 &&
      (await page.locator('[data-why-maps]').count()) === 1,
  );
  await page.locator('[data-why-maps]').click();
  await page
    .locator('[data-maps-scale="region"]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  check(
    theme,
    'Bulletin › pourquoi › Cartes annotées: the region of the day, back to the wind',
    (await page.locator('#navtop h1').first().textContent()) ===
      'Cartes annotées' &&
      (await page
        .locator('[data-maps-scale="region"]')
        .getAttribute('aria-pressed')) === 'true' &&
      (await page.locator('#navBack .nav-back-name').textContent()) ===
        whyTitle,
  );
  await page.locator('#navBack').click();
  await page
    .locator('[data-why="title"]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  check(
    theme,
    'Bulletin › Cartes annotées › back: the layer « pourquoi » again',
    (await page.locator('[data-why="title"]').count()) === 1,
  );
  await page.locator('#navBack').click();
  await page
    .locator('[data-bl="prevision"]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  check(
    theme,
    'Bulletin › pourquoi › back: the bulletin again',
    (await page.locator('[data-bl="prevision"]').count()) === 1,
  );
  // H1, H2: each scale of the Situation opens its annotated maps, day by
  // day, with the annotations on by default and a button that hides them.
  await page.locator('[data-bl-maps="hemisphere"]').click();
  await page
    .locator('[data-map] img')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  const day = () => page.locator('[data-maps-day]').textContent();
  const firstDay = await day();
  await page.locator('[data-maps-step="1"]').click();
  await page.waitForTimeout(200);
  const nextDay = await day();
  await page.locator('[data-maps-scale="europe"]').click();
  await page.waitForTimeout(200);
  const europeOn =
    (await page
      .locator('[data-maps-scale="europe"]')
      .getAttribute('aria-pressed')) === 'true';
  await page.locator('[data-map-annot]').click();
  await page.waitForTimeout(200);
  check(
    theme,
    'Situation › Cartes annotées: four scales, ◀ ▶ through the days, annotations on and hidden by a button',
    (await page.locator('[data-maps-scale]').count()) === 4 &&
      !!firstDay &&
      !!nextDay &&
      firstDay !== nextDay &&
      europeOn &&
      (await day()) === nextDay &&
      (await page.locator('[data-map="base"]').count()) === 1 &&
      (await page.locator('#navBack .nav-back-name').textContent()) ===
        'Prévisions',
  );
  // H2 (13/12): the other map of the day is a section of its own under the
  // map of the analysis: the DWD chart with its fronts, unmodified, with the
  // place and its own caption; the jet streams on the hemisphere.
  const fronts = page.locator('[data-maps-layer="fronts"]');
  const frontsSrc = await fronts.locator('[data-map] img').getAttribute('src');
  const frontsCaption = await fronts
    .locator('[data-map] figcaption small')
    .textContent();
  const frontsAnnot = await fronts.locator('[data-map-annot]').count();
  const frontsMarks = await fronts.locator('[data-map-mark]').count();
  const backSrc = await page
    .locator('.bl-maps-page > [data-map] img')
    .getAttribute('src');
  await page.locator('[data-maps-scale="hemisphere"]').click();
  await page.waitForTimeout(200);
  const jetsButton = await page.locator('[data-maps-layer="jets"]').count();
  await page.locator('[data-maps-scale="europe"]').click();
  await page.waitForTimeout(200);
  check(
    theme,
    'Situation › Cartes annotées: « Fronts (DWD) », a section under the map, shows the DWD chart with the place or the boat and its caption; « Courants-jets » on the hemisphere',
    !!frontsSrc?.includes('/fig/dwd_tkb_') &&
      !!frontsCaption?.includes('Carte officielle du DWD, non modifiée') &&
      frontsAnnot === 0 &&
      frontsMarks >= 1 &&
      !!backSrc?.includes('/fig/m_') &&
      (await page.locator('[data-map-annot]').count()) === 1 &&
      jetsButton === 1,
  );
  check(
    theme,
    'Situation › Cartes annotées: the page is no wider than the screen',
    await narrow(),
  );
  await page.locator('#navBack').click();
  await page
    .locator('[data-bl="prevision"]')
    .waitFor({ timeout: 10_000 })
    .catch(() => null);
  await analysisGone(page, theme);
  await page.unroute(/open-meteo\.com\/v1\/(?:forecast|marine)/);
  await page.unroute(/analyse\/v\/index\.json/u);
  await page.unroute(/analyse\/v\/[^/]+\/smoke\/cartes\.json/u);
  await page.unroute(/analyse\/v\/[^/]+\/smoke\/fig\/.+\.webp/u);
  await page.unroute(/api\.open-meteo\.com\/data\/.+\/meta\.json/u);
}

async function routeByHand(page: Page, theme: string): Promise<void> {
  await page.locator(NAVIN).click();
  await page.waitForTimeout(900);
  const kept = () =>
    page.evaluate(
      () =>
        (JSON.parse(localStorage.getItem('ldb.routes') ?? '[]') as unknown[])
          .length,
    );
  const before = await kept();
  // Routes on its face Nouvelle route (rule G14).
  await touchRoutes(page, 'route');
  check(
    theme,
    'the route button opens its panel',
    await page.locator('.route-panel').isVisible(),
  );
  const map = await page.locator('.trk-map').boundingBox();
  if (!map) {
    check(theme, 'the map is shown for the route', false);
    return;
  }
  // Bare places of the map: not a mark, a port, a button or a bar.
  const spots = await page.evaluate(
    (box) => {
      const found: Array<{ x: number; y: number }> = [];
      for (let fy = 0.25; fy <= 0.6 && found.length < 3; fy += 0.05) {
        for (let fx = 0.25; fx <= 0.75 && found.length < 3; fx += 0.1) {
          const x = Math.round(box.x + box.width * fx);
          const y = Math.round(box.y + box.height * fy);
          const element = document.elementFromPoint(x, y);
          const far = found.every(
            (spot) => Math.hypot(spot.x - x, spot.y - y) > 80,
          );
          if (
            far &&
            element?.closest('.trk-map') &&
            !element.closest('.leaflet-marker-icon, .leaflet-control')
          ) {
            found.push({ x, y });
          }
        }
      }
      return found;
    },
    { x: map.x, y: map.y, width: map.width, height: map.height },
  );
  /* eslint-disable no-await-in-loop -- one tap after the other */
  for (const { x, y } of spots) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(400);
  }
  /* eslint-enable no-await-in-loop */
  const laid = await page.locator('.route-pt').count();
  check(
    theme,
    `three taps lay three points of the route, and no cross (${spots.length} places, ${laid} points)`,
    laid === 3 && (await page.locator('.tap-cross').count()) === 0,
  );
  check(
    theme,
    'the panel gives the length of the route, without speed nor time',
    /3 points · [\d,]+ NM$/u.test(
      (await page.locator('.route-panel .rp-sum').textContent()) ?? '',
    ) && (await page.locator('.route-panel [data-rp="speed"]').count()) === 0,
  );
  await page.locator('.route-panel [data-rp="done"]').click();
  await page.waitForTimeout(900);
  const after = await kept();
  check(theme, 'the route is kept', after === before + 1);
  // ✓ Terminer leaves the route solid on the map, its bar below, the red
  // cross on Routes (Corban 13/12/2026).
  check(
    theme,
    'Terminer: the route stays solid on the map, its bar below, the red cross on Routes',
    (await page.locator('.route-panel').count()) === 0 &&
      (await page.locator('.route-solid-pt').count()) === 3 &&
      (await page.locator('.route-bar').isVisible()) &&
      (await page.locator('#routesBtn.routing-on .routes-x').isVisible()),
  );
  await page.locator('.route-bar .ruler-bar-sum').click();
  await page.waitForTimeout(300);
  check(
    theme,
    'the bar of the route unfolds its legs, ✎ Modifier and ⛵ Routage',
    (await page.locator('.route-bar.open li').count()) === 2 &&
      (await page.locator('.route-bar [data-edit]').isVisible()) &&
      (await page.locator('.route-bar [data-routing]').isVisible()),
  );
  await page.locator('#routesBtn').click();
  await page.waitForTimeout(400);
  check(
    theme,
    'the red cross takes the route off the map',
    (await page.locator('.route-solid-pt').count()) === 0 &&
      (await page.locator('.route-bar').count()) === 0 &&
      (await page.locator('#routesBtn.routing-on').count()) === 0,
  );
  await page.waitForTimeout(2200);
  // The long press of Routes opens the list of its face (rule G14).
  const button = await page.locator('#routesBtn').boundingBox();
  if (button) {
    await page.mouse.move(
      button.x + button.width / 2,
      button.y + button.height / 2,
    );
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
  }
  await page.waitForTimeout(900);
  check(
    theme,
    'the long press of Routes opens Toutes les routes, where the route is listed',
    (await page.locator('#rtList .rt-band').count()) === after &&
      (await page.locator('.route-panel').count()) === 0,
  );
  const last = await page.evaluate(() => {
    const view = document.querySelector('main#view');
    const buttons = [...(view?.querySelectorAll('button') ?? [])].filter(
      (button) => button.getBoundingClientRect().height > 0,
    );
    return buttons.at(-1)?.textContent ?? '';
  });
  check(
    theme,
    'Partager is the last button of Routes',
    last.toLowerCase().includes('partager'),
  );
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
/* eslint-disable no-await-in-loop -- one theme after the other */
for (const theme of ['day', 'night']) {
  const { context, page, errors } = await open(browser, theme);
  try {
    await follow(page, theme);
    await phoneTrack(page, theme);
    await recenter(page, theme);
    await bars(page, theme);
    await layers(page, theme);
    await search(page, theme);
    await buoyage(page, theme);
    await myMaps(page, theme);
    await crewCard(page, theme);
    await swipeMenu(page, theme);
    await crewAndBoat(page, theme);
    await portSheets(page, theme);
    await boatPolar(page, theme);
    await marksShare(page, theme);
    await scalesSteady(page, theme);
    await alertsInTurn(page, theme);
    await layoutGaps(page, theme);
    await pathKept(page, theme);
    await textSizes(page, theme);
    await messageClear(page, theme);
    await routeByHand(page, theme);
    await routingWeather(page, theme);
    await shomSection(page, theme);
    await zoneBulletinSmoke(page, theme);
    // Last: it makes a cruise, active. Titles do not change with the theme,
    // the day is enough.
    if (theme === 'day') await titlesAsButtons(page, theme);
  } catch (error) {
    check(theme, `no step blocks: ${String(error).slice(0, 700)}`, false);
  }
  check(theme, 'no error in the page', errors.length === 0);
  await context.close();
}
for (const theme of ['day', 'night']) {
  const { context, page, errors } = await open(browser, theme);
  try {
    await offlineFiles(page, theme);
    await routeAround(page, theme);
  } catch (error) {
    check(
      theme,
      `map files: no step blocks: ${String(error).slice(0, 700)}`,
      false,
    );
  }
  check(theme, 'map files: no error in the page', errors.length === 0);
  await context.close();
}
await turnPhone(browser);
for (const [theme, viewport] of [
  ['day', { width: 1280, height: 800 }],
  ['night', { width: 1280, height: 800 }],
  // X as it is: 1280 x 800 pixels, 1.275 to the CSS pixel, full screen and
  // under the bars of Android (Corban, 11/12/2026).
  ['day', X_FULL],
  ['night', { width: 1004, height: 543 }],
  ['day', { width: 844, height: 390 }],
  ['night', { width: 844, height: 390 }],
] as const) {
  const { context, page, errors } = await open(browser, theme, viewport);
  try {
    await tablet(page, theme);
    await zones(page, theme);
    await trackButton(page, theme);
    if (viewport.width === 1280) await liveButtons(page, theme);
    if (viewport.width === 1280) await mapPlan(page, theme);
  } catch (error) {
    check(
      theme,
      `tablet: no step blocks: ${String(error).slice(0, 700)}`,
      false,
    );
  }
  check(theme, 'tablet: no error in the page', errors.length === 0);
  await context.close();
}
// The tablet held upright: the places of T, the sizes of X.
for (const theme of ['day', 'night']) {
  const { context, page, errors } = await open(browser, theme, {
    width: 800,
    height: 1280,
  });
  try {
    await bars(page, theme);
    // ＋ and − shown by the arrow go away first.
    await page.waitForTimeout(3500);
    const home = await tabletPlaces(page);
    await showRow(page);
    await page.locator('.top-tab.tab-data').click();
    await page.waitForTimeout(1100);
    const onData = await tabletPlaces(page);
    check(
      theme,
      `X upright: the same buttons at the same places on data${onData === home ? '' : ` (${home} / ${onData})`}`,
      onData === home,
    );
    await page.locator(NAVIN).click();
    await page.waitForTimeout(800);
    check(
      theme,
      'X upright: the buttons have the sizes of X',
      await page.evaluate(() => {
        const box = document
          .querySelector('.rail-boat')
          ?.getBoundingClientRect();
        return box?.width === 96 && box.height === 52;
      }),
    );
  } catch (error) {
    check(
      theme,
      `X upright: no step blocks: ${String(error).slice(0, 700)}`,
      false,
    );
  }
  check(theme, 'X upright: no error in the page', errors.length === 0);
  await context.close();
}
for (const theme of ['day', 'night']) {
  for (const [where, viewport] of [
    ['phone', PHONE],
    ['tablet', { width: 1280, height: 800 }],
  ] as const) {
    const { context, page, errors } = await open(
      browser,
      theme,
      viewport,
      true,
    );
    try {
      await tapCross(page, theme, where);
      await remarkPill(page, theme, where);
    } catch (error) {
      check(
        theme,
        `${where} 💬: no step blocks: ${String(error).slice(0, 700)}`,
        false,
      );
    }
    check(theme, `${where} 💬: no error in the page`, errors.length === 0);
    await context.close();
  }
}
/* eslint-enable no-await-in-loop */
await browser.close();
process.stdout.write(
  failures.length > 0 ? `\n${failures.length} FAILED\n` : '\nALL OK\n',
);
process.exitCode = failures.length > 0 ? 1 : 0;
