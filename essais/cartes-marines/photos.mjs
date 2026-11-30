// Ouvre la page d'essai dans Chrome, mesure les temps (normal et processeur ralenti ×4, proche d'un téléphone)
// et prend des captures. Usage : node photos.mjs <url de base> <cellule> <dossier de sortie>
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [base, cell, out] = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const results = {};
async function open(query, { throttle = 1, w = 1280, h = 800 } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  page.on('console', (m) => console.log('console:', m.text()));
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  if (throttle > 1) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  }
  await page.goto(
    `${base}/page.html?cell=${encodeURIComponent(cell)}&${query}`,
  );
  await page.waitForFunction(() => document.title === 'pret', null, {
    timeout: 120000,
  });
  await page.waitForTimeout(1500);
  return { ctx, page };
}
{
  const { ctx, page } = await open('mode=DAY_BRIGHT');
  results.normal = await page.evaluate(() => window.essai);
  await page.screenshot({ path: `${out}/1-jour-vue-entiere.png` });
  await page.evaluate(() => window.zoomTo(window.carte.getZoom() + 2));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/2-jour-zoom.png` });
  await ctx.close();
}
{
  const { ctx, page } = await open('mode=NIGHT');
  await page.evaluate(() => window.zoomTo(window.carte.getZoom() + 2));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/3-nuit-zoom.png` });
  await ctx.close();
}
{
  const { ctx, page } = await open('mode=DAY_BRIGHT&dangers=1&tirant=2.2');
  await page.evaluate(() => window.zoomTo(window.carte.getZoom() + 1));
  await page.waitForTimeout(1500);
  results.dangers = await page.evaluate(() => window.essai);
  await page.screenshot({ path: `${out}/4-dangers-tirant-2-2m.png` });
  await ctx.close();
}
{
  const { ctx, page } = await open('mode=DAY_BRIGHT', {
    throttle: 4,
    w: 393,
    h: 852,
  });
  results.telephone_cpu_x4 = await page.evaluate(() => window.essai);
  await page.screenshot({ path: `${out}/5-format-iphone.png` });
  await ctx.close();
}
await browser.close();
writeFileSync(`${out}/navigateur.json`, JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
