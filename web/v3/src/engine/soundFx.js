/**
 * Pokopia V3 Cozy WebAudio Sound & Speech Synthesis Controller
 * - Warm wooden marimba/kalimba chimes, soft grass footsteps, Q-bounce pop, brick snap, camera shutter
 * - Supports English normal (0.95x) & slow (0.68x) Web Speech API playback + Chinese/Pinyin read-aloud
 */

export class PokopiaSound {
  constructor() {
    this.muted = false;
    this.ctx = null;
    this.masterGain = null;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, this.ctx.currentTime);
      comp.knee.setValueAtTime(18, this.ctx.currentTime);
      comp.ratio.setValueAtTime(4, this.ctx.currentTime);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(1.85, this.ctx.currentTime);
      gain.connect(comp);
      comp.connect(this.ctx.destination);
      this.masterGain = gain;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(m) {
    this.muted = Boolean(m);
  }

  _tone(freq, dur, type = 'sine', vol = 0.12, delay = 0, slideTo = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain || ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playStep() {
    this._tone(160 + Math.random() * 45, 0.055, 'triangle', 0.055, 0, 95);
  }

  playPop() {
    this._tone(380, 0.11, 'sine', 0.11, 0, 620);
  }

  playBrickSnap() {
    this._tone(280, 0.07, 'triangle', 0.14, 0, 520);
    this._tone(560, 0.09, 'sine', 0.08, 0.04, 740);
  }

  playSuccess() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this._tone(f, 0.22, 'triangle', 0.11, idx * 0.075);
    });
  }

  playSoftHint() {
    this._tone(340, 0.16, 'sine', 0.09, 0, 290);
    this._tone(290, 0.18, 'sine', 0.08, 0.13, 330);
  }

  playHeart() {
    this._tone(587.3, 0.14, 'sine', 0.10, 0, 880);
    this._tone(880, 0.18, 'triangle', 0.09, 0.09, 1174.6);
  }

  playShutter() {
    this._tone(1040, 0.045, 'triangle', 0.09, 0, 360);
    this._tone(680, 0.06, 'sine', 0.09, 0.055, 240);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 659.25, 1046.5];
    notes.forEach((f, i) => this._tone(f, 0.26, 'triangle', 0.13, i * 0.1));
  }

  _pickBestVoice(lang) {
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      if (!voices.length) return null;
      const prefix = lang.slice(0, 2).toLowerCase();
      const matched = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(prefix));
      if (!matched.length) return null;
      const preferredNames = prefix === 'zh'
        ? ['Tingting', 'Ting-Ting', 'Meijia', 'Google 普通话', 'Microsoft Xiaoxiao', 'Sinji']
        : ['Samantha', 'Daniel', 'Karen', 'Alex', 'Google US English', 'Microsoft Aria'];
      for (const kw of preferredNames) {
        const hit = matched.find((v) => v.name.includes(kw));
        if (hit) return hit;
      }
      return matched.find((v) => !v.localService) || matched[0];
    } catch (_e) {
      return null;
    }
  }

  speak(text, { lang = 'zh-CN', slow = false } = {}) {
    if (this.muted || !text || typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = lang;
      const bestVoice = this._pickBestVoice(lang);
      if (bestVoice) u.voice = bestVoice;
      u.volume = 1.0;
      u.rate = slow ? 0.72 : (lang.startsWith('en') ? 0.90 : 0.95);
      // Natural 1.0 pitch avoids macOS SpeechSynthesis formant hoarseness!
      u.pitch = 1.0;
      window.speechSynthesis.speak(u);
    } catch (_e) {}
  }
}
