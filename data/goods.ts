export interface GoodDef {
  id: string;
  name: string;
  nameKu: string;
  base: number;
  consPerCapita: number;
}

export const GOODS: GoodDef[] = [
  { id: 'grain', name: 'Grain', nameKu: 'گەنم', base: 8, consPerCapita: 1 / 150 },
  { id: 'horses', name: 'Horses', nameKu: 'ئەسپ', base: 60, consPerCapita: 1 / 400 },
  { id: 'iron', name: 'Iron', nameKu: 'ئاسن', base: 35, consPerCapita: 1 / 300 },
  { id: 'tools', name: 'Tools', nameKu: 'ئامراز', base: 55, consPerCapita: 1 / 250 },
  { id: 'wool', name: 'Wool', nameKu: 'خوری', base: 18, consPerCapita: 1 / 300 },
  { id: 'cloth', name: 'Cloth', nameKu: 'قوماش', base: 45, consPerCapita: 1 / 250 },
  { id: 'ale', name: 'Ale', nameKu: 'بیرە', base: 30, consPerCapita: 1 / 200 },
  { id: 'leather', name: 'Leather', nameKu: 'چەرم', base: 25, consPerCapita: 1 / 300 },
  { id: 'salt', name: 'Salt', nameKu: 'خوێ', base: 20, consPerCapita: 1 / 250 },
  { id: 'fish', name: 'Fish', nameKu: 'ماسی', base: 12, consPerCapita: 1 / 200 },
];

export const GOOD_BY_ID: Record<string, GoodDef> = {};
for (const g of GOODS) GOOD_BY_ID[g.id] = g;
