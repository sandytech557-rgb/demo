import React, { createContext, useCallback, useContext } from 'react';
import { soundEngine } from '../utils/soundEngine';

const SoundContext = createContext(null);

export function SoundProvider({ children }) {
  const toggleSound = useCallback(() => {
    soundEngine.setEnabled(false);
    return false;
  }, []);

  const setSoundEnabled = useCallback(() => {
    soundEngine.setEnabled(false);
  }, []);

  const setVolume = useCallback(() => {}, []);

  const playSound = useCallback(() => {}, []);

  return (
    <SoundContext.Provider
      value={{
        soundEnabled: false,
        volume: 0,
        hasInteracted: false,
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
      volume: 0,
      hasInteracted: false,
      toggleSound: () => false,
      setSoundEnabled: () => {},
      setVolume: () => {},
      playSound: () => {},
    };
  }
  return ctx;
}
