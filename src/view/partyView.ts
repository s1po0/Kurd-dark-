import * as THREE from 'three';
import type { CampaignWorld } from '../campaign/world';
import { worldToScene } from './terrainMesh';
import { FACTIONS } from '../../data/factions';
import { troop } from '../../data/troops';
import { buildSoldierBody, buildSoldierKit, buildArcherBody, buildHorse } from './soldiers';
import { Flag } from './flags';
import { partyShowCap } from '../core/settings';

const MAX_INF = 420;
const MAX_ARCH = 260;
const MAX_KIT = 680;
const MAX_HORSE = 260;

export class PartyView {
  readonly group = new THREE.Group();
  private bodyInf: THREE.InstancedMesh;
  private bodyArch: THREE.InstancedMesh;
  private kit: THREE.InstancedMesh;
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

  constructor() {
    const std = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    this.bodyInf = new THREE.InstancedMesh(buildSoldierBody(), std(), MAX_INF);
    this.bodyArch = new THREE.InstancedMesh(buildArcherBody(), std(), MAX_ARCH);
    this.kit = new THREE.InstancedMesh(buildSoldierKit(), new THREE.MeshStandardMaterial({ roughness: 0.8 }), MAX_KIT);
    this.horse = new THREE.InstancedMesh(buildHorse(), std(), MAX_HORSE);
    for (const im of [this.bodyInf, this.bodyArch, this.kit, this.horse]) {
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

  update(world: CampaignWorld, alpha: number, selectedId: number | null, playerVision: number, t: number): void {
    let iInf = 0;
    let iArch = 0;
    let iKit = 0;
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

      let acc = 0;
      let stackIdx = 0;
      for (let k = 0; k < shown; k++) {
        while (stackIdx < p.troops.length - 1 && k >= acc + Math.min(p.troops[stackIdx].count, per)) {
          acc += Math.min(p.troops[stackIdx].count, per);
          stackIdx++;
        }
        const cat = troop(p.troops[stackIdx].troopId).category;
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
        if (archer) {
          if (iArch < MAX_ARCH) this.bodyArch.setMatrixAt(iArch++, this.m);
        } else if (iInf < MAX_INF) {
          this.bodyInf.setMatrixAt(iInf++, this.m);
        }
        if (iKit < MAX_KIT) {
          this.kit.setMatrixAt(iKit, this.m);
          this.kit.setColorAt(iKit, this.color);
          iKit++;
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
      }
    }

    if (selectedId === null || !world.partyById(selectedId)) this.ring.visible = false;
    this.bodyInf.count = iInf;
    this.bodyArch.count = iArch;
    this.kit.count = iKit;
    this.horse.count = iHorse;
    for (const im of [this.bodyInf, this.bodyArch, this.kit, this.horse]) {
      im.instanceMatrix.needsUpdate = true;
    }
    if (this.kit.instanceColor) this.kit.instanceColor.needsUpdate = true;
  }
}
