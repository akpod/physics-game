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
