// Grade 12 · Unit 2 — Two-Dimensional Motion (projectile motion, range R = v² sin2θ / g)
import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Box, Cylinder, Sphere } from '@react-three/drei';
import { RigidBody, CuboidCollider, useRapier } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import Player from '../components/Player';
import { Platform, Sign, FloorText } from './common';
import { isPlayer } from './isPlayer';
import { useGameStore } from '../store/gameStore';
import { audioManager } from '../audio/AudioManager';
import { G } from './levelData';

const SPEED = 12;             // m/s launch speed
const LAUNCH = { x: 0, y: 0.6, z: 0 };
const TARGET_DIST = 14;       // m — hit with θ ≈ 40°–50°
const MIN_ANGLE = 10, MAX_ANGLE = 80, STEP = 5;

export default function Level9Projectile() {
  const reachGoal = useGameStore(s => s.reachGoal);
  const { rapier } = useRapier();
  const reached = useGameStore(s => s.levelGoalReached);
  const ball = useRef<RapierRigidBody>(null);
  const barrel = useRef<import('three').Group>(null);
  const [angle, setAngle] = useState(20);
  const angleRef = useRef(20);
  const [lastShot, setLastShot] = useState<string>('');
  const flight = useRef<{ t: number; angle: number } | null>(null);
  const lastPad = useRef(0);

  const padCooldown = () => {
    const now = performance.now();
    if (now - lastPad.current < 400) return false;
    lastPad.current = now;
    return true;
  };
  const changeAngle = (d: number) => {
    if (!padCooldown()) return;
    angleRef.current = Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, angleRef.current + d));
    setAngle(angleRef.current);
    audioManager.playUIClick();
  };
  const fire = () => {
    if (!padCooldown() || flight.current || !ball.current) return;
    const rad = (angleRef.current * Math.PI) / 180;
    ball.current.setBodyType(rapier.RigidBodyType.Dynamic, true);
    ball.current.setTranslation(LAUNCH, true);
    ball.current.setLinvel({ x: 0, y: SPEED * Math.sin(rad), z: -SPEED * Math.cos(rad) }, true);
    ball.current.setAngvel({ x: 0, y: 0, z: 0 }, true);
    flight.current = { t: 0, angle: angleRef.current };
    audioManager.playLaunch();
  };

  useFrame((_, delta) => {
    if (barrel.current) barrel.current.rotation.x = (angleRef.current * Math.PI) / 180;
    const f = flight.current;
    const b = ball.current;
    if (!f || !b) return;
    f.t += Math.min(delta, 0.05);
    const p = b.translation();
    // Landed (or flying for too long): report the range and reset the ball.
    if ((f.t > 0.3 && p.y < 0.7 && Math.abs(b.linvel().y) < 2) || f.t > 5 || p.y < -10) {
      const range = Math.max(0, LAUNCH.z - p.z);
      const predicted = (SPEED * SPEED * Math.sin((2 * f.angle * Math.PI) / 180)) / G;
      setLastShot(`θ = ${f.angle}°  →  range ≈ ${range.toFixed(1)} m  (theory ${predicted.toFixed(1)} m)`);
      flight.current = null;
      setTimeout(() => {
        if (!ball.current) return;
        ball.current.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
        ball.current.setTranslation(LAUNCH, true);
        ball.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }, 800);
    }
  });

  return (
    <group>
      <Player position={[3, 1.5, 6]} />
      <Platform position={[0, -0.5, -6]} size={[10, 1, 30]} />
      <Sign position={[0, 4.2, 4]}>{`Hit the target ${TARGET_DIST} m away.\nv = ${SPEED} m/s,  R = v²·sin(2θ) / g`}</Sign>

      {/* Cannon */}
      <group position={[LAUNCH.x, LAUNCH.y, LAUNCH.z]}>
        <group ref={barrel}>
          <Cylinder args={[0.35, 0.4, 1.8, 16]} position={[0, 0, -0.9]} rotation={[-Math.PI / 2, 0, 0]}>
            <meshStandardMaterial color="#333" metalness={0.6} />
          </Cylinder>
        </group>
      </group>
      <Sign position={[0, 2.6, 0.5]} color="#FEDD00">{`θ = ${angle}°`}</Sign>
      {lastShot && <Sign position={[0, 5.8, -2]} size={0.4} color="#00ff99">{lastShot}</Sign>}

      {/* Control pads: step on them */}
      <ControlPad position={[3, 0, 2]} color="#009A44" label="θ +5°" onStep={() => changeAngle(STEP)} />
      <ControlPad position={[3, 0, -1]} color="#3367EF" label="θ −5°" onStep={() => changeAngle(-STEP)} />
      <ControlPad position={[-3, 0, 1]} color="#EF3340" label="FIRE" onStep={fire} />

      {/* Projectile */}
      <RigidBody ref={ball} type="kinematicPosition" position={[LAUNCH.x, LAUNCH.y, LAUNCH.z]} colliders="ball"
        mass={1} restitution={0.1} friction={2} name="projectile" userData={{ noPickup: true }} ccd>
        <Sphere args={[0.3, 20, 20]} castShadow><meshStandardMaterial color="#EF3340" /></Sphere>
      </RigidBody>

      {/* Range markers */}
      {[5, 10, 15, 20].map(d => (
        <FloorText key={d} position={[-4, 0.02, LAUNCH.z - d]} size={0.45} color="#FEDD00">{`${d} m`}</FloorText>
      ))}

      {/* Target (behind a low fence so you can't just walk the ball in) */}
      <RigidBody type="fixed" position={[0, 0, LAUNCH.z - TARGET_DIST]} colliders={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[1.2, 1.8, 40]} />
          <meshBasicMaterial color={reached ? '#FEDD00' : '#009A44'} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <circleGeometry args={[0.6, 32]} />
          <meshBasicMaterial color="#EF3340" />
        </mesh>
        <CuboidCollider args={[1.8, 1, 1.8]} position={[0, 1, 0]} sensor
          onIntersectionEnter={(p) => { if (p.other.rigidBodyObject?.name === 'projectile' && flight.current) reachGoal(); }} />
      </RigidBody>
      <RigidBody type="fixed" position={[0, 0.6, LAUNCH.z - 9]} colliders="cuboid">
        <Box args={[10, 1.2, 0.3]}><meshStandardMaterial color="#6b4423" /></Box>
      </RigidBody>
    </group>
  );
}

function ControlPad({ position, color, label, onStep }: {
  position: [number, number, number]; color: string; label: string; onStep: () => void;
}) {
  return (
    <RigidBody type="fixed" position={position} colliders={false}>
      <Cylinder args={[0.9, 0.9, 0.1, 24]} position={[0, 0.05, 0]}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} />
      </Cylinder>
      <FloorText position={[0, 0.12, 0]} size={0.35}>{label}</FloorText>
      <CuboidCollider args={[0.8, 0.8, 0.8]} position={[0, 0.9, 0]} sensor
        onIntersectionEnter={(p) => { if (isPlayer(p)) onStep(); }} />
    </RigidBody>
  );
}
