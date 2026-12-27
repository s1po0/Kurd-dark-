import { play, unlockAudio, setAmbience, toggleMute } from './audio/sound';
import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { createScene } from './view/scene';
import { CampaignWorld } from './campaign/world';
import { buildTerrainView, worldToScene } from './view/terrainMesh';
import { buildSettlementViews } from './view/settlementView';
import { PartyView } from './view/partyView';
import { StrategyCamera } from './view/camera';
import { createSky } from './view/sky';
import { PostFX } from './view/postfx';
import { DayNight } from './view/dayNight';
import { IntroPanel } from './ui/intro';
import { Hud } from './ui/hud';
import { WORLD_SIZE } from './campaign/terrain';
import { partySize } from './battle/autoResolve';
import { BattleSim } from './battle/battleSim';
import { forceFromParty, applyBattleResult, type AftermathSummary } from './battle/aftermath';
import { BattleView } from './view/battleView';
import { BattleHud } from './ui/battleHud';
import { TradePanel } from './ui/tradePanel';
import { ParleyPanel } from './ui/parleyPanel';
import { MainMenu, type Quality } from './ui/menu';
import { restoreWorld, saveToSlot, AUTOSAVE_SLOT, type SaveData } from './core/save';
import { DEFAULT_APPEARANCE, type CharacterAppearance } from './core/appearance';
import { initLang } from './ui/i18n';
import { settings } from './core/settings';
import type { Group, Formation } from './battle/formations';
import { FACTIONS } from '../data/factions';

const app = document.getElementById('app');
const hudRoot = document.getElementById('hud');
if (!app || !hudRoot) throw new Error('missing #app or #hud');
const appEl: HTMLElement = app;
const hudEl: HTMLElement = hudRoot;
initLang();

let world = new CampaignWorld(1071);
let appearance: CharacterAppearance = { ...DEFAULT_APPEARANCE };
const bundle = createScene(app);
const { renderer, scene, sun } = bundle;
const strategyCam = new StrategyCamera(appEl.clientWidth / appEl.clientHeight);

const sky = createSky();
scene.add(sky);
const dayNight = new DayNight(bundle, sky);
const postfx = new PostFX(renderer, scene, strategyCam.camera);
if (window.matchMedia('(pointer: coarse)').matches) settings.quality = 'medium';
applyQuality(settings.quality);

THREE.Mesh.prototype.raycast = acceleratedRaycast;
let terrainView = buildTerrainView(world.terrain, world.seed, world.settlements);
terrainView.terrainMesh.geometry.boundsTree = new MeshBVH(terrainView.terrainMesh.geometry);
let settlementViews = buildSettlementViews(world.settlements, world.terrain);
let partyView = new PartyView();
let campaignGroups: THREE.Object3D[] = [terrainView.group, ...settlementViews.groups, partyView.group];
for (const g of campaignGroups) scene.add(g);

let player = world.playerParty;
strategyCam.centerOn(player.pos.x, player.pos.y);

let mode: 'campaign' | 'battle' = 'campaign';
let battleSim: BattleSim | null = null;
let battleView: BattleView | null = null;
let battleHud: BattleHud | null = null;
let battleEnemyId = -1;
let battleSpeed = 1;
let battleMinutes = 480;
let tutorialBattle = false;
let battleAcc = 0;
let endShown = false;
let prevSpeed = 1;
let tradePanel: TradePanel | null = null;
let parleyPanel: ParleyPanel | null = null;

function openTrade(settlementId: number): void {
  if (tradePanel) tradePanel.dispose();
  tradePanel = new TradePanel(world, settlementId, () => {
    if (tradePanel) tradePanel.dispose();
    tradePanel = null;
  });
}

function openParley(lordId: number): void {
  if (parleyPanel) parleyPanel.dispose();
  world.pendingEncounter = null;
  hud.hideEncounter();
  parleyPanel = new ParleyPanel(world, lordId, () => {
    if (parleyPanel) parleyPanel.dispose();
    parleyPanel = null;
  });
}

const hud = new Hud(hudRoot, world, {
  onSpeed: (s) => {
    world.clock.speed = s;
  },
  onFight: () => {
    world.resolveEncounter('fight');
    hud.hideEncounter();
  },
  onBattle: () => {
    const enc = world.pendingEncounter;
    if (enc) startBattle(enc.enemyId);
  },
  onFlee: () => {
    world.resolveEncounter('flee');
    hud.hideEncounter();
  },
  onTrade: (id) => openTrade(id),
  onParley: (id) => openParley(id),
  onMenu: () => menu.show(),
});
hud.selectedParty = player.id;

