import * as THREE from 'three';
import { Terrain, GRID, CELL, WORLD_SIZE, HEIGHT_SCALE, WATER_LEVEL } from '../campaign/terrain';
import { Biome } from '../core/types';
import { Rng } from '../core/rng';

const PALETTE: Record<number, THREE.Color> = {
  [Biome.Water]: new THREE.Color(0x2e5f8a),
  [Biome.Plains]: new THREE.Color(0x8a9a5b),
  [Biome.Farmland]: new THREE.Color(0xa8a060),
  [Biome.Forest]: new THREE.Color(0x4a6b3a),
  [Biome.Hills]: new THREE.Color(0x7d7a52),
  [Biome.Mountains]: new THREE.Color(0x8d8578),
  [Biome.Snow]: new THREE.Color(0xe8ecef),
};
const ROAD_COLOR = new THREE.Color(0xb09a6a);

export function worldToScene(x: number, y: number): { x: number; z: number } {
  return { x: x - WORLD_SIZE / 2, z: y - WORLD_SIZE / 2 };
}

export interface TerrainView {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
}

export function buildTerrainView(terrain: Terrain, seed: number): TerrainView {
  const group = new THREE.Group();
  const rng = new Rng(seed ^ 0xbeef);

  const positions = new Float32Array(GRID * GRID * 3);
  const colors = new Float32Array(GRID * GRID * 3);
  const indices: number[] = [];
  const tmp = new THREE.Color();

  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const i = gy * GRID + gx;
      const h = terrain.heights[i];
      const y = Math.max(h, WATER_LEVEL) * HEIGHT_SCALE;
      const s = worldToScene(gx * CELL, gy * CELL);
      positions[i * 3] = s.x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = s.z;

      tmp.copy(PALETTE[terrain.biome[i]] ?? PALETTE[Biome.Plains]);
      if (terrain.road[i] && terrain.biome[i] !== Biome.Water) tmp.lerp(ROAD_COLOR, 0.75);
      const v = 0.92 + rng.next() * 0.16;
      colors[i * 3] = tmp.r * v;
      colors[i * 3 + 1] = tmp.g * v;
      colors[i * 3 + 2] = tmp.b * v;
    }
  }
  for (let gy = 0; gy < GRID - 1; gy++) {
    for (let gx = 0; gx < GRID - 1; gx++) {
      const a = gy * GRID + gx;
      const b = a + 1;
      const c = a + GRID;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const terrainMesh = new THREE.Mesh(geo, mat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2e6f9e,
    transparent: true,
    opacity: 0.82,
    roughness: 0.3,
    metalness: 0.1,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_LEVEL * HEIGHT_SCALE + 0.06;
  group.add(water);

  const treeCells: number[] = [];
  const rockCells: number[] = [];
  for (let i = 0; i < GRID * GRID; i++) {
    const b = terrain.biome[i];
    if (b === Biome.Forest && i % 2 === 0) treeCells.push(i);
    if ((b === Biome.Mountains || b === Biome.Snow) && i % 3 === 0) rockCells.push(i);
  }

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 1.4, 5);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCells.length);
  const canopyGeo = new THREE.ConeGeometry(1.1, 2.6, 6);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x3d5c30, roughness: 1 });
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCells.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const pv = new THREE.Vector3();
  treeCells.forEach((i, k) => {
    const gx = i % GRID;
    const gy = Math.floor(i / GRID);
    const s = worldToScene(gx * CELL + rng.range(-0.7, 0.7), gy * CELL + rng.range(-0.7, 0.7));
    const y = terrain.heights[i] * HEIGHT_SCALE;
    const scale = 0.8 + rng.next() * 0.7;
    pv.set(s.x, y + 0.7 * scale, s.z);
    sc.set(scale, scale, scale);
    m.compose(pv, q, sc);
    trunks.setMatrixAt(k, m);
    pv.set(s.x, y + (1.4 + 1.3) * scale, s.z);
    m.compose(pv, q, sc);
    canopies.setMatrixAt(k, m);
  });
  trunks.castShadow = true;
  canopies.castShadow = true;
  group.add(trunks, canopies);

  const rockGeo = new THREE.DodecahedronGeometry(0.9, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7d776c, roughness: 1 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCells.length);
  rockCells.forEach((i, k) => {
    const gx = i % GRID;
    const gy = Math.floor(i / GRID);
    const s = worldToScene(gx * CELL + rng.range(-0.8, 0.8), gy * CELL + rng.range(-0.8, 0.8));
    const y = terrain.heights[i] * HEIGHT_SCALE;
    const scale = 0.5 + rng.next() * 1.1;
    pv.set(s.x, y + 0.2, s.z);
    sc.set(scale, scale * (0.6 + rng.next() * 0.6), scale);
    q.setFromEuler(new THREE.Euler(rng.next() * 0.4, rng.next() * Math.PI, rng.next() * 0.4));
    m.compose(pv, q, sc);
    rocks.setMatrixAt(k, m);
  });
  rocks.castShadow = true;
  group.add(rocks);

  return { group, terrainMesh };
}
