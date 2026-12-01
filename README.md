# Ethiopian Physics Game

A 3D physics game for Ethiopian high-school students. Every level is built around a unit of the
**Ethiopian new-curriculum Physics Student Textbooks (MoE, Grades 9–12)**. You play the concept,
then answer a short physics question about it. The game is available in English, Amharic, Afaan Oromo and Tigrinya.

Built with React, Three.js (`@react-three/fiber`), the Rapier physics engine and Zustand.

## Levels and textbook units

| # | Level | Textbook unit | What you do / learn |
|---|-------|---------------|---------------------|
| 1 | Motion in a Straight Line | **Grade 9 · Unit 3** – Motion in a Straight Line | Distance markers and a 12 m gap. Only a sprinting jump crosses it (d = v·t). |
| 2 | Force & Newton's Laws | **Grade 9 · Unit 4** – Force, Work, Energy and Power | Push or carry an 8 kg box (a 150 kg box barely moves, F = ma) and use it as a step. |
| 3 | Gravity & Free Fall | **Grade 10 · Unit 2** – Uniformly Accelerated Motion (also G9 U4, weight) | Drop 1 kg and 20 kg boxes (same g). Use the Moon zone (g = 1.6 m/s²) to jump onto a 7 m tower (h = v²/2g). |
| 4 | Friction | **Grade 11 · Unit 4** – Dynamics | Ice lane (μ ≈ 0) vs sand lane (high μ), with live μ readout (f = μN). |
| 5 | Relative Velocity | **Grade 11 · Unit 3** – Motion in One and Two Dimensions | Ride moving platforms (x = A sin ωt). Your velocity adds to the platform's. |
| 6 | Simple Pendulum | **Grade 9 · Unit 6** – Mechanical Oscillation and Sound Wave | Three pendulums with real periods T = 2π√(L/g) for L = 4, 6.25, 9 m. |
| 7 | Torque & Equilibrium | **Grade 10 · Unit 3** – Elasticity and Static Equilibrium of Rigid Body (also G9 U5, levers) | A hinged seesaw. Place 25 kg sandbags so τ = F·d keeps the far end raised. |
| 8 | Magnetism | **Grade 10 · Unit 5** – Magnetism | Flip a maglev platform's pole: like poles repel and lift you. Steel is attracted, wood isn't. |
| 9 | Projectile Motion | **Grade 12 · Unit 2** – Two-Dimensional Motion | Set the cannon angle and fire. Compare the measured range with R = v² sin2θ / g. |
| – | Sandbox | – | Free play: spawn objects, bouncy pad, ramps. |

Stars: ★ reach the goal, ★ answer the question correctly, ★ beat the target time.
The next level unlocks when the question is answered correctly.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move forward / back | W / S (or ↑ / ↓) | joystick |
| Turn | A / D (or ← / →) | joystick |
| Sprint | Shift | ⏩ button |
| Jump | Space | ⬆ button |
| Pick up / throw | E | ✋ button |
| Pause | Esc or P | ⏸ button |

## Running locally

```bash
npm install
npm run dev        # game on http://localhost:5173 + leaderboard API on :3001
npm run build      # type-check + production build into dist/
npm run lint
```

Add `?unlockAll` to the URL to unlock every level (for teachers / testing).

## Leaderboard

`api/index.js` is a small Express API (`GET/POST /api/leaderboard`) that validates scores.
Locally it stores them in `leaderboard.json` (git-ignored). On Vercel it writes to `/tmp`, which is
**temporary**, so scores can reset. For a permanent leaderboard, replace `load()` / `save()` with a real
database (for example Vercel KV or Postgres). The Android (Capacitor) build has no API server,
so the leaderboard just shows the player's own score there.

## Project structure

```
src/
  App.tsx                 screens + 3D canvas
  levels/levelData.ts     level list: textbook unit, quiz, target time
  levels/Level*.tsx       the 9 levels + SandboxMode
  levels/common.tsx       Platform, Goal, Sign, FloorText, DistanceMarkers
  components/Player.tsx   character controller (runs in the fixed physics step)
  components/*UI.tsx      menus, quiz, results, leaderboard
  store/gameStore.ts      progress, timer, stars, unlocking
  i18n.ts                 translations (en, am, om, ti)
api/index.js              leaderboard API
```

Translation note: new texts were added in English and Amharic. Where an Oromo or Tigrinya text no
longer matched a redesigned level, it was removed so the game falls back to English. A native speaker
should add the missing `om` / `ti` strings (search `i18n.ts` for keys present in `en` but not in `om`/`ti`).
