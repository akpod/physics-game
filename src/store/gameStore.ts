import { create } from 'zustand';
import type { Language } from '../i18n';
import { LEVEL_COUNT, getLevel } from '../levels/levelData';
import { audioManager } from '../audio/AudioManager';

export type Screen = 'register' | 'menu' | 'levelSelect' | 'leaderboard' | 'playing' | 'quiz' | 'results';
export type LevelId = number | 'sandbox';

export interface LevelScore { time: number; stars: number }

export interface LevelResult {
  level: number;
  time: number;
  stars: number;
  quizCorrect: boolean;
  fast: boolean;
  newBest: boolean;
}

interface GameState {
  currentScreen: Screen;
  username: string | null;
  language: Language;
  currentLevel: LevelId;
  /** Incremented to remount (restart) the current level. */
  attempt: number;
  paused: boolean;
  levelGoalReached: boolean;
  unlockedLevels: number[];
  highScores: Record<number, LevelScore>;
  currentLevelTime: number;
  timerActive: boolean;
  gravityScale: number;
  lastResult: LevelResult | null;
  graphics: 'epic' | 'fast';
  setGraphics: (g: 'epic' | 'fast') => void;

  setUsername: (name: string) => void;
  setLanguage: (lang: Language) => void;
  setScreen: (screen: Screen) => void;
  startLevel: (level: LevelId) => void;
  restartLevel: () => void;
  setPaused: (paused: boolean) => void;
  tickTimer: (delta: number) => void;
  reachGoal: () => void;
  submitQuiz: (correct: boolean) => void;
  setGravityScale: (scale: number) => void;
  syncLeaderboard: () => Promise<void>;
}

const LS = {
  username: 'physics_game_username',
  scores: 'physics_game_scores',
  unlocked: 'physics_game_unlocked',
  lang: 'physics_game_lang',
  graphics: 'physics_game_graphics',
};

// localStorage can throw (private mode, disabled storage) — never let that crash the game.
const read = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const write = (key: string, value: string) => {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
};
const readJSON = <T,>(key: string, fallback: T): T => {
  const raw = read(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
};

const ALL_LEVELS = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);

const loadUnlocked = (): number[] => {
  if (typeof window !== 'undefined' &&
      (window.location.search.includes('unlockAll') || window.location.pathname === '/fullaccess')) {
    write(LS.unlocked, JSON.stringify(ALL_LEVELS));
    return ALL_LEVELS;
  }
  const data = readJSON<unknown>(LS.unlocked, [1]);
  const list = Array.isArray(data) ? data.filter((n): n is number => typeof n === 'number') : [1];
  return list.includes(1) ? list : [1, ...list];
};

const loadScores = (): Record<number, LevelScore> => {
  const data = readJSON<Record<string, LevelScore>>(LS.scores, {});
  const out: Record<number, LevelScore> = {};
  for (const [k, v] of Object.entries(data ?? {})) {
    if (v && typeof v.time === 'number' && typeof v.stars === 'number') out[Number(k)] = v;
  }
  return out;
};

const loadLanguage = (): Language => {
  const data = read(LS.lang);
  return data && ['en', 'am', 'om', 'ti'].includes(data) ? (data as Language) : 'en';
};

const initialUsername = read(LS.username);

/** Highest unlocked level — "Play" continues from here. */
export const highestUnlocked = (unlocked: number[]) =>
  Math.min(LEVEL_COUNT, Math.max(1, ...unlocked));

export const useGameStore = create<GameState>((set, get) => ({
  currentScreen: initialUsername ? 'menu' : 'register',
  username: initialUsername,
  language: loadLanguage(),
  currentLevel: 1,
  attempt: 0,
  paused: false,
  levelGoalReached: false,
  gravityScale: 1,
  unlockedLevels: loadUnlocked(),
  highScores: loadScores(),
  currentLevelTime: 0,
  timerActive: false,
  lastResult: null,
  // phones get the lighter look by default; anyone can switch in the pause menu
  graphics: (read(LS.graphics) as 'epic' | 'fast' | null) ??
    (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 'fast' : 'epic'),
  setGraphics: (g) => { write(LS.graphics, g); set({ graphics: g }); },

  setUsername: (name) => {
    write(LS.username, name);
    set({ username: name, currentScreen: 'menu' });
  },

  setLanguage: (lang) => {
    write(LS.lang, lang);
    set({ language: lang });
  },

  setScreen: (screen) => set({ currentScreen: screen, paused: false }),

  startLevel: (level) => set((s) => ({
    currentLevel: level,
    attempt: s.attempt + 1,
    currentScreen: 'playing',
    paused: false,
    levelGoalReached: false,
    gravityScale: 1,
    currentLevelTime: 0,
    timerActive: true,
  })),

  restartLevel: () => set((s) => ({
    attempt: s.attempt + 1,
    paused: false,
    levelGoalReached: false,
    gravityScale: 1,
    currentLevelTime: 0,
    timerActive: true,
  })),

  setPaused: (paused) => set({ paused }),

  tickTimer: (delta) => {
    const s = get();
    if (!s.timerActive || s.paused || s.currentScreen !== 'playing') return;
    set({ currentLevelTime: s.currentLevelTime + delta });
  },

  reachGoal: () => {
    const s = get();
    if (s.levelGoalReached || s.currentScreen !== 'playing') return;
    set({ levelGoalReached: true, timerActive: false });
    audioManager.playWinLevel();
    if (s.currentLevel === 'sandbox') return;
    // Short pause so the player sees the goal light up, then the quiz.
    setTimeout(() => {
      if (get().levelGoalReached && get().currentScreen === 'playing') set({ currentScreen: 'quiz' });
    }, 1200);
  },

  submitQuiz: (correct) => {
    const s = get();
    if (typeof s.currentLevel !== 'number') return;
    const level = s.currentLevel;
    const info = getLevel(level);
    const time = s.currentLevelTime;
    const fast = !!info && time <= info.timeToBeat;

    // 1 star for finishing, +1 for the correct answer, +1 for beating the time.
    const stars = 1 + (correct ? 1 : 0) + (fast ? 1 : 0);

    const prev = s.highScores[level];
    const best: LevelScore = prev
      ? { time: Math.min(prev.time, time), stars: Math.max(prev.stars, stars) }
      : { time, stars };
    const newBest = !prev || time < prev.time || stars > prev.stars;
    const highScores = { ...s.highScores, [level]: best };
    write(LS.scores, JSON.stringify(highScores));

    // The next level opens once the physics question is answered correctly.
    let unlockedLevels = s.unlockedLevels;
    if (correct && level < LEVEL_COUNT && !unlockedLevels.includes(level + 1)) {
      unlockedLevels = [...unlockedLevels, level + 1];
      write(LS.unlocked, JSON.stringify(unlockedLevels));
    }

    set({
      highScores,
      unlockedLevels,
      currentScreen: 'results',
      lastResult: { level, time, stars, quizCorrect: correct, fast, newBest },
    });
    void get().syncLeaderboard();
  },

  setGravityScale: (scale) => set({ gravityScale: scale }),

  syncLeaderboard: async () => {
    const { username, highScores } = get();
    if (!username) return;
    let time = 0;
    let stars = 0;
    for (const sc of Object.values(highScores)) { time += sc.time; stars += sc.stars; }
    if (stars === 0) return;
    try {
      await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: username, time: Math.round(time * 10) / 10, stars, levels: Object.keys(highScores).length }),
      });
    } catch (e) {
      console.warn('Leaderboard sync failed (offline?):', e);
    }
  },
}));
