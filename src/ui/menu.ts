import type { CampaignWorld } from '../campaign/world';
import { MANUAL_SLOTS, AUTOSAVE_SLOT, slotInfo, saveToSlot, loadFromSlot, exportSaveJson, importSaveJson, type SaveData } from '../core/save';
import { localize, getLang, setLang, onLangChange } from './i18n';
import { CreatorPanel } from './creator';
import { DEFAULT_APPEARANCE, type CharacterAppearance } from '../core/appearance';
import { settings } from '../core/settings';

export type Quality = 'low' | 'medium' | 'high';

export interface MenuCallbacks {
  onNew: (a: CharacterAppearance, name: string) => void;
  onLoad: (data: SaveData) => void;
  onQuality: (q: Quality) => void;
  onClose: () => void;
}

export class MainMenu {
  private el: HTMLElement;
  private getWorld: () => CampaignWorld;
  private cb: MenuCallbacks;
  private body!: HTMLElement;
  private view: 'main' | 'load' | 'save' | 'settings' = 'main';
  private creator: CreatorPanel | null = null;
  quality: Quality = settings.quality;

  constructor(
    getWorld: () => CampaignWorld,
    cb: MenuCallbacks,
    private getAppearance: () => CharacterAppearance = () => DEFAULT_APPEARANCE,
  ) {
    this.getWorld = getWorld;
    this.cb = cb;
    this.el = document.createElement('div');
    this.el.id = 'mainmenu';
    this.el.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#1a1410d9;z-index:40;font-family:system-ui,sans-serif;color:#e8dcc8';
    this.el.innerHTML = `
      <div style="background:#241c12;border:1px solid #7a5a30;border-radius:12px;padding:22px 26px;width:min(400px,92vw);max-height:88vh;overflow:auto">
        <div style="text-align:center;margin-bottom:14px">
          <div style="font-family:Georgia,serif;font-size:24px;color:#ffd76a">⚔ KurdCastle</div>
          <div style="font-size:12px;opacity:.75">Banners of Zagros · 1071 AD</div>
        </div>
        <div id="mn-body" style="display:flex;flex-direction:column;gap:7px"></div>
      </div>`;
    document.body.appendChild(this.el);
    this.body = this.el.querySelector('#mn-body')!;
    onLangChange(() => this.render());
    this.render();
  }

  private btn(label: string, fn: () => void, enabled = true, accent = false): void {
    const b = document.createElement('button');
    b.textContent = localize(label);
    b.disabled = !enabled;
    b.style.cssText = `padding:9px 14px;background:${accent ? '#8a6a2f' : enabled ? '#3a2f1e' : '#2a2418'};color:${enabled ? '#e8dcc8' : '#6a5f4a'};border:1px solid #5a4a30;border-radius:6px;font-size:14px;text-align:left`;
    b.addEventListener('click', fn);
    this.body.appendChild(b);
  }

  private render(): void {
    this.body.innerHTML = '';
    if (this.view === 'main') {
      const auto = slotInfo(AUTOSAVE_SLOT);
      this.btn(auto ? `▶ Continue (${auto.date}, ${auto.gold}g)` : '▶ Continue (no autosave)', () => {
        const d = loadFromSlot(AUTOSAVE_SLOT);
        if (d) this.cb.onLoad(d);
      }, auto !== null, true);
      this.btn('✦ New Game', () => this.openCreator());
      this.btn('📂 Load Game', () => {
        this.view = 'load';
        this.render();
      });
      this.btn('💾 Save Game', () => {
        this.view = 'save';
        this.render();
      });
      this.btn('⚙ Settings', () => {
        this.view = 'settings';
        this.render();
      });
      this.btn('⬇ Export save file', () => {
        const blob = new Blob([exportSaveJson(this.getWorld(), this.getAppearance())], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'kurdcastle-save.json';
        a.click();
        URL.revokeObjectURL(a.href);
      });
      this.btn('⬆ Import save file', () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.addEventListener('change', () => {
          const f = input.files?.[0];
          if (!f) return;
          f.text().then((txt) => {
            const d = importSaveJson(txt);
            if (d) this.cb.onLoad(d);
          });
        });
        input.click();
      });
      this.btn('✕ Resume', () => this.cb.onClose());
    } else if (this.view === 'load' || this.view === 'save') {
      const slots = [...MANUAL_SLOTS, AUTOSAVE_SLOT];
      for (const s of slots) {
        const info = slotInfo(s);
        const label = s === AUTOSAVE_SLOT ? 'Autosave' : `Slot ${s + 1}`;
        if (this.view === 'load') {
          this.btn(`${label}${info ? ` — ${info.date}, ${info.gold}g` : ' — empty'}`, () => {
            const d = loadFromSlot(s);
            if (d) this.cb.onLoad(d);
          }, info !== null);
        } else {
          this.btn(`${label}${info ? ` — ${info.date}, ${info.gold}g` : ' — empty'}  [overwrite]`, () => {
            saveToSlot(s, this.getWorld(), this.getAppearance());
            this.render();
          });
        }
      }
      this.btn('← Back', () => {
        this.view = 'main';
        this.render();
      });
    } else {
      this.btn(`🌐 ${localize('Language')}: ${getLang() === 'en' ? 'English' : 'کوردی'}`, () => {
        setLang(getLang() === 'en' ? 'ku' : 'en');
      });
      for (const q of ['low', 'medium', 'high'] as Quality[]) {
        this.btn(`${this.quality === q ? '●' : '○'} Graphics: ${q}`, () => {
          this.quality = q;
          this.cb.onQuality(q);
          this.render();
        });
      }
      this.btn('← Back', () => {
        this.view = 'main';
        this.render();
      });
    }
  }

  private openCreator(): void {
    this.hide();
    this.creator = new CreatorPanel(
      (a, name) => {
        this.creator?.dispose();
        this.creator = null;
        this.cb.onNew(a, name);
      },
      () => {
        this.creator?.dispose();
        this.creator = null;
        this.show();
      },
    );
  }

  show(): void {
    this.view = 'main';
    this.render();
    this.el.style.display = 'flex';
  }

  hide(): void {
    this.el.style.display = 'none';
  }

  get visible(): boolean {
    return this.el.style.display !== 'none';
  }
}
