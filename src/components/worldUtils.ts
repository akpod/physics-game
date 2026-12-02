/** Direction of the low golden-hour sun (also used for the shadow-casting light). */
export const SUN_DIR: [number, number, number] = [80, 22, -100];

/** Small deterministic PRNG so the scenery is identical every time (and render stays pure). */
export function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
