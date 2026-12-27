import * as THREE from 'three';
import { mergeParts, box, cyl, cone, ico } from './geometry';

const SKIN = 0xc9a184;
const LEATHER = 0x4a3a2c;
const LEATHER_DARK = 0x33261c;
const STEEL = 0x9aa2ad;
const STEEL_DARK = 0x707882;
const WOOD = 0x6b4f33;
const WOOD_DARK = 0x4e3823;
const HORSE = 0x5a4030;
const HORSE_DARK = 0x3a2a20;
const CLOTH = 0x6a5a3c;

// Phase 2 (geometry): segmented procedural figures — tapered limbs, helmet with
// nasal, belt/skirt, held spear/bow, shield and quiver volumes. Same exports,
// same palette and anchor heights as the placeholder versions, so BattleView
// placement, faction tints and materials are untouched by this pass.

function spearParts(x: number, z: number): THREE.BufferGeometry[] {
  return [
    cyl(0.022, 0.028, 1.95, 6, x, 0.98, z, WOOD),
    cone(0.05, 0.24, 6, x, 2.05, z, STEEL),
    box(0.16, 0.035, 0.035, x, 1.9, z, STEEL_DARK),
    cyl(0.03, 0.012, 0.14, 5, x, 0.04, z, STEEL_DARK),
  ];
}

function bowParts(x: number, y: number, z: number): THREE.BufferGeometry[] {
  // Three straight limbs form a readable bow arc in the raised hand.
  return [
    cyl(0.016, 0.02, 0.5, 5, x + 0.07, y + 0.38, z, WOOD_DARK, 0, -0.42),
    cyl(0.02, 0.02, 0.55, 5, x, y, z, WOOD),
    cyl(0.02, 0.016, 0.5, 5, x + 0.07, y - 0.38, z, WOOD_DARK, 0, 0.42),
  ];
}

function legs(bootZ = 0.05): THREE.BufferGeometry[] {
  return [
    cyl(0.052, 0.07, 0.56, 6, -0.1, 0.34, 0, LEATHER_DARK),
    cyl(0.052, 0.07, 0.56, 6, 0.1, 0.34, 0, LEATHER_DARK),
    box(0.13, 0.08, 0.24, -0.1, 0.04, bootZ, LEATHER_DARK),
    box(0.13, 0.08, 0.24, 0.1, 0.04, bootZ, LEATHER_DARK),
  ];
}

export function buildSoldierBody(): THREE.BufferGeometry {
  return mergeParts([
    ...legs(),
    // tunic skirt + belt
    cyl(0.17, 0.24, 0.26, 7, 0, 0.68, 0, LEATHER),
    cyl(0.2, 0.2, 0.09, 7, 0, 0.82, 0, LEATHER_DARK),
    // rounded torso + shoulder bar
    cyl(0.155, 0.19, 0.5, 7, 0, 1.08, 0, LEATHER),
    box(0.52, 0.13, 0.25, 0, 1.3, 0, LEATHER),
    // arms: left hangs with shield side, right grips the spear
    cyl(0.045, 0.055, 0.5, 6, -0.31, 1.08, 0.02, SKIN, 0, 0.35),
    cyl(0.045, 0.055, 0.46, 6, 0.3, 1.12, 0.05, SKIN, 0, -0.55),
    // head, helmet dome, spike and nasal guard
    box(0.2, 0.22, 0.2, 0, 1.47, 0, SKIN),
    cyl(0.125, 0.16, 0.17, 8, 0, 1.61, 0, STEEL),
    cone(0.07, 0.16, 6, 0, 1.76, 0, STEEL),
    box(0.05, 0.16, 0.03, 0, 1.5, 0.11, STEEL_DARK),
    ...spearParts(0.36, 0.06),
  ]);
}

export function buildSoldierKit(): THREE.BufferGeometry {
  // White parts only: BattleView multiplies instanceColor (faction colour).
  return mergeParts([
    // cuirass + chest plate
    cyl(0.19, 0.225, 0.54, 7, 0, 1.08, 0, 0xffffff),
    box(0.3, 0.38, 0.06, 0, 1.12, 0.17, 0xffffff),
    // pauldrons (the old sleeve boxes, now shoulder volumes)
    box(0.2, 0.12, 0.24, -0.28, 1.3, 0, 0xffffff),
    box(0.2, 0.12, 0.24, 0.28, 1.3, 0, 0xffffff),
    // fauld skirt aligned with the body tunic
    cyl(0.21, 0.27, 0.24, 7, 0, 0.68, 0, 0xffffff),
    // round shield on the left arm + boss
    cyl(0.27, 0.27, 0.045, 10, -0.38, 0.95, 0.16, 0xffffff, Math.PI / 2),
    ico(0.09, 0, -0.38, 0.95, 0.22, 0xffffff),
  ]);
}

