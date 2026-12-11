/**
 * <battle-stage> 60fps Canvas 2D 战术积木射击剧场组件
 *
 * Properties:
 * - subject: 'chinese' | 'math' | 'english' | 'science'
 * - stepIndex: number (0-based)
 * - totalSteps: number
 * - equippedGear: { head, eyes, back, blaster }
 * - activeCharacter: 'duck' | 'capybara'
 * - command: BattleCanvasCommand | null  (通过 command.seq 递增触发)
 * - muted: boolean
 * - spriteManifest: Record<string, Image> | null
 *
 * Events:
 * - bind:animcomplete -> e.detail = { seq: number, type: BattleCanvasCommandType }
 */

const { SUBJECT_META, MISSION_SUBJECTS } = require('../../types/constants');
const { SoundEngine } = require('./engine/sound');
const { BattleStageRenderer } = require('./engine/renderer');

const AUTO_SPRITE_PATHS = Object.freeze({
  bgChinese: '/assets/art/scenes3d/scene_chinese_forest_3d.png',
  bgMath: '/assets/art/scenes3d/scene_math_workshop_3d.png',
  bgEnglish: '/assets/art/scenes3d/scene_english_station_3d.png',
  bgPinyin: '/assets/art/scenes3d/scene_pinyin_forge_3d.png',
  bgScience: '/assets/art/scenes3d/scene_chemistry_lab_3d.png',
  duckIdle: '/assets/art/lego/lego_duck_aim.png',
  duckAim: '/assets/art/lego/lego_duck_aim.png',
  duckCheer: '/assets/art/lego/lego_duck_cheer.png',
  duckOops: '/assets/art/lego/lego_duck_oops.png',
  capybaraIdle: '/assets/art/lego/lego_capybara_aim.png',
  capybaraAim: '/assets/art/lego/lego_capybara_aim.png',
  capybaraCheer: '/assets/art/lego/lego_capybara_cheer.png',
  capybaraOops: '/assets/art/lego/lego_capybara_oops.png',
  penguin: '/assets/art/lego/lego_penguin_ally.png',
  propQuestionBlock: '/assets/art/scenes3d/prop_question_block_3d.png',
  propGreenPipe: '/assets/art/scenes3d/prop_green_pipe_3d.png',
  propTreasureChest: '/assets/art/scenes3d/prop_treasure_chest_3d.png',
  propSlimeShield: '/assets/art/scenes3d/prop_slime_shield_3d.png',
});

function getWorldName(subject) {
  const meta = SUBJECT_META[subject] || SUBJECT_META.math;
  return meta.worldName;
}

function getSafePixelRatio() {
  try {
    if (typeof wx !== 'undefined') {
      if (typeof wx.getWindowInfo === 'function') {
        const info = wx.getWindowInfo();
        if (info && info.pixelRatio) return Math.min(2.5, Math.max(1, info.pixelRatio));
      }
      if (typeof wx.getSystemInfoSync === 'function') {
        const sys = wx.getSystemInfoSync();
        if (sys && sys.pixelRatio) return Math.min(2.5, Math.max(1, sys.pixelRatio));
      }
    }
  } catch (err) {
    // ignore fallback
  }
  return 2;
}

