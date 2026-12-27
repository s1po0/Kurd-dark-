import type { BattleSim, HeroWeapon } from '../battle/battleSim';
import type { Group, Order } from '../battle/formations';
import type { AftermathSummary } from '../battle/aftermath';
import { localize, localizeFormation } from './i18n';

export interface BattleHudCallbacks {
  onOrder: (group: Group, order: Order) => void;
  onFormation: (group: Group) => void;
  onSpeed: (s: number) => void;
  onMute: () => boolean;
  onWeapon: (w: HeroWeapon) => void;
  onAuto: () => void;
  onContinue: () => void;
  onStick: (mx: number, mz: number) => void;
  onAttack: (down: boolean) => void;
  onBlock: (down: boolean) => void;
}

const GROUPS: { id: Group; label: string }[] = [
  { id: 'inf', label: '🛡 Infantry' },
  { id: 'arch', label: '🏹 Archers' },
  { id: 'cav', label: '🐎 Cavalry' },
];

const ORDERS: { id: Order; label: string }[] = [
  { id: 'charge', label: '⚔ Charge' },
  { id: 'hold', label: '✋ Hold' },
  { id: 'advance', label: '↑ Advance' },
  { id: 'follow', label: '🚩 Follow' },
  { id: 'retreat', label: '🏃 Retreat' },
];

export class BattleHud {
  selectedGroup: Group = 'inf';
  private root: HTMLElement;
  private sim: BattleSim;
  private cb: BattleHudCallbacks;
  private el: HTMLElement;
  private barA!: HTMLElement;
  private barB!: HTMLElement;
  private cntA!: HTMLElement;
  private cntB!: HTMLElement;
  private timeEl!: HTMLElement;
  private endEl!: HTMLElement;
  private groupBtns = new Map<Group, HTMLElement>();
  private orderBtns = new Map<Order, HTMLElement>();
  private formBtn!: HTMLElement;
  private last = 0;
  private hintTimer = 0;

