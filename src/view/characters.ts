import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE = import.meta.env.BASE_URL + 'assets/';

export interface Appearance {
  gender: 'male' | 'female';
  muscle: number;
  weight: number;
  height: number;
  jaw: number;
  cheek: number;
  nose: number;
  skin: number;
  hairColor: number;
  kitColor: number;
}

export const DEFAULT_APPEARANCE: Appearance = {
  gender: 'male',
  muscle: 0.55,
  weight: 0.25,
  height: 0.1,
  jaw: 0.35,
  cheek: 0.25,
  nose: 0.2,
  skin: 2,
  hairColor: 0,
  kitColor: 0x9a3b3b,
};

export const SKIN_TONES = [0xe8c8a8, 0xc89870, 0xa07050, 0x785038, 0x503828];
export const HAIR_COLORS = [0x2a1d14, 0x4a3220, 0x6b4a2a, 0x8a8a8a, 0x151515];

export interface CharacterBase {
  template: THREE.Group;
}

let basePromise: Promise<CharacterBase> | null = null;

export const charDebug = {
  loaded: false,
  error: '',
  mats: [] as { mesh: string; mat: string; map: boolean; img: number }[],
  children: [] as string[],
  armDir: [] as number[],
};
(window as unknown as { __charDebug: unknown }).__charDebug = charDebug;

export function loadCharacterBase(): Promise<CharacterBase> {
  if (!basePromise) {
    basePromise = loadBase().then(
      (b) => {
        charDebug.loaded = true;
        return b;
      },
      (e) => {
        charDebug.error = String(e);
        throw e;
      },
    );
  }
  return basePromise;
}

function upgradeMaterials(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const old = mesh.material as THREE.MeshStandardMaterial;
    let next: THREE.Material = old;
    if (old.name === 'Skin') {
      const m = new THREE.MeshPhysicalMaterial({
        map: old.map,
        normalMap: old.normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.62,
        metalness: 0,
        sheen: 0.22,
        sheenRoughness: 0.6,
        sheenColor: new THREE.Color(0xffd7b8),
        specularIntensity: 0.22,
        envMapIntensity: 0.4,
        emissive: new THREE.Color(0x2a140c),
        emissiveIntensity: 0.06,
      });
      m.name = 'Skin';
      next = m;
    } else if (old.name === 'Hair_short02') {
      const m = new THREE.MeshPhysicalMaterial({
        map: old.map,
        color: new THREE.Color(HAIR_COLORS[0]),
        roughness: 0.45,
        metalness: 0,
        sheen: 1,
        sheenRoughness: 0.4,
        sheenColor: new THREE.Color(0x8a6a4a),
        alphaTest: 0.35,
        side: THREE.DoubleSide,
      });
      m.name = 'Hair_short02';
      next = m;
    } else if (old.name === 'Cornea') {
      next = new THREE.MeshPhysicalMaterial({
        transparent: true,
        opacity: 0.16,
        roughness: 0.05,
        clearcoat: 1,
        depthWrite: false,
      });
      next.name = 'Cornea';
    } else if (old.name === 'Eye' || old.name === 'Iris') {
      const m = new THREE.MeshPhysicalMaterial({
        map: old.map,
        roughness: old.name === 'Iris' ? 0.15 : 0.3,
        clearcoat: 0.8,
      });
      m.name = old.name;
      next = m;
    } else if (old.name === 'Eyebrow' || old.name === 'Eyelash') {
      const m = new THREE.MeshStandardMaterial({
        map: old.map,
        color: new THREE.Color(HAIR_COLORS[0]),
        roughness: 0.6,
        alphaTest: 0.3,
        side: THREE.DoubleSide,
      });
      m.name = old.name;
      next = m;
    } else if (old.name === 'Teeth' || old.name === 'Tongue') {
      const m = new THREE.MeshStandardMaterial({ map: old.map, roughness: old.name === 'Teeth' ? 0.3 : 0.5 });
      m.name = old.name;
      next = m;
    }
    if (next !== old) {
      mesh.material = next;
      old.dispose();
    }
  });
}

