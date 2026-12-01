// Central description of every level: which textbook unit it teaches,
// the quiz shown after it, and the time needed for the "fast" star.
// Textbook references follow the Ethiopian new-curriculum (MoE 2022/2023)
// Physics Student Textbooks for Grades 9–12.

export interface QuizData {
  question: string;     // i18n key
  options: string[];    // i18n keys
  answer: number;       // index of the correct option
  explain: string;      // i18n key — shown after answering
}

export interface LevelInfo {
  id: number;
  grade: 9 | 10 | 11 | 12;
  unit: number;
  unitTitle: string;    // i18n key of the textbook unit title
  timeToBeat: number;   // seconds for the time star
  quiz: QuizData;
}

export const LEVELS: LevelInfo[] = [
  {
    id: 1, grade: 9, unit: 3, unitTitle: 'unitG9U3', timeToBeat: 15,
    quiz: { question: 'q1Title', options: ['q1O1', 'q1O2', 'q1O3', 'q1O4'], answer: 1, explain: 'q1Explain' },
  },
  {
    id: 2, grade: 9, unit: 4, unitTitle: 'unitG9U4', timeToBeat: 25,
    quiz: { question: 'q2Title', options: ['q2O1', 'q2O2', 'q2O3', 'q2O4'], answer: 2, explain: 'q2Explain' },
  },
  {
    id: 3, grade: 10, unit: 2, unitTitle: 'unitG10U2', timeToBeat: 25,
    quiz: { question: 'q10Title', options: ['q10O1', 'q10O2', 'q10O3', 'q10O4'], answer: 2, explain: 'q3Explain' },
  },
  {
    id: 4, grade: 11, unit: 4, unitTitle: 'unitG11U4', timeToBeat: 15,
    quiz: { question: 'q5Title', options: ['q5O1', 'q5O2', 'q5O3', 'q5O4'], answer: 2, explain: 'q5Explain' },
  },
  {
    id: 5, grade: 11, unit: 3, unitTitle: 'unitG11U3', timeToBeat: 25,
    quiz: { question: 'q6Title', options: ['q6O1', 'q6O2', 'q6O3', 'q6O4'], answer: 0, explain: 'q6Explain' },
  },
  {
    id: 6, grade: 9, unit: 6, unitTitle: 'unitG9U6', timeToBeat: 30,
    quiz: { question: 'q9Title', options: ['q9O1', 'q9O2', 'q9O3', 'q9O4'], answer: 1, explain: 'q9Explain' },
  },
  {
    id: 7, grade: 10, unit: 3, unitTitle: 'unitG10U3', timeToBeat: 25,
    quiz: { question: 'q11Title', options: ['q11O1', 'q11O2', 'q11O3', 'q11O4'], answer: 1, explain: 'q11Explain' },
  },
  {
    id: 8, grade: 10, unit: 5, unitTitle: 'unitG10U5', timeToBeat: 35,
    quiz: { question: 'q12Title', options: ['q12O1', 'q12O2', 'q12O3', 'q12O4'], answer: 1, explain: 'q12Explain' },
  },
  {
    id: 9, grade: 12, unit: 2, unitTitle: 'unitG12U2', timeToBeat: 40,
    quiz: { question: 'q4Title', options: ['q4O1', 'q4O2', 'q4O3', 'q4O4'], answer: 1, explain: 'q4Explain' },
  },
];

export const LEVEL_COUNT = LEVELS.length;

export const getLevel = (id: number): LevelInfo | undefined => LEVELS.find(l => l.id === id);

/** Physics constants shared by levels and the player. */
export const G = 9.81;
export const MOON_GRAVITY_SCALE = 0.165; // g_moon ≈ 1.62 m/s² ≈ g / 6
/** Anything that falls below this height is respawned. */
export const FALL_LIMIT_Y = -12;
