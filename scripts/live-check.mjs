import { chromium } from 'playwright-core';
import { setTimeout as sleep } from 'node:timers/promises';

const url = process.env.LIVE_URL || 'https://s1po0.github.io/Kurd-dark-/';
const browser = await chromium.launch({
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1000, height: 620 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});

await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await sleep(5000);
await page.screenshot({ path: 'shot-live-menu.png', timeout: 90000 });
await page.evaluate(() => window.__kurd.setQuality('low'));
await page.click('text=✦ New Game');
await sleep(2500);
const cr = await page.$('#cr-confirm');
if (cr) {
  await cr.click();
  await sleep(2500);
}
const ins = await page.$('#in-skip');
if (ins) {
  await ins.click();
  await sleep(1500);
}
await page.screenshot({ path: 'shot-live-campaign.png', timeout: 90000 });

const hud = await page.textContent('#topbar');
console.log('LIVE HUD:', hud.replace(/\s+/g, ' ').trim());
const canvas = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  return { w: c.width, h: c.height, hasGL: !!(c.getContext('webgl2') || c.getContext('webgl')) };
});
console.log('canvas:', JSON.stringify(canvas));
await browser.close();
if (errors.length) {
  console.log('PAGE ERRORS:', errors.join(' | '));
  process.exit(1);
}
console.log('live check: no page errors');
