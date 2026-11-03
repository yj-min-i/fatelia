// 직접 합성하는 오리지널 배경음(Web Audio). 외부 음원·CCM 등 저작물은 사용하지 않는다.
export type SoundPreset = 'home' | 'garden' | 'temple' | 'church' | 'cathedral';

const PRESETS: Record<SoundPreset, { chord: number[]; chime: number[]; bell?: boolean; filter: number; gain: number }> = {
  home: { chord: [220, 277.18, 329.63, 415.3], chime: [880, 987.77, 1108.73, 1318.51, 1479.98], filter: 1400, gain: 0.05 },
  garden: { chord: [261.63, 329.63, 392, 493.88], chime: [1046.5, 1174.66, 1318.51, 1567.98, 1760], filter: 1800, gain: 0.045 },
  temple: { chord: [98, 146.83, 196], chime: [392, 440, 587.33], bell: true, filter: 900, gain: 0.06 },
  church: { chord: [196, 246.94, 293.66, 392], chime: [783.99, 987.77, 1174.66], filter: 1200, gain: 0.05 },
  cathedral: { chord: [174.61, 220, 261.63, 349.23], chime: [698.46, 880, 1046.5], bell: true, filter: 1000, gain: 0.05 },
};

class Ambient {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  nodes: AudioNode[] = [];
  timer: number | null = null;
  current: SoundPreset | null = null;
  enabled = false;

  private reverb(ctx: AudioContext) {
    const len = ctx.sampleRate * 3.2;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    const c = ctx.createConvolver();
    c.buffer = buf;
    return c;
  }

  start(preset: SoundPreset) {
    if (!this.enabled) { this.current = preset; return; }
    if (this.current === preset && this.ctx) return;
    this.stopNodes();
    this.current = preset;
    const ctx = (this.ctx ??= new AudioContext());
    if (ctx.state === 'suspended') ctx.resume();
    const p = PRESETS[preset];
    const master = ctx.createGain();
    master.gain.value = 0;
    master.gain.linearRampToValueAtTime(p.gain, ctx.currentTime + 2.5);
    const rev = this.reverb(ctx);
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = p.filter;
    lp.connect(master); lp.connect(rev); rev.connect(wet); wet.connect(master);
    master.connect(ctx.destination);
    this.master = master;
    this.nodes.push(master, rev, wet, lp);
    p.chord.forEach((f, i) => {
      for (const det of [-4, 4]) {
        const o = ctx.createOscillator();
        o.type = i % 2 ? 'triangle' : 'sine';
        o.frequency.value = f;
        o.detune.value = det;
        const g = ctx.createGain(); g.gain.value = 0.18 / p.chord.length;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + i * 0.02;
        const lg = ctx.createGain(); lg.gain.value = 0.06 / p.chord.length;
        lfo.connect(lg); lg.connect(g.gain);
        o.connect(g); g.connect(lp);
        o.start(); lfo.start();
        this.nodes.push(o, g, lfo, lg);
      }
    });
    const chime = () => {
      if (!this.ctx || this.current !== preset) return;
      const t = ctx.currentTime;
      const f = p.chime[Math.floor(Math.random() * p.chime.length)];
      const partials = p.bell ? [1, 2.76, 5.4] : [1, 2];
      partials.forEach((m, k) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * m;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime((p.bell ? 0.16 : 0.1) / (k + 1), t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + (p.bell ? 6 : 3));
        o.connect(g); g.connect(lp);
        o.start(t); o.stop(t + 6.5);
      });
      this.timer = window.setTimeout(chime, 2500 + Math.random() * 5000);
    };
    this.timer = window.setTimeout(chime, 1500);
  }

  private stopNodes() {
    if (this.timer) clearTimeout(this.timer);
    const ctx = this.ctx;
    const old = this.nodes;
    this.nodes = [];
    if (ctx && this.master) {
      const m = this.master;
      m.gain.cancelScheduledValues(ctx.currentTime);
      m.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8);
    }
    setTimeout(() => old.forEach((n: any) => { try { n.stop?.(); } catch { /* */ } try { n.disconnect(); } catch { /* */ } }), 900);
    this.master = null;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    try { localStorage.setItem('fatelia.sound', on ? '1' : '0'); } catch { /* */ }
    if (on && this.current) { const c = this.current; this.current = null; this.start(c); }
    if (!on) this.stopNodes();
  }
}

export const ambient = new Ambient();

/** 짧은 효과음(종·반짝임) */
export function playChime(kind: 'sparkle' | 'bell' = 'sparkle') {
  if (!ambient.enabled) return;
  const ctx = (ambient.ctx ??= new AudioContext());
  const t = ctx.currentTime;
  const notes = kind === 'bell' ? [523.25] : [1318.51, 1567.98, 2093];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t + i * 0.08);
    g.gain.linearRampToValueAtTime(0.06, t + i * 0.08 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + (kind === 'bell' ? 4 : 1.2));
    o.connect(g); g.connect(ctx.destination);
    o.start(t + i * 0.08); o.stop(t + 5);
  });
}

