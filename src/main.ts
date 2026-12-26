import * as THREE from 'three';
import { createScene } from './view/scene';
import { CampaignWorld } from './campaign/world';
import { buildTerrainView, worldToScene } from './view/terrainMesh';
import { buildSettlementViews } from './view/settlementView';
import { PartyView } from './view/partyView';
import { StrategyCamera } from './view/camera';
import { createSky } from './view/sky';
import { Hud } from './ui/hud';
import { WORLD_SIZE } from './campaign/terrain';
import { partySize } from './battle/autoResolve';

const app = document.getElementById('app');
const hudRoot = document.getElementById('hud');
if (!app || !hudRoot) throw new Error('missing #app or #hud');
const appEl: HTMLElement = app;

const world = new CampaignWorld(1071);
const { renderer, scene, sun } = createScene(app);
const strategyCam = new StrategyCamera(appEl.clientWidth / appEl.clientHeight);

const sunDir = new THREE.Vector3(0.5, 0.8, 0.3).normalize();
scene.add(createSky(sunDir));

const terrainView = buildTerrainView(world.terrain, world.seed);
scene.add(terrainView.group);
const settlementViews = buildSettlementViews(world.settlements, world.terrain);
for (const g of settlementViews.groups) scene.add(g);
const partyView = new PartyView();
scene.add(partyView.group);

const player = world.playerParty;
strategyCam.centerOn(player.pos.x, player.pos.y);

const hud = new Hud(hudRoot, world, {
  onSpeed: (s) => {
    world.clock.speed = s;
  },
  onFight: () => {
    world.resolveEncounter('fight');
    hud.hideEncounter();
  },
  onFlee: () => {
    world.resolveEncounter('flee');
    hud.hideEncounter();
  },
});
hud.selectedParty = player.id;

world.events.on('encounter', ({ enemyId }) => {
  const enemy = world.partyById(enemyId);
  if (enemy) hud.showEncounter(enemy);
});

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const canvas = renderer.domElement;

interface PointerState {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  startT: number;
  moved: boolean;
}
const pointers = new Map<number, PointerState>();
let pinchDist = 0;

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, startT: performance.now(), moved: false });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
});

canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x;
  const dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > 8) p.moved = true;

  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0) strategyCam.zoom(pinchDist / d);
    pinchDist = d;
  } else if (p.moved) {
    strategyCam.pan(dx, dy, appEl.clientHeight);
    strategyCam.apply();
  }
});

canvas.addEventListener('pointerup', (e) => {
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  pinchDist = 0;
  if (!p || p.moved || performance.now() - p.startT > 500) return;
  handleTap(e.clientX, e.clientY);
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  strategyCam.zoom(e.deltaY > 0 ? 1.12 : 0.89);
}, { passive: false });

function handleTap(sx: number, sy: number): void {
  let bestParty: number | null = null;
  let bestD = 30;
  const proj = new THREE.Vector3();
  for (const pt of world.parties) {
    const visible = pt.kind === 'player' || Math.hypot(pt.pos.x - player.pos.x, pt.pos.y - player.pos.y) <= world.visionRange();
    if (!visible) continue;
    const s = worldToScene(pt.pos.x, pt.pos.y);
    proj.set(s.x, world.terrain.worldHeight(pt.pos.x, pt.pos.y) + 1, s.z).project(strategyCam.camera);
    const px = (proj.x * 0.5 + 0.5) * appEl.clientWidth;
    const py = (-proj.y * 0.5 + 0.5) * appEl.clientHeight;
    const d = Math.hypot(px - sx, py - sy);
    if (d < bestD) {
      bestD = d;
      bestParty = pt.id;
    }
  }
  if (bestParty !== null) {
    hud.selectedParty = bestParty;
    hud.selectedSettlement = null;
    hud.updatePanel();
    return;
  }

  ndc.set((sx / appEl.clientWidth) * 2 - 1, -(sy / appEl.clientHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, strategyCam.camera);
  const hits = raycaster.intersectObject(terrainView.terrainMesh);
  if (hits.length === 0) return;
  const wx = hits[0].point.x + WORLD_SIZE / 2;
  const wy = hits[0].point.z + WORLD_SIZE / 2;

  for (const s of world.settlements) {
    if (Math.hypot(s.pos.x - wx, s.pos.y - wy) < 7) {
      hud.selectedSettlement = s.id;
      hud.selectedParty = null;
      hud.updatePanel();
      return;
    }
  }

  if (hud.selectedParty === world.player.partyId) {
    const ok = world.orderMove(world.player.partyId, { x: wx, y: wy });
    if (!ok) world.addLog('Cannot reach that point — impassable terrain.');
  } else {
    hud.clearSelection();
  }
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    world.clock.speed = world.clock.speed === 0 ? 1 : 0;
  } else if (e.key === '1') world.clock.speed = 1;
  else if (e.key === '2') world.clock.speed = 2;
  else if (e.key === '4') world.clock.speed = 4;
  else if (e.key === 'Escape') hud.clearSelection();
});

window.addEventListener('resize', () => {
  strategyCam.setAspect(appEl.clientWidth / appEl.clientHeight);
});

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const t = now / 1000;
  world.tickRealSeconds(dt);
  terrainView.update(t);
  for (const f of settlementViews.flags) f.update(t);
  partyView.update(world, world.interpolation, hud.selectedParty, world.visionRange(), t);
  const cs = worldToScene(strategyCam.target.x, strategyCam.target.y);
  sun.position.set(cs.x + 70, 110, cs.z + 35);
  sun.target.position.set(cs.x, 0, cs.z);
  sun.target.updateMatrixWorld();
  hud.updateLabels(strategyCam.camera, appEl.clientWidth, appEl.clientHeight);
  hud.updateStats(now);
  renderer.render(scene, strategyCam.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

console.log(`KurdCastle M1: ${world.settlements.length} settlements, ${world.parties.length} parties, player troops ${partySize(player)}`);
