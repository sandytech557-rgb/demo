// UI tap & click sound feedback disabled across HACKYSY.
// Clears any previously saved browser preference so returning users remain muted.

const STORAGE_ENABLED_KEY = 'hacksphere_sound_enabled';
const STORAGE_VOLUME_KEY = 'hacksphere_sound_volume';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.activeNodes = [];
    this.enabled = false;
    this.volume = 0;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_ENABLED_KEY);
        localStorage.removeItem(STORAGE_VOLUME_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  setEnabled() {
    this.enabled = false;
    this.stopAll();
    return false;
  }

  setVolume() {
    this.volume = 0;
    return 0;
  }

  unlockFromUserGesture() {
    return false;
  }

  stopAll() {
    for (const item of this.activeNodes) {
      try {
        item.osc?.stop?.();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];
  }

  play() {
    // Intentionally silent: tap and UI sound effects are disabled.
  }
}

export const soundEngine = new SoundEngine();