function attachWorld(w: CampaignWorld): void {
  world = w;
  player = w.playerParty;
  partyView.dispose();
  for (const g of campaignGroups) scene.remove(g);
  terrainView = buildTerrainView(w.terrain, w.seed, w.settlements);
  terrainView.terrainMesh.geometry.boundsTree = new MeshBVH(terrainView.terrainMesh.geometry);
  settlementViews = buildSettlementViews(w.settlements, w.terrain);
  partyView = new PartyView();
  partyView.setPlayerAppearance(appearance);
  campaignGroups = [terrainView.group, ...settlementViews.groups, partyView.group];
  for (const g of campaignGroups) scene.add(g);
  if (tradePanel) {
    tradePanel.dispose();
    tradePanel = null;
  }
  if (parleyPanel) {
    parleyPanel.dispose();
    parleyPanel = null;
  }
  hud.setWorld(w);
  hud.selectedParty = player.id;
  hud.selectedSettlement = null;
  w.events.on('encounter', ({ enemyId }) => {
    const enemy = w.partyById(enemyId);
    if (enemy) hud.showEncounter(enemy);
  });
  w.events.on('dayPassed', () => {
    saveToSlot(AUTOSAVE_SLOT, w, appearance);
  });
  strategyCam.centerOn(player.pos.x, player.pos.y);
}

function applyQuality(q: Quality): void {
  settings.quality = q;
  renderer.setPixelRatio(q === 'low' ? 1 : q === 'medium' ? 1.5 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = q !== 'low';
  sun.castShadow = q !== 'low';
  const ms = q === 'high' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== ms) {
    sun.shadow.mapSize.set(ms, ms);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
  }
  (scene.fog as THREE.Fog).far = q === 'low' ? 260 : 430;
  postfx.setQuality(q, appEl.clientWidth, appEl.clientHeight);
  renderer.setSize(appEl.clientWidth, appEl.clientHeight);
}

const menu = new MainMenu(
  () => world,
  {
  onNew: (a: CharacterAppearance, name: string) => {
    appearance = a;
    attachWorld(new CampaignWorld((Math.random() * 2147483646) | 0));
    world.player.name = name;
    world.clock.speed = 1;
    menu.hide();
    new IntroPanel(() => startTutorial(), () => {});
  },
  onLoad: (d: SaveData) => {
    appearance = d.appearance ?? { ...DEFAULT_APPEARANCE };
    attachWorld(restoreWorld(d));
    menu.hide();
  },
  onQuality: applyQuality,
  onClose: () => {
    menu.hide();
    if (world.clock.speed === 0) world.clock.speed = 1;
  },
  },
  () => appearance,
);
attachWorld(world);
menu.show();
world.clock.speed = 0;

const FORMATIONS: Formation[] = ['line', 'shieldwall', 'loose', 'circle'];

function startTutorial(): void {
  const bandit = world.parties.find((p) => p.kind === 'bandit');
  if (!bandit) return;
  bandit.pos = { x: player.pos.x + 6, y: player.pos.y };
  bandit.prevPos = { ...bandit.pos };
  bandit.encounterCooldown = 0;
  tutorialBattle = true;
  startBattle(bandit.id);
}

