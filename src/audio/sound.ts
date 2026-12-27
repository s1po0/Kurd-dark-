/** Synthesised battle sounds (Web Audio), so there are no files to download. */
export type SoundName = 'swing' | 'hit' | 'block' | 'die' | 'horn' | 'win' | 'lose';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let wind: AudioBufferSourceNode | null = null;
let muted = false;
let voices = 0;

/** Browsers only allow audio after a user gesture, so call this from a tap. */
export function unlockAudio(): void {
  if (ctx) {
    void ctx.resume();
    return;
  }
  if (typeof AudioContext === 'undefined') return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.6;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

export function toggleMute(): boolean {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.6;
  return muted;
}

function envelope(volume: number, seconds: number): GainNode {
  const g = ctx!.createGain();
  const t = ctx!.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  g.connect(master!);
  return g;
}

function burst(filter: BiquadFilterType, from: number, to: number, volume: number, seconds: number): void {
  const src = ctx!.createBufferSource();
  src.buffer = noise;
  const f = ctx!.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(from, ctx!.currentTime);
  f.frequency.exponentialRampToValueAtTime(to, ctx!.currentTime + seconds);
  src.connect(f).connect(envelope(volume, seconds));
  src.start(ctx!.currentTime, Math.random());
  src.stop(ctx!.currentTime + seconds);
}

function tone(type: OscillatorType, from: number, to: number, volume: number, seconds: number): void {
  const o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, ctx!.currentTime);
  o.frequency.exponentialRampToValueAtTime(to, ctx!.currentTime + seconds);
  o.connect(envelope(volume, seconds));
  o.start();
  o.stop(ctx!.currentTime + seconds);
}

export function play(name: SoundName, volume = 1): void {
  if (!ctx || muted || voices >= 10 || volume < 0.05) return;
  voices++;
  setTimeout(() => voices--, 150);
  const p = 0.9 + Math.random() * 0.2;
  if (name === 'swing') burst('bandpass', 500 * p, 2200 * p, 0.35 * volume, 0.18);
  else if (name === 'hit') {
    tone('sine', 160 * p, 50, 0.8 * volume, 0.16);
    burst('lowpass', 1200, 200, 0.5 * volume, 0.1);
  } else if (name === 'block') {
    for (const hz of [820, 1370, 2210]) tone('square', hz * p, hz * p * 0.96, 0.12 * volume, 0.3);
    burst('highpass', 3000, 5000, 0.3 * volume, 0.06);
  } else if (name === 'die') tone('sawtooth', 220 * p, 80, 0.2 * volume, 0.4);
  else if (name === 'horn') {
    tone('sawtooth', 147, 147, 0.25, 1.2);
    tone('sawtooth', 221, 220, 0.18, 1.2);
  } else if (name === 'win') {
    for (const hz of [262, 330, 392]) tone('triangle', hz, hz, 0.25, 1.4);
  } else {
    for (const hz of [196, 233, 147]) tone('triangle', hz, hz * 0.9, 0.25, 1.6);
  }
}

export function setAmbience(on: boolean): void {
  if (!on) {
    wind?.stop();
    wind = null;
    return;
  }
  if (!ctx || wind) return;
  wind = ctx.createBufferSource();
  wind.buffer = noise;
  wind.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 320;
  const g = ctx.createGain();
  g.gain.value = 0.12;
  wind.connect(f).connect(g).connect(master!);
  wind.start();
}
