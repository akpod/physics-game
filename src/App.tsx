import { Suspense, useEffect } from 'react';
import type { ComponentType } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';

import PhysicsWorld from './components/PhysicsWorld';
import Effects from './components/Effects';
import MenuBackdrop from './components/MenuBackdrop';
import { SUN_DIR } from './components/worldUtils';
import UIOverlay from './components/UIOverlay';
import MobileControls from './components/MobileControls';
import MainMenu from './components/MainMenu';
import LevelSelect from './components/LevelSelect';
import ResultsUI from './components/ResultsUI';
import QuizUI from './components/QuizUI';
import RegistrationUI from './components/RegistrationUI';
import LeaderboardUI from './components/LeaderboardUI';
import { useGameStore } from './store/gameStore';
import type { LevelId } from './store/gameStore';
import { G } from './levels/levelData';
import { audioManager } from './audio/AudioManager';

import Level1Motion from './levels/Level1Motion';
import Level2Forces from './levels/Level2Forces';
import Level3Gravity from './levels/Level3Gravity';
import Level4Friction from './levels/Level4Friction';
import Level5RelativeMotion from './levels/Level5RelativeMotion';
import Level6Pendulum from './levels/Level6Pendulum';
import Level7Torque from './levels/Level7Torque';
import Level8Magnetism from './levels/Level8Magnetism';
import Level9Projectile from './levels/Level9Projectile';
import SandboxMode from './levels/SandboxMode';

const LEVEL_COMPONENTS: Record<string, ComponentType> = {
  1: Level1Motion,
  2: Level2Forces,
  3: Level3Gravity,
  4: Level4Friction,
  5: Level5RelativeMotion,
  6: Level6Pendulum,
  7: Level7Torque,
  8: Level8Magnetism,
  9: Level9Projectile,
  sandbox: SandboxMode,
};

/** Drives the level timer from inside the render loop. */
function TimerTicker() {
  const tickTimer = useGameStore(s => s.tickTimer);
  useFrame((_, delta) => tickTimer(Math.min(delta, 0.1)));
  return null;
}

function Level({ id }: { id: LevelId }) {
  const Comp = LEVEL_COMPONENTS[String(id)] ?? Level1Motion;
  return <Comp />;
}

export default function App() {
  const currentScreen = useGameStore(s => s.currentScreen);
  const currentLevel = useGameStore(s => s.currentLevel);
  const attempt = useGameStore(s => s.attempt);
  const paused = useGameStore(s => s.paused);
  const graphics = useGameStore(s => s.graphics);

  const inGame = currentScreen === 'playing' || currentScreen === 'quiz' || currentScreen === 'results';

  // Ambient music while a level is on screen.
  useEffect(() => {
    if (inGame) audioManager.startAmbient(); else audioManager.stopAmbient();
  }, [inGame]);

  // Esc / P toggles the pause menu while playing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' && e.code !== 'KeyP') return;
      const s = useGameStore.getState();
      if (s.currentScreen === 'playing') s.setPaused(!s.paused);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Pause automatically when the tab is hidden.
  useEffect(() => {
    const onVis = () => {
      const s = useGameStore.getState();
      if (document.hidden && s.currentScreen === 'playing') s.setPaused(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return (
    <div className="app-root">
      {!inGame && <MenuBackdrop />}
      {currentScreen === 'register' && <RegistrationUI />}
      {currentScreen === 'menu' && <MainMenu />}
      {currentScreen === 'levelSelect' && <LevelSelect />}
      {currentScreen === 'leaderboard' && <LeaderboardUI />}

      {inGame && (
        <>
          <Canvas shadows={graphics === 'epic' ? 'soft' : true} dpr={graphics === 'epic' ? [1, 1.75] : [1, 1.25]} camera={{ position: [0, 5, 10], fov: 55, far: 5000 }}>
            <Suspense fallback={null}>
              <color attach="background" args={['#f0b98f']} />
              <fog attach="fog" args={['#f7d2b8', 120, 760]} />
              <ambientLight intensity={0.25} />
              <directionalLight
                castShadow
                position={[SUN_DIR[0] * 0.5, SUN_DIR[1] * 2.2, SUN_DIR[2] * 0.5]}
                color="#ffd2a1"
                intensity={2.6}
                shadow-mapSize={[2048, 2048]}
                shadow-camera-left={-70}
                shadow-camera-right={70}
                shadow-camera-top={70}
                shadow-camera-bottom={-70}
                shadow-camera-far={260}
                shadow-bias={-0.0004}
              />
              <TimerTicker />
              <Physics paused={paused || currentScreen !== 'playing'} gravity={[0, -G, 0]}>
                <PhysicsWorld />
                <Level key={`${currentLevel}-${attempt}`} id={currentLevel} />
              </Physics>
              {graphics === 'epic' && <Effects />}
            </Suspense>
          </Canvas>

          {currentScreen === 'playing' && <UIOverlay key={`${currentLevel}-${attempt}`} />}
          {currentScreen === 'playing' && !paused && <MobileControls />}
          {currentScreen === 'quiz' && <QuizUI />}
          {currentScreen === 'results' && <ResultsUI />}
        </>
      )}
    </div>
  );
}