function startBattle(enemyId: number): void {
  const enemy = world.partyById(enemyId);
  if (!enemy || mode === 'battle') return;
  world.pendingEncounter = null;
  hud.hideEncounter();
  prevSpeed = world.clock.speed || 1;
  battleMinutes = world.clock.totalMinutes;
  world.clock.speed = 0;

  const mid = { x: (player.pos.x + enemy.pos.x) / 2, y: (player.pos.y + enemy.pos.y) / 2 };
  const biome = world.terrain.biomeAt(mid.x, mid.y);
  const seed = world.rng.int(1, 2147483646);
  battleSim = new BattleSim(
    seed,
    { ...forceFromParty(player, 0x9a3b3b, true, world.player.skills.tactics, world.player.skills.leadership), heroLevel: world.player.level },
    forceFromParty(enemy, FACTIONS[enemy.factionId]?.color ?? 0x777777, false, 0, 2),
    biome,
  );
  battleEnemyId = enemyId;
  battleView = new BattleView(battleSim, appearance);
  battleView.terrainMesh.geometry.boundsTree = new MeshBVH(battleView.terrainMesh.geometry);
  for (const g of campaignGroups) scene.remove(g);
  scene.add(battleView.group);

  battleHud = new BattleHud(battleSim, {
    onOrder: (g, o) => {
      battleSim?.setOrder(0, g, o);
      if (o === 'charge') play('horn');
    },
    onFormation: (g) => {
      if (!battleSim) return;
      const cur = battleSim.orders[0][g].formation;
      const next = FORMATIONS[(FORMATIONS.indexOf(cur) + 1) % FORMATIONS.length];
      battleSim.setFormation(0, g, next);
    },
    onMute: () => toggleMute(),
    onWeapon: (w) => {
      if (battleSim) battleSim.playerInput.weapon = w;
      battleView?.setWeapon(w);
    },
    onSpeed: (s) => {
      battleSpeed = s;
    },
    onAuto: () => {
      if (!battleSim) return;
      for (const g of ['inf', 'arch', 'cav'] as Group[]) battleSim.setOrder(0, g, 'charge');
      let n = 0;
      while (battleSim.status === 'running' && n++ < 6000) battleSim.tick();
    },
    onContinue: () => exitBattle(),
    onStick: (mx, my) => {
      stick.x = mx;
      stick.f = -my;
    },
    onAttack: (down) => {
      if (battleSim) battleSim.playerInput.attack = down;
    },
    onBlock: (down) => {
      if (battleSim) battleSim.playerInput.block = down;
    },
  }, tutorialBattle);
  hudEl.style.display = 'none';
  mode = 'battle';
  battleSpeed = 1;
  battleAcc = 0;
  endShown = false;
  camYaw = 0;
  camDist = 6.5;
  camSnap = true;
  unlockAudio();
  setAmbience(true);
  play('horn', 0.8);
  stick.x = 0;
  stick.f = 0;
  const pu = battleSim.units[battleSim.playerUnitId];
  strategyCam.centerOn(pu.x + WORLD_SIZE / 2, pu.z + WORLD_SIZE / 2);
  world.addLog(`Battle begins against ${enemy.name} on ${biome === 3 ? 'forest' : biome === 4 ? 'hills' : 'open'} ground.`);
}

function exitBattle(): void {
  setAmbience(false);
  if (battleView) battleView.dispose();
  if (battleHud) battleHud.dispose();
  battleView = null;
  battleHud = null;
  battleSim = null;
  for (const g of campaignGroups) scene.add(g);
  hudEl.style.display = '';
  mode = 'campaign';
  if (tutorialBattle) {
    tutorialBattle = false;
    world.addLog('Your story begins. Rebuild your house: recruit 5 men and amass 100 gold.');
  }
  world.clock.speed = prevSpeed;
  strategyCam.distance = 48;
  strategyCam.flip = false;
  strategyCam.centerOn(player.pos.x, player.pos.y);
}

const stick = { x: 0, f: 0 };
let camYaw = 0;
let camDist = 6.5;
let camSnap = true;
const camFocus = new THREE.Vector3();

let shake = 0;

/** Sound, flash, shake and vibration for what the sim just did. */
function playBattleFx(dt: number): void {
  if (!battleSim || !battleView || dt <= 0) return;
  const sim = battleSim;
  const hero = battleView.heroPosition;
  for (const e of sim.fx.splice(0)) {
    const at = sim.units[e.target >= 0 ? e.target : e.attacker];
    const mine = e.attacker === sim.playerUnitId || e.target === sim.playerUnitId;
    play(e.type, mine ? 1 : 0.6 / (1 + Math.hypot(at.x - hero.x, at.z - hero.z) * 0.15));
    if (e.type === 'hit') battleView.hitFlash(e.target);
    if (mine && (e.type === 'hit' || e.type === 'block')) {
      shake = e.target === sim.playerUnitId ? 0.35 : 0.18;
      if (e.target === sim.playerUnitId) navigator.vibrate?.(25);
    }
  }
}

function zoomBattle(factor: number): void {
  camDist = Math.max(4, Math.min(16, camDist * factor));
}