export function applyAppearance(root: THREE.Object3D, a: Appearance): void {
  const vals: Record<string, number> = {
    gender_male: a.gender === 'male' ? 1 : 0,
    gender_female: a.gender === 'female' ? 1 : 0,
    muscle_max: a.muscle,
    weight_max: a.weight,
    height_tall: a.height,
    face_jaw_width_incr: a.jaw,
    face_cheekbones_incr: a.cheek,
    face_nose_length_incr: a.nose,
    blink_left: 0,
    blink_right: 0,
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const dict = mesh.morphTargetDictionary;
    const infl = mesh.morphTargetInfluences;
    if (!dict || !infl) return;
    for (const name of Object.keys(dict)) {
      let v = vals[name] ?? 0;
      if (name.startsWith('corr_')) {
        const [pa, pb] = name.slice(5).split('__');
        v = (vals[pa] ?? 0) * (vals[pb] ?? 0);
      }
      infl[dict[name]] = v;
    }
  });
}

export function setAppearanceColors(root: THREE.Object3D, a: Appearance): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (m.name === 'Skin') m.color.setHex(SKIN_TONES[a.skin] ?? SKIN_TONES[2]);
    if (m.name === 'Hair_short02' || m.name === 'Eyebrow' || m.name === 'Eyelash') {
      m.color.setHex(HAIR_COLORS[a.hairColor] ?? HAIR_COLORS[0]);
    }
  });
}

async function loadBase(): Promise<CharacterBase> {
  const draco = new DRACOLoader();
  draco.setDecoderPath(BASE + 'draco/');
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const bodyG = await loader.loadAsync(BASE + 'char/body.glb');
  const hairG = await loader.loadAsync(BASE + 'char/hair.glb').catch(() => null);
  const root = bodyG.scene;
  const mains: THREE.SkinnedMesh[] = [];
  root.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && (sm.material as THREE.Material).name === 'Skin') mains.push(sm);
  });
  const main = mains[0];
  if (!main) throw new Error('character body mesh missing');
  const skeleton = main.skeleton;
  upgradeMaterials(root);
  applyAppearance(root, DEFAULT_APPEARANCE);
  if (hairG) {
    const hairMeshes: THREE.SkinnedMesh[] = [];
    hairG.scene.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) hairMeshes.push(sm);
    });
    for (const m of hairMeshes) {
      m.skeleton = skeleton;
      m.bindMatrix.copy(main.bindMatrix);
      m.bindMatrixInverse.copy(main.bindMatrixInverse);
      upgradeMaterials(m);
      root.add(m);
    }
  }

  root.updateMatrixWorld(true);
  const wp = new THREE.Vector3();
  const wp2 = new THREE.Vector3();
  for (const side of ['l', 'r'] as const) {
    const ua = root.getObjectByName(`upperarm_${side}`) as THREE.Bone | undefined;
    const hand = root.getObjectByName(`hand_${side}`) as THREE.Bone | undefined;
    if (!ua || !hand) continue;
    ua.getWorldPosition(wp);
    hand.getWorldPosition(wp2);
    const dir = wp2.sub(wp);
    const mx = dir.x * (side === 'l' ? 1 : -1);
    const cur = Math.atan2(dir.y, mx);
    const desired = Math.atan2(-0.98, 0.18);
    let delta = desired - cur;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    ua.userData.armDz = (side === 'l' ? 1 : -1) * delta;
    ua.userData.armDx = Math.abs(dir.y) < 1e-6 ? 0 : Math.atan(-dir.z / dir.y);
    const wq = new THREE.Quaternion();
    const pq = new THREE.Quaternion();
    ua.getWorldQuaternion(wq);
    if (ua.parent) ua.parent.getWorldQuaternion(pq);
    ua.userData.restWQ = [wq.x, wq.y, wq.z, wq.w];
    ua.userData.pqInv = [pq.x, pq.y, pq.z, pq.w];
  }
  root.traverse((o) => {
    const b = o as THREE.Bone;
    if (b.isBone) {
      b.userData.restR = [b.rotation.x, b.rotation.y, b.rotation.z];
      b.userData.restP = [b.position.x, b.position.y, b.position.z];
    }
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.frustumCulled = false;
    }
  });
  applyAppearance(root, DEFAULT_APPEARANCE);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    charDebug.mats.push({ mesh: m.name, mat: mat.name, map: !!mat.map, img: mat.map?.image?.width ?? 0 });
  });
  charDebug.children = root.children.map((c) => `${c.name}:${c.type}`);
  return { template: root };
}

