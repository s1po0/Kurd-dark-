import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Terrain, GRID, CELL, WORLD_SIZE, HEIGHT_SCALE, WATER_LEVEL } from '../campaign/terrain';
import { Biome, type Settlement } from '../core/types';
import { Rng } from '../core/rng';
import { settings } from '../core/settings';
import { mergeParts, cyl, cone, ico } from './geometry';
import { createWater } from './water';
import { loadWorldSets, pbrDebug, splatTerrainMaterial } from './pbr';
import { buildGrass } from './grass';

const RES = 257;
const ASSETS = import.meta.env.BASE_URL + 'assets/';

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
  update: (t: number, cam?: THREE.Vector3, day?: number) => void;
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

export function buildTerrainView(terrain: Terrain, seed: number, settlements: Settlement[] = []): TerrainView {
  const clearOf = (wx: number, wy: number): boolean =>
    !settlements.some((s) => Math.hypot(s.pos.x - wx, s.pos.y - wy) < (s.kind === 'castle' ? 17 : s.kind === 'town' ? 12 : 6));
  const group = new THREE.Group();
  const rng = new Rng(seed ^ 0xbeef);
  const dbg = ((window as unknown as { __pbrDebug?: Record<string, unknown> }).__pbrDebug ??= {
    treesSwapped: false,
    treesError: '',
    grass: 0,
    setsLoaded: false,
    setsError: '',
  });
  const step = WORLD_SIZE / (RES - 1);

  const positions = new Float32Array(RES * RES * 3);
  const colors = new Float32Array(RES * RES * 3);
  const splatW = new Float32Array(RES * RES * 3);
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

      let sandK = 0;
      let rockK = 0;
      let snowK = 0;
      let roadK = 0;
      if (h < WATER_LEVEL) {
        tmp.copy(C_WATERBED);
        rockK = 1;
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
        sandK = 1 - smoothstep(WATER_LEVEL + 0.005, WATER_LEVEL + 0.035, h);
        if (sandK > 0) tmp.lerp(C_SAND, sandK);

        const hx = terrain.heightAt(wx + eps, wy) - terrain.heightAt(wx - eps, wy);
        const hy = terrain.heightAt(wx, wy + eps) - terrain.heightAt(wx, wy - eps);
        const slope = Math.hypot(hx, hy) / (2 * eps);
        rockK = smoothstep(0.55, 1.0, slope) * (1 - smoothstep(0.84, 0.9, h));
        if (rockK > 0) tmp.lerp(C_ROCK, rockK * 0.85);
        snowK = smoothstep(0.84, 0.9, h);
        if (snowK > 0) tmp.lerp(C_SNOW, snowK);

        const ci = terrain.cellIndex(wx, wy);
        if (terrain.road[ci]) {
          const cx = (ci % GRID) * CELL;
          const cy = Math.floor(ci / GRID) * CELL;
          const d = Math.hypot(wx - cx, wy - cy);
          roadK = (1 - smoothstep(0.7, 1.5, d)) * 0.85;
          if (roadK > 0) tmp.lerp(C_ROAD, roadK);
        }
      }
      const wD = Math.min(1, sandK + roadK);
      const wR = Math.min(1, rockK + snowK);
      const wG = Math.max(0, 1 - wD - wR);
      splatW[i * 3] = wG;
      splatW[i * 3 + 1] = wD;
      splatW[i * 3 + 2] = wR;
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
  geo.setAttribute('aW', new THREE.BufferAttribute(splatW, 3));
  const uvs = new Float32Array(RES * RES * 2);
  for (let i = 0; i < RES * RES; i++) {
    uvs[i * 2] = positions[i * 3] * 0.32;
    uvs[i * 2 + 1] = positions[i * 3 + 2] * 0.32;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const ground = splatTerrainMaterial(0.32);
  loadWorldSets().then((s) => ground.apply(s)).catch(() => {});
  const terrainMesh = new THREE.Mesh(geo, ground.material);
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
    const wx = (i % GRID) * CELL;
    const wy = Math.floor(i / GRID) * CELL;
    if (b === Biome.Forest) {
      if (rng.chance(0.3)) {
        if (clearOf(wx, wy)) coniferCells.push(i);
      } else if (rng.chance(0.35)) {
        if (clearOf(wx, wy)) broadleafCells.push(i);
      }
    } else if (b === Biome.Plains && rng.chance(0.015)) {
      if (clearOf(wx, wy)) broadleafCells.push(i);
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
    return im;
  };
  const coniferMesh = placeTrees(coniferCells, coniferGeo, true);
  const broadleafMesh = placeTrees(broadleafCells, broadleafGeo, true);

  const leafTime = { value: 0 };
  const gltf = new GLTFLoader();
  const loadTree = (name: string) =>
    new Promise<THREE.Group>((resolve, reject) => {
      gltf.load(`${ASSETS}tree/${name}.glb`, (g) => resolve(g.scene), undefined, reject);
    });
  Promise.all(['oak', 'pine', 'birch', 'poplar', 'willow'].map(loadTree))
    .then((scenes) => {
      const built = scenes.map((scene) => {
        const meshes: THREE.Mesh[] = [];
        scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
        });
        const geos = meshes.map((me) => me.geometry.clone());
        const merged = mergeGeometries(geos, true);
        if (!merged) return null;
        merged.computeBoundingBox();
        const bb = merged.boundingBox!;
        const height = Math.max(0.1, bb.max.y - bb.min.y);
        const f = 4.2 / height;
        merged.translate(0, -bb.min.y, 0);
        const mats = meshes.map((me, idx) => {
          const src = me.material as THREE.MeshStandardMaterial;
          const mat = src.clone();
          mat.roughness = 1;
          mat.metalness = 0;
          if (idx > 0) {
            mat.side = THREE.DoubleSide;
            mat.alphaTest = 0.35;
            mat.onBeforeCompile = (sh) => {
              sh.uniforms.uTime = leafTime;
              sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                #ifdef USE_INSTANCING
                  float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.47;
                  transformed.x += sin(uTime * 1.1 + ph) * 0.06 * position.y;
                  transformed.z += cos(uTime * 0.9 + ph) * 0.05 * position.y;
                #endif`,
              );
            };
            mat.customProgramCacheKey = () => 'leaf-wind';
          }
          return mat;
        });
        return { merged, mats, f };
      });
      const swap = (old: THREE.InstancedMesh, _cells: number[], pick: (k: number) => number) => {
        const matrices: THREE.Matrix4[] = [];
        for (let k = 0; k < old.count; k++) {
          const mm = new THREE.Matrix4();
          old.getMatrixAt(k, mm);
          matrices.push(mm);
        }
        group.remove(old);
        old.geometry.dispose();
        (old.material as THREE.Material).dispose();
        const bySpecies = new Map<number, THREE.Matrix4[]>();
        matrices.forEach((mm, k) => {
          const sIdx = pick(k);
          if (!bySpecies.has(sIdx)) bySpecies.set(sIdx, []);
          bySpecies.get(sIdx)!.push(mm);
        });
        for (const [sIdx, list] of bySpecies) {
          const b = built[sIdx];
          if (!b) continue;
          const im = new THREE.InstancedMesh(b.merged, b.mats, list.length);
          const p2 = new THREE.Vector3();
          const q2 = new THREE.Quaternion();
          const s2 = new THREE.Vector3();
          list.forEach((mm, k) => {
            mm.decompose(p2, q2, s2);
            s2.multiplyScalar(b.f);
            m.compose(p2, q2, s2);
            im.setMatrixAt(k, m);
          });
          im.castShadow = true;
          group.add(im);
        }
      };
      swap(coniferMesh, coniferCells, () => 1);
      swap(broadleafMesh, broadleafCells, (k) => [0, 2, 3, 4][k % 4]);
      dbg.treesSwapped = true;
    })
    .catch((e) => {
      dbg.treesError = String(e);
    });

  const perCell = settings.quality === 'high' ? 2 : settings.quality === 'medium' ? 1 : 0;
  const cullDist = settings.quality === 'high' ? 220 : settings.quality === 'medium' ? 150 : 0;
  const grass = buildGrass(terrain, seed, perCell, cullDist);
  group.add(grass.group);
  dbg.grass = perCell;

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
    const wx = (i % GRID) * CELL;
    const wy = Math.floor(i / GRID) * CELL;
    if ((b === Biome.Mountains || b === Biome.Snow) && i % 3 === 0 && rng.chance(0.4)) {
      if (clearOf(wx, wy)) rockCells.push(i);
    } else if (b === Biome.Hills && i % 4 === 0 && rng.chance(0.25)) {
      if (clearOf(wx, wy)) rockCells.push(i);
    }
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

  const fallbackCam = new THREE.Vector3(0, 60, 60);
  return {
    group,
    terrainMesh,
    update: (t, cam, day) => {
      water.update(t, day ?? 1);
      ground.setNight(1 - (day ?? 1));
      leafTime.value = t;
      grass.update(t, cam ?? fallbackCam);
      dbg.setsLoaded = pbrDebug.setsLoaded;
      dbg.setsError = pbrDebug.setsError;
    },
  };
}
