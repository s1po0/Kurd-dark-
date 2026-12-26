import * as THREE from 'three';
import { WORLD_SIZE } from '../campaign/terrain';
import { worldToScene } from './terrainMesh';

export class StrategyCamera {
  readonly camera: THREE.PerspectiveCamera;
  target = new THREE.Vector2(WORLD_SIZE / 2, WORLD_SIZE / 2);
  distance = 48;
  flip = false;
  groundY = 0;
  private polar = (55 * Math.PI) / 180;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(50, aspect, 0.5, 700);
    this.apply();
  }

  pan(dxScreen: number, dyScreen: number, viewportH: number): void {
    const scale = (this.distance * 1.2) / viewportH;
    this.target.x -= dxScreen * scale;
    this.target.y -= dyScreen * scale;
    this.clamp();
  }

  zoom(factor: number): void {
    this.distance = Math.max(14, Math.min(170, this.distance * factor));
    this.apply();
  }

  centerOn(x: number, y: number): void {
    this.target.set(x, y);
    this.clamp();
    this.apply();
  }

  private clamp(): void {
    this.target.x = Math.max(8, Math.min(WORLD_SIZE - 8, this.target.x));
    this.target.y = Math.max(8, Math.min(WORLD_SIZE - 8, this.target.y));
  }

  apply(): void {
    const s = worldToScene(this.target.x, this.target.y);
    const h = this.groundY + this.distance * Math.sin(this.polar);
    const d = this.distance * Math.cos(this.polar);
    this.camera.position.set(s.x, h, s.z + (this.flip ? -d : d));
    this.camera.lookAt(s.x, this.groundY, s.z);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
