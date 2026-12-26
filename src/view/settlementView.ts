import * as THREE from 'three';
import type { Settlement } from '../core/types';
import { Terrain } from '../campaign/terrain';
import { worldToScene } from './terrainMesh';
import { FACTIONS } from '../../data/factions';
import { box, cyl, cone, gableRoof, mergeParts } from './geometry';
import { Flag } from './flags';

export interface SettlementViews {
  groups: THREE.Group[];
  flags: Flag[];
}

const STONE = 0x9a8f7a;
const STONE_DARK = 0x7d7464;
const PLASTER = 0xd8cbb0;
const WOOD = 0x8a6f4d;
const BEAM = 0x4a3826;
const ROOF = 0x7a4a32;
const ROOF_DARK = 0x5f3a28;
const DOOR = 0x3a2c1e;

function house(w: number, h: number, d: number, plaster: boolean, roofHex: number): THREE.BufferGeometry {
  const parts = [
    box(w, h * 0.3, d, 0, h * 0.15, 0, STONE_DARK),
    box(w * 0.96, h * 0.7, d * 0.96, 0, h * 0.3 + h * 0.35, 0, plaster ? PLASTER : WOOD),
    box(0.09, h * 0.7, 0.09, -w * 0.44, h * 0.65, -d * 0.44, BEAM),
    box(0.09, h * 0.7, 0.09, w * 0.44, h * 0.65, -d * 0.44, BEAM),
    box(0.09, h * 0.7, 0.09, -w * 0.44, h * 0.65, d * 0.44, BEAM),
    box(0.09, h * 0.7, 0.09, w * 0.44, h * 0.65, d * 0.44, BEAM),
    box(w * 0.98, 0.08, 0.08, 0, h * 0.62, d * 0.47, BEAM),
    box(w * 0.98, 0.08, 0.08, 0, h * 0.62, -d * 0.47, BEAM),
    gableRoof(w + 0.5, d + 0.5, h * 0.55, roofHex).translate(0, h, 0),
    box(0.5, 0.85, 0.07, 0, 0.45, d * 0.48 + 0.02, DOOR),
    box(0.28, 0.3, 0.06, -w * 0.26, h * 0.62, d * 0.48 + 0.02, 0x2a2418),
    box(0.28, 0.3, 0.06, w * 0.26, h * 0.62, d * 0.48 + 0.02, 0x2a2418),
  ];
  return mergeParts(parts);
}

function crenellatedWall(w: number, h: number, d: number, hex: number): THREE.BufferGeometry {
  const parts = [box(w, h, d, 0, h / 2, 0, hex)];
  const alongX = w >= d;
  const len = alongX ? w : d;
  const n = Math.floor(len / 1.3);
  for (let i = 0; i <= n; i++) {
    const t = -len / 2 + (i / n) * len;
    parts.push(alongX
      ? box(0.65, 0.5, d + 0.06, t, h + 0.25, 0, hex)
      : box(w + 0.06, 0.5, 0.65, 0, h + 0.25, t, hex));
  }
  return mergeParts(parts);
}

function tower(r: number, h: number, roofed: boolean): THREE.BufferGeometry {
  const parts = [
    cyl(r, r * 1.15, h, 10, 0, h / 2, 0, STONE),
    cyl(r * 1.12, r * 1.12, 0.35, 10, 0, h + 0.17, 0, STONE_DARK),
  ];
  if (roofed) {
    parts.push(cone(r * 1.25, h * 0.38, 10, 0, h + 0.35 + h * 0.19, 0, ROOF_DARK));
  } else {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      parts.push(box(0.5, 0.45, 0.3, Math.cos(a) * r * 1.05, h + 0.55, Math.sin(a) * r * 1.05, STONE, -a));
    }
  }
  return mergeParts(parts);
}

function well(): THREE.BufferGeometry {
  return mergeParts([
    cyl(0.55, 0.6, 0.7, 8, 0, 0.35, 0, STONE_DARK),
    box(0.08, 1.1, 0.08, -0.5, 0.9, 0, BEAM),
    box(0.08, 1.1, 0.08, 0.5, 0.9, 0, BEAM),
    gableRoof(1.4, 1.0, 0.5, ROOF).translate(0, 1.45, 0),
  ]);
}

