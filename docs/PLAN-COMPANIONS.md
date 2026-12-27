# پلانی هاوڕێکان (Companions / Wanderers) بە شێوازی Bannerlord — بۆ KurdCastle

> **ئامانج:** زیادکردنی سیستەمی «هاوڕێ/پاڵەوان» (وەک Companion Heroes ـی *Mount & Blade II: Bannerlord*) بۆ یاری خۆت *KurdCastle: Banners of Zagros*، تا یارییەکە زیاتر باشتر و قووڵتر بێت.
> **تێچوو:** ٠$. هیچ دارایی (asset) یان ئامرازێکی پارەدار پێویست نییە — هەمان سەرچاوە CC0ـییەکانی ئێستای پڕۆژەکە و دروستکردنی پرۆسێژەراڵی ناوخۆ بەکاردێنرێن. (تێبینی: داراییەکانی Taleworlds/Bannerlord کۆپیڕایتی پارێزراون و نابن بەکاربهێنرێن — سەیری بەشی Asset policy لە `docs/PLAN-RPG.md` بکە.)
> **ڕەوشە:** پێشنیار — پێویستی بە پەسەندکردنی خاوەن پڕۆژەکە هەیە پێش دەستپێکردنی کۆد.

---

## ١. بۆچی ئەم تایبەتمەندییە؟ (کەلێنەکانی ئێستا)

لە کۆدی ئێستادا:

- یاریزان خۆی `PlayerState`ـه (`src/core/types.ts`): خاوەنی `attributes` (vigor/control/riding/charm) و ٥ خشڵە: `leadership, scouting, trade, tactics, medicine`.
- سەربازەکان تەنها `TroopStack`ن (`tribal_recruit` و هاوشێوەکانی) — بێ ناو و بێ کەسایەتی.
- لۆردەکان (`LORD_NAMES` لە `data/factions.ts`، دروستیان لە `world.ts:createLord`) تەنها دوژمن/ڕکابەرن کە پارتیی سەربەخۆیان هەیە و لە ڕێی `lordHourly` لە `src/diplomacy/diplomacy.ts` کار دەکەن.

**کەلێنەکە:** یاریزان تەنیایە. خشڵەکانی تەنها بە خۆی سنووردارن، و هەموو ئامادەبوونێکی کەسایەتی لە جیهاندا دوژمنە.

هاوڕێکان ئەو کەلێنە پڕ دەکەنەوە بە شێوازی Bannerlord: کەسایەتی ناونراو کە لە شوێنێک دەیدۆزیتەوە، دەچێتە ناو پارتی تۆ، خشڵێکی تایبەتی هەیە، مووچە دەبات، دڵسۆزی هەیە، لە شەڕدا ڕۆڵ دەگێڕێت — و هەروهەها دەتوانێت جێت بێڵێت.

---

## ٢. بنەما سەرەکییەکان (بڕیارەکانی MVP — بۆ ئەوەی پرۆژەکە نەقاندیت)

1. **هاوڕێ پارتیی سەربەخۆ نییە.** لەناو پارتی یاریزاندا دەژی (وەک `Hero` لە Bannerlord)، نەک وەک لۆردێک کە خۆی ئەمرێت. ئەمەش ئەوە دەگەینێت کە هیچ دەستکاری لە `lordHourly`، `checkEncounters` و دیپلۆماسی ناکرێت — مەترسی کەم، کۆدی ئێستا پارێزراو دەمێنێتەوە.
2. **یاسای «باشترین خشڵی پارتی» (Party Skills):** کاریگەرەیی هەر خشڵێک = `max(خشڵی یاریزان، هاوڕێکان)`. ئەمە یاسای کلاسیکی Bannerlordـە: هاوڕێی `medicine`ـی باش هەڵدەبژێریت نەک دووەم سەرۆک. هەروەها کۆکردنەوەی هەمان خشڵ بێ سود دەبێت → هانی جۆراوجۆری دەدات.
3. **مردن نییە لە MVP.** هاوڕێ لە شەڕدا بریندار دەبێت (دەچێتە ڕەوشی `wounded` بۆ چەند ڕۆژێک) بەڵام نامرێت. مردنی هەمیشەیی بژاردەیەکی دواترە (بڕیاری خاوەن لە بەشی ١٢).
4. **سنووری ژمارە:** `maxCompanions = 2 + floor(player.renown / 100)`، سقف ٥. (وەک Clan Tier لە Bannerlord: بە ناوبانگ گەورەتر دەبیت.) هاوڕێکان ناچنە ناو `partyCap`ـی سەربازەوە.
5. **ڕەندۆمی بینراو (deterministic):** هەموو هەڵوەشانەوە بە `world.rng` دەکرێت، هەرگیز `Math.random` — تا خەزنکردن/دەربارەکردن (rngState لە `save.ts`) وەرینێت.
6. **پاشەکەوت v3:** `SAVE_VERSION` لە ٢ دەبێتە ٣ بە ڕێگای هەمان `migrate()`ـی ئێستا لە `src/core/save.ts` — پاشەکەوتە کۆنەکان بەردەوام کار دەکەن بە `companions: []`.

