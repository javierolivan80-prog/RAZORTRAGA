/** Sonido 100 % sintetizado con Web Audio API (sin muestras externas). */
export type Sfx =
  | 'spin'
  | 'stop'
  | 'reveal'
  | 'win'
  | 'bigWin'
  | 'bonus'
  | 'nudge'
  | 'error'
  | 'click'
  | 'tick'
  | 'jackpot'
  | 'flip'
  | 'hop'
  | 'land'
  | 'rumble'
  | 'multi'
  | 'whoosh'
  | 'coin'
  | 'collect'
  | 'collectBoom'
  | 'charge'
  | 'respin'
  | 'heartbeat'
  | 'riser'
  | 'slam'
  | 'tension';

export class SynthAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted: boolean;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = globalThis.AudioContext as typeof AudioContext | undefined;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private tone(
    freq: number,
    start: number,
    dur: number,
    type: OscillatorType,
    vol = 1,
    slideTo?: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(start: number, dur: number, freq: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1; // ruido visual/sonoro, no afecta al juego
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + start;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
  }

  play(sfx: Sfx, n = 0): void {
    if (!this.ensure()) return;
    switch (sfx) {
      case 'spin':
        this.noise(0, 0.5, 900, 0.25);
        this.tone(180, 0, 0.5, 'sawtooth', 0.08, 420);
        break;
      case 'stop':
        this.tone(220, 0, 0.08, 'square', 0.15, 110);
        break;
      case 'click':
        this.tone(660, 0, 0.05, 'triangle', 0.2);
        break;
      case 'reveal':
        this.tone(300, 0, 0.35, 'sine', 0.35, 1200);
        this.noise(0, 0.3, 3000, 0.1);
        break;
      case 'nudge':
        this.tone(160, 0, 0.15, 'triangle', 0.3, 90);
        break;
      case 'win':
        [523, 659, 784].forEach((f, i) => {
          this.tone(f, i * 0.08, 0.25, 'triangle', 0.3);
        });
        break;
      case 'bigWin':
        [523, 659, 784, 1047, 1319].forEach((f, i) => {
          this.tone(f, i * 0.1, 0.5, 'square', 0.15);
          this.tone(f / 2, i * 0.1, 0.5, 'sine', 0.25);
        });
        break;
      case 'bonus':
        [392, 523, 659, 784, 1047].forEach((f, i) => {
          this.tone(f, i * 0.12, 0.6, 'sawtooth', 0.12);
        });
        this.noise(0.5, 0.8, 600, 0.15);
        break;
      case 'tick':
        this.tone(1100 + Math.random() * 300, 0, 0.04, 'square', 0.08);
        break;
      case 'jackpot':
        [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => {
          this.tone(f, i * 0.09, 0.7, 'square', 0.13);
          this.tone(f / 2, i * 0.09, 0.7, 'sine', 0.22);
        });
        this.noise(0.1, 1.2, 4000, 0.12);
        break;
      case 'flip':
        this.tone(480, 0, 0.2, 'sine', 0.3, 1500);
        this.noise(0, 0.12, 4000, 0.08);
        break;
      case 'hop': {
        // Cada moneda sube de tono (1, 2, 3, 4…): sensación de cuenta ascendente.
        const f = 520 * Math.pow(1.1225, Math.min(n, 14));
        this.tone(f, 0, 0.16, 'triangle', 0.32, f * 1.5);
        this.tone(f * 2, 0.04, 0.2, 'sine', 0.12);
        break;
      }
      case 'land':
        this.tone(95, 0, 0.4, 'sine', 0.7, 38);
        this.noise(0, 0.3, 220, 0.35);
        this.tone(60, 0.02, 0.35, 'sawtooth', 0.12, 35);
        break;
      case 'rumble':
        this.noise(0, 0.8, 140, 0.3);
        this.tone(55, 0, 0.8, 'sawtooth', 0.12, 85);
        break;
      case 'multi':
        [523, 659, 784, 1047, 1319].forEach((f, i) => {
          this.tone(f, i * 0.06, 0.45, 'triangle', 0.22);
        });
        this.noise(0.1, 0.5, 5000, 0.07);
        break;
      case 'whoosh':
        this.tone(200, 0, 0.5, 'sawtooth', 0.08, 900);
        this.noise(0, 0.5, 1500, 0.12);
        break;
      case 'coin': {
        // Valor de moneda: campanilla; n = valor en x (más alto ⇒ más brillante y largo).
        const big = n >= 10;
        const f = 880 * Math.pow(1.06, Math.min(n, 40));
        this.tone(f, 0, big ? 0.6 : 0.3, 'triangle', 0.28);
        this.tone(f * 1.5, 0.05, big ? 0.6 : 0.25, 'sine', 0.14);
        if (big)
          [1, 1.25, 1.5, 2].forEach((m, i) => {
            this.tone(f * m, 0.1 + i * 0.05, 0.4, 'sine', 0.1);
          });
        break;
      }
      case 'collect': {
        // Impacto en el Colector: cada moneda un semitono más arriba.
        const f = 330 * Math.pow(1.0595, Math.min(n, 24));
        this.tone(f, 0, 0.18, 'square', 0.12, f * 2);
        this.tone(f * 2, 0.02, 0.2, 'triangle', 0.16);
        break;
      }
      case 'collectBoom':
        this.tone(70, 0, 0.6, 'sine', 0.7, 35);
        this.noise(0, 0.5, 600, 0.3);
        [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => {
          this.tone(f, 0.05 + i * 0.05, 0.5, 'triangle', 0.18);
        });
        break;
      case 'charge':
        this.tone(160, 0, 0.6, 'sawtooth', 0.1, 1200);
        this.noise(0, 0.6, 3000, 0.08);
        break;
      case 'respin':
        this.tone(300, 0, 0.35, 'sawtooth', 0.12, 1200);
        this.tone(600, 0.1, 0.35, 'triangle', 0.2, 1800);
        this.noise(0, 0.3, 2500, 0.1);
        break;
      case 'heartbeat': {
        // Latido doble (lub-dub), cada vez más agudo y fuerte.
        const g = 0.45 + Math.min(n, 6) * 0.07;
        const f = 62 + Math.min(n, 6) * 6;
        this.tone(f, 0, 0.16, 'sine', g, f * 0.6);
        this.tone(f * 0.85, 0.13, 0.14, 'sine', g * 0.7, f * 0.5);
        break;
      }
      case 'riser':
        this.tone(140, 0, 1.3, 'sawtooth', 0.06, 900);
        this.tone(280, 0, 1.3, 'triangle', 0.08, 1800);
        this.noise(0, 1.3, 1800, 0.06);
        break;
      case 'tension':
        // Zumbido que sube mientras el rodillo en anticipación sigue girando.
        this.tone(220, 0, 1.1, 'sawtooth', 0.07, 660);
        this.tone(330, 0, 1.1, 'triangle', 0.1, 990);
        this.tone(55, 0, 1.1, 'sine', 0.25, 70);
        break;
      case 'slam':
        this.tone(70, 0, 0.6, 'sine', 0.8, 30);
        this.noise(0, 0.4, 600, 0.3);
        [784, 1047, 1319, 1568].forEach((fr, i) => {
          this.tone(fr, 0.04 + i * 0.05, 0.4, 'triangle', 0.16);
        });
        break;
      case 'error':
        this.tone(200, 0, 0.18, 'square', 0.2);
        this.tone(150, 0.18, 0.25, 'square', 0.2);
        break;
    }
  }
}