Component({
  properties: {
    subject: {
      type: String,
      value: 'math',
    },
    stepIndex: {
      type: Number,
      value: 0,
    },
    totalSteps: {
      type: Number,
      value: 5,
    },
    equippedGear: {
      type: Object,
      value: {
        head: 'explorer_helmet',
        eyes: null,
        back: null,
        blaster: 'color_toy_blaster',
      },
    },
    activeCharacter: {
      type: String,
      value: 'duck',
    },
    command: {
      type: Object,
      value: null,
    },
    muted: {
      type: Boolean,
      value: false,
    },
    spriteManifest: {
      type: Object,
      value: null,
    },
  },

  data: {
    worldName: '积木工坊',
    displayStep: 1,
    safeTotalSteps: 5,
    statusPillText: '',
    statusPillTone: 'neutral',
  },

  observers: {
    subject(val) {
      const safe = MISSION_SUBJECTS.includes(val) ? val : 'math';
      this.setData({ worldName: getWorldName(safe) });
      if (this._renderer) {
        this._renderer.setSubject(safe);
      }
    },

    'stepIndex, totalSteps'(stepIndex, totalSteps) {
      const safeTotal = Math.max(1, Number.isFinite(totalSteps) ? Math.floor(totalSteps) : 5);
      const safeIdx = Math.max(0, Number.isFinite(stepIndex) ? Math.floor(stepIndex) : 0);
      this.setData({
        displayStep: Math.min(safeTotal, safeIdx + 1),
        safeTotalSteps: safeTotal,
      });
      if (this._renderer) {
        this._renderer.setProgress(safeIdx, safeTotal);
      }
    },

    equippedGear(gear) {
      if (this._renderer && gear) {
        this._renderer.setEquippedGear(gear);
      }
    },

    activeCharacter(val) {
      if (this._renderer) {
        this._renderer.setActiveCharacter(val);
      }
    },

    muted(val) {
      if (this._sound) {
        this._sound.setMuted(Boolean(val));
      }
    },

    spriteManifest(manifest) {
      if (this._renderer) {
        this._renderer.setSpriteManifest(manifest);
      }
    },

    command(cmd) {
      if (!cmd || typeof cmd !== 'object' || !cmd.type) return;
      const seq = Number.isFinite(cmd.seq) ? cmd.seq : 0;
      if (seq === this._lastSeq && this._lastSeq !== -1) return;
      this._lastSeq = seq;

      if (this._renderer) {
        this._renderer.dispatchCommand(cmd);
      } else {
        // Canvas 尚未 ready 时暂存最后一条指令，待初始化后立即执行
        this._pendingCommand = cmd;
      }
    },
  },

  lifetimes: {
    created() {
      this._canvas = null;
      this._ctx = null;
      this._renderer = null;
      this._sound = null;
      this._rafId = null;
      this._isFallbackTimer = false;
      this._lastFrameTs = 0;
      this._lastSeq = -1;
      this._pendingCommand = null;
      this._autoSpriteManifest = {};
      this._destroyed = false;
    },

    attached() {
      const safeTotal = Math.max(1, this.data.totalSteps || 5);
      const safeIdx = Math.max(0, this.data.stepIndex || 0);
      this.setData({
        worldName: getWorldName(this.data.subject),
        displayStep: Math.min(safeTotal, safeIdx + 1),
        safeTotalSteps: safeTotal,
      });
    },

    ready() {
      this._initCanvasStage();
    },

    detached() {
      this._teardown();
    },
  },

  methods: {
    onCanvasTap() {
      if (this._sound) {
        this._sound.unlock();
      }
    },

    _initCanvasStage() {
      const query = this.createSelectorQuery();
      query
        .select('#battleCanvas')
        .fields({ node: true, size: true })
        .exec((res) => {
          if (this._destroyed) return;
          const entry = res && res[0];
          if (!entry || !entry.node) return;

          const canvas = entry.node;
          const cssWidth = Math.max(240, entry.width || 350);
          const cssHeight = Math.max(220, entry.height || 310);
          const dpr = getSafePixelRatio();

          canvas.width = Math.round(cssWidth * dpr);
          canvas.height = Math.round(cssHeight * dpr);

          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          this._canvas = canvas;
          this._ctx = ctx;

          this._sound = new SoundEngine({ muted: this.data.muted });
          this._renderer = new BattleStageRenderer({
            width: cssWidth,
            height: cssHeight,
            subject: this.data.subject,
            stepIndex: this.data.stepIndex,
            totalSteps: this.data.totalSteps,
            equippedGear: this.data.equippedGear,
            activeCharacter: this.data.activeCharacter,
            spriteManifest: this.data.spriteManifest || this._autoSpriteManifest,
            sound: this._sound,
            onStatusChange: (status) => {
              if (this._destroyed) return;
              this.setData({
                statusPillText: status.text || '',
                statusPillTone: status.tone || 'neutral',
              });
            },
            onCommandComplete: (payload) => {
              if (this._destroyed) return;
              this.triggerEvent('animcomplete', {
                seq: payload.seq,
                type: payload.type,
              });
            },
          });

          if (!this.data.spriteManifest) {
            this._preloadDefaultSprites(canvas);
          }

          if (this._pendingCommand) {
            const queued = this._pendingCommand;
            this._pendingCommand = null;
            this._renderer.dispatchCommand(queued);
          }

          this._lastFrameTs = Date.now();
          this._scheduleNextFrame();
        });
    },

    _preloadDefaultSprites(canvas) {
      if (!canvas || typeof canvas.createImage !== 'function') return;
      const keys = Object.keys(AUTO_SPRITE_PATHS);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        try {
          const img = canvas.createImage();
          img.onload = () => {
            if (this._destroyed || !this._renderer) return;
            this._autoSpriteManifest[key] = img;
            if (!this.data.spriteManifest) {
              this._renderer.setSpriteManifest(this._autoSpriteManifest);
            }
          };
          img.onerror = () => {};
          img.src = AUTO_SPRITE_PATHS[key];
        } catch (_err) {
          // 离线或无图片环境自动静默降级
        }
      }
    },

    _scheduleNextFrame() {
      if (this._destroyed || !this._canvas) return;
      const tick = (ts) => {
        if (this._destroyed || !this._renderer || !this._ctx) return;
        const now = typeof ts === 'number' && ts > 0 ? ts : Date.now();
        let dt = now - this._lastFrameTs;
        if (!Number.isFinite(dt) || dt < 0 || dt > 120) {
          dt = 16.67;
        }
        this._lastFrameTs = now;

        this._renderer.update(dt);
        this._renderer.render(this._ctx);
        this._scheduleNextFrame();
      };

      if (typeof this._canvas.requestAnimationFrame === 'function') {
        this._isFallbackTimer = false;
        this._rafId = this._canvas.requestAnimationFrame(tick);
      } else {
        this._isFallbackTimer = true;
        this._rafId = setTimeout(() => tick(Date.now()), 16);
      }
    },

    _teardown() {
      this._destroyed = true;
      if (this._rafId !== null) {
        try {
          if (!this._isFallbackTimer && this._canvas && typeof this._canvas.cancelAnimationFrame === 'function') {
            this._canvas.cancelAnimationFrame(this._rafId);
          } else {
            clearTimeout(this._rafId);
          }
        } catch (err) {
          // ignore cancel errors
        }
        this._rafId = null;
      }

      if (this._sound) {
        this._sound.destroy();
        this._sound = null;
      }
      if (this._renderer) {
        this._renderer.particles.reset();
        this._renderer = null;
      }
      this._ctx = null;
      this._canvas = null;
      this._pendingCommand = null;
    },
  },
});
