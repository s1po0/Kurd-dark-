import * as THREE from 'three';
import type { Party } from '../core/types';
import type { CampaignWorld } from '../campaign/world';
import { worldToScene } from './terrainMesh';
import { FACTIONS } from '../../data/factions';
import { troop } from '../../data/troops';

const MAX_SOLDIERS = 640;
const PER_PARTY = 24;

export class PartyView {
  readonly group = new THREE.Group();
  private soldiers: THREE.InstancedMesh;
  private banners = new Map<number, THREE.Group>();
  private ring: THREE.Mesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private pv = new THREE.Vector3();
  private sc = new THREE.Vector3(1, 1, 1);
  private color = new THREE.Color();

  constructor() {
    const geo = new THREE.CapsuleGeometry(0.32, 0.75, 3, 6);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    this.soldiers = new THREE.InstancedMesh(geo, mat, MAX_SOLDIERS);
    this.soldiers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.soldiers.castShadow = true;
    this.soldiers.count = 0;
    this.group.add(this.soldiers);

    const ringGeo = new THREE.TorusGeometry(2.4, 0.12, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd76a });
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.group.add(this.ring);
  }

  update(world: CampaignWorld, alpha: number, selectedId: number | null, playerVision: number): void {
    let idx = 0;
    const player = world.playerParty;

    for (const p of world.parties) {
      const x = p.prevPos.x + (p.pos.x - p.prevPos.x) * alpha;
      const y = p.prevPos.y + (p.pos.y - p.prevPos.y) * alpha;

      const visible =
        p.kind === 'player' ||
        Math.hypot(x - player.pos.x, y - player.pos.y) <= playerVision;

      let banner = this.banners.get(p.id);
      if (!banner) {
        banner = this.makeBanner(p);
        this.banners.set(p.id, banner);
        this.group.add(banner);
      }
      banner.visible = visible;

      const sc = worldToScene(x, y);
      const groundY = world.terrain.worldHeight(x, y);
      banner.position.set(sc.x, groundY, sc.z);

      if (!visible) continue;

      const factionColor = p.kind === 'player' ? 0xe8dcc8 : FACTIONS[p.factionId]?.color ?? 0x888888;
      this.color.setHex(factionColor);

      let count = 0;
      for (const s of p.troops) count += s.count;
      const shown = Math.min(count, PER_PARTY);
      const cols = Math.ceil(Math.sqrt(shown));
      for (let k = 0; k < shown && idx < MAX_SOLDIERS; k++) {
        const row = Math.floor(k / cols);
        const col = k % cols;
        const ox = (col - (cols - 1) / 2) * 0.9;
        const oz = (row - (cols - 1) / 2) * 0.9;
        const isCav = this.stackIsCavalry(p, k);
        const scale = isCav ? 1.35 : 1;
        this.pv.set(sc.x + ox, groundY + 0.72 * scale, sc.z + oz);
        this.sc.set(scale, scale, scale);
        this.m.compose(this.pv, this.q, this.sc);
        this.soldiers.setMatrixAt(idx, this.m);
        this.soldiers.setColorAt(idx, this.color);
        idx++;
      }

      if (p.id === selectedId) {
        this.ring.visible = true;
        this.ring.position.set(sc.x, groundY + 0.15, sc.z);
      }
    }

    for (const [id, banner] of this.banners) {
      if (!world.partyById(id)) {
        this.group.remove(banner);
        this.banners.delete(id);
      }
    }

    if (selectedId === null || !world.partyById(selectedId)) this.ring.visible = false;
    this.soldiers.count = idx;
    this.soldiers.instanceMatrix.needsUpdate = true;
    if (this.soldiers.instanceColor) this.soldiers.instanceColor.needsUpdate = true;
  }

  private stackIsCavalry(p: Party, k: number): boolean {
    let acc = 0;
    const per = Math.max(1, Math.floor(PER_PARTY / Math.max(1, p.troops.length)));
    for (const s of p.troops) {
      acc += Math.min(s.count, per);
      if (k < acc) {
        const t = troop(s.troopId);
        return t.category === 'cavalry' || t.category === 'horseArcher';
      }
    }
    return false;
  }

  private makeBanner(p: Party): THREE.Group {
    const g = new THREE.Group();
    const color = p.kind === 'player' ? 0xe8dcc8 : FACTIONS[p.factionId]?.color ?? 0x888888;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5),
      new THREE.MeshStandardMaterial({ color: 0x4a3826 }),
    );
    pole.position.y = 1.3;
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.7),
      new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }),
    );
    flag.position.set(0.6, 2.2, 0);
    g.add(pole, flag);
    return g;
  }
}
