import * as THREE from 'three';
import { loadCharacterBase, HeroFigure } from '../view/characters';
import { DEFAULT_APPEARANCE, SKIN_TONES, HAIR_COLORS, KIT_COLORS, type CharacterAppearance } from '../core/appearance';
import { localize } from './i18n';

const SLIDERS: { key: keyof CharacterAppearance; label: string }[] = [
  { key: 'muscle', label: 'Muscle' },
  { key: 'weight', label: 'Weight' },
  { key: 'height', label: 'Height' },
  { key: 'jaw', label: 'Jaw' },
  { key: 'cheek', label: 'Cheekbones' },
  { key: 'nose', label: 'Nose' },
];

export class CreatorPanel {
  private el: HTMLElement;
  private a: CharacterAppearance = { ...DEFAULT_APPEARANCE };
  private renderer: THREE.WebGLRenderer | null = null;
  private hero: HeroFigure | null = null;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(35, 240 / 320, 0.1, 20);
  private raf = 0;
  private last = 0;
  private disposed = false;

  constructor(
    private onDone: (a: CharacterAppearance, name: string) => void,
    private onCancel: () => void,
  ) {
    this.el = document.createElement('div');
    this.el.id = 'creator';
    this.el.style.cssText =
      'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#1a1410e6;z-index:50;font-family:system-ui,sans-serif;color:#e8dcc8';
    const panel = document.createElement('div');
    panel.style.cssText =
      'background:#241c12;border:1px solid #7a5a30;border-radius:12px;padding:16px 18px;width:min(620px,94vw);max-height:92vh;overflow:auto;display:flex;gap:16px;flex-wrap:wrap';
    const preview = document.createElement('div');
    preview.style.cssText = 'flex:0 0 240px;display:flex;flex-direction:column;gap:8px;align-items:center';
    const canvasHost = document.createElement('div');
    canvasHost.style.cssText = 'width:240px;height:320px;background:#3a3226;border-radius:8px;overflow:hidden';
    const loading = document.createElement('div');
    loading.textContent = localize('Loading character…');
    loading.style.cssText = 'font-size:12px;opacity:.7';
    preview.append(canvasHost, loading);
    const controls = document.createElement('div');
    controls.style.cssText = 'flex:1 1 260px;display:flex;flex-direction:column;gap:8px';
    const title = document.createElement('div');
    title.textContent = localize('Create your character');
    title.style.cssText = 'font-family:Georgia,serif;font-size:19px;color:#ffd76a';
    controls.appendChild(title);

    const nameRow = document.createElement('label');
    nameRow.style.cssText = 'display:flex;gap:8px;align-items:center;font-size:13px';
    nameRow.textContent = localize('Name');
    const nameInput = document.createElement('input');
    nameInput.id = 'cr-name';
    nameInput.value = 'Sipan';
    nameInput.maxLength = 24;
    nameInput.style.cssText = 'flex:1;padding:6px 8px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:6px';
    nameRow.appendChild(nameInput);
    controls.appendChild(nameRow);

    const genderRow = document.createElement('div');
    genderRow.style.cssText = 'display:flex;gap:6px;align-items:center;font-size:13px';
    genderRow.textContent = localize('Gender');
    for (const g of ['male', 'female'] as const) {
      const b = document.createElement('button');
      b.id = `cr-${g}`;
      b.textContent = localize(g === 'male' ? 'Male' : 'Female');
      b.style.cssText = 'padding:5px 12px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:6px';
      b.addEventListener('click', () => {
        this.a.gender = g;
        this.apply();
        for (const o of ['male', 'female']) {
          const ob = this.el.querySelector(`#cr-${o}`) as HTMLElement;
          ob.style.background = o === g ? '#8a6a2f' : '#3a2f1e';
        }
      });
      if (g === 'male') b.style.background = '#8a6a2f';
      genderRow.appendChild(b);
    }
    controls.appendChild(genderRow);

    for (const s of SLIDERS) {
      const row = document.createElement('label');
      row.style.cssText = 'display:flex;gap:8px;align-items:center;font-size:12px';
      const lab = document.createElement('span');
      lab.textContent = localize(s.label);
      lab.style.cssText = 'flex:0 0 78px';
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.value = String(Math.round((this.a[s.key] as number) * 100));
      input.style.cssText = 'flex:1';
      input.addEventListener('input', () => {
        (this.a[s.key] as number) = Number(input.value) / 100;
        this.apply();
      });
      row.append(lab, input);
      controls.appendChild(row);
    }

    const swatchRow = (label: string, colors: number[], key: 'skin' | 'hairColor' | 'kitColor'): void => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;align-items:center;font-size:12px';
      const lab = document.createElement('span');
      lab.textContent = localize(label);
      lab.style.cssText = 'flex:0 0 78px';
      row.appendChild(lab);
      colors.forEach((c, i) => {
        const b = document.createElement('button');
        b.style.cssText = `width:22px;height:22px;border-radius:5px;border:2px solid ${i === (this.a[key] as number) ? '#ffd76a' : '#5a4a30'};background:#${c.toString(16).padStart(6, '0')}`;
        b.addEventListener('click', () => {
          (this.a[key] as number) = i;
          this.apply();
          row.querySelectorAll('button').forEach((ob, oi) => {
            (ob as HTMLElement).style.borderColor = oi === i ? '#ffd76a' : '#5a4a30';
          });
        });
        row.appendChild(b);
      });
      controls.appendChild(row);
    };
    swatchRow('Skin tone', SKIN_TONES, 'skin');
    swatchRow('Hair color', HAIR_COLORS, 'hairColor');
    swatchRow('Kit color', KIT_COLORS, 'kitColor');

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:8px;margin-top:6px';
    const confirm = document.createElement('button');
    confirm.id = 'cr-confirm';
    confirm.textContent = localize('Confirm');
    confirm.style.cssText = 'flex:1;padding:9px 14px;background:#8a6a2f;color:#e8dcc8;border:1px solid #5a4a30;border-radius:6px;font-size:14px';
    confirm.addEventListener('click', () => {
      const name = nameInput.value.trim() || 'Sipan';
      this.onDone({ ...this.a }, name);
    });
    const cancel = document.createElement('button');
    cancel.id = 'cr-cancel';
    cancel.textContent = localize('Cancel');
    cancel.style.cssText = 'padding:9px 14px;background:#3a2f1e;color:#e8dcc8;border:1px solid #5a4a30;border-radius:6px;font-size:14px';
    cancel.addEventListener('click', () => this.onCancel());
    btnRow.append(confirm, cancel);
    controls.appendChild(btnRow);

