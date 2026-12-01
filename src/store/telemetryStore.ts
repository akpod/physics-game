import { create } from 'zustand';

interface TelemetryState {
  velocity: number;          // horizontal speed, m/s
  verticalVelocity: number;  // m/s
  height: number;            // m
  direction: string;
  friction: number | null;   // μ of the surface under the player (null = in the air)
  gravity: number;           // m/s² currently acting on the player
  x: number;
  z: number;
}

export const useTelemetryStore = create<TelemetryState>(() => ({
  velocity: 0,
  verticalVelocity: 0,
  height: 0,
  direction: 'N',
  friction: null,
  gravity: 9.81,
  x: 0,
  z: 0,
}));
