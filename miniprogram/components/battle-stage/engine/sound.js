/**
 * 零资源程序化 WebAudio 音效合成器（适配微信小程序 wx.createWebAudioContext 与浏览器 WebAudio）
 * - 马里奥 × 我的世界童趣清脆音效库：
 *   金币叮咚、水管穿梭、宝箱开箱琶音、超级无敌星连击和弦、木块工作台拼装卡扣声
 * - 老版本或 Node 测试环境自动静默降级，零异常抛出
 */

const PENTATONIC_SCALE = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.00, // A5
  1046.50, // C6
  1174.66, // D6
  1318.51, // E6
];

function createAudioContextSafe() {
  try {
    if (typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function') {
      return wx.createWebAudioContext();
    }
    const Ctor =
      (typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext)) ||
      null;
    if (Ctor) {
      return new Ctor();
    }
  } catch (err) {
    // 静默降级为无声模式
  }
  return null;
}

class SoundEngine {
  constructor(options = {}) {
    this._muted = Boolean(options.muted);
    this._ctx = null;
    this._destroyed = false;
    this._noiseBuffer = null;
  }

  _ensureContext() {
    if (this._destroyed || this._muted) return null;
    if (!this._ctx) {
      this._ctx = createAudioContextSafe();
    }
    if (!this._ctx) return null;
    try {
      if (this._ctx.state === 'suspended' && typeof this._ctx.resume === 'function') {
        this._ctx.resume();
      }
    } catch (err) {
      // ignore resume errors before user gesture
    }
    return this._ctx;
  }

  unlock() {
    this._ensureContext();
  }

  setMuted(muted) {
    this._muted = Boolean(muted);
  }

  isMuted() {
    return this._muted;
  }

