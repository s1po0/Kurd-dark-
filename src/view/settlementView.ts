import * as THREE from 'three';
import type { Settlement } from '../core/types';
import { Terrain } from '../campaign/terrain';
import { worldToScene } from './terrainMesh';
import { FACTIONS } from '../../data/factions';

export interface SettlementView {
  group: THREE.Group;
  settlement: Settlement;
}

function hut(w: number, h: number, d: number, wallColor: number, roofColor: number): THREE.Group {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: wallColor, roughness: 1 }),
  );
  walls.position.y = h / 2;
  walls.castShadow = true;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.8, 4),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 1 }),
  );
  roof.position.y = h + h * 0.4;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(walls, roof);
  return g;
}

function tower(r: number, h: number, color: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r * 1.1, h, 8),
    new THREE.MeshStandardMaterial({ color, roughness: 1 }),
  );
  body.position.y = h / 2;
  body.castShadow = true;
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(r * 1.25, h * 0.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b4a3a, roughness: 1 }),
  );
  cap.position.y = h + h * 0.2;
  cap.castShadow = true;
  g.add(body, cap);
  return g;
}

function wall(w: number, h: number, d: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 1 }),
  );
  mesh.position.y = h / 2;
  mesh.castShadow = true;
  return mesh;
}

function banner(color: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, height, 5),
    new THREE.MeshStandardMaterial({ color: 0x4a3826 }),
  );
  pole.position.y = height / 2;
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 0.9),
    new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  flag.position.set(0.75, height - 0.55, 0);
  g.add(pole, flag);
  return g;
}

export function buildSettlementViews(settlements: Settlement[], terrain: Terrain): SettlementView[] {
  return settlements.map((s) => {
    const group = new THREE.Group();
    const color = FACTIONS[s.factionId]?.color ?? 0x888888;
    const stone = 0x9a8f7a;
    const wood = 0x8a6f4d;
    const roof = 0x7a4a32;

    if (s.kind === 'village') {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const h = hut(1.6, 1.2, 1.6, wood, roof);
        h.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6);
        h.rotation.y = a;
        group.add(h);
      }
      const b = banner(color, 3.2);
      group.add(b);
    } else if (s.kind === 'castle') {
      const size = 7;
      const keep = hut(3.4, 4.2, 3.4, stone, 0x5a5a62);
      group.add(keep);
      const walls: [number, number, number, number, number][] = [
        [size * 2, 2.4, 0.7, 0, -size],
        [size * 2, 2.4, 0.7, 0, size],
        [0.7, 2.4, size * 2, -size, 0],
        [0.7, 2.4, size * 2, size, 0],
      ];
      for (const [w, h, d, x, z] of walls) {
        const wm = wall(w, h, d, stone);
        wm.position.x = x;
        wm.position.z = z;
        group.add(wm);
      }
      for (const [x, z] of [[-size, -size], [size, -size], [-size, size], [size, size]]) {
        const t = tower(1.1, 4.4, stone);
        t.position.set(x, 0, z);
        group.add(t);
      }
      const b = banner(color, 6);
      b.position.y = 4.2;
      group.add(b);
    } else {
      const size = 9;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const r = 3 + (i % 3) * 1.6;
        const h = hut(1.8 + (i % 2) * 0.6, 1.6 + (i % 3) * 0.5, 1.8, i % 2 ? stone : wood, roof);
        h.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        h.rotation.y = a + 0.4;
        group.add(h);
      }
      const hall = hut(3.6, 3, 3.6, stone, 0x5a5a62);
      group.add(hall);
      const walls: [number, number, number, number, number][] = [
        [size * 2, 2.8, 0.8, 0, -size],
        [size * 2, 2.8, 0.8, 0, size],
        [0.8, 2.8, size * 2, -size, 0],
        [0.8, 2.8, size * 2, size, 0],
      ];
      for (const [w, h, d, x, z] of walls) {
        const wm = wall(w, h, d, stone);
        wm.position.x = x;
        wm.position.z = z;
        group.add(wm);
      }
      for (const [x, z] of [[-size, -size], [size, -size], [-size, size], [size, size]]) {
        const t = tower(1.2, 5, stone);
        t.position.set(x, 0, z);
        group.add(t);
      }
      const b = banner(color, 7);
      b.position.y = 3;
      group.add(b);
    }

    const sc = worldToScene(s.pos.x, s.pos.y);
    group.position.set(sc.x, terrain.worldHeight(s.pos.x, s.pos.y), sc.z);
    return { group, settlement: s };
  });
}
