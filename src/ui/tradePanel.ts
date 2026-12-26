import type { CampaignWorld } from '../campaign/world';
import { GOODS } from '../../data/goods';
import { priceOf, trade, cargoCap, cargoUsed } from '../economy/market';
import { localize } from './i18n';

export class TradePanel {
  private el: HTMLElement;
  private world: CampaignWorld;
  private sid: number;
  private onClose: () => void;

  constructor(world: CampaignWorld, settlementId: number, onClose: () => void) {
    this.world = world;
    this.sid = settlementId;
    this.onClose = onClose;
    const s = world.settlements[settlementId];
    this.el = document.createElement('div');
    this.el.id = 'tradepanel';
    this.el.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#0009;z-index:30;font-family:system-ui,sans-serif;color:#e8dcc8';
    this.el.innerHTML = localize(`
      <div style="background:#241c12;border:1px solid #7a5a30;border-radius:10px;padding:16px 18px;width:min(480px,94vw);max-height:86vh;overflow:auto">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <b style="color:#ffd76a;font-family:Georgia,serif;font-size:17px">⚖ ${s.name} Market</b>
          <button id="tr-close" style="padding:4px 12px;background:#4a3a2a;color:#e8dcc8;border:1px solid #5a4a30;border-radius:5px">✕</button>
        </div>
        <div style="font-size:12px;margin-bottom:10px">
          💰 <span id="tr-gold"></span> · 📦 cargo <span id="tr-cargo"></span>
          <span style="opacity:.65"> · buy low (green), sell high (red)</span>
        </div>
        <div id="tr-rows"></div>
        <div id="tr-msg" style="font-size:12px;color:#e08f8f;min-height:16px;margin-top:6px"></div>
      </div>`);
    document.body.appendChild(this.el);

    const rows = this.el.querySelector('#tr-rows')!;
    for (const g of GOODS) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid #3a2f1e;font-size:12px';
      row.innerHTML = `
        <span style="flex:1">${g.name} <span style="opacity:.55">${g.nameKu}</span></span>
        <span id="tr-price-${g.id}" style="width:52px;text-align:right"></span>
        <span id="tr-stock-${g.id}" style="width:44px;text-align:right;opacity:.6"></span>
        <button id="tr-sell-${g.id}-5" style="padding:2px 6px;background:#4a3a2a;color:#e8dcc8;border:1px solid #5a4a30;border-radius:4px">−5</button>
        <button id="tr-sell-${g.id}-1" style="padding:2px 6px;background:#4a3a2a;color:#e8dcc8;border:1px solid #5a4a30;border-radius:4px">−1</button>
        <button id="tr-buy-${g.id}-1" style="padding:2px 6px;background:#3a4a2f;color:#e8dcc8;border:1px solid #5a6a30;border-radius:4px">+1</button>
        <button id="tr-buy-${g.id}-5" style="padding:2px 6px;background:#3a4a2f;color:#e8dcc8;border:1px solid #5a6a30;border-radius:4px">+5</button>`;
      rows.appendChild(row);
      for (const [prefix, qty] of [['tr-sell', -1], ['tr-sell', -5], ['tr-buy', 1], ['tr-buy', 5]] as const) {
        row.querySelector(`#${prefix}-${g.id}-${Math.abs(qty)}`)!.addEventListener('click', () => {
          const r = trade(this.world, this.sid, g.id, qty);
          const msg = this.el.querySelector('#tr-msg') as HTMLElement;
          msg.textContent = r.ok ? '' : `Cannot: ${r.reason}`;
          this.refresh();
        });
      }
    }
    this.el.querySelector('#tr-close')!.addEventListener('click', () => this.onClose());
    this.refresh();
  }

  refresh(): void {
    const s = this.world.settlements[this.sid];
    (this.el.querySelector('#tr-gold') as HTMLElement).textContent = String(Math.floor(this.world.player.gold));
    (this.el.querySelector('#tr-cargo') as HTMLElement).textContent = `${cargoUsed(this.world)}/${cargoCap(this.world)}`;
    for (const g of GOODS) {
      const price = priceOf(s, g.id);
      const pe = this.el.querySelector(`#tr-price-${g.id}`) as HTMLElement;
      pe.textContent = `${price}g`;
      pe.style.color = price < g.base * 0.95 ? '#8fc98f' : price > g.base * 1.05 ? '#e08f8f' : '#e8dcc8';
      (this.el.querySelector(`#tr-stock-${g.id}`) as HTMLElement).textContent = String(Math.floor(s.stocks[g.id] ?? 0));
    }
  }

  dispose(): void {
    this.el.remove();
  }
}
