import * as THREE from 'three';

export class Flag {
  readonly mesh: THREE.Mesh;
  private baseX: Float32Array;
  private phase: number;
  private width: number;

  constructor(color: number, w: number, h: number, phase = 0) {
    this.width = w;
    this.phase = phase;
    const geo = new THREE.PlaneGeometry(w, h, 6, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    this.baseX = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) this.baseX[i] = pos.getX(i);
    const mat = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.9 });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
  }

  update(t: number): void {
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = this.baseX[i];
      const k = (x / this.width + 0.5);
      pos.setZ(i, Math.sin(x * 5 + t * 7 + this.phase) * 0.09 * k + Math.sin(x * 9 + t * 11 + this.phase) * 0.03 * k);
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}
