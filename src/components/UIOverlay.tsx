import { useEffect, useState } from 'react';
import { Pause, Play, HelpCircle, RotateCcw, Home, List, Sparkles } from 'lucide-react';
import { audioManager } from '../audio/AudioManager';
import { useGameStore } from '../store/gameStore';
import { useT } from '../useT';
import TelemetryHUD from './TelemetryHUD';
import TextbookBadge from './TextbookBadge';

const click = () => { audioManager.init(); audioManager.playUIClick(); };

export default function UIOverlay() {
  const t = useT();
  const currentLevel = useGameStore(s => s.currentLevel);
  const paused = useGameStore(s => s.paused);
  const goal = useGameStore(s => s.levelGoalReached);
  const setPaused = useGameStore(s => s.setPaused);
  const restartLevel = useGameStore(s => s.restartLevel);
  const setScreen = useGameStore(s => s.setScreen);
  const [showHint, setShowHint] = useState(false);
  const [intro, setIntro] = useState(true);
  const graphics = useGameStore(s => s.graphics);
  const setGraphics = useGameStore(s => s.setGraphics);
  useEffect(() => { const id = setTimeout(() => setIntro(false), 2800); return () => clearTimeout(id); }, []);
  // Start collapsed on small screens so the 3D view stays visible; tap the card to expand.
  const [collapsed, setCollapsed] = useState(() => typeof window !== 'undefined' && window.innerWidth < 600);

  const isSandbox = currentLevel === 'sandbox';
  const prefix = isSandbox ? 'sandbox' : `level${currentLevel}`;
  const title = isSandbox ? t('sandboxMode') : t(`${prefix}Title`);

  return (
    <div className="ui-overlay">
      <div className="hud-top-right">
        <button className="btn icon-btn" aria-label={t('pause')} onClick={() => { click(); setPaused(!paused); }}>
          {paused ? <Play size={22} /> : <Pause size={22} />}
        </button>
        <button className="btn icon-btn" aria-label={t('hint')} onClick={() => { click(); setShowHint(!showHint); }}>
          <HelpCircle size={22} />
        </button>
        <button className="btn icon-btn" aria-label={t('restart')} onClick={() => { click(); restartLevel(); }}>
          <RotateCcw size={22} />
        </button>
      </div>

      <div className="level-info" onClick={() => setCollapsed(!collapsed)}>
        <h1>{title}</h1>
        {typeof currentLevel === 'number' && <TextbookBadge level={currentLevel} compact={collapsed} />}
        {!collapsed && <p>{t(isSandbox ? 'sandboxDesc' : `${prefix}Desc`)}</p>}
        {!collapsed && showHint && (
          <div className="hint">💡 {t('hint')}: {t(isSandbox ? 'sandboxHint' : `${prefix}Hint`)}</div>
        )}
        {!collapsed && <div className="controls-line">{t('controlsHelp')}</div>}
      </div>

      {intro && (
        <div className="level-intro" onClick={() => setIntro(false)}>
          <div className="bars top" /><div className="bars bottom" />
          <div className="intro-card">
            <div className="intro-kicker">{isSandbox ? '🧪' : `${t('levelWord')} ${currentLevel}`}</div>
            <div className="intro-title">{title.replace(/^\d+\.\s*/, '')}</div>
            {typeof currentLevel === 'number' && <TextbookBadge level={currentLevel} />}
          </div>
        </div>
      )}

      {goal && !isSandbox && <div className="goal-banner">{t('goalReached')}</div>}

      <TelemetryHUD />

      {paused && (
        <div className="modal-backdrop">
          <div className="panel" style={{ borderTopColor: 'var(--ethiopia-yellow)' }}>
            <h2>{t('paused')}</h2>
            <div className="menu-buttons">
              <button className="btn btn-lg" onClick={() => { click(); setPaused(false); }}><Play size={18} /> {t('resume')}</button>
              <button className="btn btn-lg btn-yellow" onClick={() => { click(); restartLevel(); }}><RotateCcw size={18} /> {t('restart')}</button>
              <button className="btn btn-lg btn-grey" onClick={() => { click(); setScreen('levelSelect'); }}><List size={18} /> {t('levelSelect')}</button>
              <button className="btn btn-lg btn-grey" onClick={() => { click(); setScreen('menu'); }}><Home size={18} /> {t('mainMenu')}</button>
              <button className="btn btn-grey" onClick={() => { click(); setGraphics(graphics === 'epic' ? 'fast' : 'epic'); }}>
                <Sparkles size={16} /> {graphics === 'epic' ? 'Graphics: Epic' : 'Graphics: Fast'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
