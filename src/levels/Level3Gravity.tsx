// Grade 10 · Unit 2 — Uniformly Accelerated Motion (free fall, g) · also Grade 9 Unit 4 (weight W = mg)
import { Box } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import Player from '../components/Player';
import { Platform, Goal, Sign, FloorText } from './common';
import { isPlayer } from './isPlayer';
import { useGameStore } from '../store/gameStore';
import { MOON_GRAVITY_SCALE } from './levelData';

export default function Level3Gravity() {
  const setGravityScale = useGameStore(s => s.setGravityScale);
  return (
    <group>
      <Player position={[0, 1.5, 9]} />

      {/* Earth area */}
      <Platform position={[0, -0.5, 4]} size={[8, 1, 14]} color="#8D5524" />
      <Sign position={[0, 3.4, 6]}>{'EARTH  g = 9.8 m/s²\nDrop the 1 kg and 20 kg boxes (E):\ndo they land at the same time?'}</Sign>
      <RigidBody position={[-2.5, 0.4, 4]} mass={1} colliders="cuboid">
        <Box args={[0.6, 0.6, 0.6]} castShadow><meshStandardMaterial color="#00AEEF" /></Box>
      </RigidBody>
      <RigidBody position={[2.5, 0.5, 4]} mass={20} colliders="cuboid">
        <Box args={[0.9, 0.9, 0.9]} castShadow><meshStandardMaterial color="#EF3340" /></Box>
      </RigidBody>
      <FloorText position={[-2.5, 0.02, 5.2]} size={0.35}>1 kg</FloorText>
      <FloorText position={[2.5, 0.02, 5.2]} size={0.35}>20 kg</FloorText>

      {/* Moon zone — the player's gravity drops to g/6 inside */}
      <RigidBody type="fixed" position={[0, -0.5, -7]} colliders={false}>
        <CuboidCollider args={[4, 0.5, 4]} />
        <Box args={[8, 1, 8]} receiveShadow><meshStandardMaterial color="#5a6a9a" /></Box>
        <mesh position={[0, 5.5, 0]}>
          <boxGeometry args={[8, 10, 8]} />
          <meshBasicMaterial color="#7fa7ff" transparent opacity={0.08} depthWrite={false} />
        </mesh>
        <CuboidCollider args={[4, 5, 4]} position={[0, 5.5, 0]} sensor
          onIntersectionEnter={(p) => { if (isPlayer(p)) setGravityScale(MOON_GRAVITY_SCALE); }}
          onIntersectionExit={(p) => { if (isPlayer(p)) setGravityScale(1); }} />
        <FloorText position={[0, 0.52, 0]} size={0.6}>{'MOON  g = 1.6 m/s²'}</FloorText>
      </RigidBody>

      {/* Goal tower: 7 m high — impossible on Earth (h = v²/2g ≈ 3.3 m), easy on the Moon (≈ 20 m) */}
      <Platform position={[0, 3, -16]} size={[8, 6, 10]} color="#6b4423" />
      <Goal position={[0, 6.5, -16]} size={[8, 1, 10]} />
      <Sign position={[0, 9.5, -16]}>{'7 m tower\nh = v² / 2g'}</Sign>
    </group>
  );
}
