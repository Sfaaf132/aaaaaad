export class PaperSound {
  enabled = false;
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private lastPlay = 0;

  private ensure(): AudioContext | null {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const len = Math.floor(this.ctx.sampleRate * 1.2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let b = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b = b * 0.35 + white * 0.65;
        const crackle = Math.random() > 0.9965 ? (Math.random() - 0.5) * 3 : 0;
        d[i] = b * 0.7 + crackle;
      }
      this.noise = buf;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      this.ensure();
      this.rustle(0.6);
    }
  }

  private cassette: { stop: () => void } | null = null;

  get cassettePlaying(): boolean {
    return this.cassette !== null;
  }

  private burst(ctx: AudioContext, t: number, dur: number, type: BiquadFilterType, freq: number, peak: number, q = 0.8): void {
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t, Math.random() * 0.4, dur + 0.02);
  }

  private ping(ctx: AudioContext, t: number, freq: number, dur: number, peak: number): void {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  playSwitch(force = false): void {
    if (!this.enabled && !force) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(ctx, t, 0.03, 'highpass', 2500, 0.22);
    this.burst(ctx, t + 0.07, 0.04, 'bandpass', 1800, 0.18, 2);
    this.ping(ctx, t + 0.07, 3200, 0.05, 0.03);
  }

  playPlace(kind: 'wood' | 'metal' | 'ceramic' | 'paper' | 'cassette'): void {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (kind === 'wood') this.burst(ctx, t, 0.12, 'lowpass', 520, 0.3);
    else if (kind === 'metal') {
      this.burst(ctx, t, 0.05, 'bandpass', 2600, 0.16, 2);
      this.ping(ctx, t, 2100, 0.25, 0.05);
    } else if (kind === 'ceramic') {
      this.burst(ctx, t, 0.04, 'highpass', 3000, 0.12);
      this.ping(ctx, t, 1750, 0.3, 0.07);
      this.ping(ctx, t, 2650, 0.18, 0.03);
    } else if (kind === 'paper') this.burst(ctx, t, 0.09, 'highpass', 1800, 0.07);
    else {
      this.burst(ctx, t, 0.08, 'lowpass', 420, 0.3);
      this.burst(ctx, t + 0.01, 0.03, 'highpass', 2200, 0.12);
    }
  }

  setCassettePlaying(on: boolean): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(ctx, t, 0.09, 'lowpass', 600, 0.34);
    this.burst(ctx, t + 0.005, 0.03, 'highpass', 2400, 0.14);
    if (!on) {
      this.cassette?.stop();
      this.cassette = null;
      return;
    }
    if (this.cassette || !this.noise) return;
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.0001, t);
    hg.gain.exponentialRampToValueAtTime(0.045, t + 0.4);
    hiss.connect(hp).connect(hg).connect(ctx.destination);
    hiss.start(t);
    const hum = ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 58;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.35;
    const lg = ctx.createGain();
    lg.gain.value = 1.5;
    lfo.connect(lg).connect(hum.frequency);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.0001, t);
    mg.gain.exponentialRampToValueAtTime(0.05, t + 0.5);
    hum.connect(mg).connect(ctx.destination);
    hum.start(t);
    lfo.start(t);
    this.cassette = {
      stop: () => {
        const e = ctx.currentTime;
        hg.gain.cancelScheduledValues(e);
        mg.gain.cancelScheduledValues(e);
        hg.gain.setTargetAtTime(0.0001, e, 0.08);
        mg.gain.setTargetAtTime(0.0001, e, 0.08);
        hiss.stop(e + 0.5);
        hum.stop(e + 0.5);
        lfo.stop(e + 0.5);
      },
    };
  }

  rustle(intensity = 1): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastPlay < 120) return;
    this.lastPlay = now;
    const ctx = this.ensure();
    if (!ctx || !this.noise) return;
    const t = ctx.currentTime;
    const dur = 0.42 + intensity * 0.18;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.9 + Math.random() * 0.25;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.9;
    band.frequency.setValueAtTime(1800, t);
    band.frequency.exponentialRampToValueAtTime(5200, t + dur * 0.55);
    band.frequency.exponentialRampToValueAtTime(2400, t + dur);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 700;
    const gain = ctx.createGain();
    const peak = 0.22 * Math.min(1.4, intensity);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + dur * 0.28);
    gain.gain.exponentialRampToValueAtTime(peak * 0.45, t + dur * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(band).connect(hp).connect(gain).connect(ctx.destination);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }
}
