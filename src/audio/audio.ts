/** Every sound in the game is synthesised here, so there are no audio files to load. */
export type Sfx =
  | 'step' | 'chime' | 'bank' | 'roar' | 'growl' | 'beat' | 'hit' | 'whoop' | 'alarm' | 'win' | 'lose'
  | 'click' | 'deny' | 'heart' | 'drip' | 'throw' | 'clank' | 'key' | 'stone' | 'rustle';

class GameAudio {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private wet!: GainNode;
  private noise!: AudioBuffer;
  private drone: GainNode | null = null;
  private dread: GainNode | null = null;
  private mic: { an: AnalyserNode; data: Float32Array<ArrayBuffer>; stream: MediaStream } | null = null;
  muted = false;

  /** Must be called from a tap, click or key press. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    this.out = c.createGain();
    this.out.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor();
    this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const b = ir.getChannelData(ch);
      for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3.5;
    }
    const verb = c.createConvolver();
    verb.buffer = ir;
    this.wet = c.createGain();
    this.wet.gain.value = 0.35;
    this.wet.connect(verb).connect(this.out);

    this.drone = c.createGain(); this.drone.gain.value = 0.09; this.drone.connect(this.out);
    this.dread = c.createGain(); this.dread.gain.value = 0; this.dread.connect(this.out);
    for (const [f, to] of [[41.2, this.drone], [41.7, this.drone], [120, this.drone], [240.6, this.drone], [116.5, this.dread], [123.5, this.dread], [130.8, this.dread]] as const) {
      const o = c.createOscillator(), lp = c.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; lp.frequency.value = f * 3.2;
      o.connect(lp).connect(to); o.start();
    }
    const air = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    air.buffer = this.noise; air.loop = true; bp.type = 'bandpass'; bp.frequency.value = 260; g.gain.value = 0.25;
    air.connect(bp).connect(g).connect(this.drone); air.start();
  }

  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  setMuted(m: boolean) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); }
  /** 0 is calm, 1 is a monster breathing on you. */
  setDread(v: number) { if (this.ctx && this.dread) this.dread.gain.setTargetAtTime(v * 0.1, this.ctx.currentTime, 0.4); }

