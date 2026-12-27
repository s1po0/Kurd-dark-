import * as THREE from 'three';
import { BattleSim, FIELD_SIZE, battleHeight, type HeroWeapon } from '../battle/battleSim';
import { Biome } from '../core/types';
import { Rng } from '../core/rng';
import { buildSpear, buildBow, buildHorse, buildSoldierBody, buildSoldierKit, buildArcherBody } from './soldiers';
import { mergeParts, box, cyl, cone, ico } from './geometry';
import { Flag } from './flags';
import { unitCapPerSide } from '../core/settings';
import { loadCharacterBase, loadArmyAssets, HeroFigure, DEFAULT_APPEARANCE, type CharacterBase, type ArmyAssets, type Appearance } from './characters';

const RES = 97;

export class BattleView {
  readonly group = new THREE.Group();
  readonly terrainMesh: THREE.Mesh;
  private army: THREE.InstancedMesh | null = null;
  private armyAssets: ArmyAssets | null = null;
  private aState: THREE.InstancedBufferAttribute | null = null;
  private aPhase: THREE.InstancedBufferAttribute | null = null;
  private aTint: THREE.InstancedBufferAttribute | null = null;
  private spear: THREE.InstancedMesh;
  private bow: THREE.InstancedMesh;
  private horse: THREE.InstancedMesh;
  /** Drawn positions, eased toward the 10 Hz sim so motion is smooth. */
  private drawn = new Map<number, { x: number; z: number; moved: number }>();
  /** Simple figures shown until (or unless) the character models load. */
  private fallback: THREE.InstancedMesh[] = [];
  /** Task 1: fallback soldiers are always visible until the army assets load. */
  private fallbackActive = true;
  /** Time until which a struck unit is drawn white. */
  private flash = new Map<number, number>();
  readonly heroPosition = new THREE.Vector3();
  private weapon: HeroWeapon = 'sword';
  private weaponMeshes = new Map<HeroWeapon, THREE.Mesh>();
  private ring: THREE.Mesh;
  private flags: Flag[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pv = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private color = new THREE.Color();
  private sim: BattleSim;
  private charBase: CharacterBase | null = null;
  private hero: HeroFigure | null = null;
  private lastT = 0;
  private atkPhase = 0;

  constructor(sim: BattleSim, private appearance: Appearance = DEFAULT_APPEARANCE) {
    this.sim = sim;
    loadCharacterBase()
      .then((b) => {
        this.charBase = b;
        return loadArmyAssets(b);
      })
      .then((a) => this.initArmy(a))
      .catch((e) => {
        console.warn('army assets failed to load', e);
      });
    const rng = new Rng(sim.seed ^ 0x5151);
    const step = FIELD_SIZE / (RES - 1);
    const positions = new Float32Array(RES * RES * 3);
    const colors = new Float32Array(RES * RES * 3);
    const indices: number[] = [];
    const base = new THREE.Color(
      sim.biome === Biome.Forest ? 0x4e6238 : sim.biome === Biome.Hills ? 0x7c7a4e : sim.biome === Biome.Mountains ? 0x8b8378 : sim.biome === Biome.Farmland ? 0x97934f : 0x77894a,
    );
    const tmp = new THREE.Color();
    for (let gy = 0; gy < RES; gy++) {
      for (let gx = 0; gx < RES; gx++) {
        const i = gy * RES + gx;
        const x = gx * step - FIELD_SIZE / 2;
        const z = gy * step - FIELD_SIZE / 2;
        const h = battleHeight(x, z, sim.seed, sim.biome);
        positions[i * 3] = x;
        positions[i * 3 + 1] = h;
        positions[i * 3 + 2] = z;
        tmp.copy(base).multiplyScalar(0.9 + rng.next() * 0.2);
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
    }
    for (let gy = 0; gy < RES - 1; gy++) {
      for (let gx = 0; gx < RES - 1; gx++) {
        const a = gy * RES + gx;
        indices.push(a, a + RES, a + 1, a + 1, a + RES, a + RES + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    this.terrainMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);

    if (sim.biome === Biome.Forest || sim.biome === Biome.Plains) {
      const treeGeo = sim.biome === Biome.Forest
        ? mergeParts([cyl(0.13, 0.2, 1.3, 6, 0, 0.65, 0, 0x5a4632), cone(1.35, 1.7, 7, 0, 2, 0, 0x2f4d2a), cone(1.05, 1.5, 7, 0, 2.95, 0, 0x37592f), cone(0.72, 1.3, 7, 0, 3.85, 0, 0x406636)])
        : mergeParts([cyl(0.15, 0.24, 1.7, 6, 0, 0.85, 0, 0x5f4a34), ico(1.25, 0, 0, 2.7, 0, 0x4a7038), ico(0.95, 0, 0.65, 3.15, 0.3, 0x557d40)]);
      const n = sim.biome === Biome.Forest ? 90 : 14;
      const trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), n);
      for (let k = 0; k < n; k++) {
        const x = rng.range(-58, 58);
        const z = rng.range(-58, 58);
        if (Math.abs(z) < 20 && Math.abs(x) < 25) { continue; }
        const s = 0.8 + rng.next() * 0.7;
        this.pv.set(x, battleHeight(x, z, sim.seed, sim.biome) - 0.1, z);
        this.sc.set(s, s, s);
        this.q.setFromEuler(new THREE.Euler(0, rng.next() * 6.28, 0));
        this.m.compose(this.pv, this.q, this.sc);
        trees.setMatrixAt(k, this.m);
      }
      trees.castShadow = true;
      this.group.add(trees);
    }

    this.addMountains(rng);

    const grassy = sim.biome === Biome.Plains || sim.biome === Biome.Farmland || sim.biome === Biome.Hills;
    const rocky = sim.biome === Biome.Hills || sim.biome === Biome.Mountains || sim.biome === Biome.Snow;
    if (grassy || rocky) {
      const grassGeo = mergeParts([
        cone(0.06, 0.42, 4, -0.06, 0.2, 0, 0x6d8040),
        cone(0.05, 0.36, 4, 0.07, 0.17, 0.04, 0x7a8c48),
        cone(0.05, 0.3, 4, 0, 0.14, -0.07, 0x647a3c),
      ]);
      const gn = grassy ? 420 : 140;
      const grass = new THREE.InstancedMesh(grassGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), gn);
      for (let k = 0; k < gn; k++) {
        const x = rng.range(-58, 58);
        const z = rng.range(-58, 58);
        const s = 0.7 + rng.next() * 0.9;
        this.pv.set(x, battleHeight(x, z, sim.seed, sim.biome), z);
        this.sc.set(s, s, s);
        this.q.setFromEuler(new THREE.Euler(0, rng.next() * 6.28, 0));
        this.m.compose(this.pv, this.q, this.sc);
        grass.setMatrixAt(k, this.m);
      }
      this.group.add(grass);
    }
    if (rocky) {
      const rn = 70;
      const rocks = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(0.7, 0),
        new THREE.MeshStandardMaterial({ color: 0x7d776c, roughness: 1 }),
        rn,
      );
      for (let k = 0; k < rn; k++) {
        const x = rng.range(-58, 58);
        const z = rng.range(-58, 58);
        const s = 0.3 + rng.next() * 0.9;
        this.pv.set(x, battleHeight(x, z, sim.seed, sim.biome) + 0.05, z);
        this.sc.set(s, s * (0.5 + rng.next() * 0.7), s);
        this.q.setFromEuler(new THREE.Euler(rng.next() * 0.4, rng.next() * 6.28, rng.next() * 0.4));
        this.m.compose(this.pv, this.q, this.sc);
        rocks.setMatrixAt(k, this.m);
      }
      rocks.castShadow = true;
      this.group.add(rocks);
    }

    const n = sim.units.length;
    const std = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    this.spear = new THREE.InstancedMesh(buildSpear(), std(), n);
    this.bow = new THREE.InstancedMesh(buildBow(), std(), n);
    this.horse = new THREE.InstancedMesh(buildHorse(), std(), n);
    for (const im of [this.spear, this.bow, this.horse]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = true;
      im.count = 0;
      this.group.add(im);
    }

    this.fallback = [buildSoldierBody(), buildSoldierKit(), buildArcherBody()].map((g) => {
      const im = new THREE.InstancedMesh(g, std(), n);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = true;
      im.frustumCulled = false;
      im.count = 0;
      this.group.add(im);
      return im;
    });
    const start = sim.units[sim.playerUnitId];
    if (start) this.heroPosition.set(start.x, sim.heightAt(start.x, start.z), start.z);

    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.07, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd76a }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.group.add(this.ring);

