import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const root = process.cwd();
const server = spawn('python3', ['-m', 'http.server', '8094', '--directory', root], { stdio: 'ignore' });
await sleep(1000);
let exit = 0;
try {
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.goto('http://127.0.0.1:8094/scripts/tree-bake.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('window.__ready === true', null, { timeout: 180000 });
  const trees = await page.evaluate(() => window.__trees);
  console.log('errs:', JSON.stringify(await page.evaluate(() => window.__errs)));
  mkdirSync(path.join(root, 'public/assets/tree'), { recursive: true });
  for (const [name, b64] of Object.entries(trees)) {
    const file = path.join(root, `public/assets/tree/${name}.glb`);
    writeFileSync(file, Buffer.from(b64, 'base64'));
    console.log(`tree ${name}.glb bytes=${Buffer.from(b64, 'base64').length}`);
  }
  await browser.close();
} catch (e) {
  console.log('tree bake failed:', e.message);
  exit = 1;
} finally {
  server.kill();
}
process.exit(exit);
