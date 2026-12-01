// Grade 11 · Unit 3 — Motion in One and Two Dimensions (relative velocity)
import { useRef } from 'react';
import { Box } from '@react-three/drei';
import { RigidBody, useBeforePhysicsStep } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import Player from '../components/Player';
import { Platform, Goal, Sign } from './common';

function MovingPlatform({ z, amplitude, omega, phase = 0, size, color }: {
  z: number; amplitude: number; omega: number; phase?: number; size: [number, number, number]; color: string;
}) {
  const ref = useRef<RapierRigidBody>(null);
  const t = useRef(0);
  // Moved inside the physics step so the motion is exact and frame-rate independent.
  useBeforePhysicsStep((world) => {
    const body = ref.current;
    if (!body) return;
    t.current += world.timestep;
    // x(t) = A sin(ωt + φ)  →  v(t) = Aω cos(ωt + φ)
    const x = amplitude * Math.sin(omega * t.current + phase);
    body.setNextKinematicTranslation({ x, y: -size[1] / 2, z });
    // The player reads this to ride along (relative velocity).
    body.userData = { vx: amplitude * omega * Math.cos(omega * t.current + phase), vz: 0 };
  });
  return (
    <RigidBody ref={ref} type="kinematicPosition" position={[0, -size[1] / 2, z]}>
      <Box args={size} castShadow receiveShadow><meshStandardMaterial color={color} /></Box>
    </RigidBody>
  );
}

export default function Level5RelativeMotion() {
  return (
    <group>
      <Player position={[0, 1.5, 0]} />
      <Platform position={[0, -0.5, 0]} size={[6, 1, 6]} />
      <Sign position={[0, 3.6, -3]}>{'Ride the platforms to the goal.\nv(you, ground) = v(you, platform) + v(platform, ground)'}</Sign>

      <MovingPlatform z={-10} amplitude={5} omega={1} size={[4, 0.5, 4]} color="#009A44" />
      <Sign position={[-7, 2.5, -10]} size={0.4}>{'max 5 m/s'}</Sign>
      <MovingPlatform z={-20} amplitude={6} omega={1.2} phase={Math.PI / 2} size={[3.5, 0.5, 3.5]} color="#EF3340" />
      <Sign position={[-8, 2.5, -20]} size={0.4}>{'max 7.2 m/s'}</Sign>

      <Goal position={[0, -0.5, -30]} size={[8, 1, 8]} />
    </group>
  );
}
