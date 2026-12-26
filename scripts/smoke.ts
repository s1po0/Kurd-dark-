import { CampaignWorld } from '../src/campaign/world';
import { Rng } from '../src/core/rng';

let failures = 0;
function check(name: string, cond: boolean): void {
  if (cond) {
    console.log(`  PASS  ${name}`);
  } else {
    failures++;
    console.error(`  FAIL  ${name}`);
  }
}

console.log('smoke: KurdCastle M0');

const rng = new Rng(42);
const a = [rng.next(), rng.next(), rng.next()];
const rng2 = new Rng(42);
const b = [rng2.next(), rng2.next(), rng2.next()];
check('RNG deterministic', a.every((v, i) => v === b[i]));
check('RNG in [0,1)', a.every((v) => v >= 0 && v < 1));
const state = rng.getState();
const c = rng.next();
rng.setState(state);
check('RNG state save/restore', rng.next() === c);

const world = new CampaignWorld(1071);
let days = 0;
world.events.on('dayPassed', () => days++);
world.advanceGameMinutes(60 * 24 * 3);
check('clock advances 3 days', world.clock.dayIndex === 3);
check('dayPassed events fired', days === 3);
check('date label sane', /Spring 1071/.test(world.clock.dateLabel));
world.clock.speed = 4;
world.tickRealSeconds(1);
check('speed multiplier applied', Math.abs(world.clock.totalMinutes - (3 * 1440 + 4)) < 1e-9);

if (failures > 0) {
  console.error(`smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('smoke: ALL PASS');
