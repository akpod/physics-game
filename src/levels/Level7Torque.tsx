// Grade 10 · Unit 3 — Elasticity and Static Equilibrium of Rigid Body (torque τ = F·d)
// also Grade 9 · Unit 5 — Simple Machines (the lever)
import { useEffect, useRef } from 'react';
import { Box, Cylinder } from '@react-three/drei';
import { RigidBody, CuboidCollider, useRevoluteJoint } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import Player from '../components/Player';
import { Platform, Goal, Sign, FloorText } from './common';

const PIVOT_Z = -1;
const PLANK_LEN = 14;
const TILT_LIMIT = 0.35; // rad ≈ 20°

function Seesaw() {
  const fulcrum = useRef<RapierRigidBody>(null!);
  const plank = useRef<RapierRigidBody>(null!);
  // Hinge around the X axis through the fulcrum.
  const joint = useRevoluteJoint(fulcrum, plank, [[0, 0, 0], [0, 0, 0], [1, 0, 0], [-TILT_LIMIT, TILT_LIMIT]]);
  useEffect(() => {
    // Make sure the tilt limits are applied (the plank must not spin all the way round).
    const id = setTimeout(() => joint.current?.setLimits(-TILT_LIMIT, TILT_LIMIT), 0);
    return () => clearTimeout(id);
  }, [joint]);
  // Stop posts under each end physically hold the plank at ±TILT_LIMIT.
  const STOP_D = 5;
  const stopTop = -0.3 - STOP_D * Math.tan(TILT_LIMIT);
  return (
    <group>
      <RigidBody ref={fulcrum} type="fixed" position={[0, -0.15, PIVOT_Z]} colliders={false}>
        <Cylinder args={[0.35, 0.35, 4.4, 16]} rotation={[0, 0, Math.PI / 2]}><meshStandardMaterial color="#555" /></Cylinder>
        <Box args={[0.6, 6, 0.6]} position={[-2.4, -3, 0]}><meshStandardMaterial color="#444" /></Box>
        <Box args={[0.6, 6, 0.6]} position={[2.4, -3, 0]}><meshStandardMaterial color="#444" /></Box>
      </RigidBody>
      <RigidBody ref={plank} position={[0, -0.15, PIVOT_Z]} colliders={false} angularDamping={1.5} canSleep={false}>
        <CuboidCollider args={[2, 0.15, PLANK_LEN / 2]} mass={30} friction={1.5} />
        <Box args={[4, 0.3, PLANK_LEN]} castShadow receiveShadow><meshStandardMaterial color="#FEDD00" /></Box>
        {/* metre marks measured from the pivot */}
        {[-6, -4, -2, 2, 4, 6].map(d => (
          <FloorText key={d} position={[1.5, 0.16, -d]} size={0.3} color="#333">{`${Math.abs(d)} m`}</FloorText>
        ))}
        <FloorText position={[0, 0.16, 0]} size={0.35} color="#EF3340">PIVOT</FloorText>
      </RigidBody>
      {[1, -1].map(side => (
        <RigidBody key={side} type="fixed" colliders="cuboid" position={[0, stopTop - 1.5, PIVOT_Z + side * STOP_D]}>
          <Box args={[1.2, 3, 0.6]}><meshStandardMaterial color="#555" /></Box>
        </RigidBody>
      ))}
    </group>
  );
}

function Sandbag({ position }: { position: [number, number, number] }) {
  return (
    <RigidBody position={position} colliders={false} userData={{ pickable: true, sandbag: true }}>
      <CuboidCollider args={[0.4, 0.3, 0.4]} mass={25} friction={1.2} />
      <Box args={[0.8, 0.6, 0.8]} castShadow><meshStandardMaterial color="#a0522d" /></Box>
    </RigidBody>
  );
}

export default function Level7Torque() {
  return (
    <group>
      <Player position={[0, 1.5, 10]} />
      {/* Start platform z = 12.4 … 6.4 (small gap so the plank end can swing freely) */}
      <Platform position={[0, -0.5, 9.4]} size={[8, 1, 6]} />
      <Sandbag position={[-3, 0.4, 10]} />
      <Sandbag position={[-3, 0.4, 8.5]} />
      <Sandbag position={[3, 0.4, 9]} />
      <Sign position={[0, 4.6, 5]}>{'τ = F × d   (you weigh 60 kg, each bag 25 kg)\nPut bags on the near end so the far end stays UP.'}</Sign>

      <Seesaw />

      {/* Goal top is 4 m up: too high from a level plank (jump ≈ 3.7 m), easy from the raised end (≈ +2.4 m) */}
      <Platform position={[0, 1.25, -10.5]} size={[6, 3.5, 4]} color="#6b4423" />
      <Goal position={[0, 3.5, -10.5]} size={[6, 1, 4]} />
      <Sign position={[0, 6.6, -10.5]} size={0.45}>{'Balanced when  m1 × d1 = m2 × d2'}</Sign>
    </group>
  );
}
