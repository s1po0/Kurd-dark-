import * as THREE from 'three';
import type { CampaignWorld } from '../campaign/world';
import { worldToScene } from './terrainMesh';
import { FACTIONS } from '../../data/factions';
import { troop } from '../../data/troops';
import { buildSpear, buildBow, buildHorse } from './soldiers';
import { Flag } from './flags';
import { partyShowCap } from '../core/settings';
import { loadCharacterBase, loadArmyAssets, HeroFigure, DEFAULT_APPEARANCE, HAIR_COLORS, SKIN_TONES, type CharacterBase, type ArmyAssets } from './characters';

const MAX_SOLDIER = 680;
const MAX_HORSE = 260;

export class PartyView {
  readonly group = new THREE.Group();
  private army: THREE.InstancedMesh | null = null;
  private armyAssets: ArmyAssets | null = null;
  private aState: THREE.InstancedBufferAttribute | null = null;
  private aPhase: THREE.InstancedBufferAttribute | null = null;
  private aTint: THREE.InstancedBufferAttribute | null = null;
  private spear: THREE.InstancedMesh;
  private bow: THREE.InstancedMesh;
  private horse: THREE.InstancedMesh;
  private ring: THREE.Mesh;
  private flags = new Map<number, { flag: Flag; pole: THREE.Mesh }>();
  private facing = new Map<number, number>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pv = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private color = new THREE.Color();
  private charBase: CharacterBase | null = null;
  private heroes = new Map<number, HeroFigure>();
  private lastT = 0;
  private playerAppearance = { ...DEFAULT_APPEARANCE };
  private playerHeroId = -1;

