// Grade 10 · Unit 5 — Magnetism (poles, attraction & repulsion, magnetic materials)
import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Box, Cylinder, Sphere } from '@react-three/drei';
import { RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import Player from '../components/Player';
import { Platform, Goal, Sign, FloorText } from './common';
import { isPlayer } from './isPlayer';
import { audioManager } from '../audio/AudioManager';

const MAGNET_POS = { x: 0, y: 0.5, z: -4 };
const LOW_Y = 1.25;   // platform resting on the magnet
const HIGH_Y = 8.25;  // platform top level with the landing (y = 8.5)

export default function Level8Magnetism() {
  // true = like poles facing (N–N) → repel; false = unlike poles (S over N) → attract
  const [repel, setRepel] = useState(false);
  const repelRef = useRef(false);
  const platform = useRef<RapierRigidBody>(null);
  const platY = useRef(LOW_Y);
  const lastToggle = useRef(0);
  const steelA = useRef<RapierRigidBody>(null);
  const steelB = useRef<RapierRigidBody>(null);

  const toggle = () => {
    const now = performance.now();
    if (now - lastToggle.current < 1200) return;
    lastToggle.current = now;
    repelRef.current = !repelRef.current;
    setRepel(repelRef.current);
    audioManager.playSwitch();
  };

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    // Maglev platform eases toward its target height.
    const target = repelRef.current ? HIGH_Y : LOW_Y;
    const step = 1.6 * delta;
    platY.current += THREE_clamp(target - platY.current, -step, step);
    platform.current?.setNextKinematicTranslation({ x: MAGNET_POS.x, y: platY.current, z: MAGNET_POS.z });

    // Steel objects feel a force F ∝ 1/r² toward (attract) or away from (repel) the magnet.
    for (const b of [steelA.current, steelB.current]) {
      if (!b) continue;
      const p = b.translation();
      const dx = p.x - MAGNET_POS.x, dy = p.y - MAGNET_POS.y, dz = p.z - MAGNET_POS.z;
      const r = Math.max(Math.hypot(dx, dy, dz), 1.5);
      if (r > 12) continue;
      const strength = Math.min(60 / (r * r), 25) * (repelRef.current ? 1 : -1); // N per kg
      const k = (strength * b.mass() * delta) / r;
      b.applyImpulse({ x: dx * k, y: dy * k * 0.3, z: dz * k }, true);
    }
  });

  return (
    <group>
      <Player position={[0, 1.5, 9]} />
      <Platform position={[0, -0.5, 2]} size={[24, 1, 20]} color="#3a3a3a" />
      <Sign position={[0, 4.2, 7]}>{'Like poles REPEL · unlike poles ATTRACT\nStand on the button on the platform to flip its magnet.'}</Sign>

      {/* Big floor magnet — N pole up */}
      <RigidBody type="fixed" position={[MAGNET_POS.x, MAGNET_POS.y, MAGNET_POS.z]} colliders={false}>
        <CylinderCollider args={[0.5, 3]} />
        <Cylinder args={[3, 3, 1, 32]} receiveShadow><meshStandardMaterial color="#EF3340" /></Cylinder>
        <FloorText position={[0, 0.52, 2.3]} size={0.6}>N</FloorText>
      </RigidBody>

      {/* Maglev platform — its underside pole flips */}
      <RigidBody ref={platform} type="kinematicPosition" position={[MAGNET_POS.x, LOW_Y, MAGNET_POS.z]} colliders={false}>
        <CuboidCollider args={[2, 0.25, 2]} friction={1} />
        <Box args={[4, 0.5, 4]} castShadow receiveShadow>
          <meshStandardMaterial color={repel ? '#EF3340' : '#3367EF'} />
        </Box>
        <FloorText position={[0, 0.27, 1.5]} size={0.4}>{repel ? 'bottom: N  → REPEL ↑' : 'bottom: S  → ATTRACT ↓'}</FloorText>
        <Cylinder args={[0.7, 0.7, 0.12, 24]} position={[0, 0.31, -0.6]}>
          <meshStandardMaterial color="#FEDD00" emissive="#665500" />
        </Cylinder>
        <CuboidCollider args={[0.7, 0.6, 0.7]} position={[0, 0.9, -0.6]} sensor
          onIntersectionEnter={(p) => { if (isPlayer(p)) toggle(); }} />
      </RigidBody>

      {/* Upper landing = goal, top at y = 8.5 */}
      <Platform position={[0, 4, -10]} size={[8, 7, 6]} color="#2b2b2b" />
      <Goal position={[0, 8, -10]} size={[8, 1, 6]} />

      {/* Magnetic vs non-magnetic materials */}
      <RigidBody ref={steelA} position={[-6, 0.5, 0]} colliders="ball" mass={2}>
        <Sphere args={[0.45, 20, 20]} castShadow><meshStandardMaterial color="#c0c0c0" metalness={0.9} roughness={0.2} /></Sphere>
      </RigidBody>
      <RigidBody ref={steelB} position={[6, 0.5, 0]} colliders="cuboid" mass={2}>
        <Box args={[0.8, 0.8, 0.8]} castShadow><meshStandardMaterial color="#c0c0c0" metalness={0.9} roughness={0.2} /></Box>
      </RigidBody>
      <RigidBody position={[6, 0.5, 3]} colliders="cuboid" mass={2}>
        <Box args={[0.8, 0.8, 0.8]} castShadow><meshStandardMaterial color="#a0703a" /></Box>
      </RigidBody>
      <Sign position={[6, 2.2, 1.5]} size={0.4}>{'steel: magnetic\nwood: not magnetic'}</Sign>
    </group>
  );
}

function THREE_clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
