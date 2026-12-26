import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOut = '';
server.stdout.on('data', (d) => (serverOut += d));
server.stderr.on('data', (d) => (serverOut += d));

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    if (serverOut.includes('4173')) return;
    await sleep(250);
  }
  throw new Error('preview server did not start: ' + serverOut);
}

let exitCode = 0;
try {
  await waitForServer();
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });

  await page.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
  await sleep(3500);
  await page.screenshot({ path: 'shot-campaign.png' });

  const hudText = await page.textContent('#topbar');
  console.log('HUD:', hudText.replace(/\s+/g, ' ').trim());

  await page.mouse.click(760, 420);
  await sleep(500);
  await page.keyboard.press('4');
  await sleep(4000);
  await page.screenshot({ path: 'shot-moving.png' });

  const hudText2 = await page.textContent('#topbar');
  console.log('HUD after 4x:', hudText2.replace(/\s+/g, ' ').trim());

  await page.mouse.move(640, 400);
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, -600);
    await sleep(250);
  }
  await sleep(1500);
  await page.screenshot({ path: 'shot-closeup.png' });

  const canvasInfo = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    if (!c) return null;
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    return { w: c.width, h: c.height, hasGL: !!gl };
  });
  console.log('canvas:', JSON.stringify(canvasInfo));

  if (errors.length > 0) {
    console.error('PAGE ERRORS:\n' + errors.join('\n'));
    exitCode = 1;
  } else {
    console.log('visual check: no page errors');
  }
  await browser.close();
} catch (e) {
  console.error('visual check failed:', e.message);
  exitCode = 1;
} finally {
  server.kill();
}
process.exit(exitCode);
