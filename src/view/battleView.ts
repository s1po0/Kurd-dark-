import * as THREE from 'three';
import { BattleSim, FIELD_SIZE, battleHeight } from '../battle/battleSim';
import { Biome } from '../core/types';
import { Rng } from '../core/rng';
import { buildSpear, buildBow, buildHorse, buildSoldierBody, buildSoldierKit, buildArcherBody } from './soldiers';
import { mergeParts, box, cyl, cone, ico } from './geometry';
import { Flag } from './flags';
import { unitCapPerSide, settings } from '../core/settings';
import { basicPbrMaterial, loadTexSet } from './pbr';
import { loadCharacterBase, loadArmyAssets, HeroFigure, DEFAULT_APPEARANCE, type CharacterBase, type ArmyAssets, type Appearance } from './characters';

const RES = 97;

export class BattleView {
  readonly group = new THREE.Group();
  readonly terrainMesh: THREE.Mesh;
  /** Phase 3: kept for Phase 6 wet-darkening adjustments. */
  private terrainMat: THREE.MeshStandardMaterial;
  private army: THREE.InstancedMesh | null = null;
  private armyAssets: ArmyAssets | null = null;
  private aState: THREE.InstancedBufferAttribute | null = null;
  private aPhase: THREE.InstancedBufferAttribute | null = null;
  private aTint: THREE.InstancedBufferAttribute | null = null;
  private spear: THREE.InstancedMesh;
  private bow: THREE.InstancedMesh;
  private horse: THREE.InstancedMesh;
  private fbBody: THREE.InstancedMesh;
  private fbKit: THREE.InstancedMesh;
  private fbArcher: THREE.InstancedMesh;
  private fallbackActive = true;
  private prevPos = new Map<number, { x: number; z: number }>();
  private ring: THREE.Mesh;
  /** Phase 6: GPU rain shader material (null on low quality). */
  private rainMat: THREE.ShaderMaterial | null = null;
  private flags: Flag[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pv = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private color = new THREE.Color();
  private sim: BattleSim;
  private charBase: CharacterBase | null = null;
  private hero: HeroFigure | null = null;
  private lastT = 0;
  private atkPhase = 0;
  private lastPX = 0;
  private lastPZ = 0;

  constructor(sim: BattleSim, private appearance: Appearance = DEFAULT_APPEARANCE) {
    this.sim = sim;
    loadCharacterBase()
      .then((b) => {
        this.charBase = b;
        return loadArmyAssets(b);
      })
      .then((a) => this.initArmy(a))
      .catch((e) => {
        console.warn('army assets failed', e);
      });
    const rng = new Rng(sim.seed ^ 0x5151);
    const step = FIELD_SIZE / (RES - 1);
    const positions = new Float32Array(RES * RES * 3);
    const colors = new Float32Array(RES * RES * 3);
    const uvs = new Float32Array(RES * RES * 2);
    const indices: number[] = [];
    const base = new THREE.Color(
      sim.biome === Biome.Forest ? 0x4e6238 : sim.biome === Biome.Hills ? 0x7c7a4e : sim.biome === Biome.Mountains ? 0x8b8378 : sim.biome === Biome.Farmland ? 0x97934f : 0x77894a,
    );
    const tmp = new THREE.Color();
    for (let gy = 0; gy < RES; gy++) {
      for (let gx = 0; gx < RES; gx++) {
        const i = gy * RES + gx;
        const x = gx * step - FIELD_SIZE / 2;
        const z = gy * step - FIELD_SIZE / 2;
        const h = battleHeight(x, z, sim.seed, sim.biome);
        positions[i * 3] = x;
        positions[i * 3 + 1] = h;
        positions[i * 3 + 2] = z;
        tmp.copy(base).multiplyScalar(0.9 + rng.next() * 0.2);
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
        uvs[i * 2] = gx / (RES - 1);
        uvs[i * 2 + 1] = gy / (RES - 1);
      }
    }
    for (let gy = 0; gy < RES - 1; gy++) {
      for (let gx = 0; gx < RES - 1; gx++) {
        const a = gy * RES + gx;
        indices.push(a, a + RES, a + 1, a + 1, a + RES, a + RES + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    // Phase 3 (PBR): CC0 set by biome through the shared pbr.ts pipeline.
    // Cloned textures keep campaign repeats untouched; low quality keeps the
    // Phase 1 vertex-colour material exactly as before.
    const terrainPbr = basicPbrMaterial();
    terrainPbr.material.roughness = 0.95;
    terrainPbr.material.envMapIntensity = 0.35;
    this.terrainMat = terrainPbr.material;
    if (settings.quality !== 'low') {
      const slug = sim.biome === Biome.Mountains || sim.biome === Biome.Snow || sim.biome === Biome.Hills
        ? 'rock_face'
        : sim.biome === Biome.Farmland
          ? 'brown_mud_02'
          : 'aerial_grass_rock';
      loadTexSet(slug)
        .then((ts) => {
          const clone = (t: THREE.Texture) => {
            const c = t.clone();
            c.wrapS = c.wrapT = THREE.RepeatWrapping;
            c.repeat.set(24, 24);
            c.needsUpdate = true;
            return c;
          };
          const rough = clone(ts.roughnessMap);
          terrainPbr.apply({ map: clone(ts.map), normalMap: clone(ts.normalMap), roughnessMap: rough });
          terrainPbr.material.aoMap = rough;
          terrainPbr.material.aoMapIntensity = 0.3;
          terrainPbr.material.needsUpdate = true;
        })
        .catch(() => {});
    }
    this.terrainMesh = new THREE.Mesh(geo, this.terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);

    if (sim.biome === Biome.Forest || sim.biome === Biome.Plains) {
      const treeGeo = sim.biome === Biome.Forest
        ? mergeParts([cyl(0.13, 0.2, 1.3, 6, 0, 0.65, 0, 0x5a4632), cone(1.35, 1.7, 7, 0, 2, 0, 0x2f4d2a), cone(1.05, 1.5, 7, 0, 2.95, 0, 0x37592f), cone(0.72, 1.3, 7, 0, 3.85, 0, 0x406636)])
        : mergeParts([cyl(0.15, 0.24, 1.7, 6, 0, 0.85, 0, 0x5f4a34), ico(1.25, 0, 0, 2.7, 0, 0x4a7038), ico(0.95, 0, 0.65, 3.15, 0.3, 0x557d40)]);
      const n = sim.biome === Biome.Forest ? 90 : 14;
      const trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), n);
      for (let k = 0; k < n; k++) {
        const x = rng.range(-58, 58);
        const z = rng.range(-58, 58);
        if (Math.abs(z) < 20 && Math.abs(x) < 25) { continue; }
        const s = 0.8 + rng.next() * 0.7;
        this.pv.set(x, battleHeight(x, z, sim.seed, sim.biome) - 0.1, z);
        this.sc.set(s, s, s);
        this.q.setFromEuler(new THREE.Euler(0, rng.next() * 6.28, 0));
        this.m.compose(this.pv, this.q, this.sc);
        trees.setMatrixAt(k, this.m);
      }
      trees.castShadow = true;
      this.group.add(trees);
    }

    const grassy = sim.biome === Biome.Plains || sim.biome === Biome.Farmland || sim.biome === Biome.Hills;
    const rocky = sim.biome === Biome.Hills || sim.biome === Biome.Mountains || sim.biome === Biome.Snow;
    if (grassy || rocky) {
      const grassGeo = mergeParts([
        cone(0.06, 0.42, 4, -0.06, 0.2, 0, 0x6d8040),
        cone(0.05, 0.36, 4, 0.07, 0.17, 0.04, 0x7a8c48),
        cone(0.05, 0.3, 4, 0, 0.14, -0.07, 0x647a3c),
      ]);
      const gn = grassy ? 420 : 140;
      const grass = new THREE.InstancedMesh(grassGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), gn);
      for (let k = 0; k < gn; k++) {
        const x = rng.range(-58, 58);
        const z = rng.range(-58, 58);
        const s = 0.7 + rng.next() * 0.9;
        this.pv.set(x, battleHeight(x, z, sim.seed, sim.biome), z);
        this.sc.set(s, s, s);
        this.q.setFromEuler(new THREE.Euler(0, rng.next() * 6.28, 0));
        this.m.compose(this.pv, this.q, this.sc);
        grass.setMatrixAt(k, this.m);
      }
      this.group.add(grass);
    }
    if (rocky) {
      const rn = 70;
      const rockPbr = basicPbrMaterial(0x9a948a);
      rockPbr.material.roughness = 0.95;
      if (settings.quality !== 'low') {
        loadTexSet('rock_face')
          .then((s) => {
            const clone = (t: THREE.Texture) => {
              const c = t.clone();
              c.wrapS = c.wrapT = THREE.RepeatWrapping;
              c.repeat.set(2, 2);
              c.needsUpdate = true;
              return c;
            };
            rockPbr.apply({ map: clone(s.map), normalMap: clone(s.normalMap), roughnessMap: clone(s.roughnessMap) });
          })
          .catch(() => {});
      }
      const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.7, 0), rockPbr.material, rn);
      for (let k = 0; k < rn; k++) {
        const x = rng.range(-58, 58);
        const z = rng.range(-58, 58);
        const s = 0.3 + rng.next() * 0.9;
        this.pv.set(x, battleHeight(x, z, sim.seed, sim.biome) + 0.05, z);
        this.sc.set(s, s * (0.5 + rng.next() * 0.7), s);
        this.q.setFromEuler(new THREE.Euler(rng.next() * 0.4, rng.next() * 6.28, rng.next() * 0.4));
        this.m.compose(this.pv, this.q, this.sc);
        rocks.setMatrixAt(k, this.m);
      }
      rocks.castShadow = true;
      this.group.add(rocks);
    }

