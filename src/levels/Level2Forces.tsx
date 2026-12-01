// Grade 9 · Unit 4 — Force, Work, Energy and Power (Newton's laws, F = ma)
import { Box } from '@react-three/drei';
import { RigidBody } from '@react-three/rapier';
import Player from '../components/Player';
import { Platform, Goal, Sign } from './common';

export default function Level2Forces() {
  return (
    <group>
      <Player position={[0, 1.5, 9]} />

      {/* Floor — top surface at y = 0 */}
      <Platform position={[0, -0.5, 0]} size={[16, 1, 26]} />

      {/* The goal sits on a 3.6 m tower: higher than a ~3.3 m jump */}
      <Platform position={[0, 1.55, -11]} size={[8, 3.1, 4]} color="#6b4423" />
      <Goal position={[0, 3.6, -11]} size={[8, 1, 4]} />
      <Sign position={[0, 7, -11]}>{'Too high to jump (4.1 m)!\nPush or carry a box here as a step.'}</Sign>

      {/* Light box: 8 kg — can be pushed easily or carried with E */}
      <RigidBody position={[4, 0.6, 2]} colliders="cuboid" mass={8} friction={0.6} name="lightBox">
        <Box args={[1.2, 1.2, 1.2]} castShadow><meshStandardMaterial color="#FEDD00" /></Box>
      </RigidBody>
      <Sign position={[4, 2.2, 3.5]} size={0.4}>{'8 kg\nsmall m → big a'}</Sign>

      {/* Heavy box: 150 kg — far too heavy to lift, very hard to push */}
      <RigidBody position={[-4, 1, 2]} colliders="cuboid" mass={150} friction={0.8}>
        <Box args={[2, 2, 2]} castShadow><meshStandardMaterial color="#333" /></Box>
      </RigidBody>
      <Sign position={[-4, 3, 3.5]} size={0.4}>{'150 kg\nbig m → small a'}</Sign>

      <Sign position={[0, 3.5, 5]} color="#FEDD00">{'F = m · a'}</Sign>
    </group>
  );
}
