import { localize } from './i18n';

const BEATS = [
  'Zagros, 1071 AD. Five dynasties carve the mountains — Shaddadids, Marwanids, Hasanwayhids, Annazids, Ayyubids. Between them, raiders burn what the lords forget.',
  'Your father fell defending Barzan. Your home is ash; your inheritance: eight loyal recruits and a rusted blade. The last words of your brother: "Rebuild our house, or die forgotten."',
  'Smoke on the road — the raiders who burned your home are still nearby. This is where your banner rises.',
];

export class IntroPanel {
  private el: HTMLElement;
  private beat = 0;

  constructor(private onFight: () => void, private onSkip: () => void) {
    this.el = document.createElement('div');
    this.el.id = 'intro';
    this.el.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#0d0a07e6;z-index:45;font-family:system-ui,sans-serif;color:#e8dcc8';
    document.body.appendChild(this.el);
    this.render();
  }

  private render(): void {
    const last = this.beat === BEATS.length - 1;
    this.el.innerHTML = `
      <div style="background:#241c12;border:1px solid #7a5a30;border-radius:12px;padding:24px 28px;width:min(430px,92vw);text-align:center">
        <div style="font-family:Georgia,serif;font-size:20px;color:#ffd76a;margin-bottom:12px">⚔ Banners of Zagros</div>
        <div id="in-text" style="font-size:14px;line-height:1.7;min-height:110px">${localize(BEATS[this.beat])}</div>
        <div style="display:flex;gap:8px;justify-content:center;margin-top:16px">
          <button id="in-skip" style="padding:8px 16px;background:#2a2418;color:#9a8f7a;border:1px solid #5a4a30;border-radius:6px;font-size:13px">${localize('Skip intro')}</button>
          <button id="in-next" style="padding:8px 20px;background:#8a6a2f;color:#fff;border:none;border-radius:6px;font-size:14px">${localize(last ? 'To battle →' : 'Continue →')}</button>
        </div>
      </div>`;
    this.el.querySelector('#in-skip')!.addEventListener('click', () => {
      this.dispose();
      this.onSkip();
    });
    this.el.querySelector('#in-next')!.addEventListener('click', () => {
      if (last) {
        this.dispose();
        this.onFight();
      } else {
        this.beat++;
        this.render();
      }
    });
  }

  dispose(): void {
    this.el.remove();
  }
}