---

## ٣. بازنەی یاری (Game Loop)

```
هاوڕێ لە شار/قاڵا واقیعە دەدۆزیتەوە (تەوەری کافتێریا / گەشتگە)
        │
زیادەی دامەزراندن (signing bonus) + گفتوگۆ بەپێی charmـی تۆ
        │
دەبێتە ئەندامی پارتیت: خشڵەکەی دەکەوێتە سەر کاریگەرەیی پارتی   ← بڕیارێکی ڕۆژانە
        │
ڕۆژانە: مووچە دەبات | دەروێنێت / بریندارە | خۆی دەپارێزێت
        │
لە شەڕدا: پارەوانەی جیای لە `autoResolve` + فیگەرێکی دیار لە یاریی ڕاستەقینەدا
        │
دڵسۆزی بەرز دەمێنێتەوە، نزِمی بەیەکجار جێ دەهێڵێت → دەگەڕێتەوە هۆمەکەی (waiting)
```

---

## ٤. لیستی هاوڕێکان (Data —ەوە لە ئێستاوە دەست پێبکە بە ٨ کەس)

فایلی نوێ: **`data/companions.ts`** — هەمان شێوازی `data/factions.ts` و `data/troops.ts` (`TroopDef`).

| id | ناو (KU / EN) | هۆم | کولتور | ڕۆڵ ← خشڵ | تایبەتمەندی (لەسەر مۆدێلی `personality`ی لۆردەکان) | مووچە/ڕۆژ | چیرۆکی هێک |
|---|---|---|---|---|---|---|---|
| `aras_scout` | ئاراس / Aras | Barzan (9) | kurdish | Scout ← `scouting` 4 | بێڕێز، دڵسۆز | ٦ | ڕێنێوی چیاکان، دوای سوتانی گوندەکەی خۆی |
| `shiler_surgeon` | شێلێر / Shiler | Shahrazur (3) | kurdish | Surgeon ← `medicine` 4 | ئارام، بێڕێز | ٧ | پزیشکی دێهات، دەروێنێت نەک دەکوژێت |
| `kamaran_trader` | کامەران / Kamaran | Amed (1) | mesopotamian | Trader ← `trade` 4 | چاوچیلۆک، ئارام | ٨ | کاروانچییەکی دۆڕاو |
| `rostam_tactician` | ڕۆستەم / Rostam | Tikrit (4) | mesopotamian | Tactician ← `tactics` 4، لەگەڵ `leadership` ٢ | سەربازی، دڵسۆز | ٩ | پاسەوانێکی هەڵهاتە |
| `hejar_blade` | هێژار / Hejar | Dvin (0) | bandit | Blade ← `vigor` بەرز، `tactics` ٢ | توڕندە، چاوچیلۆک | ٥ | چەتەیەکی پاشگەز — دڵسۆزیی ئاسان نامێنێت |
| `tara_rider` | تارا / Tara | Hulwan (2) | kurdish | Rider ← `riding` بەرز، `scouting` ٣ | ئازا، سەربەخۆ | ٨ | سوارچاکی کوردی، حەیازێکی نائاسایی |
| `mirza_veteran` | میرزا / Mirza | Akre (7) | kurdish | Leader ← `leadership` 4 | پیر، بێڕێز، ئارام | ١٠ | سەرۆکی پێشووی هۆز — بێ ئەو، پارتی گەورە نابیت |
| `nalin_envoy` | نالین / Nalin | Sindsor (6) | mesopotamian | Envoy ← `charm` بەرز، `trade` ٢ | ئارام، دڵسۆز | ٧ | قاسدێک کە نهێنی گەورەی هەیە |

