import { Lock } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { audioManager } from '../audio/AudioManager';
import { LEVELS } from '../levels/levelData';
import { useT } from '../useT';

export default function LevelSelect() {
  const t = useT();
  const setScreen = useGameStore(s => s.setScreen);
  const startLevel = useGameStore(s => s.startLevel);
  const unlocked = useGameStore(s => s.unlockedLevels);
  const highScores = useGameStore(s => s.highScores);
  const click = () => { audioManager.init(); audioManager.playUIClick(); };

  return (
    <div className="screen scroll">
      <h1 className="screen-title">{t('selectLevel')}</h1>
      <div className="level-grid">
        {LEVELS.map(info => {
          const open = unlocked.includes(info.id);
          const score = highScores[info.id];
          return (
            <button key={info.id} className={`level-card ${open ? '' : 'locked'}`} disabled={!open}
              onClick={() => { click(); startLevel(info.id); }}>
              <div className="level-card-title">{open ? t(`level${info.id}Title`) : <><Lock size={16} /> {info.id}</>}</div>
              <div className="level-card-unit">📘 {t('gradeWord')} {info.grade} · {t('unitWord')} {info.unit}: {t(info.unitTitle)}</div>
              {score && (
                <div className="level-card-score">
                  {'★'.repeat(score.stars)}{'☆'.repeat(3 - score.stars)} · ⏱ {score.time.toFixed(1)}s
                </div>
              )}
            </button>
          );
        })}
        <button className="level-card sandbox" onClick={() => { click(); startLevel('sandbox'); }}>
          <div className="level-card-title">🧪 {t('sandboxMode')}</div>
          <div className="level-card-unit">{t('sandboxDesc')}</div>
        </button>
      </div>
      <button className="btn btn-outline" style={{ marginTop: 30 }} onClick={() => { click(); setScreen('menu'); }}>
        {t('backToMenu')}
      </button>
    </div>
  );
}
