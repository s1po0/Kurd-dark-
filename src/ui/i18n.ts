export type Lang = 'en' | 'ku';

const PAIRS: [string, string][] = [
  ['Zagros, 1071 AD. Five dynasties carve the mountains — Shaddadids, Marwanids, Hasanwayhids, Annazids, Ayyubids. Between them, raiders burn what the lords forget.', 'زاگرۆس، ١٠٧١ی زایینی. پێنج خێزان چیاکان دابەش دەکەن — شەدادی، مەروانی، حەسەنەوی، عەننازی، ئەییوبی. لە نێوانیاندا، چەتەکان ئەوە دەسووتێنن کە لۆردەکان لەبیری دەکەن.'],
  ['Your father fell defending Barzan. Your home is ash; your inheritance: eight loyal recruits and a rusted blade. The last words of your brother: "Rebuild our house, or die forgotten."', 'باوکت لە بەرگریکردن لە بارزان کوژرا. ماڵەکەت خۆڵەمێشە؛ میراتەکەت: هەشت داگیرکراوی دڵسۆز و شمشێرێکی ژەنگاوی. دوایین وشەی براکەت: «خێزانەکەمان دووبارە دروست بکەوە، یان لەبیرکراو بمرە.»'],
  ['Smoke on the road — the raiders who burned your home are still nearby. This is where your banner rises.', 'دووکەڵ لەسەر ڕێگاکە — ئەو چەتانەی ماڵەکەیان سووتاند هێشتا نزیکە. لێرە ئاڵاکەت هەڵدەستێت.'],
  ['To battle →', 'بۆ شەڕ →'],
  ['Skip intro', 'تێپەڕاندنی سەرەتا'],
  ['Your first fight: rout the raiders!', 'یەکەم شەڕت: چەتەکان تێک بشکێنە!'],
  ['Move: left stick / WASD', 'جوڵە: ستیکی چەپ / WASD'],
  ['Attack: Hit / left click', 'هێرش: لێدان / کرتەی چەپ'],
  ['Block: Block / right click', 'پاراستن: پاراستن / کرتەی ڕاست'],
  ['Your story begins. Rebuild your house: recruit 5 men and amass 100 gold.', 'چیرۆکەکەت دەست پێدەکات. خێزانەکەت دووبارە دروست بکەوە: ٥ پیاو داگیر بکە و ١٠٠ زێڕ کۆبکەوە.'],
  ['Continue (no autosave)', 'بەردەوامبوون (خۆپاشەکەوت نییە)'],
  ['Continue →', 'بەردەوامبوون →'],
  ['Continue', 'بەردەوامبوون'],
  ['New Game', 'یاری نوێ'],
  ['Load Game', 'بارکردنی یاری'],
  ['Save Game', 'پاشەکەوتکردن'],
  ['Settings', 'ڕێکخستنەکان'],
  ['Export save file', 'هەناردەی فایلی پاشەکەوت'],
  ['Import save file', 'هێنانی فایلی پاشەکەوت'],
  ['Resume', 'گەڕانەوە بۆ یاری'],
  ['Back', 'گەڕانەوە'],
  ['Autosave', 'خۆپاشەکەوت'],
  ['Slot', 'خانە'],
  ['empty', 'بەتاڵ'],
  ['overwrite', 'سەرلەنوێنووسین'],
  ['Graphics', 'گرافیک'],
  ['Language', 'زمان'],
  ['Tap map to move', 'کرتە لە نەخشە بۆ جوڵاندن'],
  ['Estimated odds', 'خەمڵاندنی ئەگەر'],
  ['Your strength', 'هێزی تۆ'],
  ['Battle!', 'شەڕ!'],
  ['Block', 'پاراستن'],
  ['Hit', 'لێدان'],
  ['Parley', 'وتووێژ'],
  ['Auto', 'خۆکار'],
  ['Flee', 'هەڵاتن'],
  ['Wage', 'مووچە'],
  ['Cap', 'سنوور'],
  ['Wounded', 'بریندار'],
  ['recovering', 'چاکبوونەوە'],
  ['Prisoners:', 'دیلەکان:'],
  ['Prisoners', 'دیلەکان'],
  ['Sell all', 'فرۆشتنی هەموو'],
  ['Enlist', 'داگیرکردن'],
  ['Leader', 'سەرکردە'],
  ['Morale', 'مۆرال'],
  ['Troops', 'سەرباز'],
  ['troops', 'سەرباز'],
  ['Faction', 'خێزان'],
  ['Prosperity', 'خۆشگوزەرانی'],
  ['Food', 'خۆراک'],
  ['Garrison', 'پادگان'],
  ['Produces', 'بەرهەم'],
  ['Recruits', 'داگیرکراوان'],
  ['Trade', 'بازرگانی'],
  ['Market', 'بازار'],
  ['cargo', 'بار'],
  ['buy low (green), sell high (red)', 'هەرزان بکڕە (سەوز)، گران بفرۆشە (سوور)'],
  ['Infantry', 'پیادە'],
  ['Archers', 'تیرهاوێژ'],
  ['Cavalry', 'سوارە'],
  ['Charge', 'هێرش'],
  ['Hold', 'وەستان'],
  ['Advance', 'پێشڕەوی'],
  ['Follow', 'شوێنکەوتن'],
  ['Retreat', 'کشانه'],
  ['Level', 'ئاست'],
  ['Orders', 'فەرمانەکان'],
  ['Formation', 'ڕیزبەندی'],
  ['shieldwall', 'دیواری قەڵغان'],
  ['loose', 'بڵاو'],
  ['circle', 'بازنە'],
  ['fight', 'شەڕ'],
  ['rout', 'هەڵاتن'],
  ['down', 'کوژراو'],
  ['Victory!', 'سەرکەوتن!'],
  ['Defeat', 'شکست'],
  ['Your losses', 'لەدەستدانەکانت'],
  ['Enemy losses', 'لەدەستدانی دوژمن'],
  ['Loot', 'تاڵان'],
  ['Renown', 'ناوبانگ'],
  ['relations', 'پەیوەندی'],
  ['peace', 'ئاشتی'],
  ['AT WAR', 'لە شەڕدا'],
  ['war', 'شەڕ'],
  ['independent', 'سەربەخۆ'],
  ['mercenary of', 'کرێگرتەی'],
  ['vassal of', 'ژێردەستی'],
  ['Gift 100 gold (+5 relations)', 'دیاری ١٠٠ زێڕ (+٥ پەیوەندی)'],
  ['Mercenary contract (20+renown/10 gold/day)', 'گرێبەستی کرێگرتە (٢٠+ناوبانگ/١٠ زێڕ/ڕۆژ)'],
  ['Swear vassalage (renown 200, relations 30) + fief', 'سوێندی ژێردەستی (ناوبانگ ٢٠٠، پەیوەندی ٣٠) + فیف'],
  ['Ask for a fief (renown 200, relations 30)', 'داوای فیف (ناوبانگ ٢٠٠، پەیوەندی ٣٠)'],
  ['Declare war', 'ڕاگەیاندنی شەڕ'],
  ['Offer peace', 'پێشنیاری ئاشتی'],
  ['They appreciate your generosity.', 'سوپاسگوزاری بەخششەکەتن.'],
  ['Not enough gold.', 'زێڕی پێویست نییە.'],
  ['Contract signed.', 'گرێبەست واژوو کرا.'],
  ['You are now a vassal.', 'ئێستا ژێردەستیت.'],
  ['No fief available.', 'فیف بەردەست نییە.'],
  ['War declared!', 'شەڕ ڕاگەیەندرا!'],
  ['Peace accepted.', 'ئاشتی قبوڵ کرا.'],
  ['They refuse.', 'ڕەتیانکردەوە.'],
  ['Create your character', 'کاراکتەرەکەت دروست بکە'],
  ['Loading character…', 'کاراکتەر بار دەبێت…'],
  ['Skin tone', 'ڕەنگی پێست'],
  ['Hair color', 'ڕەنگی قژ'],
  ['Kit color', 'ڕەنگی جل'],
  ['Cheekbones', 'ئێسکی ڕومەت'],
  ['Gender', 'ڕەگەز'],
  ['Male', 'نێر'],
  ['Female', 'مێ'],
  ['Muscle', 'ماسولکە'],
  ['Weight', 'کێش'],
  ['Height', 'باڵا'],
  ['Jaw', 'چەناگە'],
  ['Nose', 'لووت'],
  ['Name', 'ناو'],
  ['Confirm', 'پەسەندکردن'],
  ['Cancel', 'پاشگەزبوونەوە'],
  ['Day', 'ڕۆژ'],
];

