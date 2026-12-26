import * as THREE from 'three';
import { BattleSim, FIELD_SIZE, battleHeight } from '../battle/battleSim';
import { Biome } from '../core/types';
import { Rng } from '../core/rng';
import { buildSoldierBody, buildSoldierKit, buildArcherBody, buildHorse } from './soldiers';
import { mergeParts, cyl, cone, ico } from './geometry';
import { Flag } from './flags';
import { unitCapPerSide } from '../core/settings';

const RES = 97;

export class BattleView {
  readonly group = new THREE.Group();
  readonly terrainMesh: THREE.Mesh;
  private bodyInf: THREE.InstancedMesh;
  private bodyArch: THREE.InstancedMesh;
  private kit: THREE.InstancedMesh;
  private horse: THREE.InstancedMesh;
  private ring: THREE.Mesh;
  private flags: Flag[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pv = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private color = new THREE.Color();
  private sim: BattleSim;

  constructor(sim: BattleSim) {
    this.sim = sim;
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
    this.bodyInf = new THREE.InstancedMesh(buildSoldierBody(), std(), n);
    this.bodyArch = new THREE.InstancedMesh(buildArcherBody(), std(), n);
    this.kit = new THREE.InstancedMesh(buildSoldierKit(), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    this.horse = new THREE.InstancedMesh(buildHorse(), std(), n);
    for (const im of [this.bodyInf, this.bodyArch, this.kit, this.horse]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = true;
      im.count = 0;
      this.group.add(im);
    }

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

  update(t: number): void {
    const sim = this.sim;
    let iInf = 0;
    let iArch = 0;
    let iKit = 0;
    let iHorse = 0;
    const sideShown = [0, 0];
    const cap = unitCapPerSide();

    for (const u of sim.units) {
      if (sideShown[u.side] >= cap) continue;
      const y = sim.heightAt(u.x, u.z);
      const dead = u.state === 'dead';
      const mounted = u.category === 'cavalry' || u.category === 'horseArcher';
      const archer = u.category === 'archer' || u.category === 'horseArcher';

      if (dead && Math.abs(u.z) > FIELD_SIZE / 2 + 3) continue;
      sideShown[u.side]++;

      this.e.set(dead ? Math.PI / 2 : 0, u.facing, 0);
      this.q.setFromEuler(this.e);
      const baseY = dead ? y + 0.3 : y;

      if (mounted && !dead && iHorse < this.horse.instanceMatrix.count) {
        this.pv.set(u.x, y, u.z);
        this.sc.set(1, 1, 1);
        this.m.compose(this.pv, this.q, this.sc);
        this.horse.setMatrixAt(iHorse++, this.m);
      }
      const ry = mounted && !dead ? y + 0.92 : baseY;
      const rs = mounted && !dead ? 0.92 : 1;
      this.pv.set(u.x, ry, u.z);
      this.sc.set(rs, rs, rs);
      this.m.compose(this.pv, this.q, this.sc);
      if (archer) {
        if (iArch < this.bodyArch.instanceMatrix.count) this.bodyArch.setMatrixAt(iArch++, this.m);
      } else if (iInf < this.bodyInf.instanceMatrix.count) {
        this.bodyInf.setMatrixAt(iInf++, this.m);
      }
      if (iKit < this.kit.instanceMatrix.count) {
        this.kit.setMatrixAt(iKit, this.m);
        this.color.setHex(sim.forces[u.side].color);
        if (dead) this.color.multiplyScalar(0.55);
        this.kit.setColorAt(iKit, this.color);
        iKit++;
      }

      if (u.isPlayer && !dead) {
        this.ring.visible = true;
        this.ring.position.set(u.x, y + 0.1, u.z);
      }
    }
    if (sim.playerUnitId >= 0 && sim.units[sim.playerUnitId].state === 'dead') this.ring.visible = false;

    this.bodyInf.count = iInf;
    this.bodyArch.count = iArch;
    this.kit.count = iKit;
    this.horse.count = iHorse;
    for (const im of [this.bodyInf, this.bodyArch, this.kit, this.horse]) im.instanceMatrix.needsUpdate = true;
    if (this.kit.instanceColor) this.kit.instanceColor.needsUpdate = true;
    for (const f of this.flags) f.update(t);
  }

  dispose(): void {
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.group.removeFromParent();
  }
}