export function buildSettlementViews(settlements: Settlement[], terrain: Terrain): SettlementViews {
  const groups: THREE.Group[] = [];
  const flags: Flag[] = [];
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });

  for (const s of settlements) {
    const group = new THREE.Group();
    const color = FACTIONS[s.factionId]?.color ?? 0x888888;

    const addGeo = (g: THREE.BufferGeometry, x: number, z: number, ry = 0) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(x, 0, z);
      mesh.rotation.y = ry;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    if (s.kind === 'village') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const r = 3 + (i % 2) * 1.2;
        addGeo(house(1.9, 1.5 + (i % 3) * 0.25, 1.7, i % 2 === 0, i % 3 === 0 ? ROOF_DARK : ROOF), Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2);
      }
      addGeo(well(), 0, 0);
      addGeo(cyl(0.7, 0.8, 0.9, 8, 0, 0, 0, 0xc9a94f), 4.8, 1.5);
      addGeo(cyl(0.6, 0.7, 0.8, 8, 0, 0, 0, 0xbfa045), 5.4, 2.6);
      const flag = new Flag(color, 1.5, 0.95, s.id * 2.1);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 5), new THREE.MeshStandardMaterial({ color: BEAM }));
      pole.position.set(-1.5, 1.8, -1.5);
      flag.mesh.position.set(-1.5 + 0.8, 3.2, -1.5);
      group.add(pole, flag.mesh);
      flags.push(flag);
    } else if (s.kind === 'castle') {
      const size = 7.5;
      addGeo(house(4.2, 5, 4.2, false, ROOF_DARK), 0, 0);
      addGeo(crenellatedWall(size * 2, 2.6, 0.8, STONE), 0, -size);
      addGeo(crenellatedWall(size * 2, 2.6, 0.8, STONE), 0, size);
      addGeo(crenellatedWall(0.8, 2.6, size * 2, STONE), -size, 0);
      addGeo(crenellatedWall(0.8, 2.6, size * 2, STONE), size, 0);
      for (const [x, z] of [[-size, -size], [size, -size], [-size, size], [size, size]]) {
        addGeo(tower(1.25, 5.2, true), x, z);
      }
      addGeo(tower(1.4, 4.2, false), 0, size);
      addGeo(box(2.2, 2.4, 0.9, 0, 1.2, 0, DOOR), 0, size + 0.1);
      const flag = new Flag(color, 1.8, 1.1, s.id * 2.1);
      flag.mesh.position.set(0.95, 6.6, 0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5), new THREE.MeshStandardMaterial({ color: BEAM }));
      pole.position.set(0, 5.9, 0);
      group.add(pole, flag.mesh);
      flags.push(flag);
    } else {
      const size = 9.5;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.2;
        const r = 3.4 + (i % 3) * 1.7;
        addGeo(house(2 + (i % 2) * 0.5, 1.8 + (i % 4) * 0.35, 1.9, i % 3 !== 0, i % 4 === 0 ? ROOF_DARK : ROOF), Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2);
      }
      addGeo(house(4.4, 3.6, 4.4, false, ROOF_DARK), 0, 0);
      addGeo(crenellatedWall(size * 2, 3, 0.9, STONE), 0, -size);
      addGeo(crenellatedWall(size * 2, 3, 0.9, STONE), 0, size);
      addGeo(crenellatedWall(0.9, 3, size * 2, STONE), -size, 0);
      addGeo(crenellatedWall(0.9, 3, size * 2, STONE), size, 0);
      for (const [x, z] of [[-size, -size], [size, -size], [-size, size], [size, size]]) {
        addGeo(tower(1.35, 5.8, true), x, z);
      }
      addGeo(tower(1.5, 4.6, false), 0, size);
      addGeo(box(2.4, 2.6, 0.95, 0, 1.3, 0, DOOR), 0, size + 0.1);
      for (let i = 0; i < 3; i++) {
        addGeo(mergeParts([
          box(1.6, 0.9, 1.2, 0, 0.45, 0, WOOD),
          box(1.9, 0.08, 1.5, 0, 1.5, 0, i === 0 ? 0xa83a3a : i === 1 ? 0x3a6ea5 : 0xc9a227),
          box(0.07, 0.6, 0.07, -0.8, 1.2, -0.6, BEAM),
          box(0.07, 0.6, 0.07, 0.8, 1.2, -0.6, BEAM),
        ]), 5.5 - i * 2.2, 5.8);
      }
      const flag = new Flag(color, 2, 1.2, s.id * 2.1);
      flag.mesh.position.set(1.05, 5.4, 0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5), new THREE.MeshStandardMaterial({ color: BEAM }));
      pole.position.set(0, 4.6, 0);
      group.add(pole, flag.mesh);
      flags.push(flag);
    }

    const sc = worldToScene(s.pos.x, s.pos.y);
    group.position.set(sc.x, terrain.worldHeight(s.pos.x, s.pos.y), sc.z);
    groups.push(group);
  }

  return { groups, flags };
}
