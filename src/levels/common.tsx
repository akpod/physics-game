import { Box, Text } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { isPlayer } from './isPlayer';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../store/gameStore';


type Vec3 = [number, number, number];

/** A solid, fixed box platform. `position` is the centre of the box. */
export function Platform({ position, size, color = '#8D5524', friction, frictionCombineRule, children, rotation }: {
  position: Vec3; size: Vec3; color?: string; friction?: number; frictionCombineRule?: number;
  children?: ReactNode; rotation?: Vec3;
}) {
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}
      // Friction props are only passed when given — `undefined` would become NaN inside Rapier.
      // Rapier CoefficientCombineRule: 0 Average, 1 Min, 2 Multiply, 3 Max
    >
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]}
        {...(friction !== undefined ? { friction } : {})}
        {...(frictionCombineRule !== undefined ? { frictionCombineRule: frictionCombineRule as never } : {})} />
      <Box args={size} receiveShadow castShadow>
        <meshStandardMaterial color={color} />
      </Box>
      {children}
    </RigidBody>
  );
}

/** Flat text lying on a surface (y = local top of the surface). */
export function FloorText({ position, children, color = 'white', size = 0.5 }: {
  position: Vec3; children: ReactNode; color?: string; size?: number;
}) {
  return (
    <Text position={position} rotation={[-Math.PI / 2, 0, 0]} color={color} fontSize={size}
      anchorX="center" anchorY="middle" outlineWidth={size * 0.06} outlineColor="#000">
      {children}
    </Text>
  );
}

/** Text that always faces the camera — used for in-world physics explanations. */
export function Sign({ position, children, size = 0.36, color = 'white' }: {
  position: Vec3; children: ReactNode; size?: number; color?: string;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => { ref.current?.quaternion.copy(camera.quaternion); });
  return (
    <Text ref={ref} position={position} fontSize={size} color={color} maxWidth={8} textAlign="center"
      anchorX="center" anchorY="middle" outlineWidth={size * 0.08} outlineColor="#000">
      {children}
    </Text>
  );
}

/**
 * Finish pad. Touching it (as the player) completes the level.
 * `position` is the centre of the pad; its top surface is at position.y + 0.5.
 */
export function Goal({ position, size = [6, 1, 6], label = 'GOAL' }: { position: Vec3; size?: Vec3; label?: string }) {
  const reached = useGameStore(s => s.levelGoalReached);
  const reachGoal = useGameStore(s => s.reachGoal);
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ring.current) {
      const s = 1 + Math.sin(clock.getElapsedTime() * 3) * 0.05;
      ring.current.scale.set(s, 1, s);
    }
  });
  const [w, h, d] = size;
  return (
    <RigidBody type="fixed" position={position} colliders={false}>
      <CuboidCollider args={[w / 2, h / 2, d / 2]} />
      <Box args={size} receiveShadow>
        <meshStandardMaterial color={reached ? '#FEDD00' : '#009A44'} emissive={reached ? '#FEDD00' : '#004d22'} emissiveIntensity={0.4} />
      </Box>
      {/* glowing column marking the goal from far away */}
      <mesh ref={ring} position={[0, h / 2 + 2, 0]}>
        <cylinderGeometry args={[Math.min(w, d) * 0.45, Math.min(w, d) * 0.45, 4, 32, 1, true]} />
        <meshBasicMaterial color={reached ? '#FEDD00' : '#00ff88'} transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <FloorText position={[0, h / 2 + 0.02, 0]} size={Math.min(w, d) * 0.16} color="white">{reached ? '✓' : label}</FloorText>
      <CuboidCollider args={[w / 2 - 0.2, 1.2, d / 2 - 0.2]} position={[0, h / 2 + 1.2, 0]} sensor
        onIntersectionEnter={(p) => { if (isPlayer(p)) reachGoal(); }} />
    </RigidBody>
  );
}

/** Distance markers every `step` metres along -Z, so speed can be estimated: v = d / t. */
export function DistanceMarkers({ from, to, step = 5, x = 2.6, y = 0.02 }: { from: number; to: number; step?: number; x?: number; y?: number }) {
  const marks: number[] = [];
  for (let z = from; z >= to; z -= step) marks.push(z);
  return (
    <group>
      {marks.map((z) => (
        <group key={z}>
          <FloorText position={[x, y, z]} size={0.45} color="#FEDD00">{`${Math.round(from - z)} m`}</FloorText>
          <mesh position={[0, y, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[4, 0.06]} />
            <meshBasicMaterial color="#FEDD00" />
          </mesh>
        </group>
      ))}
    </group>
  );
}