    // Phase 2 geometry: battlefield props as single InstancedMesh groups each.
    // Placed after the existing props so seeded layout above is unchanged;
    // positions keep clear of the central fighting lane (|x| < 16, |z| < 30).
    {
      const stakeGeo = mergeParts([
        cyl(0.02, 0.07, 1.5, 5, -0.22, 0.62, 0, 0x5f4a34, 0, 0.18),
        cone(0.07, 0.3, 5, -0.35, 1.42, 0, 0x6b4f33),
        cyl(0.02, 0.07, 1.7, 5, 0, 0.72, 0.05, 0x6b4f33),
        cone(0.07, 0.3, 5, 0, 1.68, 0.05, 0x7a5c3e),
        cyl(0.02, 0.07, 1.5, 5, 0.22, 0.62, 0, 0x5f4a34, 0, -0.18),
        cone(0.07, 0.3, 5, 0.35, 1.42, 0, 0x6b4f33),
      ]);
      const stakeCount = 42;
      const stakes = new THREE.InstancedMesh(
        stakeGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
        stakeCount,
      );
      let placed = 0;
      for (let attempt = 0; attempt < stakeCount * 4 && placed < stakeCount; attempt++) {
        const x = rng.range(-56, 56);
        const z = rng.range(-56, 56);
        if (Math.abs(x) < 18 && Math.abs(z) < 30) continue;
        const s = rng.range(0.8, 1.25);
        this.pv.set(x, battleHeight(x, z, sim.seed, sim.biome) - 0.05, z);
        this.sc.set(s, s, s);
        this.q.setFromEuler(new THREE.Euler(0, rng.next() * 6.28, 0));
        this.m.compose(this.pv, this.q, this.sc);
        stakes.setMatrixAt(placed++, this.m);
      }
      stakes.count = placed;
      stakes.castShadow = true;
      this.group.add(stakes);

      const crateGeo = mergeParts([
        box(0.85, 0.65, 0.85, 0, 0.33, 0, 0x7a5c3e),
        box(0.62, 0.5, 0.62, 0.1, 0.9, 0.05, 0x6b4f33, 0.4),
        cyl(0.26, 0.3, 0.75, 7, 0.75, 0.38, 0.15, 0x5f4a34),
        cyl(0.31, 0.31, 0.05, 7, 0.75, 0.55, 0.15, 0x3a2a20),
      ]);
      const crateCount = 16;
      const cratePbr = basicPbrMaterial();
      cratePbr.material.roughness = 0.9;
      if (settings.quality !== 'low') {
        loadTexSet('wood_planks')
          .then((ts) => cratePbr.apply(ts))
          .catch(() => {});
      }
      const crates = new THREE.InstancedMesh(crateGeo, cratePbr.material, crateCount);
      for (let k = 0; k < crateCount; k++) {
        const x = (rng.next() < 0.5 ? -1 : 1) * rng.range(14, 30);
        const z = (rng.next() < 0.5 ? -1 : 1) * rng.range(32, 52);
        const s = rng.range(0.85, 1.3);
        this.pv.set(x, battleHeight(x, z, sim.seed, sim.biome), z);
        this.sc.set(s, s, s);
        this.q.setFromEuler(new THREE.Euler(0, rng.next() * 6.28, 0));
        this.m.compose(this.pv, this.q, this.sc);
        crates.setMatrixAt(k, this.m);
      }
      crates.castShadow = true;
      this.group.add(crates);

      // Phase 4 (reflections): damp hollows as ONE InstancedMesh of flat
      // clearcoat patches. Reflections come from the existing PMREM
      // environment (scene.ts) — no Reflector, no per-frame CubeCamera.
      const puddleGeo = new THREE.CircleGeometry(1, 20);
      puddleGeo.rotateX(-Math.PI / 2);
      const puddleMat = new THREE.MeshPhysicalMaterial({
        color: 0x453d2f,
        roughness: 0.14,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.18,
        envMapIntensity: 1.5,
        transparent: true,
        opacity: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const puddles = new THREE.InstancedMesh(puddleGeo, puddleMat, 6);
      for (let k = 0; k < 6; k++) {
        let x = 0;
        let z = 0;
        do {
          x = rng.range(-44, 44);
          z = rng.range(-48, 48);
        } while (Math.abs(x) < 10 && Math.abs(z) < 26);
        const sx = rng.range(2.2, 4.2);
        const sz = sx * rng.range(0.5, 0.8);
        this.pv.set(x, battleHeight(x, z, sim.seed, sim.biome) + 0.04, z);
        this.sc.set(sx, 1, sz);
        this.q.setFromEuler(new THREE.Euler(0, rng.next() * 6.28, 0));
        this.m.compose(this.pv, this.q, this.sc);
        puddles.setMatrixAt(k, this.m);
      }
      puddles.receiveShadow = true;
      this.group.add(puddles);
    }

    // Phase 6 (fog/grading/rain): GPU rain points — positions/speeds are
    // seeded attributes, the vertex shader integrates the fall from uTime.
    // Zero points (and no wet darkening) on low quality.
    {
      const rainCount = settings.quality === 'low' ? 0 : settings.quality === 'medium' ? 1500 : 3000;
      if (rainCount > 0) {
        const pos = new Float32Array(rainCount * 3);
        const spd = new Float32Array(rainCount);
        for (let k = 0; k < rainCount; k++) {
          pos[k * 3] = rng.range(-72, 72);
          pos[k * 3 + 1] = rng.range(0, 30);
          pos[k * 3 + 2] = rng.range(-72, 72);
          spd[k] = rng.range(8, 13);
        }
        const rainGeo = new THREE.BufferGeometry();
        rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        rainGeo.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
        this.rainMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 } },
          transparent: true,
          depthWrite: false,
          vertexShader: `
            attribute float aSpeed;
            uniform float uTime;
            varying float vA;
            void main() {
              vec3 p = position;
              float fall = mod(p.y - uTime * aSpeed, 30.0);
              p.y = fall;
              p.x += (30.0 - fall) * 0.18;
              vA = smoothstep(0.0, 1.5, fall) * (1.0 - smoothstep(27.0, 30.0, fall));
              vec4 mv = modelViewMatrix * vec4(p, 1.0);
              gl_PointSize = clamp(160.0 / -mv.z, 1.0, 5.0);
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: `
            varying float vA;
            void main() {
              vec2 uv = gl_PointCoord;
              float core = smoothstep(0.5, 0.12, abs(uv.x - 0.5));
              float ends = smoothstep(0.0, 0.25, uv.y) * smoothstep(1.0, 0.72, uv.y);
              gl_FragColor = vec4(vec3(0.72, 0.8, 0.9), core * ends * vA * 0.5);
            }`,
        });
        const rain = new THREE.Points(rainGeo, this.rainMat);
        rain.frustumCulled = false;
        this.group.add(rain);
        // Wet darkening: same rain state darkens + slickens the Phase 3 terrain.
        this.terrainMat.color.setHex(0x8f8a7d);
        this.terrainMat.roughness = 0.7;
      }
      // Cheap light-shaft suggestion: two large additive planes, sun-aligned.
      if (settings.quality !== 'low') {
        const shaftMat = new THREE.MeshBasicMaterial({
          color: 0xffe9bb,
          transparent: true,
          opacity: 0.045,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
        });
        for (const sx of [-24, 18]) {
          const shaft = new THREE.Mesh(new THREE.PlaneGeometry(26, 48), shaftMat);
          shaft.position.set(sx, 20, -30);
          shaft.rotation.set(0.35, 0.4, 0.5);
          this.group.add(shaft);
        }
      }
    }

    const n = sim.units.length;
    const std = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.22, envMapIntensity: 0.55 });
    this.spear = new THREE.InstancedMesh(buildSpear(), std(), n);
    this.bow = new THREE.InstancedMesh(buildBow(), std(), n);
    this.horse = new THREE.InstancedMesh(buildHorse(), std(), n);
    for (const im of [this.spear, this.bow, this.horse]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = true;
      im.count = 0;
      this.group.add(im);
    }

    this.fbBody = new THREE.InstancedMesh(buildSoldierBody(), std(), n);
    this.fbKit = new THREE.InstancedMesh(buildSoldierKit(), std(), n);
    this.fbArcher = new THREE.InstancedMesh(buildArcherBody(), std(), n);
    for (const im of [this.fbBody, this.fbKit, this.fbArcher]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = true;
      im.frustumCulled = false;
      im.count = 0;
      this.group.add(im);
    }
    for (const im of [this.fbKit, this.fbArcher]) {
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd76a });
    // Phase 5: HDR push so the existing bloom (threshold 0.85) picks the ring up.
    ringMat.color.setRGB(2.4, 1.6, 0.55);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.07, 8, 32), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.group.add(this.ring);

    for (const side of [0, 1] as const) {
      const flag = new Flag(sim.forces[side].color, 2.2, 1.3, side * 2.4);
      flag.mesh.position.set(side === 0 ? -8 : 8, 4.6, side === 0 ? -52 : 52);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 5, 6),
        new THREE.MeshStandardMaterial({ color: 0x4a3826 }),
      );
      pole.position.set(side === 0 ? -8 : 8, 2.5, side === 0 ? -52 : 52);
      // Phase 5: gold finial with HDR emissive — a tiny bloom accent per banner.
      const finial = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4a1f, emissive: 0xffb84d, emissiveIntensity: 2.4, roughness: 0.4 }),
      );
      finial.position.set(side === 0 ? -8 : 8, 5.08, side === 0 ? -52 : 52);
      this.group.add(flag.mesh, pole, finial);
      this.flags.push(flag);
    }
  }

  private initArmy(a: ArmyAssets): void {
    const n = this.sim.units.length;
    const geo = a.geometry.clone();
    this.aState = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.aPhase = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.aTint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.aState.setUsage(THREE.DynamicDrawUsage);
    this.aTint.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aState', this.aState);
    geo.setAttribute('aPhase', this.aPhase);
    geo.setAttribute('aTint', this.aTint);
    this.army = new THREE.InstancedMesh(geo, a.materials, n);
    this.army.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.army.frustumCulled = false;
    this.army.count = 0;
    this.group.add(this.army);
    this.armyAssets = a;
    for (let i = 0; i < n; i++) this.aPhase.setX(i, (i * 0.618) % 1);
    this.aPhase.needsUpdate = true;
    this.fallbackActive = false;
    for (const im of [this.fbBody, this.fbKit, this.fbArcher]) {
      im.count = 0;
      im.visible = false;
    }
  }

  update(t: number): void {
    const sim = this.sim;
    const dt = Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    if (this.armyAssets) this.armyAssets.uniforms.uTime.value = t;
    if (this.rainMat) this.rainMat.uniforms.uTime.value = t;
    if (this.charBase && !this.hero) {
      this.hero = new HeroFigure(this.charBase, this.appearance, true, 3);
      this.group.add(this.hero.group);
      const pu0 = sim.units[sim.playerUnitId];
      this.lastPX = pu0.x;
      this.lastPZ = pu0.z;
    }
    let iArmy = 0;
    let iSpear = 0;
    let iBow = 0;
    let iHorse = 0;
    let iFbBody = 0;
    let iFbArcher = 0;
    const sideShown = [0, 0];
    const cap = unitCapPerSide();

    for (const u of sim.units) {
      if (sideShown[u.side] >= cap) continue;
      const y = sim.heightAt(u.x, u.z);
      const dead = u.state === 'dead';
      const mounted = u.category === 'cavalry' || u.category === 'horseArcher';
      const archer = u.category === 'archer' || u.category === 'horseArcher';

      if (dead && Math.abs(u.z) > FIELD_SIZE / 2 + 3) continue;
      sideShown[u.side]++;

      this.e.set(dead ? Math.PI / 2 : 0, u.facing, 0);
      this.q.setFromEuler(this.e);
      const baseY = dead ? y + 0.3 : y;

      if (mounted && !dead && iHorse < this.horse.instanceMatrix.count) {
        this.pv.set(u.x, y, u.z);
        this.sc.set(1, 1, 1);
        this.m.compose(this.pv, this.q, this.sc);
        this.horse.setMatrixAt(iHorse++, this.m);
      }
      const ry = mounted && !dead ? y + 0.92 : baseY;
      const rs = mounted && !dead ? 0.92 : 1;
      const heroPlayer = u.isPlayer && this.hero !== null && !dead;
      if (heroPlayer && this.hero) {
        const moved = Math.hypot(u.x - this.lastPX, u.z - this.lastPZ) > 0.002 ? 1 : 0;
        this.lastPX = u.x;
        this.lastPZ = u.z;
        const inp = sim.playerInput;
        this.atkPhase = inp.attack ? (this.atkPhase + dt * 2.4) % 1 : 0;
        this.hero.group.position.set(u.x, ry, u.z);
        this.hero.group.rotation.y = u.facing;
        this.hero.group.visible = true;
        this.hero.update(t, dt, moved, this.atkPhase, inp.block ? 1 : 0);
      }
      if (!heroPlayer) {
        this.pv.set(u.x, ry, u.z);
        this.sc.set(rs, rs, rs);
        this.m.compose(this.pv, this.q, this.sc);
        if (this.army && this.aState && this.aTint && iArmy < this.army.instanceMatrix.count) {
          const prev = this.prevPos.get(u.id);
          const moved = prev ? Math.hypot(u.x - prev.x, u.z - prev.z) > 0.002 : false;
          this.prevPos.set(u.id, { x: u.x, z: u.z });
          const tgt = u.target >= 0 ? sim.units[u.target] : null;
          const engaged = !dead && tgt && tgt.state !== 'dead' && Math.hypot(tgt.x - u.x, tgt.z - u.z) < 2.4;
          this.army.setMatrixAt(iArmy, this.m);
          this.aState.setX(iArmy, dead ? 2 : engaged ? 1 : moved ? 0 : 2);
          this.color.setHex(sim.forces[u.side].color);
          if (dead) this.color.multiplyScalar(0.55);
          this.aTint.setXYZ(iArmy, this.color.r, this.color.g, this.color.b);
          iArmy++;
        } else if (this.fallbackActive) {
          this.color.setHex(sim.forces[u.side].color);
          if (dead) this.color.multiplyScalar(0.55);
          if (archer) {
            if (iFbArcher < this.fbArcher.instanceMatrix.count) {
              this.fbArcher.setMatrixAt(iFbArcher, this.m);
              this.fbArcher.setColorAt(iFbArcher, this.color);
              iFbArcher++;
            }
          } else if (iFbBody < this.fbBody.instanceMatrix.count) {
            this.fbBody.setMatrixAt(iFbBody, this.m);
            this.fbKit.setMatrixAt(iFbBody, this.m);
            this.fbKit.setColorAt(iFbBody, this.color);
            iFbBody++;
          }
        }
        if (!this.fallbackActive) {
          if (archer) {
            if (iBow < this.bow.instanceMatrix.count) this.bow.setMatrixAt(iBow++, this.m);
          } else if (iSpear < this.spear.instanceMatrix.count) {
            this.spear.setMatrixAt(iSpear++, this.m);
          }
        }
      }

      if (u.isPlayer && !dead) {
        this.ring.visible = true;
        this.ring.position.set(u.x, y + 0.1, u.z);
      }
    }
    if (this.hero && sim.units[sim.playerUnitId].state === 'dead') this.hero.group.visible = false;
    if (sim.playerUnitId >= 0 && sim.units[sim.playerUnitId].state === 'dead') this.ring.visible = false;

    if (this.army) this.army.count = iArmy;
    this.spear.count = iSpear;
    this.bow.count = iBow;
    this.horse.count = iHorse;
    for (const im of [this.spear, this.bow, this.horse]) im.instanceMatrix.needsUpdate = true;
    if (this.fallbackActive) {
      this.fbBody.count = iFbBody;
      this.fbKit.count = iFbBody;
      this.fbArcher.count = iFbArcher;
      for (const im of [this.fbBody, this.fbKit, this.fbArcher]) im.instanceMatrix.needsUpdate = true;
      if (this.fbKit.instanceColor) this.fbKit.instanceColor.needsUpdate = true;
      if (this.fbArcher.instanceColor) this.fbArcher.instanceColor.needsUpdate = true;
    }
    if (this.army) this.army.instanceMatrix.needsUpdate = true;
    if (this.aState) this.aState.needsUpdate = true;
    if (this.aTint) this.aTint.needsUpdate = true;
    for (const f of this.flags) f.update(t);
  }

  dispose(): void {
    if (this.rainMat) this.rainMat.dispose();
    if (this.hero) this.hero.dispose();
    if (this.armyAssets) this.armyAssets.uniforms.uVat.value.dispose();
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.group.removeFromParent();
  }
}