**یاسای ناکۆکی (Bannerlord-style):** هەموو دەیفێک `dislikes: string[]`ی هەیە — بۆ نموونە `mirza_veteran` ڕقی لە `hejar_blade`ـە. ئەگەر هەردووکیان لە پارتیتدا بن: `morale −2/ڕۆژ` و دڵسۆزی هەردووکیان کەم دەبێتەوە. ئەمە هەڵبژاردنێکی ستراتیجی دروست دەکات، نەک «هەموویان ببە».

---

## ٥. دیزاینی تەکنیکی (ئەوەی دەنوسرێت لە کۆدی ئێستادا)

### ٥.١ تایپەکان — `src/core/types.ts`

```ts
export type CompanionRole = 'scout' | 'surgeon' | 'tactician' | 'trader' | 'leader' | 'blade' | 'rider' | 'envoy';
export type CompanionStatus = 'waiting' | 'recruited' | 'dismissed';
export type CompanionSkill = keyof PlayerState['skills']; // leadership|scouting|trade|tactics|medicine

export interface CompanionState {
  defId: string;
  level: number;
  xp: number;
  skills: PlayerState['skills'];        // هەمان پێکهاتە وەک یاریزان بۆ ئاسانکاری
  attributes: PlayerState['attributes'];
  loyalty: number;                        // 0..100
  woundedDays: number;                    // >0 → لە `wounded`ە، خشڵەکەی کار ناکات
  status: CompanionStatus;
  metDay: number;
}
```

> **کوێ دادەنرێت؟** گۆڕانکاری بچووک: لەسەر `CampaignWorld` وەک `companions: CompanionState[]` لە `world.ts`ـدا (نەک لە ناو `PlayerState`) — هۆکار: هەمان شێوازی `parties/settlements`ی ئێستا، کلۆنی ئاسان بە `JSON.parse(JSON.stringify(...))` لە `save.ts`، و تەستکردن لە `scripts/smoke.ts` ئاسانتر.

### ٥.٢ فایلی سیستەم — `src/troops/companions.ts` (نوێ)

هەمان شێوازی `party.ts` (`ActionResult`، `dailyTroops`):

```ts
export function recruited(world)            // هاوڕێی کاراکرداو (status=recruited, woundedDays=0)
export function effectiveSkill(world, key)  // max(yari̮zan, هاوڕێکان) — یاسای پارتی
export function maxCompanions(world)        // 2 + floor(renown/100), سقف 5
export function recruitCompanion(world, defId): ActionResult  // بەپێی پەیوەندیکردن بەgold/cap/charm roll
export function dismissCompanion(world, defId): void
export function grantCompanionXp(world, won: boolean): void  // پێکهاتە لەگەڵ grantBattleXp
export function dailyCompanions(world): void                  // لە onDay بانگ دەکرێت
```

**هیچ فایلێکی نوێ لە جێگای `party.ts` ناہێنێت** — تەنها هێنانی کارەکان لە `world.ts:onDay` و `party.ts:dailyTroops`دا.

### ٥.٣ خاڵە گرنگەکانی یەکخستن (Integration points — ڕاستەوخۆ لە کۆدی ئێستاوە)

