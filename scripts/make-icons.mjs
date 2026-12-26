import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const browser = await chromium.launch({ headless: true, args: ['--disable-gpu-sandbox'] });
const page = await browser.newPage();
await page.setContent('<canvas id="c" width="512" height="512"></canvas>');

async function draw(maskable) {
  return page.evaluate((mask) => {
    const c = document.getElementById('c');
    const g = c.getContext('2d');
    g.fillStyle = '#1a1410';
    g.fillRect(0, 0, 512, 512);
    const s = mask ? 0.72 : 1;
    g.save();
    g.translate(256, 256);
    g.scale(s, s);
    g.translate(-256, -256);
    g.fillStyle = '#ffd76a';
    // three towers with crenellations
    const tower = (x, w, h) => {
      g.fillRect(x, 512 - h, w, h);
      for (let i = 0; i < 3; i++) g.fillRect(x + i * (w / 3), 512 - h - 26, w / 3 - 8, 26);
    };
    tower(96, 80, 220);
    tower(216, 80, 300);
    tower(336, 80, 220);
    // wall
    g.fillRect(96, 380, 320, 132);
    for (let i = 0; i < 8; i++) g.fillRect(96 + i * 40, 354, 26, 26);
    // gate
    g.fillStyle = '#1a1410';
    g.beginPath();
    g.moveTo(226, 512);
    g.lineTo(226, 440);
    g.arc(256, 440, 30, Math.PI, 0);
    g.lineTo(286, 512);
    g.closePath();
    g.fill();
    // banner
    g.fillStyle = '#9a3b3b';
    g.fillRect(246, 120, 10, 90);
    g.beginPath();
    g.moveTo(256, 120);
    g.lineTo(330, 138);
    g.lineTo(256, 158);
    g.closePath();
    g.fill();
    g.restore();
    return c.toDataURL('image/png');
  }, maskable);
}

for (const [name, mask] of [['icon-512.png', false], ['maskable-512.png', true]]) {
  const url = await draw(mask);
  writeFileSync(`public/${name}`, Buffer.from(url.split(',')[1], 'base64'));
}
const url192 = await page.evaluate(() => {
  const src = document.getElementById('c');
  const out = document.createElement('canvas');
  out.width = 192;
  out.height = 192;
  out.getContext('2d').drawImage(src, 0, 0, 192, 192);
  return out.toDataURL('image/png');
});
writeFileSync('public/icon-192.png', Buffer.from(url192.split(',')[1], 'base64'));
await browser.close();
console.log('icons written: public/icon-192.png, icon-512.png, maskable-512.png');
