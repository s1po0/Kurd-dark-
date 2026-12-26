import type { CampaignWorld } from '../campaign/world';
import { FACTIONS } from '../../data/factions';
import { playerDeclareWar, playerOfferPeace, grantFief } from '../diplomacy/diplomacy';
import { localize } from './i18n';

export class ParleyPanel {
  private el: HTMLElement;
  private world: CampaignWorld;
  private lordId: number;
  private onClose: () => void;

  constructor(world: CampaignWorld, lordId: number, onClose: () => void) {
    this.world = world;
    this.lordId = lordId;
    this.onClose = onClose;
    this.el = document.createElement('div');
    this.el.id = 'parleypanel';
    this.el.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#0009;z-index:30;font-family:system-ui,sans-serif;color:#e8dcc8';
    this.el.innerHTML = `
      <div style="background:#241c12;border:1px solid #7a5a30;border-radius:10px;padding:16px 20px;width:min(420px,94vw)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <b id="pa-title" style="color:#ffd76a;font-family:Georgia,serif;font-size:16px"></b>
          <button id="pa-close" style="padding:4px 12px;background:#4a3a2a;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px">✕</button>
        </div>
        <div id="pa-info" style="font-size:12px;margin-bottom:10px"></div>
        <div id="pa-btns" style="display:flex;flex-direction:column;gap:6px"></div>
        <div id="pa-msg" style="font-size:12px;color:#8fc98f;min-height:16px;margin-top:8px"></div>
      </div>`;
    document.body.appendChild(this.el);
    this.el.querySelector('#pa-close')!.addEventListener('click', () => this.onClose());
    this.refresh();
  }

  private btn(label: string, fn: () => void, enabled: boolean): void {
    const b = document.createElement('button');
    b.textContent = localize(label);
    b.disabled = !enabled;
    b.style.cssText = `padding:6px 12px;background:${enabled ? '#3a4a2f' : '#2a2418'};color:${enabled ? '#e8dcc8' : '#6a5f4a'};border:1px solid #5a6a30;border-radius:5px;font-size:12px;text-align:left`;
    b.addEventListener('click', () => {
      fn();
      this.refresh();
    });
    (this.el.querySelector('#pa-btns') as HTMLElement).appendChild(b);
  }

  refresh(): void {
    const w = this.world;
    const lord = w.partyById(this.lordId);
    if (!lord) {
      this.onClose();
      return;
    }
    const f = lord.factionId;
    const rel = Math.round(w.playerRelations[f]);
    const status = w.playerWars[f] ? 'AT WAR' : w.relations[f][f] === 'war' ? 'war' : 'peace';
    const role = w.player.vassalOf !== null ? `vassal of ${FACTIONS[w.player.vassalOf].name}` : w.player.mercenaryOf !== null ? `mercenary of ${FACTIONS[w.player.mercenaryOf].name}` : 'independent';
    (this.el.querySelector('#pa-title') as HTMLElement).textContent = `🗣 ${lord.name}`;
    (this.el.querySelector('#pa-info') as HTMLElement).innerHTML = localize(
      `${FACTIONS[f].name} · relations <b style="color:${rel >= 0 ? '#8fc98f' : '#e08f8f'}">${rel}</b> · ${status}<br>` +
      `You: ${role} · renown ${w.player.renown} · gold ${Math.floor(w.player.gold)}`);
    const btns = this.el.querySelector('#pa-btns') as HTMLElement;
    btns.innerHTML = '';
    const msg = this.el.querySelector('#pa-msg') as HTMLElement;

    this.btn('🎁 Gift 100 gold (+5 relations)', () => {
      if (w.player.gold >= 100) {
        w.player.gold -= 100;
        w.playerRelations[f] = Math.min(100, w.playerRelations[f] + 5);
        msg.textContent = localize('They appreciate your generosity.');
      } else msg.textContent = localize('Not enough gold.');
    }, w.player.gold >= 100);

    this.btn('⚔ Mercenary contract (20+renown/10 gold/day)', () => {
      w.player.mercenaryOf = f;
      w.addLog(`You sign a mercenary contract with ${FACTIONS[f].name}.`);
      msg.textContent = localize('Contract signed.');
    }, w.player.mercenaryOf === null && w.player.vassalOf === null && rel >= -20 && !w.playerWars[f]);

    this.btn('🏰 Swear vassalage (renown 200, relations 30) + fief', () => {
      w.player.vassalOf = f;
      w.player.mercenaryOf = null;
      grantFief(w, f);
      msg.textContent = localize('You are now a vassal.');
    }, w.player.mercenaryOf === f && w.player.renown >= 200 && rel >= 30);

    this.btn('🌾 Ask for a fief (renown 200, relations 30)', () => {
      const s = grantFief(w, f);
      msg.textContent = localize(s ? `Granted ${s.name}!` : 'No fief available.');
    }, w.player.vassalOf === f && w.player.renown >= 200 && rel >= 30 && !w.settlements.some((s) => s.factionId === -1));

    this.btn('🔥 Declare war', () => {
      playerDeclareWar(w, f);
      msg.textContent = localize('War declared!');
    }, !w.playerWars[f] && w.player.vassalOf === null && w.player.mercenaryOf === null);

    this.btn('🕊 Offer peace', () => {
      const ok = playerOfferPeace(w, f);
      msg.textContent = localize(ok ? 'Peace accepted.' : 'They refuse.');
    }, w.playerWars[f]);
  }

  dispose(): void {
    this.el.remove();
  }
}