/** 나무 소리(염주알 딸깍·목탁). freq가 낮을수록 목탁처럼 울림이 크다 */
export function playWood(freq = 1400, vol = 0.05) {
  if (!ambient.enabled) return;
  const ctx = (ambient.ctx ??= new AudioContext());
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.82, t + 0.12);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (freq < 900 ? 0.35 : 0.07));
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.4);
}

/**
 * 공간 속 소리 장면(스님 염불+목탁, 교회 찬양 밴드). 모두 직접 합성한 오리지널 소리이며 실제 경전 독송·곡 음원을 쓰지 않는다.
 * level(0..1)로 거리에 따라 크기를 바꾼다. 반환값 = { level(v), stop() }
 */
export function startScene(kind: 'chant' | 'band') {
  if (!ambient.enabled) return null;
  const ctx = (ambient.ctx ??= new AudioContext());
  if (ctx.state === 'suspended') ctx.resume();
  const out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
  const nodes: AudioNode[] = [out];
  let alive = true, timer = 0;
  const noise = (() => { const b = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
  const hit = (t: number, f: number, dur: number, vol: number, type: OscillatorType = 'sine', drop = 0.5) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f * drop), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  };
  const hiss = (t: number, dur: number, vol: number, hp: number) => {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.05);
  };
  if (kind === 'chant') {
    // 낮게 웅얼거리는 합송(모음 포먼트) + 일정한 목탁 박자
    const voice = ctx.createOscillator(); voice.type = 'sawtooth'; voice.frequency.value = 110;
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 600; f1.Q.value = 6;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1000; f2.Q.value = 8;
    const vg = ctx.createGain(); vg.gain.value = 0;
    voice.connect(f1); voice.connect(f2); f1.connect(vg); f2.connect(vg); vg.connect(out); voice.start();
    nodes.push(voice, f1, f2, vg);
    const notes = [110, 110, 123.47, 110, 98, 110, 110, 123.47];
    let i = 0;
    const step = () => {
      if (!alive) return;
      const t = ctx.currentTime, beat = 0.62;
      hit(t, 620, 0.3, 0.5, 'sine', 0.85); // 목탁
      const f = notes[i % notes.length];
      voice.frequency.setTargetAtTime(f, t, 0.05);
      const vow = [[600, 1000], [400, 800], [700, 1150], [450, 900]][i % 4];
      f1.frequency.setTargetAtTime(vow[0], t, 0.06); f2.frequency.setTargetAtTime(vow[1], t, 0.06);
      vg.gain.setTargetAtTime(0.5, t, 0.04); vg.gain.setTargetAtTime(0.18, t + beat * 0.6, 0.08);
      i++;
      timer = window.setTimeout(step, beat * 1000);
    };
    step();
  } else {
    // 4마디 반복: 드럼·베이스·코드 패드·간단한 멜로디(직접 지은 선율, D장조 I–V–vi–IV)
    const bpm = 100, b = 60 / bpm;
    const chords = [[146.83, 185, 220], [220, 277.18, 329.63], [246.94, 293.66, 369.99], [196, 246.94, 293.66]];
    const bass = [73.42, 110, 123.47, 98];
    const mel = [[587.33, 0], [659.25, 1], [739.99, 2], [659.25, 3], [880, 4], [739.99, 6], [659.25, 8], [587.33, 9], [659.25, 10], [739.99, 12], [587.33, 13], [493.88, 14], [587.33, 16], [659.25, 18], [554.37, 20], [587.33, 22], [739.99, 24], [659.25, 26], [587.33, 28]];
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.connect(out); nodes.push(lp);
    let bar = 0;
    const loop = () => {
      if (!alive) return;
      const t0 = ctx.currentTime + 0.05, ci = bar % 4;
      for (let k = 0; k < 4; k++) {
        const t = t0 + k * b;
        if (k % 2 === 0) hit(t, 120, 0.35, 0.9, 'sine', 0.3); else { hiss(t, 0.18, 0.35, 1500); hit(t, 200, 0.12, 0.25, 'triangle', 0.6); }
        hiss(t, 0.05, 0.12, 7000); hiss(t + b / 2, 0.05, 0.08, 7000);
        hit(t, bass[ci], b * 0.9, 0.35, 'triangle', 0.98);
      }
      for (const f of chords[ci]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 10;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.045, t0 + 0.2); g.gain.linearRampToValueAtTime(0.0001, t0 + b * 4);
        o.connect(g); g.connect(lp); o.start(t0); o.stop(t0 + b * 4 + 0.1);
      }
      for (const [f, at] of mel) if (Math.floor(at / 8) === ci) {
        const t = t0 + (at % 8) * (b / 2);
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + b * 0.95);
        o.connect(g); g.connect(lp); o.start(t); o.stop(t + b);
      }
      bar++;
      timer = window.setTimeout(loop, b * 4 * 1000);
    };
    loop();
  }
  return {
    level(v: number) { out.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) * (kind === 'band' ? 0.16 : 0.12), ctx.currentTime, 0.3); },
    stop() {
      alive = false; clearTimeout(timer);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      setTimeout(() => nodes.forEach((n: any) => { try { n.stop?.(); } catch { /* */ } try { n.disconnect(); } catch { /* */ } }), 800);
    },
  };
}
