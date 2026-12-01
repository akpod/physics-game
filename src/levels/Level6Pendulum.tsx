// Grade 9 · Unit 6 — Mechanical Oscillation and Sound Wave (simple pendulum, T = 2π√(L/g))
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Box, Cylinder, Sphere } from '@react-three/drei';
import { RigidBody, BallCollider } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import Player from '../components/Player';
import { Platform, Goal, Sign } from './common';
import { G } from './levelData';

const BOB_HEIGHT = 1.3; // height of the bob's centre above the bridge at the lowest point
const AMPLITUDE = 0.75; // rad

function Pendulum({ z, length, phase }: { z: number; length: number; phase: number }) {
  const ref = useRef<RapierRigidBody>(null);
  const t = useRef(0);
  const q = useRef(new THREE.Quaternion());
  const axis = useRef(new THREE.Vector3(0, 0, 1));
  const omega = Math.sqrt(G / length);           // ω = √(g/L)
  const period = (2 * Math.PI) / omega;          // T = 2π√(L/g)
  const pivotY = BOB_HEIGHT + length;

  useFrame((_, delta) => {
    t.current += Math.min(delta, 0.05);
    const theta = AMPLITUDE * Math.sin(omega * t.current + phase);
    q.current.setFromAxisAngle(axis.current, theta);
    ref.current?.setNextKinematicRotation(q.current);
  });

  return (
    <group>
      {/* gantry (visual only) */}
      <Box args={[0.3, pivotY + 0.5, 0.3]} position={[-4, (pivotY + 0.5) / 2 - 0.5, z]}><meshStandardMaterial color="#555" /></Box>
      <Box args={[0.3, pivotY + 0.5, 0.3]} position={[4, (pivotY + 0.5) / 2 - 0.5, z]}><meshStandardMaterial color="#555" /></Box>
      <Box args={[8.3, 0.3, 0.3]} position={[0, pivotY, z]}><meshStandardMaterial color="#555" /></Box>

      <RigidBody ref={ref} type="kinematicPosition" position={[0, pivotY, z]} colliders={false}>
        <Cylinder args={[0.05, 0.05, length]} position={[0, -length / 2, 0]}><meshStandardMaterial color="#ddd" /></Cylinder>
        <Sphere args={[0.9, 24, 24]} position={[0, -length, 0]} castShadow><meshStandardMaterial color="#EF3340" metalness={0.4} roughness={0.3} /></Sphere>
        <BallCollider args={[0.9]} position={[0, -length, 0]} />
      </RigidBody>
      <Sign position={[0, pivotY + 1.2, z]} size={0.45}>{`L = ${length} m   T = ${period.toFixed(1)} s`}</Sign>
    </group>
  );
}

export default function Level6Pendulum() {
  return (
    <group>
      <Player position={[0, 1.5, 2]} />
      {/* Bridge z = 4 … -40 */}
      <Platform position={[0, -0.5, -18]} size={[4, 1, 44]} />
      <Sign position={[0, 3.5, -1]}>{'Pendulum period: T = 2π√(L/g)\nLonger rope → slower swing'}</Sign>

      <Pendulum z={-8} length={4} phase={0} />
      <Pendulum z={-18} length={9} phase={1.2} />
      <Pendulum z={-28} length={6.25} phase={2.5} />

      <Goal position={[0, -0.5, -43]} size={[8, 1, 6]} />
    </group>
  );
}
