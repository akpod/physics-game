import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { audioManager } from '../audio/AudioManager';
import { getLevel } from '../levels/levelData';
import { useT } from '../useT';
import TextbookBadge from './TextbookBadge';

export default function QuizUI() {
  const t = useT();
  const currentLevel = useGameStore(s => s.currentLevel);
  const time = useGameStore(s => s.currentLevelTime);
  const submitQuiz = useGameStore(s => s.submitQuiz);
  const [selected, setSelected] = useState<number | null>(null);

  const info = typeof currentLevel === 'number' ? getLevel(currentLevel) : undefined;
  // Shuffle answer order once per quiz so the right answer isn't always in the same spot.
  const [order] = useState(() => {
    const idx = [0, 1, 2, 3];
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
  });

  if (!info) return null;
  const quiz = info.quiz;
  const correct = selected !== null && selected === quiz.answer;

  const choose = (i: number) => {
    if (selected !== null) return;
    audioManager.init();
    setSelected(i);
    if (i === quiz.answer) audioManager.playWinLevel(); else audioManager.playWrong();
  };

  return (
    <div className="modal-backdrop">
      <div className="panel quiz-panel" style={{ borderTopColor: 'var(--ethiopia-yellow)' }}>
        <h2>{t('quizTitle')}</h2>
        <TextbookBadge level={info.id} />
        <p className="muted">{t('time')}: {time.toFixed(1)}s · {t('quizDesc')}</p>
        <h3 className="quiz-question">{t(quiz.question)}</h3>

        <div className="quiz-grid">
          {order.map((i) => {
            let cls = 'btn quiz-option';
            if (selected !== null) {
              if (i === quiz.answer) cls += ' correct';
              else if (i === selected) cls += ' wrong';
              else cls += ' faded';
            }
            return (
              <button key={i} className={cls} onClick={() => choose(i)} disabled={selected !== null}>
                {t(quiz.options[i])}
              </button>
            );
          })}
        </div>

        {selected !== null && (
          <div className={`quiz-feedback ${correct ? 'ok' : 'bad'}`}>
            <strong>{correct ? `✅ ${t('correctWord')}` : `❌ ${t('wrongWord')}`}</strong>
            <p>{t(quiz.explain)}</p>
            <button className="btn btn-lg" onClick={() => { audioManager.playUIClick(); submitQuiz(correct); }}>
              {t('continueWord')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