  constructor(sim: BattleSim, cb: BattleHudCallbacks, tutorial = false) {
    this.sim = sim;
    this.cb = cb;
    this.root = document.body;
    this.el = document.createElement('div');
    this.el.id = 'battlehud';
    this.el.style.cssText = 'position:fixed;inset:0;pointer-events:none;font-family:system-ui,sans-serif;color:#e8dcc8;z-index:20';
    this.el.innerHTML = localize(`
      <div style="position:absolute;top:0;left:0;right:0;display:flex;gap:10px;align-items:center;padding:8px 12px;background:linear-gradient(#1a1410f2,#1a141000);pointer-events:auto;flex-wrap:wrap">
        <div style="flex:1;min-width:140px">
          <div style="font-size:11px" id="bh-nameA"></div>
          <div style="height:8px;background:#3a2f1e;border-radius:4px;overflow:hidden"><div id="bh-barA" style="height:100%;background:#8fc98f;width:100%"></div></div>
          <div style="font-size:11px" id="bh-cntA"></div>
        </div>
        <div style="text-align:center">
          <div id="bh-time" style="font-size:13px;color:#ffd76a"></div>
          <div style="display:flex;gap:4px;justify-content:center;margin-top:3px">
            <button id="bh-pause" style="padding:3px 9px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px">⏸</button>
            <button id="bh-s1" style="padding:3px 9px;background:#8a6a2f;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px">1×</button>
            <button id="bh-s2" style="padding:3px 9px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px">2×</button>
            <button id="bh-mute" style="padding:3px 9px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px">🔊</button>
            <button id="bh-auto" style="padding:3px 9px;background:#4a3a5a;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px">⚡ Auto</button>
          </div>
        </div>
        <div style="flex:1;min-width:140px;text-align:right">
          <div style="font-size:11px" id="bh-nameB"></div>
          <div style="height:8px;background:#3a2f1e;border-radius:4px;overflow:hidden"><div id="bh-barB" style="height:100%;background:#e08f8f;width:100%;margin-left:auto"></div></div>
          <div style="font-size:11px" id="bh-cntB"></div>
        </div>
      </div>
      <div style="position:absolute;bottom:10px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:auto">
        <div id="bh-panel" style="display:none;flex-direction:column;gap:6px;align-items:center">
        <div style="display:flex;gap:5px" id="bh-groups"></div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:center" id="bh-orders"></div>
        <button id="bh-form" style="padding:4px 12px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px;font-size:12px">Formation: —</button>
        </div>
        <button id="bh-toggle" style="padding:5px 14px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:6px;font-size:12px">🚩 Orders</button>
      </div>
      <div id="bh-stick" style="position:absolute;left:18px;bottom:70px;width:110px;height:110px;border-radius:50%;background:#1a141088;border:2px solid #5a4a30;pointer-events:auto;touch-action:none">
        <div id="bh-knob" style="position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px;border-radius:50%;background:#8a6a2fcc"></div>
      </div>
      <div style="position:absolute;left:12px;top:70px;width:150px;font-size:10px">
        <div id="bh-level" style="color:#ffd76a;text-shadow:0 1px 2px #000"></div>
        <div style="height:9px;background:#1a1410aa;border-radius:5px;overflow:hidden;margin-top:2px"><div id="bh-hp" style="height:100%;background:#c0453f;width:100%"></div></div>
        <div style="height:5px;background:#1a1410aa;border-radius:3px;overflow:hidden;margin-top:3px"><div id="bh-sta" style="height:100%;background:#d8b94a;width:100%"></div></div>
      </div>
      <button id="bh-weapon" style="position:absolute;right:100px;bottom:90px;width:52px;height:52px;border-radius:50%;background:#3a2f1ecc;color:#fff;border:2px solid #7a5a30;font-size:22px;pointer-events:auto">⚔</button>
      <div style="position:absolute;right:18px;bottom:80px;display:flex;flex-direction:column;gap:10px;pointer-events:auto">
        <button id="bh-block" style="width:64px;height:64px;border-radius:50%;background:#3a4a5acc;color:#fff;border:2px solid #5a6a80;font-size:12px">🛡 Block</button>
        <button id="bh-attack" style="width:76px;height:76px;border-radius:50%;background:#8a2f2fcc;color:#fff;border:2px solid #a85a5a;font-size:14px">⚔ Hit</button>
      </div>
      <div id="bh-end" style="position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#000a;pointer-events:auto">
        <div style="background:#241c12;border:1px solid #7a5a30;border-radius:10px;padding:22px 30px;text-align:center;max-width:340px">
          <div id="bh-endtitle" style="font-size:22px;color:#ffd76a;font-family:Georgia,serif;margin-bottom:10px"></div>
          <div id="bh-endbody" style="font-size:13px;margin-bottom:16px"></div>
          <button id="bh-continue" style="padding:9px 26px;background:#8a6a2f;color:#fff;border:none;border-radius:6px;font-size:14px">Continue →</button>
        </div>
      </div>`);
    this.root.appendChild(this.el);
    (this.el.querySelector('#bh-level') as HTMLElement).textContent = `${localize('Level')} ${sim.forces[0].heroLevel ?? 1}`;

    if (tutorial) {
      const hints = document.createElement('div');
      hints.id = 'bh-hints';
      hints.style.cssText = 'position:absolute;top:70px;left:50%;transform:translateX(-50%);background:#1a1410cc;border:1px solid #5a4a30;border-radius:8px;padding:10px 16px;font-size:12px;line-height:1.8;text-align:center;pointer-events:none';
      hints.innerHTML = localize('Your first fight: rout the raiders!<br>Move: left stick / WASD<br>Attack: Hit / left click<br>Block: Block / right click');
      this.el.appendChild(hints);
      this.hintTimer = window.setTimeout(() => hints.remove(), 15000);
    }

    this.barA = this.el.querySelector('#bh-barA')!;
    this.barB = this.el.querySelector('#bh-barB')!;
    this.cntA = this.el.querySelector('#bh-cntA')!;
    this.cntB = this.el.querySelector('#bh-cntB')!;
    this.timeEl = this.el.querySelector('#bh-time')!;
    this.endEl = this.el.querySelector('#bh-end')!;
    (this.el.querySelector('#bh-nameA') as HTMLElement).textContent = sim.forces[0].name;
    (this.el.querySelector('#bh-nameB') as HTMLElement).textContent = sim.forces[1].name;

    const groupsEl = this.el.querySelector('#bh-groups')!;
    for (const g of GROUPS) {
      const b = document.createElement('button');
      b.textContent = localize(g.label);
      b.style.cssText = 'padding:5px 12px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:6px;font-size:12px';
      b.addEventListener('click', () => {
        this.selectedGroup = g.id;
        this.refreshButtons();
      });
      groupsEl.appendChild(b);
      this.groupBtns.set(g.id, b);
    }
    const ordersEl = this.el.querySelector('#bh-orders')!;
    for (const o of ORDERS) {
      const b = document.createElement('button');
      b.textContent = localize(o.label);
      b.style.cssText = 'padding:5px 12px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:6px;font-size:12px';
      b.addEventListener('click', () => this.cb.onOrder(this.selectedGroup, o.id));
      ordersEl.appendChild(b);
      this.orderBtns.set(o.id, b);
    }
    this.formBtn = this.el.querySelector('#bh-form')!;
    this.formBtn.addEventListener('click', () => this.cb.onFormation(this.selectedGroup));

    const panel = this.el.querySelector('#bh-panel') as HTMLElement;
    this.el.querySelector('#bh-toggle')!.addEventListener('click', () => {
      panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
    });
    const mute = this.el.querySelector('#bh-mute') as HTMLElement;
    mute.addEventListener('click', () => (mute.textContent = this.cb.onMute() ? '🔇' : '🔊'));
    const weapons: { id: HeroWeapon; icon: string }[] = [{ id: 'sword', icon: '⚔' }, { id: 'spear', icon: '🔱' }, { id: 'bow', icon: '🏹' }];
    let current = 0;
    const weaponBtn = this.el.querySelector('#bh-weapon') as HTMLElement;
    weaponBtn.addEventListener('click', () => {
      current = (current + 1) % weapons.length;
      weaponBtn.textContent = weapons[current].icon;
      this.cb.onWeapon(weapons[current].id);
    });
    this.el.querySelector('#bh-pause')!.addEventListener('click', () => this.cb.onSpeed(0));
    this.el.querySelector('#bh-s1')!.addEventListener('click', () => this.cb.onSpeed(1));
    this.el.querySelector('#bh-s2')!.addEventListener('click', () => this.cb.onSpeed(2));
    this.el.querySelector('#bh-auto')!.addEventListener('click', () => this.cb.onAuto());
    this.el.querySelector('#bh-continue')!.addEventListener('click', () => this.cb.onContinue());

    const stick = this.el.querySelector('#bh-stick') as HTMLElement;
    const knob = this.el.querySelector('#bh-knob') as HTMLElement;
    const stickMove = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect();
      let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      knob.style.transform = `translate(${dx * 30}px, ${dy * 30}px)`;
      this.cb.onStick(dx, dy);
    };
    stick.addEventListener('pointerdown', (e) => {
      stick.setPointerCapture(e.pointerId);
      stickMove(e);
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.buttons > 0) stickMove(e);
    });
    const stickEnd = () => {
      knob.style.transform = '';
      this.cb.onStick(0, 0);
    };
    stick.addEventListener('pointerup', stickEnd);
    stick.addEventListener('pointercancel', stickEnd);

    const atk = this.el.querySelector('#bh-attack')!;
    atk.addEventListener('pointerdown', () => this.cb.onAttack(true));
    atk.addEventListener('pointerup', () => this.cb.onAttack(false));
    atk.addEventListener('pointercancel', () => this.cb.onAttack(false));
    const blk = this.el.querySelector('#bh-block')!;
    blk.addEventListener('pointerdown', () => this.cb.onBlock(true));
    blk.addEventListener('pointerup', () => this.cb.onBlock(false));
    blk.addEventListener('pointercancel', () => this.cb.onBlock(false));

    this.refreshButtons();
  }

  private refreshButtons(): void {
    for (const [g, b] of this.groupBtns) {
      b.style.background = g === this.selectedGroup ? '#8a6a2f' : '#3a2f1e';
    }
    const o = this.sim.orders[0][this.selectedGroup];
    for (const [id, b] of this.orderBtns) {
      b.style.background = id === o.order ? '#8a6a2f' : '#3a2f1e';
    }
    this.formBtn.textContent = `${localize('Formation')}: ${localizeFormation(o.formation)}`;
  }

  update(now: number): void {
    const hero = this.sim.units[this.sim.playerUnitId];
    if (hero) {
      (this.el.querySelector('#bh-hp') as HTMLElement).style.width = `${Math.max(0, (hero.hp / hero.maxHp) * 100)}%`;
      (this.el.querySelector('#bh-sta') as HTMLElement).style.width = `${this.sim.stamina}%`;
    }
    if (now - this.last < 200) return;
    this.last = now;
    const a = this.sim.sideStats(0);
    const b = this.sim.sideStats(1);
    this.barA.style.width = `${(a.morale / 100) * 100}%`;
    this.barB.style.width = `${(b.morale / 100) * 100}%`;
    this.cntA.textContent = localize(`${a.alive} fight · ${a.routed} rout · ${a.dead} down`);
    this.cntB.textContent = localize(`${b.alive} fight · ${b.routed} rout · ${b.dead} down`);
    this.timeEl.textContent = `⚔ ${Math.floor(this.sim.time / 60)}:${String(Math.floor(this.sim.time % 60)).padStart(2, '0')}`;
    this.refreshButtons();
  }

  showEnd(s: AftermathSummary): void {
    (this.endEl.querySelector('#bh-endtitle') as HTMLElement).textContent = localize(s.playerWon ? '🏆 Victory!' : '💀 Defeat');
    (this.endEl.querySelector('#bh-endbody') as HTMLElement).innerHTML = localize(
      `Your losses: <b>${s.playerLosses}</b> · Enemy losses: <b>${s.enemyLosses}</b><br>` +
      `<span style="color:#ffd76a">+${s.heroXp} XP · ${localize('Level')} ${s.heroLevel}${s.levelUp ? ' ⬆' : ''}</span><br>` +
      (s.playerWon
        ? `Loot: <span style="color:#ffd76a">${s.loot} gold</span> · Renown +${s.renown}<br>Prisoners: ${s.prisoners}`
        : `Renown −5 · The enemy holds the field.`));
    this.endEl.style.display = 'flex';
  }

  dispose(): void {
    if (this.hintTimer) clearTimeout(this.hintTimer);
    this.el.remove();
  }
}
