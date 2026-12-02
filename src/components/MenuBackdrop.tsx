import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense } from 'react';
import PhysicsWorld, { FloatingIsland } from './PhysicsWorld';
import Effects from './Effects';
import { SUN_DIR } from './worldUtils';
import { useGameStore } from '../store/gameStore';

/** Slow cinematic orbit around a cluster of floating islands with a goal beam. */
function OrbitCam() {
  useFrame(({ camera, clock }) => {
    const t = clock.getElapsedTime() * 0.06;
    camera.position.set(Math.sin(t) * 34, 9 + Math.sin(t * 2.3) * 2, Math.cos(t) * 34);
    camera.lookAt(0, 3, 0);
  });
  return null;
}

function Beacon({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 20, 0]}>
        <cylinderGeometry args={[1.2, 2, 40, 32, 1, true]} />
        <meshBasicMaterial color="#3dffa0" transparent opacity={0.25} depthWrite={false} toneMapped={false} side={2} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 1.4, 0]}>
        <torusGeometry args={[2.2, 0.08, 8, 48]} />
        <meshStandardMaterial color="#3dffa0" emissive="#3dffa0" emissiveIntensity={3} toneMapped={false} />
      </mesh>
      <pointLight color="#3dffa0" intensity={40} distance={20} position={[0, 2, 0]} />
    </group>
  );
}

export default function MenuBackdrop() {
  const graphics = useGameStore(s => s.graphics);
  return (
    <div className="menu-backdrop" aria-hidden="true">
      <Canvas dpr={[1, 1.5]} camera={{ fov: 50, far: 5000, position: [0, 9, 34] }}>
        <Suspense fallback={null}>
          <color attach="background" args={['#f0b98f']} />
          <fog attach="fog" args={['#f7d2b8', 120, 760]} />
          <ambientLight intensity={0.35} />
          <directionalLight position={[SUN_DIR[0] * 0.5, SUN_DIR[1] * 2.2, SUN_DIR[2] * 0.5]} color="#ffd2a1" intensity={2.4} />
          <PhysicsWorld />
          <FloatingIsland position={[0, 0, 0]} scale={1.6} seed={1} waterfall />
          <FloatingIsland position={[13, 4, -7]} scale={0.9} seed={2} />
          <FloatingIsland position={[-12, -2, 6]} scale={1.1} seed={3} tree={false} />
          <FloatingIsland position={[-6, 7, -14]} scale={0.7} seed={4} waterfall />
          <Beacon position={[13, 5, -7]} />
          <OrbitCam />
          {graphics === 'epic' && <Effects />}
        </Suspense>
      </Canvas>
    </div>
  );
}
