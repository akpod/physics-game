import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { audioManager } from '../audio/AudioManager';
import { useT } from '../useT';

interface Entry { name: string; time: number; stars: number; isUser?: boolean }

export default function LeaderboardUI() {
  const t = useT();
  const setScreen = useGameStore(s => s.setScreen);
  const username = useGameStore(s => s.username);
  const highScores = useGameStore(s => s.highScores);
  const [global, setGlobal] = useState<Entry[]>([]);
  const [status, setStatus] = useState<'loading' | 'ok' | 'offline'>('loading');

  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/leaderboard', { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: unknown) => {
        if (Array.isArray(data)) {
          setGlobal(data.filter((d): d is Entry =>
            d && typeof d.name === 'string' && typeof d.time === 'number' && typeof d.stars === 'number'));
        }
        setStatus('ok');
      })
      .catch((e: unknown) => { if ((e as Error)?.name !== 'AbortError') setStatus('offline'); });
    return () => ctrl.abort();
  }, []);

  const mine = useMemo<Entry>(() => {
    let time = 0, stars = 0;
    for (const s of Object.values(highScores)) { time += s.time; stars += s.stars; }
    return { name: username || 'You', time, stars, isUser: true };
  }, [highScores, username]);

  const rows = useMemo(() => {
    const list = global.filter(p => p.name !== mine.name);
    if (mine.stars > 0) list.push(mine);
    return list.sort((a, b) => b.stars - a.stars || a.time - b.time).slice(0, 15);
  }, [global, mine]);

  return (
    <div className="screen scroll">
      <div className="panel leaderboard" style={{ borderTopColor: 'var(--ethiopia-red)' }}>
        <h2>{t('globalLeaderboards')}</h2>
        {status === 'offline' && <p className="warn">{t('leaderboardOffline')}</p>}
        <div className="lb-row lb-head">
          <span>{t('rank')}</span><span>{t('usernameWord')}</span><span>{t('stars')}</span><span>{t('totalTime')}</span>
        </div>
        {status === 'loading' && <p className="muted">…</p>}
        {status !== 'loading' && rows.length === 0 && <p className="muted">{t('emptyLeaderboard')}</p>}
        {rows.map((p, i) => (
          <div key={`${p.name}-${i}`} className={`lb-row ${p.isUser ? 'me' : ''}`}>
            <span>#{i + 1}</span>
            <span className="lb-name">{p.name} {p.isUser ? t('youWord') : ''}</span>
            <span>★ {p.stars}</span>
            <span>{p.time > 0 ? `${p.time.toFixed(1)}s` : '—'}</span>
          </div>
        ))}
        <button className="btn btn-grey" style={{ marginTop: 24, width: '100%' }}
          onClick={() => { audioManager.init(); audioManager.playUIClick(); setScreen('menu'); }}>
          {t('backToMenu')}
        </button>
      </div>
    </div>
  );
}
