import * as THREE from 'three';
import { mergeParts, box, cyl, cone } from './geometry';

const SKIN = 0xc9a184;
const LEATHER = 0x4a3a2c;
const STEEL = 0x9aa2ad;
const WOOD = 0x6b4f33;
const HORSE = 0x5a4030;
const HORSE_DARK = 0x3a2a20;

export function buildSoldierBody(): THREE.BufferGeometry {
  return mergeParts([
    box(0.15, 0.55, 0.15, -0.1, 0.275, 0, LEATHER),
    box(0.15, 0.55, 0.15, 0.1, 0.275, 0, LEATHER),
    box(0.11, 0.42, 0.11, -0.28, 0.86, 0, SKIN),
    box(0.11, 0.42, 0.11, 0.28, 0.86, 0, SKIN),
    box(0.21, 0.22, 0.21, 0, 1.24, 0, SKIN),
    cyl(0.13, 0.15, 0.14, 8, 0, 1.38, 0, STEEL),
    cone(0.13, 0.12, 8, 0, 1.48, 0, STEEL),
    cyl(0.025, 0.025, 1.9, 5, 0.32, 0.95, 0.05, WOOD),
    cone(0.05, 0.22, 5, 0.32, 2.0, 0.05, STEEL),
  ]);
}

export function buildSoldierKit(): THREE.BufferGeometry {
  return mergeParts([
    box(0.44, 0.56, 0.26, 0, 0.83, 0, 0xffffff),
    box(0.14, 0.3, 0.14, -0.28, 1.0, 0, 0xffffff),
    box(0.14, 0.3, 0.14, 0.28, 1.0, 0, 0xffffff),
    cyl(0.27, 0.27, 0.05, 10, -0.3, 0.85, 0.16, 0xffffff, Math.PI / 2),
  ]);
}

export function buildArcherBody(): THREE.BufferGeometry {
  return mergeParts([
    box(0.15, 0.55, 0.15, -0.1, 0.275, 0, LEATHER),
    box(0.15, 0.55, 0.15, 0.1, 0.275, 0, LEATHER),
    box(0.11, 0.42, 0.11, -0.28, 0.86, 0, SKIN),
    box(0.11, 0.42, 0.11, 0.28, 0.86, 0, SKIN),
    box(0.21, 0.22, 0.21, 0, 1.24, 0, SKIN),
    cone(0.16, 0.2, 8, 0, 1.4, 0, 0x5a6b4a),
    cyl(0.02, 0.02, 1.1, 5, 0.3, 1.0, 0.1, WOOD, 0, 0.2),
    box(0.06, 0.5, 0.12, -0.22, 0.9, -0.14, 0x3a2f22),
  ]);
}

export function buildSpear(): THREE.BufferGeometry {
  return mergeParts([
    cyl(0.025, 0.025, 1.9, 5, 0.32, 0.95, 0.05, WOOD),
    cone(0.05, 0.22, 5, 0.32, 2.0, 0.05, STEEL),
  ]);
}

export function buildBow(): THREE.BufferGeometry {
  return mergeParts([
    cyl(0.02, 0.02, 1.1, 5, 0.3, 1.0, 0.1, WOOD, 0, 0.2),
    box(0.06, 0.5, 0.12, -0.22, 0.9, -0.14, 0x3a2f22),
  ]);
}

export function buildHorse(): THREE.BufferGeometry {
  return mergeParts([
    box(0.34, 0.42, 1.0, 0, 0.78, 0, HORSE),
    box(0.2, 0.34, 0.24, 0, 1.02, 0.55, HORSE, 0, -0.5),
    box(0.16, 0.18, 0.4, 0, 1.16, 0.78, HORSE),
    box(0.05, 0.12, 0.05, -0.06, 1.3, 0.7, HORSE_DARK),
    box(0.05, 0.12, 0.05, 0.06, 1.3, 0.7, HORSE_DARK),
    box(0.1, 0.55, 0.1, -0.12, 0.28, 0.38, HORSE_DARK),
    box(0.1, 0.55, 0.1, 0.12, 0.28, 0.38, HORSE_DARK),
    box(0.1, 0.55, 0.1, -0.12, 0.28, -0.38, HORSE_DARK),
    box(0.1, 0.55, 0.1, 0.12, 0.28, -0.38, HORSE_DARK),
    box(0.06, 0.4, 0.06, 0, 0.85, -0.55, HORSE_DARK, 0, 0.6),
    box(0.36, 0.08, 0.5, 0, 1.0, -0.05, 0x7a2f2f),
  ]);
}
