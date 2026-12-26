import { createScene } from './view/scene';
import { CampaignWorld } from './campaign/world';

const app = document.getElementById('app');
const hud = document.getElementById('hud');
if (!app || !hud) throw new Error('missing #app or #hud');

const world = new CampaignWorld(1071);
const { renderer, scene, camera } = createScene(app);

hud.innerHTML = `<div style="padding:10px 14px;background:linear-gradient(#1a1410ee,#1a141000);font-size:14px">
  <b>KurdCastle: Banners of Zagros</b> — M0 scaffold · ${world.clock.dateLabel}
</div>`;

let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  world.tickRealSeconds(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