    panel.append(preview, controls);
    this.el.appendChild(panel);
    document.body.appendChild(this.el);

    this.scene.background = new THREE.Color(0x3a3226);
    this.scene.add(new THREE.HemisphereLight(0xbfd4e6, 0x54432e, 0.9));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.0);
    sun.position.set(2, 3, 2);
    this.scene.add(sun);
    this.cam.position.set(0.5, 1.25, 2.6);
    this.cam.lookAt(0, 1.0, 0);
    loadCharacterBase()
      .then((base) => {
        if (this.disposed) return;
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(240, 320);
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        canvasHost.appendChild(this.renderer.domElement);
        loading.remove();
        this.hero = new HeroFigure(base, this.a, true, 5);
        this.scene.add(this.hero.group);
        this.last = performance.now();
        const loop = (now: number): void => {
          if (this.disposed) return;
          const dt = Math.min(0.05, (now - this.last) / 1000);
          this.last = now;
          if (this.hero) {
            this.hero.group.rotation.y += dt * 0.5;
            this.hero.update(now / 1000, dt, 0);
          }
          this.renderer?.render(this.scene, this.cam);
          this.raf = requestAnimationFrame(loop);
        };
        this.raf = requestAnimationFrame(loop);
      })
      .catch(() => {
        loading.textContent = 'character assets unavailable';
      });
  }

  private apply(): void {
    this.hero?.setAppearance(this.a);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    if (this.hero) this.hero.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
    this.el.remove();
  }
}