| شوێن | ئێستا | گۆڕانکاری |
|---|---|---|
| `party.ts: partyCap()` | `20 + leadership*5 + renown/50` | `leadership` دەبێتە `effectiveSkill(world,'leadership')` |
| `party.ts: dailyTroops()` (مۆرال، چاکبوونەوە) | تەنها `player.skills` | هەمان، بەڵام بە خشڵی کارا؛ `medicine`یش هاوڕێی بریندار چاک دەکاتەوە |
| `world.ts: partySpeed()`، `visionRange()` | `scouting`ی یاریزان | `effectiveSkill(world,'scouting')` |
| `world.ts: resolveEncounter()` → `autoResolve(..., tactics)` | `player.skills.tactics` | `effectiveSkill(world,'tactics')` |
| `autoResolve.ts: partyPower()` | `تێشە تێشە`ێک (تەنها troops) | بۆنوسێکی بچووکێ هێرۆ: `heroBonus = 1 + min(0.15, هاوڕێکان*0.03 + تێکڕای ئاست*0.005)` — سقف ١٥٪ بۆ ئەوەی هاوسەنگی نەپچێت |
| `aftermath.ts: forceFromParty(party, color, isPlayer, tactics, leadership)` | لە `main.ts`ەوە دەرنێردراوە | پارامێتەرەکان دەبنە خشڵە کاراکان؛ `BattleForce` زانیاریی هێرۆکانی تێدەچێت |
| `battleSim.ts` (مۆرال لە `baseMorale = 50 + leadership*0.5 + tactics*2`) | هێرۆ نییە | فیگەرێکی جیا بۆ هاوڕێ: لە `battleView.ts` بشێوە ئاسایی (VAT instancing)، بەڵام لەگەڵ `appearance.kitColor`ی تایبەت. ≤٥ هێرۆ ھیچ باری perf ـی نییە |
| `market.ts: priceOf/trade()` | `trade` تەنها XP دەدات | نرخ = نرخ + داشکانی بچووک: `%(1 - effectiveSkill(world,'trade')*0.01)` |
| `parleyPanel.ts` (پەیوەندی/دیاری) | تەنها charmی یاریزان | CHARM یارمەتی: ڕۆڵی Envoy دەتوانێت + relations زیاد بکات (بژاردەی دواتر) |

### ٥.٤ ڕۆژانە — `dailyCompanions()` (هەما شێوازی `dailyTroops`)

بۆ هەر هاوڕێی `recruited`:

1. **مووچە:** `wage = def.wage + level*2`. ئەگەر gold هەبێت دەدرێت (`loyalty +2`)، ئەگەر نەبێت (`loyalty −10`، لاگ: «X چاوەڕوانی مووچەکەیەتی»).
2. **دڵسۆزی:** جەنگی بردەوە پێشوو، یان هاوڕێ بریندارە — دڵسۆزی کەم/زیاد. ئەگەر `loyalty < 20` ئاگاداری لاگ ئاگادار دەکاتەوە («هاوڕێیەک دڵی ڕەشە»); ئەگەر `< 0` خۆی دەڕوات بۆ هۆمی (`status='waiting'`, `loyalty=50` ڕیسێت).
3. **ناکۆکی:** ئەگەر هاوڕێیەک ڕقی لە تۆیەکی ئامادەبوو ↔ هەردوو لا `loyalty −1`، مۆرالی پارتی `−2`.
4. **برینداری:** `woundedDays` کەم دەبێتەوە ڕۆژانە، بەپێی ئاستی `medicine`ی کارا (هەمان یاسای `dailyTroops`: `0.2 + medicine*0.02`).

### ٥.٥ پاشەکەوت — `src/core/save.ts` (v2 → v3)

```ts
export const SAVE_VERSION = 3;
// SaveData.companions: CompanionState[]
// migrate(): زنجیرەی 1→2→3 بەپێی هەمان شێوازی ئێستا (v1 appearance ئێستا هەیە)
```

پاشەکەوتە کۆنەکان (v1/v2) بە `companions: []` بار دەبن — **هیچ پاشەکەوتێکی بەکارهێنەر نادۆڕێنرێت**.

---

## ٦. بەکارھێنانی یاری لە شەڕدا

1. **خۆکار (auto-resolve):** بۆنوس ھیۆرۆ لە `partyPower` (٥.٣) — تاکە لەم شوێنەدا دەنێت داوە.
2. **ڕاستەقینە (battleSim):** لە `forceFromParty`ەوە `tactics/leadership`ی کارا دەنێردرێن؛ هاوڕێکان وەک فیگەرێکی تاک دەبینرێن (VAT instanced troopsـەکان دەمێننەوە بەهەمان شێوە — هێرۆ ≤٥ ئەفسەرێکی ئاسایی). 
3. **دوای شەڕ:** لە `applyBattleResult`دا (هەمان شێوازی کۆنەدا): بەپێی ڕێژەی لەدەستدان، ئە probabilityـی برینداربوونی ھیۆرۆ ببڕە. بریندارە: `woundedDays = 3..10`، دەچێتە لیستی بریندارەکانی پارتی و لە خشڵە کاراکان دەردێت (خشڵی دووەم دەگرێتەوە) تا چاک دەبێتەوە.