const SORTED = [...PAIRS].sort((a, b) => b[0].length - a[0].length);

let lang: Lang = 'en';
const listeners: (() => void)[] = [];

try {
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('kurdcastle_lang') : null;
  if (stored === 'ku' || stored === 'en') lang = stored;
} catch {
  lang = 'en';
}

export function getLang(): Lang {
  return lang;
}

export function setLang(l: Lang): void {
  lang = l;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem('kurdcastle_lang', l);
  } catch {
    /* storage unavailable */
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = l;
    document.documentElement.dir = l === 'ku' ? 'rtl' : 'ltr';
  }
  for (const fn of listeners) fn();
}

export function onLangChange(fn: () => void): void {
  listeners.push(fn);
}

export function localize(text: string): string {
  if (lang === 'en') return text;
  let out = text;
  for (const [en, ku] of SORTED) {
    if (out.includes(en)) out = out.split(en).join(ku);
  }
  return out;
}

const FORMATIONS_KU: Record<string, string> = {
  line: 'هێڵ',
  shieldwall: 'دیواری قەڵغان',
  loose: 'بڵاو',
  circle: 'بازنە',
};

export function localizeFormation(f: string): string {
  return lang === 'ku' ? FORMATIONS_KU[f] ?? f : f;
}

export function initLang(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ku' ? 'rtl' : 'ltr';
  }
}