export function buildArcherBody(): THREE.BufferGeometry {
  return mergeParts([
    ...legs(),
    cyl(0.17, 0.23, 0.26, 7, 0, 0.68, 0, CLOTH),
    cyl(0.19, 0.19, 0.09, 7, 0, 0.82, 0, LEATHER_DARK),
    cyl(0.15, 0.185, 0.5, 7, 0, 1.08, 0, CLOTH),
    box(0.5, 0.12, 0.24, 0, 1.3, 0, CLOTH),
    // left arm raised holding the bow, right arm drawn toward the quiver
    cyl(0.045, 0.055, 0.48, 6, -0.32, 1.18, 0.08, SKIN, -0.5, 0.5),
    cyl(0.045, 0.055, 0.44, 6, 0.3, 1.14, -0.04, SKIN, 0.4, -0.6),
    // head + soft hood instead of a helmet (archer silhouette stays distinct)
    box(0.2, 0.22, 0.2, 0, 1.47, 0, SKIN),
    cone(0.17, 0.24, 7, 0, 1.66, -0.02, 0x5a6b4a),
    cyl(0.15, 0.17, 0.12, 7, 0, 1.54, 0, 0x5a6b4a),
    ...bowParts(-0.42, 1.22, 0.16),
    // quiver on the back with two arrow shafts
    box(0.09, 0.52, 0.09, 0.14, 1.12, -0.2, LEATHER_DARK, 0.3),
    cyl(0.012, 0.012, 0.3, 4, 0.1, 1.42, -0.24, WOOD, 0, 0.25),
    cone(0.03, 0.09, 4, 0.06, 1.58, -0.24, STEEL),
  ]);
}

export function buildSpear(): THREE.BufferGeometry {
  return mergeParts(spearParts(0.36, 0.06));
}

export function buildBow(): THREE.BufferGeometry {
  return mergeParts([
    ...bowParts(-0.42, 1.22, 0.16),
    box(0.09, 0.52, 0.09, 0.14, 1.12, -0.2, LEATHER_DARK, 0.3),
  ]);
}

export function buildHorse(): THREE.BufferGeometry {
  return mergeParts([
    // barrel along z, tapered chest and hindquarters
    cyl(0.27, 0.31, 1.05, 7, 0, 0.95, 0, HORSE, Math.PI / 2),
    ico(0.3, 1, 0, 0.95, 0.48, HORSE),
    ico(0.29, 1, 0, 0.97, -0.48, HORSE),
    // neck rising to an elongated head with ears
    box(0.22, 0.55, 0.3, 0, 1.28, 0.58, HORSE, 0, -0.55),
    box(0.2, 0.24, 0.58, 0, 1.42, 0.82, HORSE, 0, 0.35),
    cone(0.06, 0.16, 5, -0.09, 1.62, 0.66, HORSE_DARK),
    cone(0.06, 0.16, 5, 0.09, 1.62, 0.66, HORSE_DARK),
    // mane ridge down the neck
    box(0.07, 0.5, 0.16, 0, 1.34, 0.44, HORSE_DARK, 0, -0.55),
    // four legs: upper + lower segments, dark hooves
    cyl(0.065, 0.055, 0.42, 6, -0.16, 0.62, 0.36, HORSE),
    cyl(0.05, 0.045, 0.4, 6, -0.16, 0.22, 0.38, HORSE),
    box(0.11, 0.09, 0.16, -0.16, 0.045, 0.42, HORSE_DARK),
    cyl(0.065, 0.055, 0.42, 6, 0.16, 0.62, 0.36, HORSE),
    cyl(0.05, 0.045, 0.4, 6, 0.16, 0.22, 0.38, HORSE),
    box(0.11, 0.09, 0.16, 0.16, 0.045, 0.42, HORSE_DARK),
    cyl(0.065, 0.055, 0.42, 6, -0.16, 0.62, -0.38, HORSE),
    cyl(0.05, 0.045, 0.4, 6, -0.16, 0.22, -0.4, HORSE),
    box(0.11, 0.09, 0.16, -0.16, 0.045, -0.36, HORSE_DARK),
    cyl(0.065, 0.055, 0.42, 6, 0.16, 0.62, -0.38, HORSE),
    cyl(0.05, 0.045, 0.4, 6, 0.16, 0.22, -0.4, HORSE),
    box(0.11, 0.09, 0.16, 0.16, 0.045, -0.36, HORSE_DARK),
    // tail, saddle + blanket (same red saddle identity as before)
    cyl(0.035, 0.06, 0.5, 5, 0, 0.82, -0.66, HORSE_DARK, 0.5),
    box(0.4, 0.1, 0.5, 0, 1.22, -0.02, 0x7a2f2f),
    box(0.44, 0.22, 0.56, 0, 1.06, -0.02, 0x6e2a35),
  ]);
}