  _getNoiseBuffer(ctx) {
    if (this._noiseBuffer) return this._noiseBuffer;
    try {
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.floor(sampleRate * 0.14);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        // 快速衰减的木块脆响噪声包络
        const decay = 1 - i / length;
        data[i] = (Math.random() * 2 - 1) * decay * decay;
      }
      this._noiseBuffer = buffer;
      return buffer;
    } catch (err) {
      return null;
    }
  }

  _playTone(ctx, opts) {
    const {
      type = 'triangle',
      startFreq = 440,
      endFreq = startFreq,
      startTime = ctx.currentTime,
      duration = 0.1,
      peakGain = 0.15,
      attack = 0.008,
    } = opts;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, startFreq), startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(attack, duration * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  _playWoodNoise(ctx, now, filterFreq = 1450, peak = 0.11, dur = 0.11) {
    const noiseBuf = this._getNoiseBuffer(ctx);
    if (!noiseBuf || typeof ctx.createBufferSource !== 'function') return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, now);
      filter.Q.setValueAtTime(1.5, now);
      src.connect(filter);
      filter.connect(gain);
    } else {
      src.connect(gain);
    }
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.015);
  }

  /** 选弹锁定：清脆的积木机械卡扣声 */
  playAimLock() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: 980,
        endFreq: 1420,
        startTime: now,
        duration: 0.032,
        peakGain: 0.12,
        attack: 0.004,
      });
      this._playTone(ctx, {
        type: 'sine',
        startFreq: 1680,
        endFreq: 1960,
        startTime: now + 0.028,
        duration: 0.036,
        peakGain: 0.09,
        attack: 0.003,
      });
    } catch (err) {
      // safe no-op
    }
  }

  /** <1.2s 防盲猜枪膛轻卡壳：温和双咚，绝不刺耳 */
  playChamberWarn() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      this._playTone(ctx, {
        type: 'sine',
        startFreq: 270,
        endFreq: 215,
        startTime: now,
        duration: 0.075,
        peakGain: 0.14,
        attack: 0.006,
      });
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: 235,
        endFreq: 185,
        startTime: now + 0.095,
        duration: 0.085,
        peakGain: 0.12,
        attack: 0.006,
      });
    } catch (err) {
      // safe no-op
    }
  }

  /** 按学科定制玩具发射音效（含拼音熔炉专属火光叮当） */
  playFire(subject) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      if (subject === 'chinese') {
        // 彩弹啵唧弹出感
        this._playTone(ctx, {
          type: 'sine',
          startFreq: 260,
          endFreq: 690,
          startTime: now,
          duration: 0.09,
          peakGain: 0.16,
          attack: 0.005,
        });
        this._playTone(ctx, {
          type: 'triangle',
          startFreq: 640,
          endFreq: 420,
          startTime: now + 0.055,
          duration: 0.07,
          peakGain: 0.09,
          attack: 0.004,
        });
      } else if (subject === 'english') {
        // 声波信标清亮和弦脉冲
        this._playTone(ctx, {
          type: 'sine',
          startFreq: 587.33,
          endFreq: 880,
          startTime: now,
          duration: 0.13,
          peakGain: 0.13,
          attack: 0.008,
        });
        this._playTone(ctx, {
          type: 'triangle',
          startFreq: 880,
          endFreq: 1318.5,
          startTime: now + 0.02,
          duration: 0.12,
          peakGain: 0.08,
          attack: 0.008,
        });
      } else if (subject === 'pinyin') {
        // 拼音熔炉：温暖铁砧叮当 + 上升金火呼啸
        this._playTone(ctx, {
          type: 'triangle',
          startFreq: 380,
          endFreq: 960,
          startTime: now,
          duration: 0.11,
          peakGain: 0.14,
          attack: 0.005,
        });
        this._playTone(ctx, {
          type: 'sine',
          startFreq: 1174.66,
          endFreq: 1567.98,
          startTime: now + 0.02,
          duration: 0.13,
          peakGain: 0.11,
          attack: 0.004,
        });
      } else {
        // 数学积木能量炮：清脆弹簧咻-咔
        this._playTone(ctx, {
          type: 'triangle',
          startFreq: 560,
          endFreq: 190,
          startTime: now,
          duration: 0.11,
          peakGain: 0.17,
          attack: 0.004,
        });
        this._playTone(ctx, {
          type: 'sine',
          startFreq: 920,
          endFreq: 620,
          startTime: now,
          duration: 0.05,
          peakGain: 0.08,
          attack: 0.003,
        });
      }
    } catch (err) {
      // safe no-op
    }
  }

  /** 经典马里奥黄金金币叮咚：亮丽 B5 -> E6 双音符 */
  playCoinPop() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // B5 (987.77 Hz)
      this._playTone(ctx, {
        type: 'square',
        startFreq: 987.77,
        endFreq: 987.77,
        startTime: now,
        duration: 0.075,
        peakGain: 0.075,
        attack: 0.003,
      });
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: 987.77,
        endFreq: 987.77,
        startTime: now,
        duration: 0.08,
        peakGain: 0.11,
        attack: 0.003,
      });
      // E6 (1318.51 Hz) 晶莹尾音
      this._playTone(ctx, {
        type: 'square',
        startFreq: 1318.51,
        endFreq: 1318.51,
        startTime: now + 0.072,
        duration: 0.28,
        peakGain: 0.065,
        attack: 0.004,
      });
      this._playTone(ctx, {
        type: 'sine',
        startFreq: 1318.51,
        endFreq: 1324,
        startTime: now + 0.072,
        duration: 0.32,
        peakGain: 0.13,
        attack: 0.004,
      });
    } catch (err) {
      // safe no-op
    }
  }

  /** 绿色砖块水管穿梭：俏皮先降后升复古脉冲波 */
  playPipeWarp() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // 3 段下行复古“咻咻咻”
      const steps = [
        { t: 0.0, f1: 720, f2: 340 },
        { t: 0.065, f1: 580, f2: 260 },
        { t: 0.13, f1: 460, f2: 200 },
      ];
      for (let i = 0; i < steps.length; i++) {
        this._playTone(ctx, {
          type: 'square',
          startFreq: steps[i].f1,
          endFreq: steps[i].f2,
          startTime: now + steps[i].t,
          duration: 0.058,
          peakGain: 0.06,
          attack: 0.004,
        });
      }
      // 欢快跃出上扬和弦
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: 440,
        endFreq: 1046.5,
        startTime: now + 0.195,
        duration: 0.16,
        peakGain: 0.14,
        attack: 0.006,
      });
      this._playTone(ctx, {
        type: 'sine',
        startFreq: 1046.5,
        endFreq: 1318.51,
        startTime: now + 0.27,
        duration: 0.15,
        peakGain: 0.11,
        attack: 0.006,
      });
    } catch (err) {
      // safe no-op
    }
  }

  /** 关底城堡开宝箱：欢快 5 音胜利琶音 */
  playChestFanfare() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5]; // C5 E5 G5 B5 C6
      for (let i = 0; i < notes.length; i++) {
        const start = now + i * 0.072;
        const isLast = i === notes.length - 1;
        this._playTone(ctx, {
          type: 'triangle',
          startFreq: notes[i],
          endFreq: notes[i],
          startTime: start,
          duration: isLast ? 0.42 : 0.15,
          peakGain: isLast ? 0.16 : 0.125,
          attack: 0.006,
        });
        this._playTone(ctx, {
          type: 'sine',
          startFreq: notes[i] * 2,
          endFreq: notes[i] * 2,
          startTime: start + 0.008,
          duration: isLast ? 0.36 : 0.11,
          peakGain: isLast ? 0.07 : 0.045,
          attack: 0.006,
        });
      }
    } catch (err) {
      // safe no-op
    }
  }

  /** 超级连击无敌星和弦：streak >= 3 时奏响华丽大三和弦闪光 */
  playSuperStarHit(streak = 3) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const tier = Math.max(1, Math.floor(streak || 1));
      const baseChord =
        tier >= 3
          ? [659.25, 830.61, 987.77, 1318.51, 1567.98] // E5 G#5 B5 E6 G6 超级无敌星闪耀和弦
          : [587.33, 739.99, 880.0, 1174.66]; // D5 F#5 A5 D6 二连击明快和弦

      for (let i = 0; i < baseChord.length; i++) {
        const start = now + i * 0.042;
        const isLast = i === baseChord.length - 1;
        this._playTone(ctx, {
          type: i % 2 === 0 ? 'triangle' : 'sine',
          startFreq: baseChord[i],
          endFreq: baseChord[i] * 1.006,
          startTime: start,
          duration: isLast ? 0.36 : 0.2,
          peakGain: isLast ? 0.13 : 0.095,
          attack: 0.005,
        });
      }
      if (tier >= 3) {
        // 顶部细碎星光铃音
        this._playTone(ctx, {
          type: 'sine',
          startFreq: 2093.0,
          endFreq: 2637.02,
          startTime: now + 0.14,
          duration: 0.24,
          peakGain: 0.065,
          attack: 0.005,
        });
      }
    } catch (err) {
      // safe no-op
    }
  }

  /** 我的世界工作台 / 拼音积木块清脆拼插卡扣声 */
  playForgeSnap() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // 短促木块清脆撞击噪声
      this._playWoodNoise(ctx, now, 1850, 0.1, 0.055);
      // 温暖清脆木鱼双响
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: 520,
        endFreq: 390,
        startTime: now,
        duration: 0.042,
        peakGain: 0.14,
        attack: 0.002,
      });
      this._playTone(ctx, {
        type: 'sine',
        startFreq: 1046.5,
        endFreq: 1174.66,
        startTime: now + 0.025,
        duration: 0.055,
        peakGain: 0.09,
        attack: 0.003,
      });
    } catch (err) {
      // safe no-op
    }
  }

  /** 命中成功：清脆木质积木碎裂 + 连击升调五声奖赏铃音（streak >= 3 自动叠加无敌星和弦） */
  playHitSuccess(streak = 0) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      // 1) 轻巧积木爆碎质感（短促滤波噪声 + 双木块敲击）
      this._playWoodNoise(ctx, now, 1450, 0.11, 0.11);

      // 木块脆响两连击
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: 420,
        endFreq: 310,
        startTime: now,
        duration: 0.055,
        peakGain: 0.14,
        attack: 0.003,
      });
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: 590,
        endFreq: 470,
        startTime: now + 0.032,
        duration: 0.055,
        peakGain: 0.12,
        attack: 0.003,
      });

      // 2) 连击升调五声叮咚
      const safeStreak = Math.max(0, Math.floor(streak || 0));
      const idx = Math.max(0, Math.min(PENTATONIC_SCALE.length - 2, safeStreak));
      const rootFreq = PENTATONIC_SCALE[idx];
      const nextFreq = PENTATONIC_SCALE[idx + 1];

      this._playTone(ctx, {
        type: 'sine',
        startFreq: rootFreq,
        endFreq: rootFreq,
        startTime: now + 0.06,
        duration: 0.18,
        peakGain: 0.16,
        attack: 0.008,
      });
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: nextFreq,
        endFreq: nextFreq * 1.005,
        startTime: now + 0.14,
        duration: 0.24,
        peakGain: 0.14,
        attack: 0.008,
      });

      if (safeStreak >= 3) {
        this.playSuperStarHit(safeStreak);
      }
    } catch (err) {
      // safe no-op
    }
  }

  /** 一错跳弹：卡通金属弹簧 Boing + 护目镜蓝色线索雷达扫描嗡鸣 */
  playRicochet() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      // 卡通弹开 Boing
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(390, now + 0.17);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.25);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);

      // 轻柔雷达扫描嗡鸣
      this._playTone(ctx, {
        type: 'sine',
        startFreq: 460,
        endFreq: 760,
        startTime: now + 0.28,
        duration: 0.34,
        peakGain: 0.075,
        attack: 0.04,
      });
      this._playTone(ctx, {
        type: 'sine',
        startFreq: 690,
        endFreq: 980,
        startTime: now + 0.33,
        duration: 0.28,
        peakGain: 0.045,
        attack: 0.04,
      });
    } catch (err) {
      // safe no-op
    }
  }

  /** 二错企鹅队友登场：欢快小哨音 + 活力双连啵 */
  playAllyDemo() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      // 欢快滑音小哨子
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.11);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.2);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.13, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);

      // 活力双连啵
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: 480,
        endFreq: 720,
        startTime: now + 0.24,
        duration: 0.075,
        peakGain: 0.13,
        attack: 0.005,
      });
      this._playTone(ctx, {
        type: 'triangle',
        startFreq: 640,
        endFreq: 960,
        startTime: now + 0.33,
        duration: 0.085,
        peakGain: 0.14,
        attack: 0.005,
      });
    } catch (err) {
      // safe no-op
    }
  }

  /** 段末/通关欢呼：温暖四音庆祝琶音 */
  playVictory() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        const start = now + i * 0.095;
        const isLast = i === notes.length - 1;
        this._playTone(ctx, {
          type: 'triangle',
          startFreq: notes[i],
          endFreq: notes[i],
          startTime: start,
          duration: isLast ? 0.42 : 0.18,
          peakGain: isLast ? 0.16 : 0.13,
          attack: 0.01,
        });
        this._playTone(ctx, {
          type: 'sine',
          startFreq: notes[i] * 2,
          endFreq: notes[i] * 2,
          startTime: start + 0.01,
          duration: isLast ? 0.36 : 0.12,
          peakGain: 0.05,
          attack: 0.01,
        });
      }
    } catch (err) {
      // safe no-op
    }
  }

  destroy() {
    this._destroyed = true;
    this._noiseBuffer = null;
    if (this._ctx) {
      try {
        if (typeof this._ctx.close === 'function') {
          this._ctx.close();
        }
      } catch (err) {
        // ignore close error
      }
      this._ctx = null;
    }
  }
}

module.exports = {
  SoundEngine,
};
