import type { IntersectionEnterPayload } from '@react-three/rapier';

/** True when a sensor event was caused by the player's body. */
export const isPlayer = (p: IntersectionEnterPayload) => p.other.rigidBodyObject?.name === 'player';
