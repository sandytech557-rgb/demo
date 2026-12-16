import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { soundEngine } from '../utils/soundEngine';

const SoundContext = createContext(null);

export function SoundProvider({ children }) {
  const [soundEnabled, setSoundEnabledState] = useState(() => soundEngine.enabled);
  const [volume, setVolumeState] = useState(() => soundEngine.volume);
  const [hasInteracted, setHasInteracted] = useState(false);

  // Track first user interaction globally so autoplay rules are respected strictly
  useEffect(() => {
    const onFirstGesture = () => {
      setHasInteracted(true);
      if (soundEngine.enabled) {
        soundEngine.unlockFromUserGesture();
      }
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, []);

  const toggleSound = useCallback(() => {
    const next = !soundEngine.enabled;
    soundEngine.setEnabled(next);
    setSoundEnabledState(next);
    if (next) {
      setHasInteracted(true);
      soundEngine.play('toggle', { fromUserGesture: true });
    }
    return next;
  }, []);

  const setSoundEnabled = useCallback((val) => {
    const next = soundEngine.setEnabled(Boolean(val));
    setSoundEnabledState(next);
    if (next) {
      setHasInteracted(true);
      soundEngine.play('toggle', { fromUserGesture: true });
    }
  }, []);

  const setVolume = useCallback((val) => {
    const next = soundEngine.setVolume(val);
    setVolumeState(next);
  }, []);

  const playSound = useCallback(
    (cue, options = { fromUserGesture: true }) => {
      soundEngine.play(cue, {
        fromUserGesture: options?.fromUserGesture ?? hasInteracted,
      });
    },
    [hasInteracted]
  );

  return (
    <SoundContext.Provider
      value={{
        soundEnabled,
        volume,
        hasInteracted,
        toggleSound,
        setSoundEnabled,
        setVolume,
        playSound,
      }}
    >
      {children}
    </SoundContext.Provider>
  );
}

export function useSound() {
  const ctx = useContext(SoundContext);
  if (!ctx) {
    return {
      soundEnabled: false,
      volume: 0.25,
      hasInteracted: false,
      toggleSound: () => false,
      setSoundEnabled: () => {},
      setVolume: () => {},
      playSound: () => {},
    };
  }
  return ctx;
}
