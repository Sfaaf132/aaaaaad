export class PaperSound {
  enabled = false;
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private lastPlay = 0;
  private active = new Set<AudioBufferSourceNode>();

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
    } else {
      for (const src of this.active) src.stop();
      this.active.clear();
      if (this.ctx?.state === 'running') void this.ctx.suspend();
    }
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
    this.active.add(src);
    src.onended = () => this.active.delete(src);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }
}
