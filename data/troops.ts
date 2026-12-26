import type { TroopDef } from '../src/core/types';

const T = {
  1: { hp: 60, melee: 12, ranged: 8, armor: 2, speed: 3.4, wage: 2, xp: 120 },
  2: { hp: 85, melee: 18, ranged: 14, armor: 6, speed: 3.5, wage: 5, xp: 300 },
  3: { hp: 115, melee: 26, ranged: 22, armor: 12, speed: 3.6, wage: 11, xp: 700 },
  4: { hp: 150, melee: 36, ranged: 32, armor: 20, speed: 3.7, wage: 22, xp: 0 },
} as const;

function def(
  id: string,
  name: string,
  nameKu: string,
  tier: 1 | 2 | 3 | 4,
  category: TroopDef['category'],
  culture: TroopDef['culture'],
  upgrades: string[],
): TroopDef {
  const t = T[tier];
  const cav = category === 'cavalry' || category === 'horseArcher';
  return {
    id,
    name,
    nameKu,
    tier,
    category,
    culture,
    hp: Math.round(t.hp * (cav ? 1.2 : 1)),
    meleeDmg: t.melee,
    rangedDmg: category === 'archer' || category === 'horseArcher' ? t.ranged : 0,
    armor: t.armor,
    speed: t.speed * (cav ? 1.6 : 1),
    wage: Math.round(t.wage * (cav ? 1.3 : 1)),
    upgradeXp: t.xp,
    upgrades,
  };
}

export const TROOPS: Record<string, TroopDef> = {};
const all: TroopDef[] = [
  def('tribal_recruit', 'Tribal Recruit', 'سەربازی هۆز', 1, 'infantry', 'kurdish', ['mountain_spearman', 'javelin_skirmisher', 'steppe_rider']),
  def('mountain_spearman', 'Mountain Spearman', 'ڕمبەدەستی چیا', 2, 'spearman', 'kurdish', ['zagros_guard']),
  def('zagros_guard', 'Zagros Guard', 'پاسەوانی زاگرۆس', 3, 'infantry', 'kurdish', ['highland_champion']),
  def('highland_champion', 'Highland Champion', 'پاڵەوانی بەرزایی', 4, 'infantry', 'kurdish', []),
  def('javelin_skirmisher', 'Javelin Skirmisher', 'ڕاکێشەری ڕم', 2, 'archer', 'kurdish', ['mountain_archer']),
  def('mountain_archer', 'Mountain Archer', 'تیرهاوێژی چیا', 3, 'archer', 'kurdish', ['eagle_bow']),
  def('eagle_bow', 'Eagle Bow', 'کەوانی هەڵۆ', 4, 'archer', 'kurdish', []),
  def('steppe_rider', 'Steppe Rider', 'سوارەی دەشت', 2, 'cavalry', 'kurdish', ['light_cavalry']),
  def('light_cavalry', 'Light Cavalry', 'سوارەی سووک', 3, 'cavalry', 'kurdish', ['cataphract']),
  def('cataphract', 'Cataphract', 'سوارەی قورغ', 4, 'cavalry', 'kurdish', []),
  def('city_levy', 'City Levy', 'شارەوان', 1, 'infantry', 'mesopotamian', ['spear_levy', 'bowman', 'ghulam_rider']),
  def('spear_levy', 'Spear Levy', 'ڕمبەدەستی شار', 2, 'spearman', 'mesopotamian', ['sergeant']),
  def('sergeant', 'Sergeant', 'گەورە', 3, 'infantry', 'mesopotamian', ['palace_guard']),
  def('palace_guard', 'Palace Guard', 'پاسەوانی کۆشک', 4, 'infantry', 'mesopotamian', []),
  def('bowman', 'Bowman', 'تیرهاوێژ', 2, 'archer', 'mesopotamian', ['crossbowman']),
  def('crossbowman', 'Crossbowman', 'چەرخەتیرهاوێژ', 3, 'archer', 'mesopotamian', ['siege_arbalest']),
  def('siege_arbalest', 'Siege Arbalest', 'تیرهاوێژی گەمارۆ', 4, 'archer', 'mesopotamian', []),
  def('ghulam_rider', 'Ghulam Rider', 'غولام سوارە', 2, 'cavalry', 'mesopotamian', ['mamluk_cavalry']),
  def('mamluk_cavalry', 'Mamluk Cavalry', 'مەملوک سوارە', 3, 'cavalry', 'mesopotamian', ['royal_mamluk']),
  def('royal_mamluk', 'Royal Mamluk', 'مەملوکی شاهانە', 4, 'cavalry', 'mesopotamian', []),
  def('looter', 'Looter', 'تاڵانچی', 1, 'infantry', 'bandit', ['brigand']),
  def('brigand', 'Brigand', 'چەتە', 2, 'infantry', 'bandit', ['raider']),
  def('raider', 'Raider', 'هێرشبەر', 3, 'cavalry', 'bandit', ['bandit_chief']),
  def('bandit_chief', 'Bandit Chief', 'سەرۆک چەتە', 4, 'cavalry', 'bandit', []),
];
for (const d of all) TROOPS[d.id] = d;

export function troop(id: string): TroopDef {
  const d = TROOPS[id];
  if (!d) throw new Error(`unknown troop: ${id}`);
  return d;
}