  constructor() {
    loadCharacterBase()
      .then((b) => {
        this.charBase = b;
        return loadArmyAssets(b);
      })
      .then((a) => this.initArmy(a))
      .catch(() => {
        this.charBase = null;
      });
    const std = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    this.spear = new THREE.InstancedMesh(buildSpear(), std(), MAX_SOLDIER);
    this.bow = new THREE.InstancedMesh(buildBow(), std(), MAX_SOLDIER);
    this.horse = new THREE.InstancedMesh(buildHorse(), std(), MAX_HORSE);
    for (const im of [this.spear, this.bow, this.horse]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = true;
      im.count = 0;
      this.group.add(im);
    }

    const ringGeo = new THREE.TorusGeometry(2.6, 0.1, 8, 40);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd76a }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.group.add(this.ring);
  }

  setPlayerAppearance(a: typeof DEFAULT_APPEARANCE): void {
    this.playerAppearance = { ...a };
    const h = this.heroes.get(this.playerHeroId);
    if (h) h.setAppearance(this.playerAppearance);
  }

  private initArmy(a: ArmyAssets): void {
    const geo = a.geometry.clone();
    this.aState = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SOLDIER), 1);
    this.aPhase = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SOLDIER), 1);
    this.aTint = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SOLDIER * 3), 3);
    this.aState.setUsage(THREE.DynamicDrawUsage);
    this.aTint.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aState', this.aState);
    geo.setAttribute('aPhase', this.aPhase);
    geo.setAttribute('aTint', this.aTint);
    this.army = new THREE.InstancedMesh(geo, a.materials, MAX_SOLDIER);
    this.army.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.army.frustumCulled = false;
    this.army.count = 0;
    this.group.add(this.army);
    this.armyAssets = a;
  }

  dispose(): void {
    for (const h of this.heroes.values()) h.dispose();
    this.heroes.clear();
    if (this.armyAssets) this.armyAssets.uniforms.uVat.value.dispose();
    if (this.army) this.army.geometry.dispose();
    this.spear.geometry.dispose();
    this.bow.geometry.dispose();
    this.horse.geometry.dispose();
    this.group.removeFromParent();
  }

  update(world: CampaignWorld, alpha: number, selectedId: number | null, playerVision: number, t: number): void {
    const dt = Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    if (this.armyAssets) this.armyAssets.uniforms.uTime.value = t;
    let iArmy = 0;
    let iSpear = 0;
    let iBow = 0;
    let iHorse = 0;
    const player = world.playerParty;

    for (const p of world.parties) {
      const x = p.prevPos.x + (p.pos.x - p.prevPos.x) * alpha;
      const y = p.prevPos.y + (p.pos.y - p.prevPos.y) * alpha;
      const dx = p.pos.x - p.prevPos.x;
      const dy = p.pos.y - p.prevPos.y;
      if (Math.hypot(dx, dy) > 0.001) this.facing.set(p.id, Math.atan2(dx, dy));
      const yaw = this.facing.get(p.id) ?? 0;

      const visible = p.kind === 'player' || Math.hypot(x - player.pos.x, y - player.pos.y) <= playerVision;

      let entry = this.flags.get(p.id);
      if (!entry) {
        const color = p.kind === 'player' ? 0x9a3b3b : FACTIONS[p.factionId]?.color ?? 0x888888;
        const flag = new Flag(color, 1.2, 0.75, p.id * 1.7);
        flag.mesh.position.set(0.65, 2.55, 0);
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 3, 5),
          new THREE.MeshStandardMaterial({ color: 0x4a3826 }),
        );
        pole.position.y = 1.5;
        this.group.add(flag.mesh, pole);
        entry = { flag, pole };
        this.flags.set(p.id, entry);
      }
      const sc = worldToScene(x, y);
      const groundY = world.terrain.worldHeight(x, y);
      entry.flag.mesh.position.set(sc.x + 0.65, groundY + 2.55, sc.z);
      entry.pole.position.set(sc.x, groundY + 1.5, sc.z);
      entry.flag.mesh.visible = visible;
      entry.pole.visible = visible;
      if (visible) entry.flag.update(t);

      const existingHero = this.heroes.get(p.id);
      if (existingHero) existingHero.group.visible = visible;
      if (!visible) continue;

      const factionColor = p.kind === 'player' ? 0x9a3b3b : FACTIONS[p.factionId]?.color ?? 0x888888;
      this.color.setHex(factionColor);
      this.e.set(0, yaw, 0);
      this.q.setFromEuler(this.e);

      let count = 0;
      for (const s of p.troops) count += s.count;
      const shown = Math.min(count, partyShowCap());
      const cols = Math.ceil(Math.sqrt(shown));
      const per = Math.max(1, Math.floor(partyShowCap() / Math.max(1, p.troops.length)));

      if (this.charBase && (p.kind === 'player' || p.kind === 'lord') && (this.heroes.has(p.id) || this.heroes.size < 4)) {
        if (!this.heroes.has(p.id)) {
          const a =
            p.kind === 'player'
              ? { ...this.playerAppearance }
              : {
                  ...DEFAULT_APPEARANCE,
                  muscle: 0.4 + ((p.id * 37) % 40) / 100,
                  hairColor: (p.id * 13) % HAIR_COLORS.length,
                  skin: (p.id * 7) % SKIN_TONES.length,
                };
          const h = new HeroFigure(this.charBase, a, true, p.id);
          this.group.add(h.group);
          this.heroes.set(p.id, h);
          if (p.kind === 'player') this.playerHeroId = p.id;
        }
      }
      const hero = this.heroes.get(p.id);
      if (hero) {
        const hx = sc.x - ((cols - 1) / 2) * 1.0;
        const hz = sc.z - ((cols - 1) / 2) * 1.0;
        hero.group.position.set(hx, groundY, hz);
        hero.group.rotation.y = yaw;
        hero.update(t, dt, Math.hypot(dx, dy) > 0.001 ? 1 : 0);
      }

      let acc = 0;
      let stackIdx = 0;
      for (let k = 0; k < shown; k++) {
        while (stackIdx < p.troops.length - 1 && k >= acc + Math.min(p.troops[stackIdx].count, per)) {
          acc += Math.min(p.troops[stackIdx].count, per);
          stackIdx++;
        }
        const cat = troop(p.troops[stackIdx].troopId).category;
        if (hero && k === 0) continue;
        const row = Math.floor(k / cols);
        const col = k % cols;
        const ox = (col - (cols - 1) / 2) * 1.0;
        const oz = (row - (cols - 1) / 2) * 1.0;
        const px = sc.x + ox;
        const pz = sc.z + oz;
        const mounted = cat === 'cavalry' || cat === 'horseArcher';
        const archer = cat === 'archer' || cat === 'horseArcher';

        if (mounted && iHorse < MAX_HORSE) {
          this.pv.set(px, groundY, pz);
          this.sc.set(1, 1, 1);
          this.m.compose(this.pv, this.q, this.sc);
          this.horse.setMatrixAt(iHorse++, this.m);
        }
        const riderY = mounted ? groundY + 0.92 : groundY;
        const riderScale = mounted ? 0.92 : 1;
        this.pv.set(px, riderY, pz);
        this.sc.set(riderScale, riderScale, riderScale);
        this.m.compose(this.pv, this.q, this.sc);
        if (this.army && this.aState && this.aPhase && this.aTint && iArmy < MAX_SOLDIER) {
          this.army.setMatrixAt(iArmy, this.m);
          this.aState.setX(iArmy, Math.hypot(dx, dy) > 0.001 ? 0 : 2);
          this.aPhase.setX(iArmy, (k * 0.37 + p.id * 0.13) % 1);
          this.aTint.setXYZ(iArmy, this.color.r, this.color.g, this.color.b);
          iArmy++;
        }
        if (archer) {
          if (iBow < MAX_SOLDIER) this.bow.setMatrixAt(iBow++, this.m);
        } else if (iSpear < MAX_SOLDIER) {
          this.spear.setMatrixAt(iSpear++, this.m);
        }
      }

      if (p.id === selectedId) {
        this.ring.visible = true;
        this.ring.position.set(sc.x, groundY + 0.12, sc.z);
      }
    }

    for (const [id, entry] of this.flags) {
      if (!world.partyById(id)) {
        this.group.remove(entry.flag.mesh, entry.pole);
        this.flags.delete(id);
        this.facing.delete(id);
        const h = this.heroes.get(id);
        if (h) {
          h.dispose();
          this.heroes.delete(id);
        }
      }
    }

    if (selectedId === null || !world.partyById(selectedId)) this.ring.visible = false;
    if (this.army) this.army.count = iArmy;
    this.spear.count = iSpear;
    this.bow.count = iBow;
    this.horse.count = iHorse;
    for (const im of [this.spear, this.bow, this.horse]) {
      im.instanceMatrix.needsUpdate = true;
    }
    if (this.army) this.army.instanceMatrix.needsUpdate = true;
    if (this.aState) this.aState.needsUpdate = true;
    if (this.aPhase) this.aPhase.needsUpdate = true;
    if (this.aTint) this.aTint.needsUpdate = true;
  }
}
