import { useGameStore } from '../store/gameStore';
import { audioManager } from '../audio/AudioManager';
import { LEVEL_COUNT } from '../levels/levelData';
import { useT } from '../useT';
import TextbookBadge from './TextbookBadge';

export default function ResultsUI() {
  const t = useT();
  const result = useGameStore(s => s.lastResult);
  const best = useGameStore(s => (result ? s.highScores[result.level] : undefined));
  const unlocked = useGameStore(s => s.unlockedLevels);
  const startLevel = useGameStore(s => s.startLevel);
  const setScreen = useGameStore(s => s.setScreen);
  if (!result) return null;

  const click = () => { audioManager.init(); audioManager.playUIClick(); };
  const next = result.level + 1;
  const canNext = next <= LEVEL_COUNT && unlocked.includes(next);
  const finishedGame = result.level === LEVEL_COUNT && result.quizCorrect;

  return (
    <div className="modal-backdrop">
      <div className="panel" style={{ borderTopColor: 'var(--ethiopia-green)' }}>
        <h2>{finishedGame ? `🏆 ${t('gameComplete')}` : t('levelComplete')}</h2>
        <TextbookBadge level={result.level} />
        <div className="stars">{'★'.repeat(result.stars)}<span className="dim">{'★'.repeat(3 - result.stars)}</span></div>
        <ul className="star-list">
          <li>★ {t('starFinish')}</li>
          <li className={result.quizCorrect ? '' : 'dim'}>{result.quizCorrect ? '★' : '☆'} {t('starQuiz')}</li>
          <li className={result.fast ? '' : 'dim'}>{result.fast ? '★' : '☆'} {t('starTime')}</li>
        </ul>
        <div className="result-time">{t('time')}: {result.time.toFixed(2)}s {result.newBest && <span className="new-best">{t('newBest')}</span>}</div>
        {best && <div className="muted">{t('bestTime')}: {best.time.toFixed(2)}s · {t('rating')}: {'★'.repeat(best.stars)}</div>}
        {!result.quizCorrect && <p className="warn">{t('retryToUnlock')}</p>}

        <div className="row-buttons">
          <button className="btn btn-grey" onClick={() => { click(); setScreen('menu'); }}>{t('mainMenu')}</button>
          <button className="btn btn-yellow" onClick={() => { click(); startLevel(result.level); }}>{t('tryAgain')}</button>
          {canNext && <button className="btn" onClick={() => { click(); startLevel(next); }}>{t('nextLevel')} →</button>}
          {finishedGame && <button className="btn btn-red" onClick={() => { click(); setScreen('leaderboard'); }}>{t('leaderboard')}</button>}
        </div>
      </div>
    </div>
  );
}
