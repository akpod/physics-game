import { Box, Sphere } from '@react-three/drei';
import { RigidBody } from '@react-three/rapier';
import { useState } from 'react';
import Player from '../components/Player';
import { Platform, Sign } from './common';

const COLORS = ['#FEDD00', '#EF3340', '#009A44', '#00AEEF'];
const MAX_OBJECTS = 40;

export default function SandboxMode() {
  const [objects, setObjects] = useState<{ id: number; x: number; z: number; box: boolean }[]>([]);

  const spawn = (x: number, z: number) => {
    setObjects(prev => [...prev, { id: performance.now(), x, z, box: prev.length % 2 === 1 }].slice(-MAX_OBJECTS));
  };

  return (
    <group>
      <Player position={[0, 1.5, 8]} />
      <RigidBody type="fixed" position={[0, -0.5, 0]}>
        <Box args={[40, 1, 40]} receiveShadow onClick={(e) => { e.stopPropagation(); spawn(e.point.x, e.point.z); }}>
          <meshStandardMaterial color="#8D5524" />
        </Box>
      </RigidBody>
      <Sign position={[0, 3.5, 2]}>{'Click / tap the ground to drop objects. Pick them up with E.'}</Sign>

      <Platform position={[-10, 2, -10]} rotation={[0, 0, Math.PI / 6]} size={[10, 1, 4]} color="#009A44" />
      <Platform position={[10, 2, -10]} rotation={[0, 0, -Math.PI / 6]} size={[10, 1, 4]} color="#EF3340" />
      <RigidBody type="fixed" position={[0, -0.45, -12]} restitution={1.6}>
        <Box args={[5, 1, 5]}><meshStandardMaterial color="#222" /></Box>
      </RigidBody>
      <Sign position={[0, 2, -12]} size={0.4}>{'bouncy pad (restitution > 1)'}</Sign>

      {objects.map((o, i) => (
        <RigidBody key={o.id} position={[o.x, 8, o.z]} colliders={o.box ? 'cuboid' : 'ball'} restitution={0.6} mass={2}>
          {o.box
            ? <Box args={[1, 1, 1]} castShadow><meshStandardMaterial color={COLORS[i % 4]} /></Box>
            : <Sphere args={[0.6, 16, 16]} castShadow><meshStandardMaterial color={COLORS[i % 4]} /></Sphere>}
        </RigidBody>
      ))}
    </group>
  );
}
