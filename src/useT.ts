import { useCallback } from 'react';
import { useGameStore } from './store/gameStore';
import { getTranslation } from './i18n';

/** Returns a translate function bound to the current language. */
export function useT() {
  const language = useGameStore(s => s.language);
  return useCallback((key: string) => getTranslation(language, key), [language]);
}