/** Third-person camera behind the hero; stays on the last spot if the hero falls. */
function updateBattleCamera(dt: number): void {
  if (!battleSim || !battleView) return;
  const hero = battleView.heroPosition;
  if (camSnap) camFocus.copy(hero);
  else camFocus.lerp(hero, Math.min(1, dt * 12));
  camSnap = false;
  const fx = Math.sin(camYaw);
  const fz = Math.cos(camYaw);
  const cam = strategyCam.camera;
  const x = camFocus.x - fx * camDist;
  const z = camFocus.z - fz * camDist;
  const y = Math.max(camFocus.y + 1.2 + camDist * 0.35, battleSim.heightAt(x, z) + 1.5);
  shake = Math.max(0, shake - dt * 1.4);
  const jolt = (): number => (Math.random() - 0.5) * shake;
  cam.position.set(x + jolt(), y + jolt(), z + jolt());
  cam.lookAt(camFocus.x + fx * 4, camFocus.y + 1.3, camFocus.z + fz * 4);
  strategyCam.target.set(camFocus.x + WORLD_SIZE / 2, camFocus.z + WORLD_SIZE / 2);
}

const raycaster = new THREE.Raycaster();
(raycaster as unknown as { firstHitOnly: boolean }).firstHitOnly = true;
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

// Browsers keep audio locked until the first tap.
window.addEventListener('pointerdown', () => unlockAudio(), { once: true });

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, startT: performance.now(), moved: false });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
  if (mode === 'battle' && battleSim && e.pointerType === 'mouse') {
    if (e.button === 0) battleSim.playerInput.attack = true;
    if (e.button === 2) battleSim.playerInput.block = true;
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
    if (pinchDist > 0) {
      if (mode === 'battle') zoomBattle(pinchDist / d);
      else strategyCam.zoom(pinchDist / d);
    }
    pinchDist = d;
  } else if (mode === 'battle') {
    camYaw -= dx * 0.007;
  } else if (p.moved) {
    strategyCam.pan(dx, dy, appEl.clientHeight);
    strategyCam.apply();
  }
});