const _e1 = new THREE.Euler();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _q4 = new THREE.Quaternion();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _xAxis = new THREE.Vector3(1, 0, 0);
const _yAxis = new THREE.Vector3(0, 1, 0);
const _q5 = new THREE.Quaternion();

export interface ClothPart {
  bone: string;
  geometry: THREE.BufferGeometry;
  color: number;
  kit: boolean;
  metal?: boolean;
}

export function buildGearParts(base: CharacterBase, withArmor: boolean): ClothPart[] {
  const root = base.template;
  root.updateMatrixWorld(true);
  const wp = (name: string): THREE.Vector3 => {
    const b = root.getObjectByName(name);
    return b ? b.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
  };
  const parts: ClothPart[] = [];
  const seg = (a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number, color: number, bone: string, kit = false): void => {
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 0.01) return;
    const g = new THREE.CylinderGeometry(r1, r2, len, 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_yAxis, dir.clone().normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.push({ bone, geometry: g, color, kit });
  };
  const skirt = new THREE.CylinderGeometry(0.17, 0.24, 0.52, 16);
  skirt.translate(0, 0.94, 0);
  parts.push({ bone: 'pelvis', geometry: skirt, color: 0xffffff, kit: true });
  const belt = new THREE.TorusGeometry(0.16, 0.026, 6, 16);
  belt.rotateX(Math.PI / 2);
  belt.translate(0, 1.16, 0);
  parts.push({ bone: 'pelvis', geometry: belt, color: 0x3a2c1e, kit: false });
  for (const side of ['l', 'r'] as const) {
    const hip = wp(`thigh_${side}`);
    const knee = wp(`calf_${side}`);
    const ankle = wp(`foot_${side}`);
    const shoulder = wp(`upperarm_${side}`);
    const elbow = wp(`lowerarm_${side}`);
    seg(hip.clone().add(new THREE.Vector3(0, 0.02, 0)), knee, 0.095, 0.08, 0x3a2f22, `thigh_${side}`);
    seg(knee, ankle, 0.075, 0.06, 0x4a3a28, `calf_${side}`);
    const boot = new THREE.BoxGeometry(0.12, 0.14, 0.28);
    boot.translate(ankle.x, ankle.y - 0.02, ankle.z + 0.05);
    parts.push({ bone: `foot_${side}`, geometry: boot, color: 0x241c14, kit: false });
    const sleeveEnd = shoulder.clone().lerp(elbow, 0.55);
    seg(shoulder, sleeveEnd, 0.075, 0.065, 0xffffff, `upperarm_${side}`, true);
    if (withArmor) {
      const pauldron = new THREE.SphereGeometry(0.085, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
      pauldron.scale(1.15, 0.9, 1.15);
      pauldron.translate(shoulder.x + (side === 'l' ? 0.03 : -0.03), shoulder.y + 0.03, shoulder.z);
      parts.push({ bone: `clavicle_${side}`, geometry: pauldron, color: 0x9aa2ad, kit: false, metal: true });
    }
  }
  if (withArmor) {
    const cuirass = new THREE.SphereGeometry(1, 20, 14);
    cuirass.scale(0.23, 0.34, 0.2);
    cuirass.translate(0, 1.2, 0);
    parts.push({ bone: 'spine_02', geometry: cuirass, color: 0x9aa2ad, kit: false, metal: true });
    const fauld = new THREE.CylinderGeometry(0.2, 0.23, 0.14, 16);
    fauld.translate(0, 1.02, 0);
    parts.push({ bone: 'pelvis', geometry: fauld, color: 0x8f96a3, kit: false, metal: true });
    const gorget = new THREE.CylinderGeometry(0.14, 0.16, 0.08, 12);
    gorget.translate(0, 1.42, 0);
    parts.push({ bone: 'neck_01', geometry: gorget, color: 0x9aa2ad, kit: false, metal: true });
  }
  return parts;
}

export interface PoseInput {
  phase: number;
  move: number;
  attack: number;
  block: number;
  t: number;
}

export function poseRig(bones: Map<string, THREE.Bone>, s: PoseInput): void {
  const off = (name: string, dx: number, dy: number, dz: number): void => {
    const b = bones.get(name);
    if (!b) return;
    const r = b.userData.restR as [number, number, number] | undefined;
    if (!r) return;
    b.rotation.set(r[0] + dx, r[1] + dy, r[2] + dz);
  };
  const armOff = (side: 'l' | 'r', dx: number, dy: number, dz: number): void => {
    const b = bones.get(`upperarm_${side}`);
    if (!b) return;
    const rw = b.userData.restWQ as number[] | undefined;
    const pi = b.userData.pqInv as number[] | undefined;
    const fix = b.userData.armDz as number | undefined;
    const fixX = (b.userData.armDx as number | undefined) ?? 0;
    if (!rw || !pi || fix === undefined) return;
    _e1.set(dx, dy, dz);
    _q1.setFromEuler(_e1);
    _q2.setFromAxisAngle(_zAxis, fix);
    _q5.setFromAxisAngle(_xAxis, fixX);
    _q3.set(rw[0], rw[1], rw[2], rw[3]);
    _q4.set(pi[0], pi[1], pi[2], pi[3]).invert();
    b.quaternion.copy(_q4).multiply(_q1).multiply(_q2).multiply(_q5).multiply(_q3);
  };
  const mv = s.move;
  const ph = s.phase;
  const sl = Math.sin(ph);
  const sr = -sl;
  const atk = Math.sin(Math.PI * Math.min(1, Math.max(0, s.attack)));
  const idle = 1 - mv;
  off('thigh_l', sl * 0.6 * mv, 0, 0);
  off('thigh_r', sr * 0.6 * mv, 0, 0);
  off('calf_l', Math.max(0, Math.sin(ph + 2.1)) * mv, 0, 0);
  off('calf_r', Math.max(0, Math.sin(ph + Math.PI + 2.1)) * mv, 0, 0);
  off('foot_l', -sl * 0.25 * mv, 0, 0);
  off('foot_r', -sr * 0.25 * mv, 0, 0);
  armOff('l', sr * 0.45 * mv - 1.15 * s.block, 0, 0.06 + 0.3 * s.block);
  armOff('r', sl * 0.45 * mv - 1.6 * atk, 0, -0.06 - 0.7 * atk);
  off('lowerarm_l', -0.35 * mv - Math.max(0, sr) * 0.35 * mv - 1.25 * s.block, 0, 0);
  off('lowerarm_r', -0.35 * mv - Math.max(0, sl) * 0.35 * mv - 0.5 * atk, 0, 0);
  off('spine_01', 0.08 * mv, 0, 0);
  off('spine_02', 0, sl * 0.07 * mv - 0.45 * atk, 0);
  off('spine_03', Math.sin(s.t * 1.7) * 0.02 * idle, 0, 0);
  off('neck_01', -0.06 * mv, 0, 0);
  off('head', -0.05 * mv + Math.sin(s.t * 0.6) * 0.02 * idle, Math.sin(s.t * 0.37) * 0.05 * idle, 0);
  const pelvis = bones.get('pelvis');
  if (pelvis) {
    const rp = pelvis.userData.restP as [number, number, number] | undefined;
    if (rp) pelvis.position.y = rp[1] + Math.abs(Math.cos(ph)) * 0.03 * mv;
  }
}

export class HeroFigure {
  readonly group = new THREE.Group();
  private root: THREE.Group;
  private bones = new Map<string, THREE.Bone>();
  private morphMeshes: THREE.Mesh[] = [];
  private phase: number;
  private blink = 0;
  private nextBlink: number;
  private cloth: { mesh: THREE.Mesh; kit: boolean }[] = [];

  constructor(base: CharacterBase, a: Appearance, withArmor: boolean, seed = 1) {
    this.root = skeletonClone(base.template) as THREE.Group;
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = (m.material as THREE.Material).clone();
        if (m.morphTargetInfluences) this.morphMeshes.push(m);
      }
      const b = o as THREE.Bone;
      if (b.isBone) this.bones.set(b.name, b);
    });
    const armor = this.root.getObjectByName('armor');
    if (armor) armor.visible = withArmor;
    applyAppearance(this.root, a);
    setAppearanceColors(this.root, a);
    this.root.updateMatrixWorld(true);
    for (const part of buildGearParts(base, withArmor)) {
      const bone = this.bones.get(part.bone);
      const g = part.geometry.clone();
      if (!bone) {
        g.dispose();
        continue;
      }
      g.applyMatrix4(bone.matrixWorld.clone().invert());
      const mat = part.metal
        ? new THREE.MeshStandardMaterial({ color: part.color, metalness: 1, roughness: 0.35, envMapIntensity: 1.2 })
        : new THREE.MeshStandardMaterial({ color: part.kit ? a.kitColor : part.color, roughness: 0.85 });
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      bone.add(mesh);
      this.cloth.push({ mesh, kit: part.kit });
    }
    this.phase = (seed % 7) * 0.9;
    this.nextBlink = 2 + (seed % 5);
    this.group.add(this.root);
    this.group.scale.setScalar(1.0);
  }

  update(t: number, dt: number, move: number, attack = 0, block = 0): void {
    this.phase += dt * 7.2 * move;
    poseRig(this.bones, { phase: this.phase, move, attack, block, t });
    if (charDebug.armDir.length === 0) {
      this.root.updateMatrixWorld(true);
      const ua = this.bones.get('upperarm_l');
      const hand = this.bones.get('hand_l');
      if (ua && hand) {
        charDebug.armDir = hand
          .getWorldPosition(new THREE.Vector3())
          .sub(ua.getWorldPosition(new THREE.Vector3()))
          .normalize()
          .toArray();
      }
    }
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 1;
      this.nextBlink = 2.5 + (t % 3);
    }
    this.blink = Math.max(0, this.blink - dt * 7);
    for (const m of this.morphMeshes) {
      const d = m.morphTargetDictionary;
      const infl = m.morphTargetInfluences;
      if (!d || !infl) continue;
      if (d.blink_left !== undefined) infl[d.blink_left] = this.blink;
      if (d.blink_right !== undefined) infl[d.blink_right] = this.blink;
    }
  }

  setAppearance(a: Appearance): void {
    applyAppearance(this.root, a);
    setAppearanceColors(this.root, a);
    for (const c of this.cloth) {
      if (c.kit) (c.mesh.material as THREE.MeshStandardMaterial).color.setHex(a.kitColor);
    }
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) (m.material as THREE.Material).dispose();
    });
    for (const c of this.cloth) c.mesh.geometry.dispose();
    this.group.removeFromParent();
  }
}

