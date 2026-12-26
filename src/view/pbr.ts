import * as THREE from 'three';

const BASE = import.meta.env.BASE_URL + 'assets/';

export interface TexSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

const loader = new THREE.TextureLoader();
const setCache = new Map<string, Promise<TexSet>>();

function tex(url: string, srgb: boolean): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 4;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        resolve(t);
      },
      undefined,
      reject,
    );
  });
}

export function loadTexSet(slug: string): Promise<TexSet> {
  let p = setCache.get(slug);
  if (!p) {
    p = Promise.all([
      tex(`${BASE}tex/${slug}_diff.webp`, true),
      tex(`${BASE}tex/${slug}_nor.webp`, false),
      tex(`${BASE}tex/${slug}_rough.webp`, false),
    ]).then(([map, normalMap, roughnessMap]) => ({ map, normalMap, roughnessMap }));
    setCache.set(slug, p);
  }
  return p;
}

export interface WorldSets {
  grass: TexSet;
  dirt: TexSet;
  rock: TexSet;
  slate: TexSet;
  brick: TexSet;
  plaster: TexSet;
  wood: TexSet;
  roof: TexSet;
}

let worldPromise: Promise<WorldSets> | null = null;
export const pbrDebug = { setsLoaded: false, setsError: '' };
export function loadWorldSets(): Promise<WorldSets> {
  if (!worldPromise) {
    worldPromise = Promise.all([
      loadTexSet('aerial_grass_rock'),
      loadTexSet('brown_mud_02'),
      loadTexSet('rock_face'),
      loadTexSet('castle_wall_slates'),
      loadTexSet('castle_brick_07'),
      loadTexSet('white_plaster_02'),
      loadTexSet('wood_planks'),
      loadTexSet('clay_roof_tiles_02'),
    ]).then(([grass, dirt, rock, slate, brick, plaster, wood, roof]) => {
      pbrDebug.setsLoaded = true;
      return { grass, dirt, rock, slate, brick, plaster, wood, roof };
    }).catch((e) => {
      pbrDebug.setsError = String(e);
      throw e;
    });
  }
  return worldPromise;
}

const VERT_HEAD = `
varying vec3 vWPos;
varying vec3 vWNorm;
`;
const VERT_BODY = `
#include <worldpos_vertex>
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWNorm = normalize(mat3(modelMatrix) * objectNormal);
`;
const FRAG_HEAD = `
varying vec3 vWPos;
varying vec3 vWNorm;
uniform sampler2D uDiff;
uniform sampler2D uNor;
uniform sampler2D uRough;
uniform float uScale;
vec3 triW() {
  vec3 bw = pow(abs(vWNorm), vec3(4.0));
  return bw / (bw.x + bw.y + bw.z);
}
vec2 triUV(int axis) {
  if (axis == 0) return vWPos.zy * uScale;
  if (axis == 1) return vWPos.xz * uScale;
  return vWPos.xy * uScale;
}
vec4 triSample(sampler2D t) {
  vec3 tw = triW();
  return texture2D(t, triUV(0)) * tw.x + texture2D(t, triUV(1)) * tw.y + texture2D(t, triUV(2)) * tw.z;
}
`;
const FRAG_DIFF = `
vec4 triD = triSample(uDiff);
diffuseColor.rgb *= triD.rgb;
`;
const FRAG_ROUGH = `
float roughnessFactor = roughness;
roughnessFactor *= triSample(uRough).g;
`;
const FRAG_NOR = `
`;

function placeholderTex(): THREE.Texture {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

function injectTriplanar(mat: THREE.MeshStandardMaterial, scale: number) {
  const placeholder = placeholderTex();
  const uniforms = {
    uDiff: { value: placeholder as THREE.Texture },
    uNor: { value: placeholder as THREE.Texture },
    uRough: { value: placeholder as THREE.Texture },
    uScale: { value: scale },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace('#include <worldpos_vertex>', VERT_BODY);
    shader.fragmentShader = FRAG_HEAD + shader.fragmentShader
      .replace('#include <map_fragment>', FRAG_DIFF)
      .replace('#include <roughnessmap_fragment>', FRAG_ROUGH)
      .replace('#include <normal_fragment_maps>', FRAG_NOR);
  };
  mat.customProgramCacheKey = () => 'triplanar';
  return {
    material: mat,
    apply(s: TexSet) {
      uniforms.uDiff.value = s.map;
      uniforms.uNor.value = s.normalMap;
      uniforms.uRough.value = s.roughnessMap;
    },
  };
}

export function triplanarMaterial(scale: number, tint = 0xffffff): { material: THREE.MeshStandardMaterial; apply: (s: TexSet) => void } {
  const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 1, metalness: 0, vertexColors: true });
  return injectTriplanar(mat, scale);
}

export function basicPbrMaterial(tint = 0xffffff): { material: THREE.MeshStandardMaterial; apply: (s: TexSet) => void } {
  const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 1, metalness: 0, vertexColors: true });
  mat.normalScale.set(0.8, 0.8);
  return {
    material: mat,
    apply(s: TexSet) {
      mat.map = s.map;
      mat.normalMap = s.normalMap;
      mat.roughnessMap = s.roughnessMap;
      mat.needsUpdate = true;
    },
  };
}

