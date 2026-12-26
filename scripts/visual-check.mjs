import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { writeFileSync } from 'node:fs';

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4173', '--strictPort'], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOut = '';
server.stdout.on('data', (d) => (serverOut += d));
server.stderr.on('data', (d) => (serverOut += d));

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    if (serverOut.includes('Local:')) return;
    if (serverOut.includes('already in use') || serverOut.includes('EADDRINUSE')) {
      throw new Error('port 4173 occupied by orphan preview: ' + serverOut);
    }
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
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  const cdp = await page.context().newCDPSession(page);
  const snap = async (file) => {
    await page.screenshot({ path: file, timeout: 90000 });
  };
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });

  await page.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
  await sleep(3500);
  await snap('shot-menu.png');
  await page.evaluate(() => window.__kurd.setQuality('low'));
  await page.click('text=✦ New Game');
  await sleep(2500);
  await snap('shot-creator.png');
  await page.click('#cr-confirm');
  await sleep(1200);
  await snap('shot-intro.png');
  await page.click('#in-skip');
  await sleep(800);
  await snap('shot-campaign.png');

  await page.evaluate(() => window.__kurd.setQuality('high'));
  await sleep(2500);
  await snap('shot-high.png');
  await page.evaluate(() => window.__kurd.setTime(22 * 60));
  await sleep(1200);
  await snap('shot-night.png');
  await page.evaluate(() => window.__kurd.setTime(18 * 60 + 10));
  await sleep(1200);
  await snap('shot-dusk.png');
  await page.evaluate(() => {
    window.__kurd.setTime(8 * 60);
    window.__kurd.setQuality('low');
  });
  await sleep(600);

  const hudText = await page.textContent('#topbar');
  console.log('HUD:', hudText.replace(/\s+/g, ' ').trim());

  await page.mouse.click(760, 420);
  await sleep(500);
  await page.keyboard.press('4');
  await sleep(4000);
  await snap('shot-moving.png');

  const hudText2 = await page.textContent('#topbar');
  console.log('HUD after 4x:', hudText2.replace(/\s+/g, ' ').trim());

  await page.mouse.move(640, 400);
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, -600);
    await sleep(250);
  }
  await sleep(1500);
  await snap('shot-closeup.png');

  await page.evaluate(() => window.__kurd.startBattle());
  await sleep(2500);
  await snap('shot-battle.png');
  await page.keyboard.press('q');
  await sleep(22000);
  await snap('shot-battle2.png');
  const battleHud = await page.textContent('#bh-time').catch(() => 'no battle hud');
  console.log('battle time:', battleHud);
  await page.click('#bh-auto');
  await sleep(1500);
  await snap('shot-battle-end.png');
  const endTitle = await page.textContent('#bh-endtitle').catch(() => 'no end screen');
  console.log('battle end:', endTitle);
  await page.click('#bh-continue');
  await sleep(1500);
  const backHud = await page.textContent('#topbar').catch(() => 'no campaign hud');
  console.log('back to campaign:', backHud.replace(/\s+/g, ' ').trim());

  await page.evaluate(() => window.__kurd.openTrade(1));
  await sleep(800);
  await snap('shot-trade.png');
  const goldBefore = await page.textContent('#tr-gold');
  await page.click('#tr-buy-grain-1');
  await sleep(300);
  const goldAfter = await page.textContent('#tr-gold');
  console.log('trade gold:', goldBefore, '->', goldAfter);
  await page.click('#tr-close');
  await sleep(300);

  await page.evaluate(() => {
    const w = window.__kurd.world;
    if (w.pendingEncounter) w.resolveEncounter('flee');
    w.clock.speed = 0;
    w.settlements[9].recruitPool = [{ troopId: 'tribal_recruit', count: 6, xp: 0 }];
    w.player.gold = 200;
    window.__kurd.selectSettlement(9);
  });
  await sleep(500);
  await snap('shot-recruit.png');
  await page.click('#rp-tribal_recruit-1');
  await sleep(900);
  const troopsAfter = await page.evaluate(() => window.__kurd.world.playerParty.troops.reduce((a, s) => a + s.count, 0));
  console.log('troops after recruit:', troopsAfter);
  await page.evaluate(() => window.__kurd.selectParty(0));
  await sleep(400);
  await snap('shot-party.png');

  await page.evaluate(() => {
    const w = window.__kurd.world;
    if (w.pendingEncounter) w.resolveEncounter('flee');
    w.clock.speed = 0;
    const lord = w.parties.find((p) => p.kind === 'lord');
    window.__kurd.openParley(lord.id);
  });
  await sleep(600);
  await snap('shot-parley.png');
  await page.click('#pa-close');
  await sleep(300);

  await page.evaluate(() => {
    const w = window.__kurd.world;
    if (w.pendingEncounter) w.resolveEncounter('flee');
    w.clock.speed = 0;
  });
  await sleep(300);
  await page.click('#btn-menu');
  await sleep(400);
  await page.click('text=💾 Save Game');
  await sleep(300);
  await page.click('#mn-body button:nth-child(1)');
  await sleep(400);
  const savedOk = await page.evaluate(() => localStorage.getItem('kurdcastle_save_0') !== null);
  console.log('save slot 0 written:', savedOk);
  await snap('shot-save.png');
  await page.click('text=← Back');
  await sleep(200);
  await page.click('text=✕ Resume');
  await sleep(300);

  await page.evaluate(() => {
    const w = window.__kurd.world;
    if (w.pendingEncounter) w.resolveEncounter('flee');
    w.clock.speed = 0;
  });
  await sleep(300);
  await page.click('#btn-menu');
  await sleep(300);
  await page.click('text=⚙ Settings');
  await sleep(300);
  await page.click('#mn-body button:nth-child(1)');
  await sleep(400);
  const dirKu = await page.evaluate(() => document.documentElement.dir);
  const kuLabel = await page.textContent('#mn-body button:nth-child(2)');
  console.log('ku dir:', dirKu, '| graphics label:', kuLabel);
  await snap('shot-ku.png');
  await page.click('#mn-body button:nth-child(1)');
  await sleep(300);
  const dirEn = await page.evaluate(() => document.documentElement.dir);
  console.log('back to en dir:', dirEn);
  await page.click('text=← Back');
  await sleep(200);
  await page.click('text=✕ Resume');
  await sleep(300);
  console.log('fps (swiftshader):', await page.evaluate(() => window.__kurd.fps));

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