canvas.addEventListener('pointerup', (e) => {
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  pinchDist = 0;
  if (mode === 'battle' && battleSim && e.pointerType === 'mouse') {
    if (e.button === 0) battleSim.playerInput.attack = false;
    if (e.button === 2) battleSim.playerInput.block = false;
  }
  if (!p || p.moved || performance.now() - p.startT > 500 || mode !== 'campaign') return;
  handleTap(e.clientX, e.clientY);
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = e.deltaY > 0 ? 1.12 : 0.89;
  if (mode === 'battle') zoomBattle(factor);
  else strategyCam.zoom(factor);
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

const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (menu.visible) {
    if (e.key === 'Escape') {
      menu.hide();
      if (world.clock.speed === 0) world.clock.speed = 1;
    }
    return;
  }
  if (mode === 'battle' && battleSim && battleHud) {
    if (e.code === 'Space') {
      e.preventDefault();
      battleSpeed = battleSpeed === 0 ? 1 : 0;
    } else if (e.key === '1') battleHud.selectedGroup = 'inf';
    else if (e.key === '2') battleHud.selectedGroup = 'arch';
    else if (e.key === '3') battleHud.selectedGroup = 'cav';
    else if (e.key === 'q') battleSim.setOrder(0, battleHud.selectedGroup, 'charge');
    else if (e.key === 'e') battleSim.setOrder(0, battleHud.selectedGroup, 'hold');
    else if (e.key === 'r') battleSim.setOrder(0, battleHud.selectedGroup, 'advance');
    else if (e.key === 't') battleSim.setOrder(0, battleHud.selectedGroup, 'retreat');
    else if (e.key === 'f') battleSim.setOrder(0, battleHud.selectedGroup, 'follow');
    else if (e.key === 'g') {
      const cur = battleSim.orders[0][battleHud.selectedGroup].formation;
      battleSim.setFormation(0, battleHud.selectedGroup, FORMATIONS[(FORMATIONS.indexOf(cur) + 1) % FORMATIONS.length]);
    }
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    world.clock.speed = world.clock.speed === 0 ? 1 : 0;
  } else if (e.key === '1') world.clock.speed = 1;
  else if (e.key === '2') world.clock.speed = 2;
  else if (e.key === '4') world.clock.speed = 4;
  else if (e.key === 'Escape') {
    if (tradePanel) {
      tradePanel.dispose();
      tradePanel = null;
    } else if (parleyPanel) {
      parleyPanel.dispose();
      parleyPanel = null;
    } else hud.clearSelection();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

window.addEventListener('resize', () => {
  strategyCam.setAspect(appEl.clientWidth / appEl.clientHeight);
  postfx.setSize(appEl.clientWidth, appEl.clientHeight);
});

let last = performance.now();
let govT = 0;
let lastLabels = 0;
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const t = now / 1000;
  if (dt > 0) settings.fps = settings.fps * 0.92 + (1 / dt) * 0.08;
  govT += dt;
  if (govT > 2.5) {
    govT = 0;
    const pr = renderer.getPixelRatio();
    if (settings.fps < 26 && pr > 1) {
      renderer.setPixelRatio(Math.max(1, pr - 0.25));
      renderer.setSize(appEl.clientWidth, appEl.clientHeight);
      postfx.setQuality(settings.quality, appEl.clientWidth, appEl.clientHeight);
    }
  }

  if (mode === 'battle' && battleSim && battleView && battleHud) {
    battleAcc += dt * battleSpeed;
    let steps = 0;
    while (battleAcc >= 0.1 && steps < 40 && battleSim.status === 'running') {
      battleAcc -= 0.1;
      battleSim.tick(0.1);
      steps++;
    }
    if (battleSim.status === 'running') {
      const down = (a: string, b: string): number => (keys.has(a) || keys.has(b) ? 1 : 0);
      const fwd = stick.f + down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown');
      const right = stick.x + down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
      battleSim.playerInput.aim = camYaw;
      battleSim.playerInput.mx = fwd * Math.sin(camYaw) - right * Math.cos(camYaw);
      battleSim.playerInput.mz = fwd * Math.cos(camYaw) + right * Math.sin(camYaw);
    }
    playBattleFx(dt);
    battleView.update(t);
    battleHud.update(now);
    updateBattleCamera(dt);
    if (battleSim.status === 'ended' && !endShown) {
      endShown = true;
      setAmbience(false);
      play(battleSim.getResult()?.winner === 0 ? 'win' : 'lose');
      const enemy = world.partyById(battleEnemyId);
      const result = battleSim.getResult();
      if (enemy && result) {
        const summary: AftermathSummary = applyBattleResult(world, enemy, result);
        battleHud.showEnd(summary);
      }
    }
    const cs = worldToScene(strategyCam.target.x, strategyCam.target.y);
    dayNight.update(battleMinutes, cs.x, cs.z);
    postfx.render();
    requestAnimationFrame(frame);
    return;
  }

  world.tickRealSeconds(dt);
  terrainView.update(t, strategyCam.camera.position, dayNight.day);
  for (const f of settlementViews.flags) f.update(t);
  partyView.update(world, world.interpolation, hud.selectedParty, world.visionRange(), t);
  strategyCam.groundY = world.terrain.worldHeight(strategyCam.target.x, strategyCam.target.y);
  strategyCam.apply();
  const cs = worldToScene(strategyCam.target.x, strategyCam.target.y);
  dayNight.update(world.clock.totalMinutes, cs.x, cs.z);
  if (now - lastLabels > 100) {
    lastLabels = now;
    hud.updateLabels(strategyCam.camera, appEl.clientWidth, appEl.clientHeight);
  }
  hud.updateStats(now);
  postfx.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

(window as unknown as { __kurd: unknown }).__kurd = {
  get world() {
    return world;
  },
  settings,
  setQuality: applyQuality,
  get fps() {
    return Math.round(settings.fps);
  },
  get pr() {
    return renderer.getPixelRatio();
  },
  openTrade: (id: number) => openTrade(id),
  openParley: (id: number) => openParley(id),
  selectSettlement: (id: number) => {
    hud.selectedSettlement = id;
    hud.selectedParty = null;
    hud.updatePanel();
  },
  selectParty: (id: number) => {
    hud.selectedParty = id;
    hud.selectedSettlement = null;
    hud.updatePanel();
  },
  setTime: (m: number) => {
    world.clock.totalMinutes = m;
  },
  setCamDistance: (d: number) => {
    strategyCam.distance = d;
    strategyCam.apply();
  },
  setCamTarget: (x: number, y: number) => strategyCam.centerOn(x, y),
  startBattle: (id?: number) => {
    const enemy = id !== undefined ? world.partyById(id) : world.parties.find((p) => p.kind === 'bandit');
    if (enemy) startBattle(enemy.id);
  },
};

console.log(`KurdCastle M8: ${world.settlements.length} settlements, ${world.parties.length} parties, player troops ${partySize(player)}`);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    /* offline cache optional */
  });
}
