import * as THREE from 'three';
import type { CampaignWorld } from '../campaign/world';
import type { Party } from '../core/types';
import { partySize, partyPower } from '../battle/autoResolve';
import { FACTIONS } from '../../data/factions';
import { troop } from '../../data/troops';
import { worldToScene } from '../view/terrainMesh';
import { recruit, upgradeStack, sellPrisoners, recruitPrisoners, dailyWage, partyCap, effectiveSize, stackCount } from '../troops/party';
import { localize, getLang, onLangChange } from './i18n';

export interface HudCallbacks {
  onSpeed: (speed: number) => void;
  onFight: () => void;
  onBattle: () => void;
  onFlee: () => void;
  onTrade: (settlementId: number) => void;
  onParley: (lordId: number) => void;
  onMenu: () => void;
}

export class Hud {
  private root: HTMLElement;
  private world: CampaignWorld;
  private cb: HudCallbacks;
  private topEl!: HTMLElement;
  private logEl!: HTMLElement;
  private panelEl!: HTMLElement;
  private modalEl!: HTMLElement;
  private labelsEl!: HTMLElement;
  private settlementLabels = new Map<number, HTMLElement>();
  private partyLabels = new Map<number, HTMLElement>();
  private lastStats = 0;
  private lastPanelHtml = '';
  private pendingParleyId = -1;
  selectedParty: number | null = null;
  selectedSettlement: number | null = null;

  constructor(root: HTMLElement, world: CampaignWorld, cb: HudCallbacks) {
    this.root = root;
    this.world = world;
    this.cb = cb;
    this.build();
  }