const SPLAT_VERT_HEAD = `
attribute vec3 aW;
varying vec3 vSW;
`;
const SPLAT_FRAG_HEAD = `
varying vec3 vSW;
uniform float uNight;
uniform sampler2D uDiffB;
uniform sampler2D uDiffC;
uniform sampler2D uNorB;
uniform sampler2D uNorC;
uniform sampler2D uRoughB;
uniform sampler2D uRoughC;
vec4 triSampleB(sampler2D t) {
  vec3 tw = triW();
  return texture2D(t, triUV(0)) * tw.x + texture2D(t, triUV(1)) * tw.y + texture2D(t, triUV(2)) * tw.z;
}
vec4 triSampleC(sampler2D t) {
  vec3 tw = triW();
  return texture2D(t, triUV(0)) * tw.x + texture2D(t, triUV(1)) * tw.y + texture2D(t, triUV(2)) * tw.z;
}
vec3 splatW() {
  vec3 sw = clamp(vSW, 0.0, 1.0);
  return sw / max(1e-4, sw.x + sw.y + sw.z);
}
vec2 splUV() { return vWPos.xz * uScale; }
vec4 splA(sampler2D t) { return texture2D(t, splUV()); }
vec4 splB(sampler2D t) { return texture2D(t, splUV()); }
vec4 splC(sampler2D t) { return texture2D(t, splUV()); }
`;
const SPLAT_NOR = `
vec3 swN = splatW();
vec3 nA = texture2D(uNor, splUV()).xyz * 2.0 - 1.0;
vec3 nB = triSampleB(uNorB).xyz * 2.0 - 1.0;
vec3 nC = triSampleC(uNorC).xyz * 2.0 - 1.0;
vec3 mapN = normalize(nA * swN.x + nB * swN.y + nC * swN.z);
vec3 detN = texture2D(uNor, splUV() * 6.7).xyz * 2.0 - 1.0;
mapN = normalize(mix(mapN, detN, 0.35));
mapN.xy *= 0.85;
vec3 q0 = dFdx(-vViewPosition);
vec3 q1 = dFdy(-vViewPosition);
vec2 st0 = dFdx(splUV());
vec2 st1 = dFdy(splUV());
vec3 q1p = cross(q1, normal);
vec3 q0p = cross(normal, q0);
vec3 T = q1p * st0.x + q0p * st1.x;
vec3 B = q1p * st0.y + q0p * st1.y;
float det = max(dot(T, T), dot(B, B));
float scl = det == 0.0 ? 0.0 : inversesqrt(det);
mat3 tbn = mat3(T * scl, B * scl, normal);
normal = normalize(tbn * mapN);
`;

export function splatTerrainMaterial(scale: number): {
  material: THREE.MeshStandardMaterial;
  apply: (s: WorldSets) => void;
  setNight: (n: number) => void;
} {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true });
  const placeholder = placeholderTex();
  const uniforms = {
    uDiff: { value: placeholder as THREE.Texture },
    uNor: { value: placeholder as THREE.Texture },
    uRough: { value: placeholder as THREE.Texture },
    uDiffB: { value: placeholder as THREE.Texture },
    uNorB: { value: placeholder as THREE.Texture },
    uRoughB: { value: placeholder as THREE.Texture },
    uDiffC: { value: placeholder as THREE.Texture },
    uNorC: { value: placeholder as THREE.Texture },
    uRoughC: { value: placeholder as THREE.Texture },
    uScale: { value: scale },
    uNight: { value: 0 },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = SPLAT_VERT_HEAD + VERT_HEAD + shader.vertexShader
      .replace('#include <worldpos_vertex>', VERT_BODY + '\nvSW = aW;');
    shader.fragmentShader = FRAG_HEAD + SPLAT_FRAG_HEAD + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 swD = splatW();
        diffuseColor.rgb *= splA(uDiff).rgb * swD.x + splB(uDiffB).rgb * swD.y + splC(uDiffC).rgb * swD.z;
      `)
      .replace('#include <roughnessmap_fragment>', `
        vec3 swR = splatW();
        float roughnessFactor = roughness * (splA(uRough).g * swR.x + splB(uRoughB).g * swR.y + splC(uRoughC).g * swR.z);
      `)
      .replace('#include <normal_fragment_maps>', SPLAT_NOR)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uNight * 0.45 * vec3(0.6, 0.75, 1.0);`);
  };
  mat.customProgramCacheKey = () => 'splat-terrain';
  return {
    material: mat,
    setNight(n: number) {
      uniforms.uNight.value = n;
    },
    apply(s: WorldSets) {
      uniforms.uDiff.value = s.grass.map;
      uniforms.uNor.value = s.grass.normalMap;
      uniforms.uRough.value = s.grass.roughnessMap;
      uniforms.uDiffB.value = s.dirt.map;
      uniforms.uNorB.value = s.dirt.normalMap;
      uniforms.uRoughB.value = s.dirt.roughnessMap;
      uniforms.uDiffC.value = s.rock.map;
      uniforms.uNorC.value = s.rock.normalMap;
      uniforms.uRoughC.value = s.rock.roughnessMap;
    },
  };
}