export function armySourceMeshes(base: CharacterBase): THREE.SkinnedMesh[] {
  const out: THREE.SkinnedMesh[] = [];
  base.template.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && m.name !== 'Teeth' && m.name !== 'Tongue') out.push(m);
  });
  return out;
}

export function buildArmyGeometry(base: CharacterBase): { geometry: THREE.BufferGeometry; materials: THREE.Material[] } {
  const meshes = armySourceMeshes(base);
  const geos: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  for (const m of meshes) {
    const g = m.geometry.clone();
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
    }
    g.morphAttributes = {};
    g.morphTargetsRelative = false;
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    geos.push(g);
    materials.push(m.material as THREE.Material);
  }
  const clothRanges: { start: number; count: number; kit: boolean }[] = [];
  let acc = geos.reduce((n, g) => n + g.attributes.position.count, 0);
  for (const part of buildGearParts(base, true)) {
    const g = part.geometry.clone();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    clothRanges.push({ start: acc, count: g.attributes.position.count, kit: part.kit });
    acc += g.attributes.position.count;
    geos.push(g);
    materials.push(
      part.metal
        ? new THREE.MeshStandardMaterial({ color: part.color, metalness: 1, roughness: 0.35, envMapIntensity: 1.2 })
        : new THREE.MeshStandardMaterial({ color: part.kit ? 0xffffff : part.color, roughness: 0.85 }),
    );
  }
  const merged = mergeGeometries(geos, true);
  if (!merged) throw new Error('army merge failed');
  const count = merged.attributes.position.count;
  const aVert = new Float32Array(count);
  const aKit = new Float32Array(count);
  const pos = merged.attributes.position;
  for (let i = 0; i < count; i++) {
    aVert[i] = i;
    const y = pos.getY(i);
    const x = Math.abs(pos.getX(i));
    const band = THREE.MathUtils.smoothstep(y, 0.82, 0.94) * (1 - THREE.MathUtils.smoothstep(y, 1.36, 1.46));
    const side = 1 - THREE.MathUtils.smoothstep(x, 0.16, 0.26);
    aKit[i] = band * side;
  }
  for (const r of clothRanges) {
    for (let i = r.start; i < r.start + r.count; i++) aKit[i] = r.kit ? 1 : 0;
  }
  merged.setAttribute('aVert', new THREE.BufferAttribute(aVert, 1));
  merged.setAttribute('aKit', new THREE.BufferAttribute(aKit, 1));
  merged.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.4);
  return { geometry: merged, materials };
}

