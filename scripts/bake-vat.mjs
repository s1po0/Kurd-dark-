import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const root = process.cwd();
const server = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '8095', '--strictPort'], { stdio: 'ignore' });
let up = false;
for (let i = 0; i < 40 && !up; i++) {
  await sleep(500);
  try {
    const r = await fetch('http://127.0.0.1:8095/');
    up = r.ok;
  } catch {
    up = false;
  }
}
if (!up) {
  console.log('vite dev server did not start');
  server.kill();
  process.exit(1);
}
let exit = 0;
try {
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.goto('http://127.0.0.1:8095/scripts/vat-bake.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('window.__ready === true', null, { timeout: 240000 });
  const errs = await page.evaluate(() => window.__errs);
  console.log('errs:', JSON.stringify(errs));
  if (errs.length) throw new Error('vat bake page errors');
  const vat = await page.evaluate(() => window.__vat);
  mkdirSync(path.join(root, 'public/assets/char'), { recursive: true });
  const buf = Buffer.from(vat.b64, 'base64');
  writeFileSync(path.join(root, 'public/assets/char/vat.bin'), buf);
  writeFileSync(path.join(root, 'public/assets/char/vat.json'), JSON.stringify(vat.meta));
  console.log(`vat.bin bytes=${buf.length} meta=${JSON.stringify(vat.meta)}`);
  await browser.close();
} catch (e) {
  console.log('vat bake failed:', e.message);
  exit = 1;
} finally {
  server.kill();
}
process.exit(exit);
