import { Box, Text, Sparkles } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { isPlayer } from './isPlayer';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../store/gameStore';


type Vec3 = [number, number, number];

/** A solid, fixed box platform. `position` is the centre of the box.
 *  Drawn as a floating island: the walkable slab, glowing edge trim and jagged rock hanging below. */
export function Platform({ position, size, color = '#8D5524', friction, frictionCombineRule, children, rotation, rock = true, trim = '#ffd27a' }: {
  position: Vec3; size: Vec3; color?: string; friction?: number; frictionCombineRule?: number;
  children?: ReactNode; rotation?: Vec3; rock?: boolean; trim?: string | null;
}) {
  const [w, h, d] = size;
  const rockH = Math.min(9, Math.max(2, Math.min(w, d) * 0.9));
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders={false}
      // Friction props are only passed when given — `undefined` would become NaN inside Rapier.
      // Rapier CoefficientCombineRule: 0 Average, 1 Min, 2 Multiply, 3 Max
    >
      <CuboidCollider args={[w / 2, h / 2, d / 2]}
        {...(friction !== undefined ? { friction } : {})}
        {...(frictionCombineRule !== undefined ? { frictionCombineRule: frictionCombineRule as never } : {})} />
      <Box args={size} receiveShadow castShadow>
        <meshStandardMaterial color={color} roughness={0.85} />
      </Box>
      {/* stone rim just under the top surface */}
      <Box args={[w + 0.12, Math.min(0.35, h * 0.5), d + 0.12]} position={[0, h / 2 - Math.min(0.35, h * 0.5) / 2 - 0.06, 0]}>
        <meshStandardMaterial color="#cdb79a" roughness={1} />
      </Box>
      {trim && <EdgeTrim w={w} d={d} y={h / 2 + 0.005} color={trim} />}
      {rock && (
        <mesh position={[0, -h / 2 - rockH / 2 + 0.05, 0]} rotation={[Math.PI, 0, 0]} scale={[w * 0.62, rockH, d * 0.62]}>
          <coneGeometry args={[1, 1, 7, 2]} />
          <meshStandardMaterial color="#5d4636" flatShading roughness={1} />
        </mesh>
      )}
      {children}
    </RigidBody>
  );
}

/** Thin glowing outline around the top edge of a platform (makes edges easy to read, and blooms). */
export function EdgeTrim({ w, d, y, color }: { w: number; d: number; y: number; color: string }) {
  const t = 0.07;
  const mat = <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.2} toneMapped={false} />;
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, 0, d / 2 - t / 2]}><boxGeometry args={[w, 0.03, t]} />{mat}</mesh>
      <mesh position={[0, 0, -d / 2 + t / 2]}><boxGeometry args={[w, 0.03, t]} />{mat}</mesh>
      <mesh position={[w / 2 - t / 2, 0, 0]}><boxGeometry args={[t, 0.03, d]} />{mat}</mesh>
      <mesh position={[-w / 2 + t / 2, 0, 0]}><boxGeometry args={[t, 0.03, d]} />{mat}</mesh>
    </group>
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
 * Drawn as a beacon: a beam of light into the sky, spinning rings and a confetti burst on arrival.
 */
export function Goal({ position, size = [6, 1, 6], label = 'GOAL' }: { position: Vec3; size?: Vec3; label?: string }) {
  const reached = useGameStore(s => s.levelGoalReached);
  const reachGoal = useGameStore(s => s.reachGoal);
  const rings = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Mesh>(null);
  useFrame(({ clock }, dt) => {
    const t = clock.getElapsedTime();
    if (rings.current) {
      rings.current.rotation.y += dt * (reached ? 3 : 0.8);
      rings.current.children.forEach((c, i) => { c.position.y = 1.2 + i * 1.3 + Math.sin(t * 2 + i) * 0.25; });
    }
    if (beam.current) (beam.current.material as THREE.MeshBasicMaterial).opacity = (reached ? 0.5 : 0.22) + Math.sin(t * 3) * 0.05;
  });
  const [w, h, d] = size;
  const r = Math.min(w, d) * 0.42;
  const col = reached ? '#FEDD00' : '#3dffa0';
  return (
    <RigidBody type="fixed" position={position} colliders={false}>
      <CuboidCollider args={[w / 2, h / 2, d / 2]} />
      <Box args={size} receiveShadow>
        <meshStandardMaterial color={reached ? '#d9b400' : '#0a7a3c'} emissive={reached ? '#FEDD00' : '#00b85c'} emissiveIntensity={0.35} />
      </Box>
      <EdgeTrim w={w} d={d} y={h / 2 + 0.005} color={col} />
      {/* beam of light */}
      <mesh ref={beam} position={[0, h / 2 + 20, 0]}>
        <cylinderGeometry args={[r * 0.55, r, 40, 32, 1, true]} />
        <meshBasicMaterial color={col} transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <group ref={rings} position={[0, h / 2, 0]}>
        {[0, 1, 2].map(i => (
          <mesh key={i} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[r * (1 - i * 0.18), 0.06, 8, 48]} />
            <meshStandardMaterial color={col} emissive={col} emissiveIntensity={3} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <pointLight position={[0, h / 2 + 2, 0]} color={col} intensity={reached ? 60 : 25} distance={18} />
      <Sparkles count={40} scale={[w, 6, d]} position={[0, h / 2 + 3, 0]} size={4} speed={reached ? 2 : 0.6} color={col} />
      <FloorText position={[0, h / 2 + 0.02, 0]} size={Math.min(w, d) * 0.16} color="white">{reached ? '✓' : label}</FloorText>
      {reached && <Confetti y={h / 2 + 1} />}
      <CuboidCollider args={[w / 2 - 0.2, 1.2, d / 2 - 0.2]} position={[0, h / 2 + 1.2, 0]} sensor
        onIntersectionEnter={(p) => { if (isPlayer(p)) reachGoal(); }} />
    </RigidBody>
  );
}

/** Burst of confetti in the Ethiopian flag colours. */
export function Confetti({ y = 1, count = 160 }: { y?: number; count?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const [parts] = useState(() => Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 7;
    return { p: new THREE.Vector3(0, y, 0), v: new THREE.Vector3(Math.cos(a) * sp * 0.5, 7 + Math.random() * 8, Math.sin(a) * sp * 0.5),
      r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), spin: (Math.random() - 0.5) * 12 };
  }));
  const dummy = useRef(new THREE.Object3D());
  const colors = ['#009A44', '#FEDD00', '#EF3340', '#ffffff'];
  useFrame((_, dt) => {
    const m = mesh.current; if (!m) return;
    const step = Math.min(dt, 0.05);
    parts.forEach((q, i) => {
      q.v.y -= 9.81 * step * 0.6; q.v.multiplyScalar(0.985);
      q.p.addScaledVector(q.v, step); q.r.x += q.spin * step; q.r.y += q.spin * step * 0.7;
      dummy.current.position.copy(q.p); dummy.current.rotation.copy(q.r); dummy.current.updateMatrix();
      m.setMatrixAt(i, dummy.current.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}
      onUpdate={(m) => { const c = new THREE.Color(); for (let i = 0; i < count; i++) m.setColorAt(i, c.set(colors[i % 4])); if (m.instanceColor) m.instanceColor.needsUpdate = true; }}>
      <planeGeometry args={[0.18, 0.28]} />
      <meshStandardMaterial side={THREE.DoubleSide} emissive="#ffffff" emissiveIntensity={0.25} />
    </instancedMesh>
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
