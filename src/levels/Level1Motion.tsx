// Grade 9 · Unit 3 — Motion in a Straight Line (distance, speed, velocity, d = v·t)
import Player from '../components/Player';
import { Platform, Goal, DistanceMarkers, Sign, FloorText } from './common';

export default function Level1Motion() {
  return (
    <group>
      <Player position={[0, 1.5, 8]} />

      {/* Track part A: z = 10 … -22 (top surface at y = 0) */}
      <Platform position={[0, -0.5, -6]} size={[4, 1, 32]} />
      <Platform position={[0, -0.49, 8]} size={[4, 1, 4]} color="#FEDD00" />
      <DistanceMarkers from={6} to={-22} step={5} />
      <Sign position={[0, 3.2, 2]}>{'Walk ≈ 6 m/s   ·   Sprint (Shift) ≈ 11 m/s\nspeed = distance ÷ time'}</Sign>

      {/* 12 m gap — only a sprinting jump covers it: d = v·t, t ≈ 1.6 s in the air */}
      <Sign position={[0, 3, -20]} color="#FEDD00">{'12 m GAP!\nwalk: 6 m/s × 1.6 s ≈ 10 m\nsprint: 11 m/s × 1.6 s ≈ 18 m'}</Sign>
      <FloorText position={[0, 0.02, -21]} color="#EF3340" size={0.6}>SPRINT + JUMP</FloorText>

      {/* Track part B */}
      <Platform position={[0, -0.5, -38]} size={[4, 1, 8]} />
      <Goal position={[0, -0.5, -45]} size={[6, 1, 6]} />
    </group>
  );
}