  private bus(vol: number, pan: number, wet = 1) {
    const c = this.ctx!, g = c.createGain(), p = c.createStereoPanner();
    g.gain.value = vol; p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p); p.connect(this.out);
    const s = c.createGain(); s.gain.value = wet; p.connect(s).connect(this.wet);
    return g;
  }
  private tone(to: AudioNode, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0, attack = 0.006) {
    const c = this.ctx!, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  private hiss(to: AudioNode, f0: number, f1: number, q: number, dur: number, vol: number, delay = 0, attack = 0.004) {
    const c = this.ctx!, t = c.currentTime + delay, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = q;
    b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(b).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  play(name: Sfx, vol = 1, pan = 0) {
    if (!this.ctx || this.muted || vol < 0.015 || this.ctx.state !== 'running') return;
    const b = this.bus(vol, pan), r = 0.9 + Math.random() * 0.2;
    switch (name) {
      case 'step': this.tone(b, 'sine', 95 * r, 38, 0.16, 0.7); this.hiss(b, 500 * r, 180, 1, 0.08, 0.3); break;
      case 'chime': [0, 7, 12, 19].forEach((n, i) => this.tone(b, 'triangle', 660 * 2 ** (n / 12), 660 * 2 ** (n / 12), 0.5, 0.18, i * 0.05)); break;
      case 'bank':
        this.hiss(b, 900, 140, 1.5, 0.7, 0.7); this.tone(b, 'sawtooth', 70, 45, 0.6, 0.35);
        [0, 4, 7, 12].forEach((n, i) => this.tone(b, 'triangle', 523 * 2 ** (n / 12), 523 * 2 ** (n / 12), 0.6, 0.16, 0.3 + i * 0.07)); break;
      case 'roar':
      case 'growl': {
        const big = name === 'roar', dur = big ? 1.7 : 0.9;
        for (const f of [62, 93, 131]) {
          const o = this.tone(b, 'sawtooth', f * (big ? 2.1 : 1) * r, f * 0.7, dur, big ? 0.35 : 0.2, 0, 0.09);
          const lfo = this.ctx.createOscillator(), lg = this.ctx.createGain();
          lfo.frequency.value = 27 + Math.random() * 12; lg.gain.value = big ? 55 : 18;
          lfo.connect(lg).connect(o.frequency); lfo.start(); lfo.stop(this.ctx.currentTime + dur);
        }
        this.hiss(b, big ? 1500 : 420, 260, 0.8, dur, big ? 0.9 : 0.3, 0, 0.08); break;
      }
      case 'beat': for (let i = 0; i < 8; i++) { this.tone(b, 'sine', 190, 75, 0.13, 0.9, i * 0.105); this.hiss(b, 700, 300, 2, 0.05, 0.5, i * 0.105); } break;
      case 'hit': this.tone(b, 'sine', 160, 28, 0.6, 1); this.hiss(b, 2400, 120, 0.6, 0.5, 1); break;
      case 'whoop': for (let i = 0; i < 3; i++) this.tone(b, 'triangle', 260 * r, 620 * r, 0.16, 0.35, i * 0.19); break;
      case 'alarm': for (let i = 0; i < 4; i++) { this.tone(b, 'square', 440, 440, 0.35, 0.12, i * 0.8); this.tone(b, 'square', 330, 330, 0.35, 0.12, i * 0.8 + 0.4); } break;
      case 'win': [0, 4, 7, 12, 16].forEach((n, i) => this.tone(b, 'sawtooth', 196 * 2 ** (n / 12), 196 * 2 ** (n / 12), 0.9, 0.13, i * 0.11, 0.02)); break;
      case 'lose': [0, -1, -5, -12].forEach((n, i) => this.tone(b, 'sawtooth', 147 * 2 ** (n / 12), 140 * 2 ** (n / 12), 1.1, 0.16, i * 0.28, 0.03)); break;
      case 'click': this.tone(b, 'triangle', 420, 260, 0.07, 0.3); break;
      case 'deny': this.tone(b, 'square', 130, 95, 0.2, 0.16); break;
      case 'heart': this.tone(b, 'sine', 68, 40, 0.14, 0.9); this.tone(b, 'sine', 60, 36, 0.16, 0.7, 0.17); break;
      case 'drip': this.tone(b, 'sine', 900 * r, 1900 * r, 0.05, 0.25); break;
      case 'throw': this.hiss(b, 500, 1500, 2, 0.2, 0.4); break;
      case 'clank': [0, 0.13, 0.22, 0.28].forEach((d, i) => { this.tone(b, 'square', 1250 * r, 980, 0.09, 0.3 / (i + 1), d); this.tone(b, 'triangle', 2730 * r, 2400, 0.14, 0.4 / (i + 1), d); }); break;
      case 'key': this.hiss(b, 2600 * r, 1400, 2, 0.035, 0.7); this.tone(b, 'triangle', 260 * r, 150, 0.05, 0.4); break;
      case 'stone': this.hiss(b, 220, 90, 3, 0.35, 1); this.tone(b, 'square', 52, 34, 0.3, 0.2); break;
      case 'rustle': this.hiss(b, 3200, 2200, 1, 0.22, 0.25); break;
    }
  }

  // The microphone is optional. Loudness is measured on the device; nothing is recorded or sent.
  get micOn() { return this.mic !== null; }
  async enableMic(): Promise<boolean> {
    this.start();
    if (this.mic) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, autoGainControl: false } });
      const an = this.ctx!.createAnalyser();
      an.fftSize = 1024;
      this.ctx!.createMediaStreamSource(stream).connect(an);
      this.mic = { an, data: new Float32Array(1024), stream };
      return true;
    } catch { return false; }
  }
  disableMic() { this.mic?.stream.getTracks().forEach(t => t.stop()); this.mic = null; }
  /** Voice loudness, 0 (silent) to 1 (shouting). */
  micLevel() {
    if (!this.mic) return 0;
    this.mic.an.getFloatTimeDomainData(this.mic.data);
    let s = 0;
    for (const v of this.mic.data) s += v * v;
    return Math.max(0, Math.min(1, (Math.sqrt(s / this.mic.data.length) - 0.012) * 7));
  }
}
export const audio = new GameAudio();
