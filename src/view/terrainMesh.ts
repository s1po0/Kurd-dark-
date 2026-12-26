import * as THREE from 'three';
import { Terrain, GRID, CELL, WORLD_SIZE, HEIGHT_SCALE, WATER_LEVEL } from '../campaign/terrain';
import { Biome } from '../core/types';
import { Rng } from '../core/rng';
import { mergeParts, cyl, cone, ico } from './geometry';
import { createWater } from './water';

const RES = 257;

function hashN(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function detailNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hashN(ix, iy);
  const b = hashN(ix + 1, iy);
  const c = hashN(ix, iy + 1);
  const d = hashN(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function worldToScene(x: number, y: number): { x: number; z: number } {
  return { x: x - WORLD_SIZE / 2, z: y - WORLD_SIZE / 2 };
}

export interface TerrainView {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  update: (t: number) => void;
}

const C_WATERBED = new THREE.Color(0x3a5f74);
const C_SAND = new THREE.Color(0xbfae7e);
const C_PLAINS = new THREE.Color(0x77894a);
const C_FARM = new THREE.Color(0x97934f);
const C_FOREST = new THREE.Color(0x4e6238);
const C_HILLS = new THREE.Color(0x7c7a4e);
const C_MOUNT = new THREE.Color(0x8b8378);
const C_SNOW = new THREE.Color(0xe9edf0);
const C_ROCK = new THREE.Color(0x857c6e);
const C_ROAD = new THREE.Color(0x8f7448);

export function buildTerrainView(terrain: Terrain, seed: number): TerrainView {
  const group = new THREE.Group();
  const rng = new Rng(seed ^ 0xbeef);
  const step = WORLD_SIZE / (RES - 1);

  const positions = new Float32Array(RES * RES * 3);
  const colors = new Float32Array(RES * RES * 3);
  const indices: number[] = [];
  const tmp = new THREE.Color();
  const eps = CELL * 0.5;

  for (let gy = 0; gy < RES; gy++) {
    for (let gx = 0; gx < RES; gx++) {
      const wx = gx * step;
      const wy = gy * step;
      const i = gy * RES + gx;
      const h = terrain.heightAt(wx, wy);
      const land = smoothstep(WATER_LEVEL, WATER_LEVEL + 0.06, h);
      const detail = (detailNoise(wx * 0.85, wy * 0.85) - 0.5) * 0.24 * land;
      const y = Math.max(h, WATER_LEVEL - 0.02) * HEIGHT_SCALE + detail;
      const s = worldToScene(wx, wy);
      positions[i * 3] = s.x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = s.z;

      if (h < WATER_LEVEL) {
        tmp.copy(C_WATERBED);
      } else {
        const biome = terrain.biomeAt(wx, wy);
        switch (biome) {
          case Biome.Farmland: tmp.copy(C_FARM); break;
          case Biome.Forest: tmp.copy(C_FOREST); break;
          case Biome.Hills: tmp.copy(C_HILLS); break;
          case Biome.Mountains: tmp.copy(C_MOUNT); break;
          case Biome.Snow: tmp.copy(C_SNOW); break;
          default: tmp.copy(C_PLAINS);
        }
        if (biome === Biome.Farmland) {
          const stripe = Math.sin(wx * 1.15) * Math.sin(wy * 1.15);
          tmp.multiplyScalar(1 + stripe * 0.07);
        }
        const sandK = 1 - smoothstep(WATER_LEVEL + 0.005, WATER_LEVEL + 0.035, h);
        if (sandK > 0) tmp.lerp(C_SAND, sandK);

        const hx = terrain.heightAt(wx + eps, wy) - terrain.heightAt(wx - eps, wy);
        const hy = terrain.heightAt(wx, wy + eps) - terrain.heightAt(wx, wy - eps);
        const slope = Math.hypot(hx, hy) / (2 * eps);
        const rockK = smoothstep(0.55, 1.0, slope) * (1 - smoothstep(0.84, 0.9, h));
        if (rockK > 0) tmp.lerp(C_ROCK, rockK * 0.85);
        const snowK = smoothstep(0.84, 0.9, h);
        if (snowK > 0) tmp.lerp(C_SNOW, snowK);

        const ci = terrain.cellIndex(wx, wy);
        if (terrain.road[ci]) {
          const cx = (ci % GRID) * CELL;
          const cy = Math.floor(ci / GRID) * CELL;
          const d = Math.hypot(wx - cx, wy - cy);
          const roadK = (1 - smoothstep(0.7, 1.5, d)) * 0.85;
          if (roadK > 0) tmp.lerp(C_ROAD, roadK);
        }
      }
      const v = 0.93 + rng.next() * 0.14;
      colors[i * 3] = tmp.r * v;
      colors[i * 3 + 1] = tmp.g * v;
      colors[i * 3 + 2] = tmp.b * v;
    }
  }
  for (let gy = 0; gy < RES - 1; gy++) {
    for (let gx = 0; gx < RES - 1; gx++) {
      const a = gy * RES + gx;
      const b = a + 1;
      const c = a + RES;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  );
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  const water = createWater();
  group.add(water.mesh);

  const coniferGeo = mergeParts([
    cyl(0.13, 0.2, 1.3, 6, 0, 0.65, 0, 0x5a4632),
    cone(1.35, 1.7, 7, 0, 2.0, 0, 0x2f4d2a),
    cone(1.05, 1.5, 7, 0, 2.95, 0, 0x37592f),
    cone(0.72, 1.3, 7, 0, 3.85, 0, 0x406636),
  ]);
  const broadleafGeo = mergeParts([
    cyl(0.15, 0.24, 1.7, 6, 0, 0.85, 0, 0x5f4a34),
    ico(1.25, 0, 0, 2.7, 0, 0x4a7038),
    ico(0.95, 0, 0.65, 3.15, 0.3, 0x557d40),
    ico(0.85, 0, -0.55, 3.0, -0.4, 0x436832),
  ]);

  const coniferCells: number[] = [];
  const broadleafCells: number[] = [];
  for (let i = 0; i < GRID * GRID; i++) {
    const b = terrain.biome[i];
    if (b === Biome.Forest) {
      if (rng.chance(0.65)) coniferCells.push(i);
      else broadleafCells.push(i);
    } else if (b === Biome.Plains && rng.chance(0.035)) {
      broadleafCells.push(i);
    }
  }

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pv = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const tint = new THREE.Color();

  const placeTrees = (cells: number[], g: THREE.BufferGeometry, castShadow: boolean) => {
    const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), cells.length);
    cells.forEach((i, k) => {
      const gx = i % GRID;
      const gy = Math.floor(i / GRID);
      const wx = gx * CELL + rng.range(-0.8, 0.8);
      const wy = gy * CELL + rng.range(-0.8, 0.8);
      const s = worldToScene(wx, wy);
      const scale = 0.75 + rng.next() * 0.8;
      pv.set(s.x, terrain.worldHeight(wx, wy) - 0.1, s.z);
      sc.set(scale, scale * (0.9 + rng.next() * 0.3), scale);
      q.setFromEuler(new THREE.Euler(0, rng.next() * Math.PI * 2, 0));
      m.compose(pv, q, sc);
      im.setMatrixAt(k, m);
      const g2 = 0.82 + rng.next() * 0.36;
      tint.setRGB(g2 * 0.95, g2, g2 * 0.9);
      im.setColorAt(k, tint);
    });
    im.castShadow = castShadow;
    group.add(im);
  };
  placeTrees(coniferCells, coniferGeo, true);
  placeTrees(broadleafCells, broadleafGeo, true);

  const grassCells: number[] = [];
  for (let i = 0; i < GRID * GRID; i++) {
    const b = terrain.biome[i];
    if ((b === Biome.Plains || b === Biome.Farmland) && rng.chance(0.3)) grassCells.push(i);
  }
  const grassGeo = mergeParts([
    cone(0.06, 0.42, 4, -0.06, 0.2, 0, 0x6d8040),
    cone(0.05, 0.36, 4, 0.07, 0.17, 0.04, 0x7a8c48),
    cone(0.05, 0.3, 4, 0.0, 0.14, -0.07, 0x647a3c),
  ]);
  const grass = new THREE.InstancedMesh(grassGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), grassCells.length);
  grassCells.forEach((i, k) => {
    const gx = i % GRID;
    const gy = Math.floor(i / GRID);
    const wx = gx * CELL + rng.range(-0.9, 0.9);
    const wy = gy * CELL + rng.range(-0.9, 0.9);
    const s = worldToScene(wx, wy);
    const scale = 0.7 + rng.next() * 0.9;
    pv.set(s.x, terrain.worldHeight(wx, wy), s.z);
    sc.set(scale, scale, scale);
    q.setFromEuler(new THREE.Euler(0, rng.next() * Math.PI, 0));
    m.compose(pv, q, sc);
    grass.setMatrixAt(k, m);
  });
  group.add(grass);

  const flowerPalette = [0xe8e4d8, 0xd8c84a, 0xb86a8a, 0xd88a3a];
  const flowerCells: number[] = [];
  for (let i = 0; i < GRID * GRID; i++) {
    if (terrain.biome[i] === Biome.Plains && rng.chance(0.02)) flowerCells.push(i);
  }
  const flowers = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.07, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }),
    flowerCells.length,
  );
  flowerCells.forEach((i, k) => {
    const gx = i % GRID;
    const gy = Math.floor(i / GRID);
    const wx = gx * CELL + rng.range(-0.9, 0.9);
    const wy = gy * CELL + rng.range(-0.9, 0.9);
    const s = worldToScene(wx, wy);
    pv.set(s.x, terrain.worldHeight(wx, wy) + 0.25, s.z);
    sc.set(1, 1, 1);
    m.compose(pv, q, sc);
    flowers.setMatrixAt(k, m);
    tint.setHex(rng.pick(flowerPalette));
    flowers.setColorAt(k, tint);
  });
  group.add(flowers);

  const rockCells: number[] = [];
  for (let i = 0; i < GRID * GRID; i++) {
    const b = terrain.biome[i];
    if ((b === Biome.Mountains || b === Biome.Snow) && i % 3 === 0 && rng.chance(0.4)) rockCells.push(i);
    else if (b === Biome.Hills && i % 4 === 0 && rng.chance(0.25)) rockCells.push(i);
  }
  const rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.85, 0),
    new THREE.MeshStandardMaterial({ roughness: 1 }),
    rockCells.length,
  );
  rockCells.forEach((i, k) => {
    const gx = i % GRID;
    const gy = Math.floor(i / GRID);
    const wx = gx * CELL + rng.range(-0.8, 0.8);
    const wy = gy * CELL + rng.range(-0.8, 0.8);
    const s = worldToScene(wx, wy);
    const scale = 0.35 + rng.next() * 0.9;
    pv.set(s.x, terrain.worldHeight(wx, wy) + 0.05, s.z);
    sc.set(scale, scale * (0.5 + rng.next() * 0.7), scale);
    q.setFromEuler(new THREE.Euler(rng.next() * 0.4, rng.next() * Math.PI, rng.next() * 0.4));
    m.compose(pv, q, sc);
    rocks.setMatrixAt(k, m);
    const g = 0.38 + rng.next() * 0.22;
    const snowy = terrain.heights[i] > 0.86;
    tint.setRGB(g + (snowy ? 0.22 : 0), g + (snowy ? 0.22 : 0), g + (snowy ? 0.24 : 0.02));
    rocks.setColorAt(k, tint);
  });
  rocks.castShadow = true;
  group.add(rocks);

  return { group, terrainMesh, update: water.update };
}
