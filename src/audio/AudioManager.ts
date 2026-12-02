type WindowWithWebkit = Window & { webkitAudioContext?: typeof AudioContext };

const MUTE_KEY = 'physics_game_muted';

class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private mainMenuAudio: HTMLAudioElement | null = null;
  private wantMenuMusic = false;
  private gestureHooked = false;
  muted = (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } })();

  // Pentatonic notes used for the jingles (C D F G A C)
  private scale = [261.63, 293.66, 349.23, 392.0, 440.0, 523.25];

  init() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as WindowWithWebkit).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.5;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    if (!this.mainMenuAudio) {
      this.mainMenuAudio = new Audio('/audio/main_menu_theme.webm');
      this.mainMenuAudio.loop = true;
      this.mainMenuAudio.volume = 0.4;
    }
    this.hookFirstGesture();
  }

  /** Browsers block audio until the user interacts; start/resume on the first tap or key. */
  private hookFirstGesture() {
    if (this.gestureHooked) return;
    this.gestureHooked = true;
    const unlock = () => {
      if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {});
      if (this.wantMenuMusic) this.playMainMenuMusic();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 0.5;
    if (this.mainMenuAudio) {
      if (muted) this.mainMenuAudio.pause();
      else if (this.wantMenuMusic) this.playMainMenuMusic();
    }
  }

  private tone(type: OscillatorType, freqFrom: number, freqTo: number, start: number, dur: number, vol: number) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t0 = this.ctx.currentTime + start;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t0);
    if (freqTo !== freqFrom) osc.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur * 0.5);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  playJumpSound() { this.tone('sine', 300, 600, 0, 0.2, 0.3); }
  playUIClick() { this.tone('square', 800, 800, 0, 0.05, 0.06); }
  playPickup() { this.tone('triangle', 500, 900, 0, 0.12, 0.25); }
  playDrop() { this.tone('triangle', 700, 350, 0, 0.12, 0.2); }
  playRespawn() { this.tone('sawtooth', 400, 120, 0, 0.35, 0.12); }
  playSwitch() { this.tone('square', 220, 440, 0, 0.15, 0.12); }
  playLaunch() { this.tone('sawtooth', 150, 600, 0, 0.3, 0.15); }
  playWrong() { this.tone('square', 220, 150, 0, 0.35, 0.12); }

  playWinLevel() {
    const notes = [this.scale[0], this.scale[2], this.scale[3], this.scale[5]];
    notes.forEach((f, i) => this.tone('triangle', f, f, i * 0.15, 0.5, 0.3));
  }

  // ---- Generative in-game ambience: warm pad + soft pentatonic plucks (Tizita-like scale) ----
  private ambient: { gain: GainNode; nodes: AudioScheduledSourceNode[]; timer: number } | null = null;
  private tizita = [261.63, 293.66, 329.63, 392.0, 440.0]; // C D E G A

  startAmbient() {
    this.init();
    if (!this.ctx || !this.masterGain || this.ambient) return;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 3);
    gain.connect(this.masterGain);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 700; filter.Q.value = 0.7;
    filter.connect(gain);
    const lfo = ctx.createOscillator(); const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07; lfoGain.gain.value = 300; lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
    const nodes: AudioScheduledSourceNode[] = [lfo];
    for (const [f, type, vol] of [[65.41, 'sine', 0.16], [130.81, 'triangle', 0.06], [196.0, 'sine', 0.05], [131.5, 'sawtooth', 0.012]] as const) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = type; o.frequency.value = f; g.gain.value = vol; o.connect(g); g.connect(filter); o.start(); nodes.push(o);
    }
    const timer = window.setInterval(() => {
      if (!this.ctx || this.muted || Math.random() < 0.45) return;
      const note = this.tizita[Math.floor(Math.random() * this.tizita.length)] * (Math.random() < 0.3 ? 2 : 1);
      const t0 = this.ctx.currentTime;
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.value = note;
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.05, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 1.6);
      o.connect(g); g.connect(gain); o.start(t0); o.stop(t0 + 1.7);
    }, 420);
    this.ambient = { gain, nodes, timer };
  }

  stopAmbient() {
    const a = this.ambient;
    if (!a || !this.ctx) return;
    this.ambient = null;
    window.clearInterval(a.timer);
    const t = this.ctx.currentTime;
    a.gain.gain.cancelScheduledValues(t);
    a.gain.gain.setValueAtTime(a.gain.gain.value, t);
    a.gain.gain.linearRampToValueAtTime(0.0001, t + 1);
    for (const n of a.nodes) { try { n.stop(t + 1.1); } catch { /* already stopped */ } }
  }

  playMainMenuMusic() {
    this.wantMenuMusic = true;
    if (!this.mainMenuAudio || this.muted) return;
    void this.mainMenuAudio.play().catch(() => { /* blocked until first gesture */ });
  }

  stopMainMenuMusic() {
    this.wantMenuMusic = false;
    if (this.mainMenuAudio) {
      this.mainMenuAudio.pause();
      this.mainMenuAudio.currentTime = 0;
    }
  }
}

export const audioManager = new AudioManager();
