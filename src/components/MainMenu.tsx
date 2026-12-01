import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { audioManager } from '../audio/AudioManager';
import { useGameStore, highestUnlocked } from '../store/gameStore';
import { useT } from '../useT';
import type { Language } from '../i18n';

const LANGS: { code: Language; label: string }[] = [
  { code: 'en', label: 'EN' }, { code: 'am', label: 'አማ' }, { code: 'om', label: 'OM' }, { code: 'ti', label: 'ትግ' },
];

export default function MainMenu() {
  const t = useT();
  const setScreen = useGameStore(s => s.setScreen);
  const startLevel = useGameStore(s => s.startLevel);
  const unlocked = useGameStore(s => s.unlockedLevels);
  const username = useGameStore(s => s.username);
  const language = useGameStore(s => s.language);
  const setLanguage = useGameStore(s => s.setLanguage);
  const [muted, setMuted] = useState(audioManager.muted);

  useEffect(() => {
    audioManager.init();
    audioManager.playMainMenuMusic();
    return () => audioManager.stopMainMenuMusic();
  }, []);

  const click = () => { audioManager.init(); audioManager.playUIClick(); };

  return (
    <div className="screen">
      <div className="top-right-row">
        <button className="btn small-btn btn-grey" aria-label="sound" onClick={() => { audioManager.setMuted(!muted); setMuted(!muted); }}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        {LANGS.map(l => (
          <button key={l.code} className={`btn small-btn ${language === l.code ? '' : 'btn-grey'}`}
            onClick={() => { click(); setLanguage(l.code); }}>{l.label}</button>
        ))}
      </div>

      <div style={{ textAlign: 'center' }}>
        <div className="flag-stripe" />
        <h1 className="game-title">{t('title')}</h1>
        <p className="game-subtitle">{t('subtitle')}</p>
        {username && <p className="welcome">👋 {username}</p>}

        <div className="menu-buttons">
          <button className="btn btn-lg" onClick={() => { click(); startLevel(highestUnlocked(unlocked)); }}>
            {t('playGame')} — {t('levelWord')} {highestUnlocked(unlocked)}
          </button>
          <button className="btn btn-lg btn-yellow" onClick={() => { click(); setScreen('levelSelect'); }}>{t('levelSelect')}</button>
          <button className="btn btn-lg btn-red" onClick={() => { click(); setScreen('leaderboard'); }}>{t('leaderboard')}</button>
          <button className="btn btn-link" onClick={() => { click(); setScreen('register'); }}>{t('changeName')}</button>
        </div>
      </div>
    </div>
  );
}
