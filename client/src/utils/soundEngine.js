// Lightweight Web Audio API sound synthesizer for HackSphere UI feedback
// Respects autoplay policies (starts strictly on user gesture) and prevents overlapping sounds.

const STORAGE_ENABLED_KEY = 'hacksphere_sound_enabled';
const STORAGE_VOLUME_KEY = 'hacksphere_sound_volume';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.activeNodes = [];
    this.lastPlayedAt = new Map();
    this.enabled = this.loadEnabledPreference();
    this.volume = this.loadVolumePreference();
  }

  loadEnabledPreference() {
    try {
      const raw = localStorage.getItem(STORAGE_ENABLED_KEY);
      if (raw === null) return false; // Default OFF until user explicitly enables sound
      return raw === 'true';
    } catch {
      return false;
    }
  }

  loadVolumePreference() {
    try {
      const raw = parseFloat(localStorage.getItem(STORAGE_VOLUME_KEY));
      if (!Number.isFinite(raw)) return 0.25; // Comfortable low default volume
      return Math.min(1, Math.max(0.05, raw));
    } catch {
      return 0.25;
    }
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
    try {
      localStorage.setItem(STORAGE_ENABLED_KEY, String(this.enabled));
    } catch {
      // ignore storage errors
    }
    if (this.enabled) {
      this.unlockFromUserGesture();
    } else {
      this.stopAll();
    }
    return this.enabled;
  }

  setVolume(val) {
    const num = Math.min(1, Math.max(0.05, Number(val) || 0.25));
    this.volume = num;
    try {
      localStorage.setItem(STORAGE_VOLUME_KEY, String(num));
    } catch {
      // ignore storage errors
    }
    return this.volume;
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  unlockFromUserGesture() {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    return true;
  }

  stopAll() {
    for (const item of this.activeNodes) {
      try {
        item.gain.gain.cancelScheduledValues(0);
        item.gain.gain.setValueAtTime(0.0001, this.ctx?.currentTime || 0);
        item.osc.stop();
      } catch {
        // node may already have stopped
      }
    }
    this.activeNodes = [];
  }

  scheduleTone({ freqStart, freqEnd, durationMs, type = 'sine', gainScale = 1, delayMs = 0 }) {
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime + delayMs / 1000;
    const dur = durationMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const peakGain = Math.max(0.001, Math.min(0.32, this.volume * 0.28 * gainScale));

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.015, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + dur + 0.01);

    const entry = { osc, gain };
    this.activeNodes.push(entry);
    osc.onended = () => {
      this.activeNodes = this.activeNodes.filter((n) => n !== entry);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
  }

  play(cue, { fromUserGesture = true } = {}) {
    if (!this.enabled) return;

    // Respect browser autoplay: only initialize AudioContext after a user interaction
    if (fromUserGesture) {
      this.unlockFromUserGesture();
    } else if (!this.unlocked) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      if (!fromUserGesture) return;
      ctx.resume().catch(() => {});
    }

    // Cooldown debounce per cue + prevent overlapping sounds
    const nowMs = performance.now();
    const last = this.lastPlayedAt.get(cue);
    if (last !== undefined && nowMs - last < 45) return;
    this.lastPlayedAt.set(cue, nowMs);

    this.stopAll();

    switch (cue) {
      case 'navClick':
        this.scheduleTone({ freqStart: 780, freqEnd: 960, durationMs: 55, type: 'sine', gainScale: 0.7 });
        break;
      case 'buttonClick':
        this.scheduleTone({ freqStart: 540, freqEnd: 410, durationMs: 50, type: 'triangle', gainScale: 0.65 });
        break;
      case 'toggle':
        this.scheduleTone({ freqStart: 920, freqEnd: 620, durationMs: 42, type: 'triangle', gainScale: 0.6 });
        this.scheduleTone({ freqStart: 480, freqEnd: 720, durationMs: 45, type: 'sine', gainScale: 0.55, delayMs: 28 });
        break;
      case 'pageTransition':
        this.scheduleTone({ freqStart: 320, freqEnd: 560, durationMs: 180, type: 'sine', gainScale: 0.5 });
        break;
      case 'bookmark':
        this.scheduleTone({ freqStart: 523.25, freqEnd: 783.99, durationMs: 120, type: 'sine', gainScale: 0.9 });
        this.scheduleTone({ freqStart: 1046.5, freqEnd: 1174.66, durationMs: 110, type: 'sine', gainScale: 0.65, delayMs: 55 });
        break;
      case 'bookmarkRemove':
        this.scheduleTone({ freqStart: 720, freqEnd: 420, durationMs: 115, type: 'sine', gainScale: 0.7 });
        break;
      case 'loginSuccess':
        this.scheduleTone({ freqStart: 523.25, durationMs: 95, type: 'sine', gainScale: 0.8 });
        this.scheduleTone({ freqStart: 659.25, durationMs: 95, type: 'sine', gainScale: 0.85, delayMs: 70 });
        this.scheduleTone({ freqStart: 783.99, durationMs: 160, type: 'sine', gainScale: 0.9, delayMs: 140 });
        break;
      case 'error':
        this.scheduleTone({ freqStart: 310, freqEnd: 220, durationMs: 180, type: 'triangle', gainScale: 0.75 });
        break;
      case 'registerRedirect':
        this.scheduleTone({ freqStart: 587.33, durationMs: 100, type: 'sine', gainScale: 0.75 });
        this.scheduleTone({ freqStart: 880, durationMs: 150, type: 'sine', gainScale: 0.85, delayMs: 75 });
        break;
      case 'notification':
        this.scheduleTone({ freqStart: 880, durationMs: 90, type: 'sine', gainScale: 0.7 });
        this.scheduleTone({ freqStart: 1174.66, durationMs: 130, type: 'sine', gainScale: 0.65, delayMs: 75 });
        break;
      default:
        this.scheduleTone({ freqStart: 640, freqEnd: 720, durationMs: 60, type: 'sine', gainScale: 0.6 });
    }
  }
}

export const soundEngine = new SoundEngine();
