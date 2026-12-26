import * as THREE from 'three';
import { Terrain, GRID, CELL, WORLD_SIZE } from '../campaign/terrain';
import { Biome } from '../core/types';
import { Rng } from '../core/rng';
import { worldToScene } from './terrainMesh';
import { mergeParts } from './geometry';

function bladeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  const rng = new Rng(777);
  for (let i = 0; i < 16; i++) {
    const x = 6 + rng.next() * 116;
    const w = 3 + rng.next() * 4;
    const h = 60 + rng.next() * 64;
    const lean = (rng.next() - 0.5) * 26;
    const grad = g.createLinearGradient(0, 128, 0, 128 - h);
    grad.addColorStop(0, '#3d5226');
    grad.addColorStop(0.6, '#6d8a3c');
    grad.addColorStop(1, '#9db85a');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x - w, 128);
    g.quadraticCurveTo(x - w * 0.4 + lean * 0.5, 128 - h * 0.6, x + lean, 128 - h);
    g.quadraticCurveTo(x + w * 0.4 + lean * 0.5, 128 - h * 0.6, x + w, 128);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cardGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(0.42, 0.5, 1, 2);
    p.translate(0, 0.25, 0);
    p.rotateY((i / 3) * Math.PI);
    const n = p.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) {
      const y = p.attributes.position.getY(v);
      const k = 0.55 + (y / 0.5) * 0.45;
      col[v * 3] = k;
      col[v * 3 + 1] = k;
      col[v * 3 + 2] = k;
    }
    p.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(p);
  }
  return mergeParts(parts);
}

export interface GrassView {
  group: THREE.Group;
  update: (t: number, cam: THREE.Vector3) => void;
}

export function buildGrass(terrain: Terrain, seed: number, perCell: number, cullDist: number): GrassView {
  const group = new THREE.Group();
  if (perCell <= 0) return { group, update: () => {} };
  const rng = new Rng(seed ^ 0x9a55);
  const tex = bladeTexture();
  const geo = cardGeometry();
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 1,
    metalness: 0,
    vertexColors: true,
  });
  const time = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.9;
        float sway = sin(uTime * 1.7 + ph) * 0.10 + sin(uTime * 3.1 + ph * 1.7) * 0.03;
        transformed.x += sway * position.y * 2.0;
        transformed.z += sway * 0.6 * position.y * 2.0;
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => 'grass-wind';

  const CH = 8;
  const chunkSize = WORLD_SIZE / CH;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pv = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const chunks: { mesh: THREE.InstancedMesh; center: THREE.Vector3 }[] = [];

  for (let cy = 0; cy < CH; cy++) {
    for (let cx = 0; cx < CH; cx++) {
      const cells: number[] = [];
      for (let gy = 0; gy < GRID; gy++) {
        for (let gx = 0; gx < GRID; gx++) {
          const wx = gx * CELL;
          const wy = gy * CELL;
          if (wx < cx * chunkSize || wx >= (cx + 1) * chunkSize || wy < cy * chunkSize || wy >= (cy + 1) * chunkSize) continue;
          const b = terrain.biome[gy * GRID + gx];
          if ((b === Biome.Plains || b === Biome.Farmland) && rng.chance(0.55)) cells.push(gy * GRID + gx);
        }
      }
      const count = cells.length * perCell;
      if (count === 0) continue;
      const im = new THREE.InstancedMesh(geo, mat, count);
      let k = 0;
      for (const i of cells) {
        for (let j = 0; j < perCell; j++) {
          const gx = i % GRID;
          const gy = Math.floor(i / GRID);
          const wx = gx * CELL + rng.range(-0.5, 0.5) * CELL;
          const wy = gy * CELL + rng.range(-0.5, 0.5) * CELL;
          const s = worldToScene(wx, wy);
          const scale = 0.7 + rng.next() * 0.8;
          pv.set(s.x, terrain.worldHeight(wx, wy) - 0.02, s.z);
          sc.set(scale, scale * (0.8 + rng.next() * 0.6), scale);
          q.setFromEuler(new THREE.Euler(0, rng.next() * Math.PI, 0));
          m.compose(pv, q, sc);
          im.setMatrixAt(k++, m);
        }
      }
      im.receiveShadow = true;
      im.frustumCulled = true;
      group.add(im);
      const center = new THREE.Vector3(
        (cx + 0.5) * chunkSize - WORLD_SIZE / 2,
        0,
        (cy + 0.5) * chunkSize - WORLD_SIZE / 2,
      );
      chunks.push({ mesh: im, center });
    }
  }

  const update = (t: number, cam: THREE.Vector3) => {
    time.value = t;
    for (const c of chunks) {
      const d = Math.hypot(cam.x - c.center.x, cam.z - c.center.z);
      c.mesh.visible = d < cullDist;
    }
  };
  return { group, update };
}