---

## ٧. UI (لەسەر هەمان شێوازی ئێستا)

| پێکهاتە | فایل | شێواز |
|---|---|---|
| پەناڵی هاوڕێکان | `src/ui/companionPanel.ts` (نوێ) | هەمان شێوازی `tradePanel.ts`/`parleyPanel.ts`: `dispose()` callback لە `main.ts`، دەکرێتەوە بە دکەی HUD «هاوڕێکان» و لە هەر شارۆچکە/قاڵایەکدا (لیستی `waiting`ی ئەو شوێنە) |
| پوختەی پارتی | `src/ui/hud.ts` | ڕیزێکی بچووک لە `updatePanel`: ئایکۆنەکان + ناو + ڕۆڵ + دڵسۆزی + ڕەوش (نەخۆش/بریندار) |
| زمان | `src/ui/i18n.ts` | جووتە دەقی نوێ `PAIRS` بە هەردوو زمانی ku/en (هەمیشە RTL لەگەڵ `setLang`) |

پەناڵ دەبێت هەبێت: ناو (ku+en)، ڕۆڵ، خشڵەکان بە شێوازی بینراو، ئاستی دڵسۆزی، ڕەوش، مووچە، دکەی «دامەزراندن/بەدەرکردن» — و nothing 3D لە MVP دا (وێنەی سێ ڕەهەندی بۆ M16 دەهێڵرێتەوە).

---

## ٨. قۆناغبەندی (میلestoneـەکان — جێبەجێکردن)

| قۆناغ | ناو | فایلەکان | وەشانی وەرگرتن (Acceptance) |
|---|---|---|---|
| **C0** | پلان و داتا | `docs/PLAN-COMPANIONS.md` (ئەم فایلە)، `data/companions.ts` (٨ دەیف) | — |
| **C1** | بنەچەی داتا و خەزن | `types.ts`، `data/companions.ts`، `save.ts` (v3 migration)، `world.ts` (spawn لە `newGame`) | پاشەکەوتە کۆنەکە بار دەبێت؛ `typecheck` + `smoke` سەوز |
| **C2** | ڕۆژانە و کاریگەرەیی | `troops/companions.ts` (نوێ)، گۆڕانکاری لە `party.ts`، `world.ts`، `autoResolve.ts` | خشڵێک بە هاوڕێیەک (بۆ نموونە medicine) ئاماری پارتی دەگۆڕێت؛ `smoke` |
| **C3** | UI پەناڵ + i18n | `ui/companionPanel.ts`، `hud.ts`، `main.ts`، `i18n.ts` | دکە دەکرێتەوە، کردنی دامەزراندن/بەرەوەنان، ku ڕاستە |
| **C4** | شەڕی ڕاستەقینە | `aftermath.ts`، `battleSim.ts`، `battleView.ts` | هێرۆ دەبینرێت لە شەڕدا؛ بریندار دەبێت و چاک دەبێتەوە |
| **C5** | (بژاردە) کوێست/دیالۆگ | بەستنەوە بە `docs/PLAN-RPG.md` M16b (`data/dialogues.ts`، `quests.ts`) | کوێستێکی کەسی بۆ هەموو هاوڕێیەک (kill-bandit / deliver) بە پاداشتێکی دڵسۆزی |

> ڕەنگدەدرێت کە C5 وابەستە بە M16bـە — ئەگەر ئێستا M16 ناکرێت، C1–C4 بە تەنیا گێمەکە دەگۆڕن بۆ «ئەمەوێت یاری خۆم زیاتر باشتر بکەم» بەبێ چاوەڕوانی. C5 دەتوانێت لەگەڵ M16 بچێت.

---

## ٩. هاوسەنگی لە ژمارەکاندا

