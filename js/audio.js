(function (global) {
  "use strict";

  class StrobeAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          this.ctx = new AudioCtx();
        } catch (_err) {
          return null;
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
    }

    toggleMute() {
      this.muted = !this.muted;
      if (!this.muted) {
        this.ensureContext();
      }
      return this.muted;
    }

    playTone(freq, duration, type, gainVal, endFreq) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playStrobeTick(accent) {
      this.playTone(accent ? 760 : 520, 0.055, "triangle", accent ? 0.045 : 0.025, 280);
    }

    playStrobeFreeze() {
      this.playTone(980, 0.24, "sine", 0.11, 240);
      this.playTone(490, 0.28, "triangle", 0.07, 160);
    }

    playLantern(combo) {
      const pitch = 520 + Math.min(combo, 10) * 45;
      this.playTone(pitch, 0.14, "sine", 0.085, pitch * 1.25);
    }

    playPrism() {
      this.playTone(660, 0.18, "triangle", 0.09, 1320);
      setTimeout(() => {
        this.playTone(990, 0.22, "sine", 0.08, 1480);
      }, 65);
    }

    playHit() {
      this.playTone(170, 0.26, "sawtooth", 0.12, 55);
    }

    playGameOver() {
      this.playTone(260, 0.3, "triangle", 0.1, 130);
      setTimeout(() => {
        this.playTone(175, 0.42, "sawtooth", 0.09, 65);
      }, 160);
    }
  }

  global.GondolaNS = global.GondolaNS || {};
  global.GondolaNS.StrobeAudio = StrobeAudio;
})(window);
