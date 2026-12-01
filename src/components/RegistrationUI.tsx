import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { audioManager } from '../audio/AudioManager';
import { useT } from '../useT';

export default function RegistrationUI() {
  const t = useT();
  const setUsername = useGameStore(s => s.setUsername);
  const username = useGameStore(s => s.username);
  const [name, setName] = useState(username || '');
  const clean = name.trim().replace(/\s+/g, ' ');
  const valid = clean.length >= 3 && clean.length <= 16;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    audioManager.init();
    audioManager.playUIClick();
    setUsername(clean);
  };

  return (
    <div className="screen">
      <div className="panel" style={{ maxWidth: 420 }}>
        <div className="flag-stripe" />
        <h2>{t('welcomePlayer')}</h2>
        <p className="muted" style={{ marginBottom: 24 }}>{t('enterUsernameDesc')}</p>
        <form onSubmit={submit} className="menu-buttons">
          <input className="text-input" value={name} onChange={(e) => setName(e.target.value)}
            placeholder={t('usernamePlaceholder')} maxLength={16} autoFocus aria-label={t('usernamePlaceholder')} />
          <button type="submit" className="btn btn-lg btn-yellow" disabled={!valid}>{t('register')}</button>
        </form>
      </div>
    </div>
  );
}
