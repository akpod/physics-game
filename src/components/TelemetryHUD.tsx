import { useEffect, useRef } from 'react';
import { useTelemetryStore } from '../store/telemetryStore';
import { useGameStore } from '../store/gameStore';
import { useT } from '../useT';

// Updates the DOM directly (no React re-render at 60 FPS).
export default function TelemetryHUD() {
  const t = useT();
  const refs = {
    vel: useRef<HTMLSpanElement>(null),
    vy: useRef<HTMLSpanElement>(null),
    alt: useRef<HTMLSpanElement>(null),
    dir: useRef<HTMLSpanElement>(null),
    mu: useRef<HTMLSpanElement>(null),
    g: useRef<HTMLSpanElement>(null),
    time: useRef<HTMLSpanElement>(null),
  };

  useEffect(() => {
    const unsubT = useTelemetryStore.subscribe((s) => {
      if (refs.vel.current) refs.vel.current.textContent = s.velocity.toFixed(1);
      if (refs.vy.current) refs.vy.current.textContent = s.verticalVelocity.toFixed(1);
      if (refs.alt.current) refs.alt.current.textContent = s.height.toFixed(1);
      if (refs.dir.current) refs.dir.current.textContent = s.direction;
      if (refs.mu.current) refs.mu.current.textContent = s.friction === null ? '—' : s.friction.toFixed(1);
      if (refs.g.current) refs.g.current.textContent = s.gravity.toFixed(1);
    });
    const unsubG = useGameStore.subscribe((s) => {
      if (refs.time.current) refs.time.current.textContent = s.currentLevelTime.toFixed(1);
    });
    return () => { unsubT(); unsubG(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="telemetry-hud">
      <div className="telemetry-title">{t('playerStats')}</div>
      <div>⏱ <span ref={refs.time}>0.0</span> s</div>
      <div>v  : <span ref={refs.vel}>0.0</span> m/s</div>
      <div>vᵧ : <span ref={refs.vy}>0.0</span> m/s</div>
      <div>h  : <span ref={refs.alt}>0.0</span> m</div>
      <div>g  : <span ref={refs.g}>9.8</span> m/s²</div>
      <div>μ  : <span ref={refs.mu}>—</span></div>
      <div>{t('heading')}: <span ref={refs.dir}>N</span></div>
    </div>
  );
}
