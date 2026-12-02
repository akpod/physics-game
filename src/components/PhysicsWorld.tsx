import { Sky, Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SUN_DIR, mulberry32 } from './worldUtils';

// Purely decorative world around the levels: golden-hour sky, a sea of clouds far below,
// Simien-style mountain peaks on the horizon and other floating islands drifting in the distance.
// Nothing here has physics colliders — it is all far away or below the respawn height.

type V3 = [number, number, number];

/** A floating rock island: grassy top, jagged rock hanging underneath, optional acacia tree and waterfall. */
export function FloatingIsland({ position, scale = 1, tree = true, waterfall = false, seed = 1 }: {
  position: V3; scale?: number; tree?: boolean; waterfall?: boolean; seed?: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const phase = useMemo(() => mulberry32(seed)() * Math.PI * 2, [seed]);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = position[1] + Math.sin(clock.getElapsedTime() * 0.4 + phase) * 0.6 * scale;
  });
  return (
    <group ref={ref} position={position} scale={scale}>
      <mesh position={[0, 0.3, 0]} receiveShadow>
        <cylinderGeometry args={[4, 4.3, 0.6, 9]} />
        <meshStandardMaterial color="#5f8f3a" flatShading roughness={1} />
      </mesh>
      <mesh position={[0, -3.6, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[4.3, 7.2, 9, 3]} />
        <meshStandardMaterial color="#6b4f3a" flatShading roughness={1} />
      </mesh>
      {tree && (
        // flat-topped acacia
        <group position={[0.8, 0.6, -0.5]}>
          <mesh position={[0, 1.4, 0]} rotation={[0, 0, 0.15]}><cylinderGeometry args={[0.15, 0.25, 2.8, 6]} /><meshStandardMaterial color="#4a3526" /></mesh>
          <mesh position={[0.3, 2.9, 0]} scale={[1, 0.28, 1]}><sphereGeometry args={[1.9, 10, 8]} /><meshStandardMaterial color="#3f6b2a" flatShading /></mesh>
        </group>
      )}
      {waterfall && (
        <mesh position={[3.9, -6, 0]}>
          <planeGeometry args={[1.2, 13]} />
          <meshStandardMaterial color="#cfefff" transparent opacity={0.55} emissive="#9fdcff" emissiveIntensity={0.4} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

function CloudSea() {
  const group = useRef<THREE.Group>(null);
  // each cloud is a cluster of puffs; together they form a sea of clouds below the islands
  const puffs = useMemo(() => {
    const rand = mulberry32(77);
    const out: { pos: V3; r: number }[] = [];
    for (let c = 0; c < 70; c++) {
      const a = rand() * Math.PI * 2, R = 15 + Math.sqrt(rand()) * 260;
      const cx = Math.cos(a) * R, cz = Math.sin(a) * R, cy = -24 - rand() * 5;
      const n = 4 + Math.floor(rand() * 4), size = 6 + rand() * 9;
      for (let k = 0; k < n; k++) {
        out.push({ pos: [cx + (rand() - 0.5) * size * 2.4, cy + rand() * size * 0.35, cz + (rand() - 0.5) * size * 2.4], r: size * (0.55 + rand() * 0.6) });
      }
    }
    return out;
  }, []);
  useFrame((_, dt) => { if (group.current) group.current.rotation.y += dt * 0.004; });
  return (
    <group ref={group}>
      {puffs.map((p, i) => (
        <mesh key={i} position={p.pos} scale={[p.r, p.r * 0.62, p.r]}>
          <icosahedronGeometry args={[1, 2]} />
          <meshStandardMaterial color="#ffffff" emissive="#ffd3bd" emissiveIntensity={0.38} roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, -31, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[900, 48]} />
        <meshStandardMaterial color="#ffe9dc" emissive="#ffcdb0" emissiveIntensity={0.3} roughness={1} />
      </mesh>
    </group>
  );
}

function Mountains() {
  const peaks = useMemo(() => {
    const rand = mulberry32(2017);
    return Array.from({ length: 34 }, (_, i) => {
      const a = (i / 34) * Math.PI * 2 + rand() * 0.1, r = 420 + rand() * 80;
      const h = 70 + rand() * 110;
      return { pos: [Math.cos(a) * r, -30 + h / 2, Math.sin(a) * r] as V3, h, w: 40 + rand() * 50, rot: rand() * Math.PI };
    });
  }, []);
  return (
    <group>
      {peaks.map((p, i) => (
        <mesh key={i} position={p.pos} rotation={[0, p.rot, 0]}>
          <coneGeometry args={[p.w, p.h, 5, 1]} />
          <meshStandardMaterial color="#5b4a73" flatShading roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function DistantIslands() {
  const list = useMemo(() => {
    const rand = mulberry32(99);
    return Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2 + rand() * 0.3, r = 70 + rand() * 120;
      return { position: [Math.cos(a) * r, -8 + rand() * 26, Math.sin(a) * r] as V3, scale: 0.8 + rand() * 2.2, waterfall: rand() < 0.4, tree: rand() < 0.7 };
    });
  }, []);
  return <>{list.map((l, i) => <FloatingIsland key={i} seed={i + 3} {...l} />)}</>;
}

/** The whole backdrop + lighting. */
export default function PhysicsWorld({ simple = false }: { simple?: boolean }) {
  return (
    <group>
      <Sky sunPosition={SUN_DIR} turbidity={7} rayleigh={2.2} mieCoefficient={0.006} mieDirectionalG={0.92} distance={4500} />
      <hemisphereLight args={['#ffe2c4', '#3a2c4f', 0.75]} />
      <CloudSea />
      <Mountains />
      {!simple && <DistantIslands />}
      <Sparkles count={90} scale={[70, 18, 70]} position={[0, 6, -10]} size={3} speed={0.25} color="#ffe6a8" opacity={0.7} />
    </group>
  );
}
