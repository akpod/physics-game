// Grade 11 · Unit 4 — Dynamics (friction, coefficient of friction μ)
import Player from '../components/Player';
import { Platform, Goal, Sign, FloorText } from './common';

// The player's own feet friction is handled by its controller (a ≤ μg), so these μ values are read
// from the surface under the player. Boxes and other bodies use Rapier's normal friction.
const MIN = 1; // Rapier CoefficientCombineRule.Min — ice stays slippery for everything

export default function Level4Friction() {
  return (
    <group>
      <Player position={[0, 1.5, 9]} />
      <Platform position={[0, -0.5, 9]} size={[12, 1, 6]} />
      <Sign position={[0, 3.4, 6]}>{'Choose a lane. Watch μ in the stats panel.\nf = μ · N'}</Sign>

      {/* Ice lane: μ ≈ 0 — you keep sliding (Newton's 1st law) and can hardly steer */}
      <Platform position={[-4, -0.5, 0]} size={[4, 1, 12]} color="#A5F2F3" friction={0} frictionCombineRule={MIN}>
        <FloorText position={[0, 0.52, 0]} color="#003344" size={0.7}>{'ICE  μ ≈ 0'}</FloorText>
      </Platform>

      {/* Sand lane: high μ — slow, but you stop instantly */}
      <Platform position={[4, -0.5, 0]} size={[4, 1, 12]} color="#D2B48C" friction={5}>
        <FloorText position={[0, 0.52, 0]} color="#3b2a10" size={0.7}>{'SAND  μ high'}</FloorText>
      </Platform>

      <Goal position={[0, -0.5, -9]} size={[12, 1, 6]} />
    </group>
  );
}
