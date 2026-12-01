import { Cone, Cylinder, Dodecahedron, Sphere } from '@react-three/drei';
import { useMemo } from 'react';

// Purely decorative valley far below the floating levels.
// No physics colliders: everything here is below the respawn height, so it never needs to collide.
const VALLEY_Y = -30;

// Small deterministic PRNG so the scenery is the same every time (and render stays pure).
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type V3 = [number, number, number];

const Tree = ({ position, scale }: { position: V3; scale: number }) => (
  <group position={position} scale={scale}>
    <Cylinder args={[0.2, 0.4, 2]} position={[0, 1, 0]}><meshStandardMaterial color="#5C4033" roughness={0.9} /></Cylinder>
    <Cone args={[1.5, 2.5, 6]} position={[0, 2.5, 0]}><meshStandardMaterial color="#2E8B57" roughness={0.8} /></Cone>
    <Cone args={[1.2, 2, 6]} position={[0, 3.5, 0]}><meshStandardMaterial color="#3CB371" roughness={0.8} /></Cone>
  </group>
);

export default function PhysicsWorld() {
  const { trees, rocks, hills } = useMemo(() => {
    const rand = mulberry32(2017);
    const trees: { pos: V3; scale: number }[] = [];
    const rocks: { pos: V3; scale: number; rot: V3 }[] = [];
    const hills: { pos: V3; scale: V3 }[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 90 + rand() * 30;
      hills.push({
        pos: [Math.cos(a) * r, VALLEY_Y - 4, Math.sin(a) * r],
        scale: [25 + rand() * 15, 20 + rand() * 25, 25 + rand() * 15],
      });
    }
    for (let i = 0; i < 70; i++) {
      const x = (rand() - 0.5) * 160;
      const z = (rand() - 0.5) * 160;
      if (rand() > 0.35) trees.push({ pos: [x, VALLEY_Y, z], scale: 1.5 + rand() * 2 });
      else rocks.push({ pos: [x, VALLEY_Y, z], scale: 1 + rand() * 2, rot: [rand() * Math.PI, rand() * Math.PI, 0] });
    }
    return { trees, rocks, hills };
  }, []);

  return (
    <group>
      <mesh position={[0, VALLEY_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[220, 48]} />
        <meshStandardMaterial color="#6B8E23" />
      </mesh>
      {hills.map((h, i) => (
        <Sphere key={i} args={[1, 16, 16]} position={h.pos} scale={h.scale}>
          <meshStandardMaterial color="#556B2F" roughness={1} />
        </Sphere>
      ))}
      {trees.map((t, i) => <Tree key={i} position={t.pos} scale={t.scale} />)}
      {rocks.map((r, i) => (
        <Dodecahedron key={i} args={[1]} position={r.pos} rotation={r.rot} scale={r.scale}>
          <meshStandardMaterial color="#808080" roughness={1} />
        </Dodecahedron>
      ))}
    </group>
  );
}
