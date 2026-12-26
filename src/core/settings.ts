export type Quality = 'low' | 'medium' | 'high';

export const settings = {
  quality: 'high' as Quality,
  fps: 60,
};

export function unitCapPerSide(): number {
  return settings.quality === 'low' ? 60 : settings.quality === 'medium' ? 120 : 240;
}

export function partyShowCap(): number {
  return settings.quality === 'low' ? 12 : settings.quality === 'medium' ? 18 : 24;
}