export interface VatMeta {
  verts: number;
  width: number;
  height: number;
  rowsPerFrame: number;
  walk: number;
  attack: number;
  attackStart: number;
}

export interface ArmyAssets {
  geometry: THREE.BufferGeometry;
  materials: THREE.Material[];
  meta: VatMeta;
  uniforms: { uTime: { value: number }; uVat: { value: THREE.Texture } };
}

const VAT_VERT_HEAD = /* glsl */ `
uniform float uTime;
uniform sampler2D uVat;
uniform vec2 uVatSize;
uniform float uRows;
uniform float uWalk;
uniform float uAtk;
uniform float uAtkStart;
attribute float aVert;
attribute float aKit;
attribute float aState;
attribute float aPhase;
attribute vec3 aTint;
varying float vKit;
varying vec3 vTint;
vec2 vatUV(float frame, float vert) {
  float x = mod(vert, uVatSize.x);
  float y = floor(vert / uVatSize.x) + frame * uRows;
  return (vec2(x, y) + 0.5) / uVatSize;
}
`;

const VAT_VERT_BODY = /* glsl */ `
float clipStart = 0.0;
float clipLen = uWalk;
float speed = 9.0;
if (aState > 0.5 && aState < 1.5) { clipStart = uAtkStart; clipLen = uAtk; speed = 6.0; }
if (aState > 1.5) { clipLen = 1.0; speed = 0.0; }
float f = speed > 0.0 ? mod(uTime * speed + aPhase * clipLen, clipLen) : 0.0;
float f0 = floor(f);
float f1 = mod(f0 + 1.0, clipLen);
vec3 transformed = mix(
  texture2D(uVat, vatUV(clipStart + f0, aVert)).xyz,
  texture2D(uVat, vatUV(clipStart + f1, aVert)).xyz,
  f - f0);
vKit = aKit;
vTint = aTint;
`;

