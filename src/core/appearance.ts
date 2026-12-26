export interface CharacterAppearance {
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

export const DEFAULT_APPEARANCE: CharacterAppearance = {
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
export const KIT_COLORS = [0x9a3b3b, 0x2f5d8a, 0x3f6b35, 0x6b4a8a, 0x8a6a2f, 0x444a55];
