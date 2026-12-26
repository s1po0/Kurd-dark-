import * as THREE from 'three';
import type { SceneBundle } from './scene';

const SUN_HIGH = new THREE.Color(0xffe6c4);
const SUN_LOW = new THREE.Color(0xff9a4d);
const FOG_DAY = new THREE.Color(0xcfc4a8);
const FOG_DUSK = new THREE.Color(0xd88a5a);
const FOG_NIGHT = new THREE.Color(0x101823);
const HEMI_DAY = new THREE.Color(0xcfe4f5);
const HEMI_NIGHT = new THREE.Color(0x24344d);
const GROUND_DAY = new THREE.Color(0x6b5a42);
const GROUND_NIGHT = new THREE.Color(0x141a22);
const AMB_DAY = new THREE.Color(0xbfd4e8);
const AMB_NIGHT = new THREE.Color(0x2a3a55);

export class DayNight {
  day = 1;
  private sunDir = new THREE.Vector3();
  private moonDir = new THREE.Vector3();
  private tmp = new THREE.Color();

  constructor(private b: SceneBundle, private sky: THREE.Mesh) {}

  update(totalMinutes: number, cx: number, cz: number): void {
    const h = (totalMinutes / 60) % 24;
    const ang = ((h - 6) / 12) * Math.PI;
    const elev = Math.sin(ang) * 1.08;
    const sinE = Math.sin(elev);
    const cosE = Math.cos(elev);
    this.sunDir.set(cosE * Math.cos(ang), sinE, cosE * Math.sin(ang));
    const day = THREE.MathUtils.smoothstep(sinE, -0.12, 0.1);
    const dusk = Math.max(0, 1 - Math.abs(sinE) / 0.3) * THREE.MathUtils.smoothstep(sinE, -0.25, -0.06);
    const night = 1 - day;
    this.day = day;

    const u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    u.uSun.value.copy(this.sunDir);
    u.uDay.value = day;
    u.uDusk.value = dusk;

    const sun = this.b.sun;
    sun.intensity = 3.2 * day;
    sun.visible = day > 0.01;
    sun.color.copy(SUN_LOW).lerp(SUN_HIGH, THREE.MathUtils.clamp(sinE / 0.5, 0, 1));
    sun.position.set(cx + this.sunDir.x * 140, Math.max(this.sunDir.y, 0.08) * 140, cz + this.sunDir.z * 140);
    sun.target.position.set(cx, 0, cz);
    sun.target.updateMatrixWorld();

    const moon = this.b.moon;
    const ma = ang + Math.PI;
    this.moonDir.set(Math.cos(0.9) * Math.cos(ma), Math.sin(0.9), Math.cos(0.9) * Math.sin(ma));
    moon.intensity = 0.5 * night;
    moon.visible = night > 0.05;
    moon.position.set(cx + this.moonDir.x * 140, this.moonDir.y * 140, cz + this.moonDir.z * 140);
    moon.target.position.set(cx, 0, cz);
    moon.target.updateMatrixWorld();

    this.b.hemi.intensity = 0.3 * day + 0.12 * night;
    this.b.hemi.color.copy(HEMI_NIGHT).lerp(HEMI_DAY, day);
    this.b.hemi.groundColor.copy(GROUND_NIGHT).lerp(GROUND_DAY, day);
    this.b.ambient.intensity = 0.22 * day + 0.1 * night;
    this.b.ambient.color.copy(AMB_NIGHT).lerp(AMB_DAY, day);
    this.b.scene.environmentIntensity = 0.12 + 0.88 * day;

    const fog = this.b.scene.fog as THREE.Fog;
    this.tmp.copy(FOG_NIGHT).lerp(FOG_DAY, day).lerp(FOG_DUSK, dusk * 0.5);
    fog.color.copy(this.tmp);
  }
}