  private build(): void {
    this.root.innerHTML = `
      <div id="topbar" style="display:flex;gap:14px;align-items:center;padding:8px 12px;background:linear-gradient(#1a1410f2,#1a1410cc);font-size:13px;flex-wrap:wrap;pointer-events:auto">
        <b style="color:#ffd76a;font-family:Georgia,'Times New Roman',serif;letter-spacing:0.5px;font-size:15px">⚔ KurdCastle</b>
        <span id="stat-date"></span>
        <span id="stat-gold" style="color:#ffd76a"></span>
        <span id="stat-troops"></span>
        <span id="stat-morale"></span>
        <span id="stat-renown"></span>
        <button id="btn-menu" style="padding:4px 10px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px;font-size:13px">☰</button>
        <span style="margin-left:auto;display:flex;gap:4px" id="speeds"></span>
      </div>
      <div id="labels" style="position:fixed;inset:0;pointer-events:none;overflow:hidden"></div>
      <div id="log" style="position:fixed;left:10px;bottom:10px;max-width:46vw;font-size:12px;color:#d8ccb4;text-shadow:0 1px 2px #000;pointer-events:none"></div>
      <div id="panel" style="position:fixed;right:10px;bottom:10px;max-width:300px;background:#1a1410ee;border:1px solid #5a4a30;border-radius:8px;padding:10px 12px;font-size:13px;display:none;pointer-events:auto"></div>
      <div id="modal" style="position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:#0008;pointer-events:auto">
        <div style="background:#241c12;border:1px solid #7a5a30;border-radius:10px;padding:18px 22px;max-width:340px;text-align:center">
          <div id="modal-title" style="font-size:16px;color:#ffd76a;margin-bottom:8px"></div>
          <div id="modal-body" style="font-size:13px;margin-bottom:14px"></div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <button id="btn-battle" style="padding:8px 16px;background:#8a2f2f;color:#fff;border:none;border-radius:6px;font-size:14px">⚔ Battle!</button>
            <button id="btn-parley" style="padding:8px 14px;background:#3a4a5a;color:#fff;border:none;border-radius:6px;font-size:13px;display:none">🗣 Parley</button>
            <button id="btn-fight" style="padding:8px 14px;background:#4a3a5a;color:#fff;border:none;border-radius:6px;font-size:13px">⚡ Auto</button>
            <button id="btn-flee" style="padding:8px 14px;background:#4a4a3a;color:#fff;border:none;border-radius:6px;font-size:13px">🏃 Flee</button>
          </div>
        </div>
      </div>`;

    this.topEl = this.root.querySelector('#topbar')!;
    this.logEl = this.root.querySelector('#log')!;
    this.panelEl = this.root.querySelector('#panel')!;
    this.modalEl = this.root.querySelector('#modal')!;
    this.labelsEl = this.root.querySelector('#labels')!;

    const speeds = this.root.querySelector('#speeds')!;
    for (const [label, value] of [['⏸', 0], ['1×', 1], ['2×', 2], ['4×', 4]] as const) {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.dataset.speed = String(value);
      btn.style.cssText = 'padding:4px 10px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px;font-size:13px';
      btn.addEventListener('click', () => this.cb.onSpeed(value));
      speeds.appendChild(btn);
    }
    this.root.querySelector('#btn-fight')!.addEventListener('click', () => this.cb.onFight());
    this.root.querySelector('#btn-battle')!.addEventListener('click', () => this.cb.onBattle());
    this.root.querySelector('#btn-flee')!.addEventListener('click', () => this.cb.onFlee());
    this.root.querySelector('#btn-parley')!.addEventListener('click', () => {
      const enemy = this.world.parties.find((p) => p.id === this.pendingParleyId);
      if (enemy) this.cb.onParley(enemy.id);
    });
    this.root.querySelector('#btn-menu')!.addEventListener('click', () => this.cb.onMenu());
    this.panelEl.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).id;
      if (id === 'btn-trade' && this.selectedSettlement !== null) {
        this.cb.onTrade(this.selectedSettlement);
      } else if (id.startsWith('up-')) {
        const parts = id.split('-');
        upgradeStack(this.world, parts[1], parts[2]);
        this.updatePanel();
      } else if (id === 'sell-all') {
        sellPrisoners(this.world);
        this.updatePanel();
      } else if (id.startsWith('pr-')) {
        recruitPrisoners(this.world, id.slice(3), 5);
        this.updatePanel();
      } else if (id.startsWith('rp-') && this.selectedSettlement !== null) {
        const parts = id.split('-');
        recruit(this.world, this.selectedSettlement, parts[1], Number(parts[2]));
        this.updatePanel();
      }
    });

    for (const s of this.world.settlements) {
      const el = document.createElement('div');
      el.textContent = s.name;
      el.style.cssText = 'position:absolute;font-size:11px;color:#fff;text-shadow:0 1px 3px #000,0 0 6px #000;transform:translate(-50%,-100%);white-space:nowrap';
      this.labelsEl.appendChild(el);
      this.settlementLabels.set(s.id, el);
    }
    this.refreshLog();
    this.world.events.on('log', () => this.refreshLog());
    onLangChange(() => {
      this.lastPanelHtml = '';
      this.updatePanel();
    });
  }

  private refreshLog(): void {
    const entries = this.world.log.slice(-4);
    this.logEl.innerHTML = entries
      .map((e) => `<div style="margin-top:3px"><span style="color:#ffd76a">D${e.day}</span> ${e.text}</div>`)
      .join('');
  }

  updateStats(now: number): void {
    if (now - this.lastStats < 250) return;
    this.lastStats = now;
    const w = this.world;
    const p = w.playerParty;
    (this.topEl.querySelector('#stat-date') as HTMLElement).textContent =
      `${w.clock.dateLabel} · ${w.clock.timeOfDay}`;
    (this.topEl.querySelector('#stat-gold') as HTMLElement).textContent = `💰 ${Math.floor(w.player.gold)}`;
    (this.topEl.querySelector('#stat-troops') as HTMLElement).textContent = `🛡 ${partySize(p)}`;
    (this.topEl.querySelector('#stat-morale') as HTMLElement).textContent = `♥ ${Math.round(p.morale)}`;
    (this.topEl.querySelector('#stat-renown') as HTMLElement).textContent = `★ ${w.player.renown}`;
    for (const btn of this.topEl.querySelectorAll<HTMLButtonElement>('#speeds button')) {
      const active = Number(btn.dataset.speed) === w.clock.speed;
      btn.style.background = active ? '#8a6a2f' : '#3a2f1e';
    }
    this.updatePanel();
  }

  updateLabels(camera: THREE.Camera, width: number, height: number): void {
    const v = { x: 0, y: 0, z: 0 };
    const project = (wx: number, wy: number, elev: number, el: HTMLElement) => {
      const s = worldToScene(wx, wy);
      v.x = s.x;
      v.y = this.world.terrain.worldHeight(wx, wy) + elev;
      v.z = s.z;
      const p = projectVec(v, camera);
      if (p.z > 1 || p.x < -50 || p.x > width + 50 || p.y < -50 || p.y > height + 50) {
        el.style.display = 'none';
      } else {
        el.style.display = 'block';
        el.style.left = `${p.x}px`;
        el.style.top = `${p.y}px`;
      }
    };
    for (const s of this.world.settlements) {
      const el = this.settlementLabels.get(s.id);
      if (el) {
        el.textContent = getLang() === 'ku' ? s.nameKu : s.name;
        project(s.pos.x, s.pos.y, s.kind === 'village' ? 4 : 8, el);
      }
    }
    const player = this.world.playerParty;
    const vision = this.world.visionRange();
    const seen = new Set<number>();
    for (const p of this.world.parties) {
      const visible = p.kind === 'player' || Math.hypot(p.pos.x - player.pos.x, p.pos.y - player.pos.y) <= vision;
      if (!visible) continue;
      seen.add(p.id);
      let el = this.partyLabels.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.style.cssText = 'position:absolute;font-size:10px;color:#ffd76a;text-shadow:0 1px 3px #000;transform:translate(-50%,-100%);white-space:nowrap';
        this.labelsEl.appendChild(el);
        this.partyLabels.set(p.id, el);
      }
      el.textContent = `${p.name} (${partySize(p)})`;
      project(p.pos.x, p.pos.y, 3.4, el);
    }
    for (const [id, el] of this.partyLabels) {
      if (!seen.has(id)) {
        el.remove();
        this.partyLabels.delete(id);
      }
    }
  }

  showEncounter(enemy: Party): void {
    const player = this.world.playerParty;
    this.pendingParleyId = enemy.id;
    (this.modalEl.querySelector('#btn-parley') as HTMLElement).style.display = enemy.kind === 'lord' ? '' : 'none';
    const pp = partyPower(player, this.world.player.skills.tactics);
    const ep = partyPower(enemy);
    const odds = Math.round((pp / (pp + ep || 1)) * 100);
    (this.modalEl.querySelector('#modal-title') as HTMLElement).textContent = `⚔ ${enemy.name}`;
    (this.modalEl.querySelector('#modal-body') as HTMLElement).innerHTML = localize(
      `${partySize(enemy)} troops · ${enemy.leaderName}<br>` +
      `Your strength: ${partySize(player)} troops<br>` +
      `<span style="color:${odds >= 50 ? '#8fc98f' : '#e08f8f'}">Estimated odds: ${odds}%</span>`);
    this.modalEl.style.display = 'flex';
  }

  hideEncounter(): void {
    this.modalEl.style.display = 'none';
  }

  setWorld(w: CampaignWorld): void {
    this.world = w;
    this.lastPanelHtml = '';
    this.refreshLog();
    this.updatePanel();
  }

  updatePanel(): void {
    let html = '';
    if (this.selectedParty !== null) {
      const p = this.world.partyById(this.selectedParty);
      if (!p) {
        this.selectedParty = null;
        this.panelEl.style.display = 'none';
        this.lastPanelHtml = '';
        return;
      }
      const faction = p.factionId >= 0 ? FACTIONS[p.factionId]?.name : 'Independent';
      const isPlayer = p.kind === 'player';
      html = `<b style="color:#ffd76a">${p.name}</b> <span style="opacity:.7">(${faction})</span><br>
        Leader: ${p.leaderName} · ${p.aiState}<br>
        Morale: ${Math.round(p.morale)} · Troops: ${partySize(p)}<br>`;
      if (isPlayer) {
        html += `<span style="font-size:11px;opacity:.8">Wage ${dailyWage(p)}/day · Cap ${Math.ceil(effectiveSize(p))}/${partyCap(this.world)}</span><br>`;
      }
      html += `<span style="font-size:12px">`;
      for (const s of p.troops) {
        const def = troop(s.troopId);
        html += `${def.name} ×${s.count}`;
        if (isPlayer) {
          html += ` <span style="opacity:.6">xp ${Math.floor(s.xp)}/${def.upgradeXp}</span>`;
          if (s.xp >= def.upgradeXp && def.upgrades.length > 0) {
            for (const u of def.upgrades) {
              html += ` <button id="up-${s.troopId}-${u}" style="padding:1px 6px;background:#3a4a2f;color:#e8dcc8;border:1px solid #5a6a30;border-radius:4px;font-size:11px">→ ${troop(u).name}</button>`;
            }
          }
        }
        html += '<br>';
      }
      html += '</span>';
      if (isPlayer) {
        const wn = stackCount(p.wounded);
        if (wn > 0) html += `<span style="font-size:12px;color:#e0b08f">🩹 Wounded: ${wn} (recovering)</span><br>`;
        if (p.prisoners.length > 0) {
          html += `<span style="font-size:12px">⛓ Prisoners:</span><br><span style="font-size:12px">`;
          for (const s of p.prisoners) {
            const def = troop(s.troopId);
            html += `${def.name} ×${s.count}`;
            if (def.culture === 'bandit') {
              html += ` <button id="pr-${s.troopId}" style="padding:1px 6px;background:#4a3a5a;color:#e8dcc8;border:1px solid #6a5a7a;border-radius:4px;font-size:11px">Enlist</button>`;
            }
            html += '<br>';
          }
          html += `</span><button id="sell-all" style="margin-top:4px;padding:3px 10px;background:#4a3a2a;color:#e8dcc8;border:1px solid #5a4a30;border-radius:4px;font-size:11px">Sell all</button><br>`;
        }
        html += `<i style="font-size:11px;opacity:.7">Tap map to move</i>`;
      }
    } else if (this.selectedSettlement !== null) {
      const s = this.world.settlements[this.selectedSettlement];
      const faction = FACTIONS[s.factionId]?.name ?? '—';
      const garrison = s.garrison.reduce((a, g) => a + g.count, 0);
      const recruits = s.recruitPool.map((r) => `${troop(r.troopId).name} ×${r.count}`).join(', ') || 'none yet';
      let recruitBtns = '';
      for (const r of s.recruitPool) {
        recruitBtns += ` <button id="rp-${r.troopId}-1" style="padding:1px 6px;background:#3a4a2f;color:#e8dcc8;border:1px solid #5a6a30;border-radius:4px;font-size:11px">+1 (${troop(r.troopId).tier * 12}g)</button>`;
        recruitBtns += ` <button id="rp-${r.troopId}-5" style="padding:1px 6px;background:#3a4a2f;color:#e8dcc8;border:1px solid #5a6a30;border-radius:4px;font-size:11px">+5</button>`;
      }
      html = `<b style="color:#ffd76a">${s.name}</b> <span style="opacity:.7">(${s.kind})</span><br>
        Faction: ${faction}<br>
        Prosperity: ${Math.round(s.prosperity)} · Food: ${Math.round(s.food)}<br>
        Garrison: ${garrison}<br>
        Produces: ${s.produces}<br>
        Recruits: <span style="font-size:12px">${recruits}</span>${recruitBtns}<br>
        <button id="btn-trade" style="margin-top:6px;padding:5px 14px;background:#3a4a2f;color:#e8dcc8;border:1px solid #5a6a30;border-radius:5px">⚖ Trade</button>`;
    }
    if (html === '') {
      this.panelEl.style.display = 'none';
      this.lastPanelHtml = '';
      return;
    }
    if (html !== this.lastPanelHtml) {
      this.panelEl.innerHTML = localize(html);
      this.lastPanelHtml = html;
    }
    this.panelEl.style.display = 'block';
  }

  clearSelection(): void {
    this.selectedParty = null;
    this.selectedSettlement = null;
    this.panelEl.style.display = 'none';
  }
}

const projVec = new THREE.Vector3();
function projectVec(v: { x: number; y: number; z: number }, camera: THREE.Camera): { x: number; y: number; z: number } {
  projVec.set(v.x, v.y, v.z);
  projVec.project(camera);
  return {
    x: (projVec.x * 0.5 + 0.5) * window.innerWidth,
    y: (-projVec.y * 0.5 + 0.5) * window.innerHeight,
    z: projVec.z,
  };
}