| شت | بەها | هۆکار |
|---|---|---|
| سەرەتایی هاوڕێ (signing) | ١٠٠–٥٠٠ زێڕ بەپێی دەیف | یەکەم هاوڕێ دەبێت ئەرزان بێت (ئاراس ١٠٠) تا یاریزان فێر بێت |
| مووچە | ٥–١٠ + ئاست×٢ / ڕۆژ | ≪ مووچەی سەربازێک (tier×معین لە `dailyTroops`)، بەڵام ئاست بەرزە |
| سقف هاوڕێ | ٢ + floor(renown/100)، سقف ٥ | هەمان میکانیکی «پارەوانە» وەک `partyCap` |
| بۆنوس لە شەڕدا | سقف ١٥٪ | لەگەڵ `partyPower(tactics)` ناچێتە سەر |
| پلەبەندی XP | ئاستی داهاتوو: `100 + (level−1)*75` | بچووک وەک player level لە `world.ts` |

---

## ١٠. تەستکردن

لە `scripts/smoke.ts` (ئەم فایلە ئێستا باوە):
- دامەزراندن بە gold ناکافی → دەگەڕێتەوە `{ok:false, reason:'gold'}` (هەمان شێوازی `party.ts:recruit`).
- `effectiveSkill` هەمیشە maxـە.
- مووچە نەدراو → دڵسۆزی کەم دەبێتەوە و دوای بڕە خۆی دەڕوات.
- بریندار → خشڵەکەی کار ناکات تا چاک دەبێتەوە.
- پاشەکەوت v2 → v3 migration بە `companions: []`.

دوای هەموو قۆناغێک:
```bash
npm run typecheck && npm run smoke && npm run build
```

---

## ١١. بڕیارە کراوەکان (پێش دەستپێکردن — دیفۆڵتەکەکان ئامادەن)

1. **پارتی جیای هاوڕێ؟** دیفۆڵت: **نەخێر** (MVP). Bannerlord ڕێگە دەدات هاوڕێ وەک ڕابەری پارتیی تایبەتی بچێت، بەڵام ئەوە پێویستە AIـی نوێ و قەبوڵکردنی `Party`ی نوێ دروست بکاتەوە — قۆناغێکی دواتری گەورەیە.
2. **مردنی هەمیشەیی؟** دیفۆڵت: **نەخێر** لە MVP (تەنها برینداری). لەوانە دواتر بژاردەیەک لە سێتینگەکان.
3. **ناوەکان؟** دیفۆڵت: ناوی ئیلھام وەرگیراو لە مێژووی ڕاستەقینەی زاگرۆس (وەک `LORD_NAMES`)، بەڵام کەسایەتی ڕەسەنن (نەک کەسی ڕاستەقینە).
4. **هێڕۆ لە باتڵڤیوو؟** دیفۆڵت: **بەڵێ** لە C4 (فیگەرێکی تاک لەگەڵ ڕەنگی تایبەت)، بەڵام بەبێ ئامرازێکی نوێی ئەنیمەیشن.

---

## ١٢. تعریفی تەواوبوون (MVP — C1–C4)

- ✅ ٨ هاوڕێ لە جیهاندا هەن، لە هۆمی خۆیاندا دەدۆزرێنەوە.
- ✅ لە پەناڵی HUD/شارۆچکەدا دەکرێن بە دەیان، کۆڵان دەکرێن، دەکرێنەوە.
- ✅ خشڵەکانیان لەسەر هەمان شوێنی خشڵی یاریزان کار دەکەن (بە یاسای max).
- ✅ مووچە، دڵسۆزی، ناکۆکی، برینداری لە `dailyCompanions`دا ڕۆژانە کاردەکەن.
- ✅ لە باتڵی ڕاستەقینەدا دەبینرێن و دەتوانن بریندار ببن و چاک ببنەوە.
- ✅ پاشەکەوتی v2 بەردەوام کار دەکات (v3 migration).
- ✅ `typecheck` + `smoke` + `build` سەوزن.

هیچ شتێکی پارەدار پێویست نییە. هەمان ئامرازەکانی ئێستای پڕۆژەکە (GitHub Pages لایڤە، `npm run smoke`ـی ئامادە).

---

*دواتر: ئەم پلانە دەبەسترێتە `docs/GDD.md` و `docs/PLAN-RPG.md` (M16b/c/d) — هاوڕێکان هەمان دەرفەتی دیالۆگ/ئۆپنەتیت و هەڵبزانەکانی هاوڕێیان لە M16bدا وەردەگرن.*
