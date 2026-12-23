import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { PREFS_KEY } from './storage';
import { sound } from './sound';

export interface Prefs {
  sound: boolean;
  music: boolean;
  volume: number;
  reducedMotion: boolean;
  highContrast: boolean;
  largeText: boolean;
  xlargeText: boolean;
  extendedTimers: boolean;
}

const DEFAULT_PREFS: Prefs = {
  sound: true,
  music: true,
  volume: 0.75,
  reducedMotion: false,
  highContrast: false,
  largeText: false,
  xlargeText: false,
  extendedTimers: false,
};

function loadPrefs(): Prefs {
  try {
    const stored = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return { ...DEFAULT_PREFS, reducedMotion: prefersReduced ? true : false, ...stored };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

interface PrefsContextValue {
  prefs: Prefs;
  setPref: <K extends keyof Prefs>(key: K, value: Prefs[K]) => void;
  resetPrefs: () => void;
}

const PrefsContext = createContext<PrefsContextValue>({
  prefs: DEFAULT_PREFS,
  setPref: () => undefined,
  resetPrefs: () => undefined,
});

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
    const root = document.documentElement;
    root.dataset.reducedMotion = String(prefs.reducedMotion);
    root.dataset.contrast = prefs.highContrast ? 'high' : 'normal';
    root.dataset.text = prefs.xlargeText ? 'xlarge' : prefs.largeText ? 'large' : 'normal';
    sound.setEnabled(prefs.sound);
    sound.setMusicEnabled(prefs.music);
    sound.setVolume(prefs.volume);
    if (prefs.music) sound.preloadBackgroundMusic();
  }, [prefs]);

  // Browsers only allow audio after a user gesture: unlock on the first interaction.
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const setPref = useCallback(<K extends keyof Prefs>(key: K, value: Prefs[K]) => {
    setPrefs((p) => ({ ...p, [key]: value }));
  }, []);

  const resetPrefs = useCallback(() => setPrefs({ ...DEFAULT_PREFS }), []);

  return <PrefsContext.Provider value={{ prefs, setPref, resetPrefs }}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsContextValue {
  return useContext(PrefsContext);
}

/** Applies the user's "extended timers" accessibility preference to a timer length. */
export function timerWithPrefs(seconds: number, prefs: Prefs): number {
  return prefs.extendedTimers ? Math.min(300, Math.round(seconds * 1.5)) : seconds;
}