const VAT_FRAG_HEAD = /* glsl */ `
varying float vKit;
varying vec3 vTint;
`;

const VAT_FRAG_BODY = /* glsl */ `
#include <color_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vTint * 1.7, vKit);
`;

export async function loadArmyAssets(base: CharacterBase): Promise<ArmyAssets> {
  const { geometry, materials } = buildArmyGeometry(base);
  const [bin, meta] = await Promise.all([
    fetch(BASE + 'char/vat.bin').then((r) => {
      if (!r.ok) throw new Error(`vat.bin HTTP ${r.status}`);
      return r.arrayBuffer();
    }),
    fetch(BASE + 'char/vat.json').then((r) => {
      if (!r.ok) throw new Error(`vat.json HTTP ${r.status}`);
      return r.json() as Promise<VatMeta>;
    }),
  ]);
  const tex = new THREE.DataTexture(new Uint16Array(bin), meta.width, meta.height, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  const uniforms = {
    uTime: { value: 0 },
    uVat: { value: tex },
    uVatSize: { value: new THREE.Vector2(meta.width, meta.height) },
    uRows: { value: meta.rowsPerFrame },
    uWalk: { value: meta.walk },
    uAtk: { value: meta.attack },
    uAtkStart: { value: meta.attackStart },
  };
  for (const m of materials) {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = VAT_VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', VAT_VERT_BODY);
      sh.fragmentShader = VAT_FRAG_HEAD + sh.fragmentShader.replace('#include <color_fragment>', VAT_FRAG_BODY);
    };
    m.customProgramCacheKey = () => 'kurd-vat';
  }
  return { geometry, materials, meta, uniforms };
}