    for (const side of [0, 1] as const) {
      const flag = new Flag(sim.forces[side].color, 2.2, 1.3, side * 2.4);
      flag.mesh.position.set(side === 0 ? -8 : 8, 4.6, side === 0 ? -52 : 52);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 5, 6),
        new THREE.MeshStandardMaterial({ color: 0x4a3826 }),
      );
      pole.position.set(side === 0 ? -8 : 8, 2.5, side === 0 ? -52 : 52);
      this.group.add(flag.mesh, pole);
      this.flags.push(flag);
    }
  }

  private initArmy(a: ArmyAssets): void {
    const n = this.sim.units.length;
    const geo = a.geometry.clone();
    this.aState = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.aPhase = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.aTint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.aState.setUsage(THREE.DynamicDrawUsage);
    this.aTint.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aState', this.aState);
    geo.setAttribute('aPhase', this.aPhase);
    geo.setAttribute('aTint', this.aTint);
    this.army = new THREE.InstancedMesh(geo, a.materials, n);
    this.army.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.army.frustumCulled = false;
    this.army.count = 0;
    this.group.add(this.army);
    this.armyAssets = a;
    for (let i = 0; i < n; i++) this.aPhase.setX(i, (i * 0.618) % 1);
    this.aPhase.needsUpdate = true;
    this.fallbackActive = false;
    for (const im of this.fallback) {
      im.count = 0;
      im.visible = false;
    }
  }

  /** A ring of snow-capped Zagros peaks around the field. */
  private addMountains(rng: Rng): void {
    const peak = mergeParts([cone(1, 1, 7, 0, 0.5, 0, 0x6f6a62), cone(0.32, 0.32, 7, 0, 0.845, 0, 0xe8ecef)]);
    const n = 34;
    const ring = new THREE.InstancedMesh(peak, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), n);
    for (let k = 0; k < n; k++) {
      const angle = (k / n) * Math.PI * 2 + rng.range(-0.08, 0.08);
      const r = rng.range(150, 210);
      const h = rng.range(22, 55);
      this.pv.set(Math.sin(angle) * r, -3, Math.cos(angle) * r);
      this.sc.set(h * rng.range(1, 1.7), h, h * rng.range(1, 1.7));
      this.q.setFromEuler(new THREE.Euler(0, rng.next() * 6.28, 0));
      this.m.compose(this.pv, this.q, this.sc);
      ring.setMatrixAt(k, this.m);
    }
    this.group.add(ring);
  }

  setWeapon(w: HeroWeapon): void {
    this.weapon = w;
    for (const [id, mesh] of this.weaponMeshes) mesh.visible = id === w;
  }

  private addWeapons(hero: HeroFigure): void {
    const sword = mergeParts([
      box(0.06, 0.8, 0.02, 0.32, 1.25, 0.12, 0xc3cad3),
      box(0.22, 0.04, 0.05, 0.32, 0.84, 0.12, 0x8a6a2f),
      box(0.05, 0.18, 0.05, 0.32, 0.74, 0.12, 0x4a3a2c),
    ]);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.4 });
    for (const [id, geo] of [['sword', sword], ['spear', buildSpear()], ['bow', buildBow()]] as const) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.visible = id === this.weapon;
      hero.group.add(mesh);
      this.weaponMeshes.set(id, mesh);
    }
  }

  hitFlash(id: number): void {
    this.flash.set(id, this.lastT + 0.14);
  }

  update(t: number): void {
    const sim = this.sim;
    const dt = Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    if (this.armyAssets) this.armyAssets.uniforms.uTime.value = t;
    if (this.charBase && !this.hero) {
      this.hero = new HeroFigure(this.charBase, this.appearance, true, 3);
      this.addWeapons(this.hero);
      this.group.add(this.hero.group);
    }
    let iArmy = 0;
    let iSpear = 0;
    let iBow = 0;
    let iHorse = 0;
    const fb = [0, 0, 0];
    const sideShown = [0, 0];
    const cap = unitCapPerSide();

    for (const u of sim.units) {
      if (sideShown[u.side] >= cap) continue;
      let d = this.drawn.get(u.id);
      if (!d) this.drawn.set(u.id, (d = { x: u.x, z: u.z, moved: -1 }));
      if (Math.hypot(u.x - d.x, u.z - d.z) > 0.02) d.moved = t;
      const ease = Math.min(1, dt * 14);
      d.x += (u.x - d.x) * ease;
      d.z += (u.z - d.z) * ease;
      const moving = t - d.moved < 0.2;
      const y = sim.heightAt(d.x, d.z);
      const dead = u.state === 'dead';
      const mounted = u.category === 'cavalry' || u.category === 'horseArcher';
      const archer = u.category === 'archer' || u.category === 'horseArcher';

      if (dead && Math.abs(u.z) > FIELD_SIZE / 2 + 3) continue;
      sideShown[u.side]++;

      this.e.set(dead ? Math.PI / 2 : 0, u.facing, 0);
      this.q.setFromEuler(this.e);
      const baseY = dead ? y + 0.3 : y;

      if (mounted && !dead && iHorse < this.horse.instanceMatrix.count) {
        this.pv.set(d.x, y, u.z);
        this.sc.set(1, 1, 1);
        this.m.compose(this.pv, this.q, this.sc);
        this.horse.setMatrixAt(iHorse++, this.m);
      }
      const ry = mounted && !dead ? y + 0.92 : baseY;
      const rs = mounted && !dead ? 0.92 : 1;
      const heroPlayer = u.isPlayer && this.hero !== null && !dead;
      if (heroPlayer && this.hero) {
        const moved = moving ? 1 : 0;
        const inp = sim.playerInput;
        this.atkPhase = inp.attack ? (this.atkPhase + dt * 2.4) % 1 : 0;
        this.hero.group.position.set(d.x, ry, d.z);
        this.hero.group.rotation.y = u.facing;
        this.hero.group.visible = true;
        this.hero.update(t, dt, moved, this.atkPhase, inp.block ? 1 : 0);
      }
      if (!heroPlayer) {
        this.pv.set(d.x, ry, u.z);
        this.sc.set(rs, rs, rs);
        this.m.compose(this.pv, this.q, this.sc);
        if (this.army && this.aState && this.aTint && iArmy < this.army.instanceMatrix.count) {
          const tgt = u.target >= 0 ? sim.units[u.target] : null;
          const engaged = !dead && tgt && tgt.state !== 'dead' && Math.hypot(tgt.x - u.x, tgt.z - u.z) < 2.4;
          this.army.setMatrixAt(iArmy, this.m);
          this.aState.setX(iArmy, dead ? 2 : engaged ? 1 : moving ? 0 : 2);
          this.color.setHex(sim.forces[u.side].color);
          if (dead) this.color.multiplyScalar(0.55);
          else if ((this.flash.get(u.id) ?? 0) > t) this.color.setRGB(3, 3, 3);
          this.aTint.setXYZ(iArmy, this.color.r, this.color.g, this.color.b);
          iArmy++;
        } else if (this.fallbackActive) {
          this.color.setHex(sim.forces[u.side].color);
          if (dead) this.color.multiplyScalar(0.55);
          else if ((this.flash.get(u.id) ?? 0) > t) this.color.setRGB(3, 3, 3);
          if (archer) {
            this.fallback[2].setColorAt(fb[2], this.color);
            this.fallback[2].setMatrixAt(fb[2]++, this.m);
          } else this.fallback[0].setMatrixAt(fb[0]++, this.m);
          this.fallback[1].setColorAt(fb[1], this.color);
          this.fallback[1].setMatrixAt(fb[1]++, this.m);
        }
        if (!this.fallbackActive) {
          if (archer) {
            if (iBow < this.bow.instanceMatrix.count) this.bow.setMatrixAt(iBow++, this.m);
          } else if (iSpear < this.spear.instanceMatrix.count) {
            this.spear.setMatrixAt(iSpear++, this.m);
          }
        }
      }

      if (u.isPlayer) this.heroPosition.set(d.x, y, d.z);
      if (u.isPlayer && !dead) {
        this.ring.visible = true;
        this.ring.position.set(d.x, y + 0.1, d.z);
      }
    }
    if (this.hero && sim.units[sim.playerUnitId].state === 'dead') this.hero.group.visible = false;
    if (sim.playerUnitId >= 0 && sim.units[sim.playerUnitId].state === 'dead') this.ring.visible = false;

    if (this.army) this.army.count = iArmy;
    this.fallback.forEach((im, k) => {
      im.count = fb[k];
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });
    this.spear.count = iSpear;
    this.bow.count = iBow;
    this.horse.count = iHorse;
    for (const im of [this.spear, this.bow, this.horse]) im.instanceMatrix.needsUpdate = true;
    if (this.army) this.army.instanceMatrix.needsUpdate = true;
    if (this.aState) this.aState.needsUpdate = true;
    if (this.aTint) this.aTint.needsUpdate = true;
    for (const f of this.flags) f.update(t);
  }

  dispose(): void {
    if (this.hero) this.hero.dispose();
    if (this.armyAssets) this.armyAssets.uniforms.uVat.value.dispose();
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.group.removeFromParent();
  }
}
