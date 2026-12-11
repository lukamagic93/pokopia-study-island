/**
 * 积木特工队 · 60fps 马里奥 × 我的世界 宽屏体素冒险 Canvas 2D 剧场渲染引擎
 * - 零外部依赖，兼容微信小程序 <canvas type="2d">、旗舰 HTML5 宽屏工作台（340px~820px+）与 Node 冒烟测试
 * - 支持下列学科场景：
 *   1) 语文 · 故事树林 (chinese)
 *   2) 数学 · 积木工坊 (math)
 *   3) 英语 · 鸟岛驿站 (english)
 *   4) 拼音特训 · 积木熔炉 (pinyin)
 *   5) 科学 · 探索实验站 (science，专属 3D 科学实验室场景)
 * - 内置四大马里奥 × 我的世界轮换机关：
 *   question_block / craft_bridge / pipe_dash / boss_castle
 * - 支持三档递增连击演出（普通命中 / 2连击彩虹弹+360°后空翻 / 3+连击马里奥超级无敌星彩虹光环+宽束星光炮）
 * - 支持 spriteManifest.worldSheet 远景柔光视差融合与 Modular BrickHeadz 换装积木鸭 / 企鹅 / 信鸽
 */

const { GEAR_CATALOG, SUBJECT_META, MISSION_SUBJECTS, SUBJECTS } = require('../../../types/constants');
const { ParticleController, PALETTE_BRICKS } = require('./particles');

const VALID_SUBJECTS = Object.freeze([...MISSION_SUBJECTS, SUBJECTS.PINYIN]);
const ENCOUNTER_CYCLE = Object.freeze(['question_block', 'craft_bridge', 'pipe_dash', 'boss_castle']);
const MINECRAFT_BRIDGE_PALETTE = Object.freeze([
  { main: '#C48A47', top: '#E8B676', side: '#8B5B25' }, // 橡木板
  { main: '#8E99A8', top: '#BDC7D4', side: '#606B7A' }, // 圆石砖
  { main: '#FFB81C', top: '#FFE588', side: '#CC8400' }, // 黄金块
  { main: '#D46B3E', top: '#F29C72', side: '#994320' }, // 红砖块
  { main: '#2AC27A', top: '#78EDA9', side: '#198A55' }, // 绿宝石块
]);

const GEAR_KEY_BY_ID = {};
for (let i = 0; i < GEAR_CATALOG.length; i++) {
  const g = GEAR_CATALOG[i];
  GEAR_KEY_BY_ID[g.id] = g.visualKey;
  GEAR_KEY_BY_ID[g.visualKey] = g.visualKey;
}

function resolveGearKey(raw) {
  if (!raw) return null;
  return GEAR_KEY_BY_ID[raw] || raw;
}

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(t) {
  const u = clamp(t, 0, 1);
  return 1 - Math.pow(1 - u, 3);
}

function easeOutBack(t) {
  const u = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

function roundRect(ctx, x, y, w, h, r) {
  const safeW = Math.max(0.01, Math.abs(w));
  const safeH = Math.max(0.01, Math.abs(h));
  const radius = Math.min(Math.max(0, r), safeW * 0.5, safeH * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawStarPath(ctx, cx, cy, rOuter, rInner) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * 绘制带 2.5D 厚边、可选任天堂卡通深色描边、日光斜角高光与砖缝网格的圆角体素积木块
 */
function drawBrickBox(ctx, x, y, w, h, opts = {}) {
  const r = opts.radius !== undefined ? opts.radius : 6;
  const depth = opts.depth !== undefined ? opts.depth : 5;
  const main = opts.main || '#FFB81C';
  const top = opts.top || '#FFE07D';
  const side = opts.side || '#D68B00';
  const studs = opts.studs || 0;
  const outline = opts.outline !== undefined ? opts.outline : true;
  const outlineColor = opts.outlineColor || 'rgba(26, 36, 58, 0.56)';
  const outlineWidth = opts.outlineWidth !== undefined ? opts.outlineWidth : 1.3;

  // 底部阴影厚边
  ctx.fillStyle = side;
  roundRect(ctx, x, y + depth, w, h, r);
  ctx.fill();

  // 正面主体（支持轻微塑料渐变光泽）
  if (opts.plasticGrad) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, top);
    grad.addColorStop(0.24, main);
    grad.addColorStop(1, main);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = main;
  }
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();

  // 顶部亮面日光高光条
  ctx.fillStyle = top;
  roundRect(
    ctx,
    x + 2.5,
    y + 1.8,
    Math.max(4, w - 5),
    Math.max(2.5, Math.min(8, h * 0.26)),
    Math.max(1.5, r - 2)
  );
  ctx.fill();

  // 可选我的世界砖缝灰浆网格线
  if (opts.mortar && w > 18 && h > 14) {
    ctx.save();
    ctx.strokeStyle = opts.mortarColor || 'rgba(30, 42, 66, 0.16)';
    ctx.lineWidth = 1;
    const rowH = Math.max(10, Math.round(h / Math.max(2, Math.round(h / 13))));
    let rowIdx = 0;
    for (let my = y + rowH; my < y + h - 3; my += rowH) {
      ctx.beginPath();
      ctx.moveTo(x + 3, my);
      ctx.lineTo(x + w - 3, my);
      ctx.stroke();

      const colStep = Math.max(16, rowH * 1.65);
      const offset = rowIdx % 2 === 0 ? colStep * 0.45 : colStep * 0.92;
      for (let mx = x + offset; mx < x + w - 4; mx += colStep) {
        ctx.beginPath();
        ctx.moveTo(mx, my - rowH + 2);
        ctx.lineTo(mx, my);
        ctx.stroke();
      }
      rowIdx++;
    }
    ctx.restore();
  }

  // 清晰任天堂/漫画 ABS 塑料深色外描边
  if (outline) {
    ctx.save();
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = outlineWidth;
    roundRect(ctx, x, y, w, h + depth * 0.65, r);
    ctx.stroke();
    ctx.restore();
  }

  // 顶部积木圆凸点
  if (studs > 0) {
    const gap = w / (studs + 1);
    const studW = Math.min(12, gap * 0.62);
    const studH = 4.2;
    for (let i = 0; i < studs; i++) {
      const sx = x + gap * (i + 1) - studW * 0.5;
      ctx.fillStyle = side;
      roundRect(ctx, sx, y - studH + 1.5, studW, studH, 2);
      ctx.fill();
      ctx.fillStyle = top;
      roundRect(ctx, sx, y - studH, studW, studH - 0.8, 2);
      ctx.fill();
      if (outline) {
        ctx.strokeStyle = 'rgba(26, 36, 58, 0.34)';
        ctx.lineWidth = 0.9;
        roundRect(ctx, sx, y - studH, studW, studH, 2);
        ctx.stroke();
      }
    }
  }
}

/** 绘制高光圆柱形 LEGO 积木凸点（ABS 塑料光泽质感） */
function drawLegoStud(ctx, cx, baseY, w, h, main, top, side) {
  const r = Math.min(w * 0.3, h * 0.65);
  ctx.fillStyle = side;
  roundRect(ctx, cx - w * 0.5, baseY - h, w, h + 1.2, r);
  ctx.fill();
  ctx.fillStyle = main;
  roundRect(ctx, cx - w * 0.5, baseY - h, w, h - 0.5, r);
  ctx.fill();
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.ellipse(cx, baseY - h + h * 0.24, w * 0.42, Math.max(1.2, h * 0.22), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.16, baseY - h + h * 0.2, w * 0.14, Math.max(0.7, h * 0.1), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24, 34, 56, 0.48)';
  ctx.lineWidth = 1;
  roundRect(ctx, cx - w * 0.5, baseY - h, w, h + 0.8, r);
  ctx.stroke();
}

/** 绘制细腻的 LEGO 积木拼缝线 */
function drawBrickSeam(ctx, x, y, w, alpha = 0.16) {
  ctx.save();
  ctx.strokeStyle = `rgba(31, 42, 68, ${alpha})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 1.4).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(x, y + 1);
  ctx.lineTo(x + w, y + 1);
  ctx.stroke();
  ctx.restore();
}

/**
 * 绘制我的世界风格像素草皮锯齿垂沿（Minecraft Pixel Grass Overhang Teeth）
 */
function drawMinecraftGrassTop(ctx, x, y, w, h, scale, colors = {}) {
  const main = colors.main || '#2CC77B';
  const top = colors.top || '#80F2B4';
  const side = colors.side || '#1B9259';
  const toothColor = colors.tooth || '#24B26C';

  // 草皮主顶板
  drawBrickBox(ctx, x, y, w, h, {
    main,
    top,
    side,
    radius: 7 * scale,
    depth: 4 * scale,
    studs: colors.studs !== undefined ? colors.studs : Math.max(2, Math.round(w / (44 * scale))),
    outlineWidth: 1.4,
  });

  // 像素草皮锯齿垂牙（沿底边错落悬挂）
  const toothW = Math.max(7, Math.round(10 * scale));
  const count = Math.max(2, Math.floor((w - 10 * scale) / toothW));
  const startX = x + (w - count * toothW) * 0.5;
  ctx.save();
  for (let i = 0; i < count; i++) {
    // 确定性像素错落高度（无每帧随机抖动）
    const pat = (i * 7 + 3) % 4;
    if (pat === 0) continue;
    const tx = startX + i * toothW;
    const th = (pat === 2 ? 7.5 : pat === 3 ? 5.2 : 3.6) * scale;
    ctx.fillStyle = side;
    roundRect(ctx, tx + 0.5, y + h - 1 + 1.5, toothW - 1.5, th, 2 * scale);
    ctx.fill();
    ctx.fillStyle = toothColor;
    roundRect(ctx, tx + 0.5, y + h - 2, toothW - 1.5, th, 2 * scale);
    ctx.fill();
  }
  ctx.restore();
}

/** 各指令的精确总时长（严格 <= 2000ms，保证 5 题节奏干脆利落） */
const COMMAND_DURATIONS = Object.freeze({
  RESET_STAGE: 120,
  AIM_LOCK: 360,
  CHAMBER_LOCK_WARN: 520,
  FIRE_HIT: 1750,
  FIRE_RICOCHET: 1500,
  ALLY_DEMO_STRIKE: 1850,
  STAGE_VICTORY: 1950,
});

const STATUS_PILL_BY_COMMAND = Object.freeze({
  RESET_STAGE: { text: '', tone: 'neutral' },
  AIM_LOCK: { text: '瞄准锁定', tone: 'aim' },
  CHAMBER_LOCK_WARN: { text: '再看一眼题目哟', tone: 'warn' },
  FIRE_HIT: { text: '积木命中!', tone: 'success' },
  FIRE_RICOCHET: { text: '护目镜扫描线索', tone: 'scan' },
  ALLY_DEMO_STRIKE: { text: '企鹅队友示范', tone: 'ally' },
  STAGE_VICTORY: { text: '关卡欢呼!', tone: 'victory' },
});

class BattleStageRenderer {
  constructor(options = {}) {
    this.width = options.width || 350;
    this.height = options.height || 310;
    this.sound = options.sound || null;
    this.onCommandComplete = options.onCommandComplete || null;
    this.onStatusChange = options.onStatusChange || null;
    this.particles = new ParticleController(220);

    // 外部可挂载预渲染精灵图清单（支持 worldSheet / bgChinese / bgMath / bgEnglish / bgPinyin / duckBody / capybaraBody / penguin）
    this.spriteManifest = options.spriteManifest || null;

    // 舞台业务状态
    this.subject = VALID_SUBJECTS.indexOf(options.subject) !== -1 ? options.subject : 'math';
    this.activeCharacter = options.activeCharacter === 'capybara' ? 'capybara' : 'duck';
    this.stepIndex = Number.isFinite(options.stepIndex) ? Math.max(0, Math.floor(options.stepIndex)) : 0;
    this.totalSteps = Math.max(1, Number.isFinite(options.totalSteps) ? Math.floor(options.totalSteps) : 5);
    this.encounterType = this._resolveEncounterType(options.encounterType, this.stepIndex, this.totalSteps);

    this.equippedGear = {
      head: 'explorer_helmet',
      eyes: null,
      back: null,
      blaster: 'color_toy_blaster',
    };
    if (options.equippedGear) {
      this.setEquippedGear(options.equippedGear);
    }

    // 连击状态（>=2 后空翻+彩虹弹，>=3 超级无敌星彩虹光环+宽束星光炮）
    this.streak = Number.isFinite(options.streak) ? Math.max(0, Math.floor(options.streak)) : 0;
    this._activeHitStreak = 1;

    // 场景时钟与动态动画状态
    this.clockMs = 0;
    this.activeCommand = null;
    this.cmdElapsed = 0;
    this.cmdImpactFired = false;
    this.cmdCompleted = false;

    // 持续性视觉状态
    this.aimLocked = false;
    this.aimProgress = 0;
    this.targetLabel = '';
    this.optionLabel = '';
    this.bridgeTargetCount = 4;
    this.bridgePlacedSlots = [];
    this.targetRestored = false;
    this.gateOpenProgress = 0;
    this.ricochetScanAlpha = 0;
    this.ricochetScanSweep = 0;
    this.chamberWobble = 0;

    // 四大机关专属动画进度
    this.questionBlockBump = 0; // 问号砖块受击上顶弹簧
    this.pipeLidPop = 0;        // 绿水管顶盖弹飞进度 [0..1]
    this.flagProgress = 0;      // 城堡黄金升旗进度 [0..1]
    this.chestOpenProgress = 0; // 城堡宝箱开启进度 [0..1]
    this.forgeFlameGlow = 0;    // 拼音熔炉汉字石碑金焰点亮 [0..1]
    this._trailAccumMs = 0;

    // 积木鸭角色动画状态
    this.duck = {
      xNorm: 0.22,
      hopY: 0,
      recoilX: 0,
      peekX: 0,
      crouchY: 0,
      tilt: 0,
      flipAngle: 0, // 2连击及以上触发 360° 炫酷后空翻
      walkPhase: 0,
      wingFlap: 0,
      mood: 'idle', // 'idle' | 'aiming' | 'happy' | 'oops'
      blasterRecoil: 0,
      muzzleFlash: 0,
      celebrationHop: 0,
    };

    // 飞行弹药状态
    this.projectile = {
      active: false,
      x: 0,
      y: 0,
      sx: 0,
      sy: 0,
      tx: 0,
      ty: 0,
      t: 0,
      label: '',
      kind: 'math', // 'chinese' | 'math' | 'english' | 'pinyin' | 'ally_flare'
      streakTier: 1,
      ricocheted: false,
      rx: 0,
      ry: 0,
      rvx: 0,
      rvy: 0,
      rot: 0,
    };

    // 企鹅/信鸽队友状态
    this.ally = {
      visible: false,
      character: 'penguin',
      x: -60,
      y: 0,
      hopY: 0,
      wavePhase: 0,
      scale: 1,
    };

    // 靶区受击弹跳状态
    this.targetBounce = 0;
    this.shieldFlash = 0;
    this.victoryBannerAlpha = 0;
  }

  _resolveEncounterType(explicitType, stepIndex, totalSteps) {
    if (explicitType && ENCOUNTER_CYCLE.indexOf(explicitType) !== -1) {
      return explicitType;
    }
    const safeStep = Math.max(0, Math.floor(Number.isFinite(stepIndex) ? stepIndex : 0));
    const safeTotal = Math.max(1, Math.floor(Number.isFinite(totalSteps) ? totalSteps : 5));
    if (safeTotal >= 2 && safeStep >= safeTotal - 1) {
      return 'boss_castle';
    }
    return ENCOUNTER_CYCLE[safeStep % ENCOUNTER_CYCLE.length];
  }

  resize(width, height) {
    if (Number.isFinite(width) && width > 20 && Number.isFinite(height) && height > 20) {
      this.width = width;
      this.height = height;
    }
  }

  setSpriteManifest(manifest) {
    this.spriteManifest = manifest || null;
  }

  setActiveCharacter(characterId) {
    this.activeCharacter = characterId === 'capybara' ? 'capybara' : 'duck';
  }

  setSubject(subject) {
    const valid = VALID_SUBJECTS.indexOf(subject) !== -1 ? subject : 'math';
    if (this.subject !== valid) {
      this.subject = valid;
      this.streak = 0;
      this._resetVisualWorldState();
    }
  }

  setProgress(stepIndex, totalSteps) {
    if (Number.isFinite(stepIndex)) {
      this.stepIndex = Math.max(0, Math.floor(stepIndex));
    }
    if (Number.isFinite(totalSteps) && totalSteps > 0) {
      this.totalSteps = Math.floor(totalSteps);
    }
    this.encounterType = this._resolveEncounterType(null, this.stepIndex, this.totalSteps);
  }

  setEquippedGear(gear) {
    if (!gear || typeof gear !== 'object') return;
    this.equippedGear = {
      head: resolveGearKey(gear.head),
      eyes: resolveGearKey(gear.eyes),
      back: resolveGearKey(gear.back),
      blaster: resolveGearKey(gear.blaster) || 'color_toy_blaster',
    };
  }

  _getHeroStartNorm() {
    return this.width >= 520 ? 0.21 : 0.23;
  }

  _resetVisualWorldState() {
    this.particles.reset();
    this.activeCommand = null;
    this.cmdElapsed = 0;
    this.cmdImpactFired = false;
    this.cmdCompleted = false;
    this.aimLocked = false;
    this.aimProgress = 0;
    this.bridgePlacedSlots = [];
    this.targetRestored = false;
    this.gateOpenProgress = 0;
    this.ricochetScanAlpha = 0;
    this.chamberWobble = 0;
    this.targetBounce = 0;
    this.shieldFlash = 0;
    this.victoryBannerAlpha = 0;

    this.questionBlockBump = 0;
    this.pipeLidPop = 0;
    this.flagProgress = 0;
    this.chestOpenProgress = 0;
    this.forgeFlameGlow = 0;
    this._trailAccumMs = 0;

    this.duck.xNorm = this._getHeroStartNorm();
    this.duck.hopY = 0;
    this.duck.recoilX = 0;
    this.duck.peekX = 0;
    this.duck.crouchY = 0;
    this.duck.tilt = 0;
    this.duck.flipAngle = 0;
    this.duck.walkPhase = 0;
    this.duck.wingFlap = 0;
    this.duck.mood = 'idle';
    this.duck.blasterRecoil = 0;
    this.duck.muzzleFlash = 0;

    this.projectile.active = false;
    this.projectile.ricocheted = false;
    this.ally.visible = false;
  }

  _emitStatus(type) {
    if (typeof this.onStatusChange === 'function') {
      const info = STATUS_PILL_BY_COMMAND[type] || { text: '', tone: 'neutral' };
      this.onStatusChange(info);
    }
  }

  _getLayout() {
    const W = Math.max(200, this.width || 350);
    const H = Math.max(180, this.height || 310);
    const isWide = W >= 520;
    const scale = clamp(Math.min(W / (isWide ? 550 : 355), H / 310), 0.80, 1.38);
    const groundY = H * (isWide ? 0.74 : 0.72);
    const heroStartNorm = isWide ? 0.21 : 0.23;
    const heroBaseX = W * this.duck.xNorm;
    const targetX = W * (isWide ? 0.78 : 0.76);
    const targetY = groundY - 48 * scale;
    const bridgeStartX = W * (isWide ? 0.31 : 0.34);
    const bridgeEndX = W * (isWide ? 0.66 : 0.65);
    const bridgeY = groundY - 4 * scale;

    return {
      W,
      H,
      isWide,
      scale,
      groundY,
      heroStartNorm,
      heroBaseX,
      targetX,
      targetY,
      bridgeStartX,
      bridgeEndX,
      bridgeY,
    };
  }

  _getBridgeSlots(layout, count) {
    const safeCount = clamp(count || 4, 2, 6);
    const span = Math.max(30, layout.bridgeEndX - layout.bridgeStartX);
    const gap = 3.5 * layout.scale;
    const blockW = (span - gap * (safeCount - 1)) / safeCount;
    const blockH = 15 * layout.scale;
    const slots = [];
    for (let i = 0; i < safeCount; i++) {
      slots.push({
        index: i,
        x: layout.bridgeStartX + blockW * 0.5 + i * (blockW + gap),
        y: layout.bridgeY + blockH * 0.35,
        width: blockW,
        height: blockH,
      });
    }
    return slots;
  }

  /**
   * 接收父组件下发的 BattleCanvasCommand 指令
   */
  dispatchCommand(cmd) {
    if (!cmd || !cmd.type) return;

    if (cmd.subject) {
      this.setSubject(cmd.subject);
    }
    if (cmd.activeCharacter) {
      this.setActiveCharacter(cmd.activeCharacter);
    }
    if (Number.isFinite(cmd.stepIndex) || Number.isFinite(cmd.totalSteps)) {
      this.setProgress(cmd.stepIndex, cmd.totalSteps);
    }
    if (cmd.encounterType !== undefined) {
      this.encounterType = this._resolveEncounterType(cmd.encounterType, this.stepIndex, this.totalSteps);
    } else if (cmd.type === 'RESET_STAGE') {
      this.encounterType = this._resolveEncounterType(null, this.stepIndex, this.totalSteps);
    }

    if (cmd.targetLabel !== undefined) {
      this.targetLabel = String(cmd.targetLabel || '');
    }
    if (cmd.optionLabel !== undefined) {
      this.optionLabel = String(cmd.optionLabel || '');
    }
    if (Number.isFinite(cmd.bridgeBlocks) && cmd.bridgeBlocks > 0) {
      this.bridgeTargetCount = clamp(Math.floor(cmd.bridgeBlocks), 2, 6);
    }
    if (Number.isFinite(cmd.streak) && cmd.type !== 'FIRE_RICOCHET') {
      this.streak = Math.max(0, Math.floor(cmd.streak));
    }

    const type = cmd.type;
    this.activeCommand = {
      seq: cmd.seq || 0,
      type,
      duration: COMMAND_DURATIONS[type] || 600,
      allyCharacter: cmd.allyCharacter || 'penguin',
      streakOverride: Number.isFinite(cmd.streak) ? Math.max(0, Math.floor(cmd.streak)) : null,
      encounterType: this.encounterType,
    };
    this.cmdElapsed = 0;
    this.cmdImpactFired = false;
    this.cmdCompleted = false;
    this._emitStatus(type);

    const layout = this._getLayout();

    switch (type) {
      case 'RESET_STAGE': {
        const preservedStreak = Number.isFinite(cmd.streak) ? Math.max(0, Math.floor(cmd.streak)) : this.streak;
        const preservedEncounter = this.encounterType;
        this._resetVisualWorldState();
        this.streak = preservedStreak;
        this.encounterType = preservedEncounter;
        this.activeCommand = {
          seq: cmd.seq || 0,
          type,
          duration: COMMAND_DURATIONS.RESET_STAGE,
          encounterType: preservedEncounter,
        };
        if (cmd.targetLabel !== undefined) {
          this.targetLabel = String(cmd.targetLabel || '');
        }
        break;
      }

      case 'AIM_LOCK': {
        this.aimLocked = true;
        this.aimProgress = 0;
        this.ricochetScanAlpha = 0;
        this.duck.mood = 'aiming';
        this.duck.crouchY = 0;
        this.duck.flipAngle = 0;
        this.duck.xNorm = layout.heroStartNorm;
        if (this.sound) {
          if (this.subject === 'pinyin' && typeof this.sound.playForgeSnap === 'function') {
            this.sound.playForgeSnap();
          } else {
            this.sound.playAimLock();
          }
        }
        break;
      }

      case 'CHAMBER_LOCK_WARN': {
        this.chamberWobble = 1;
        this.duck.mood = 'oops';
        const muzzleX = layout.heroBaseX + 34 * layout.scale;
        const muzzleY = layout.groundY - 27 * layout.scale;
        this.particles.emitMistPuffs(muzzleX, muzzleY, {
          count: 5,
          color: '#FFF4D4',
          spread: 12,
          alpha: 0.72,
        });
        if (this.sound) this.sound.playChamberWarn();
        break;
      }

      case 'FIRE_HIT': {
        this.aimLocked = false;
        this.ricochetScanAlpha = 0;
        this.targetRestored = false;
        this.bridgePlacedSlots = [];
        this.gateOpenProgress = 0;
        this.questionBlockBump = 0;
        this.pipeLidPop = 0;
        this.flagProgress = 0;
        this.chestOpenProgress = 0;
        this.forgeFlameGlow = 0;
        this._trailAccumMs = 0;

        // 确定本回合有效连击档位
        const hitStreak =
          this.activeCommand.streakOverride !== null
            ? Math.max(1, this.activeCommand.streakOverride)
            : Math.max(1, this.streak + 1);
        this._activeHitStreak = hitStreak;
        this.streak = hitStreak;

        this.duck.xNorm = layout.heroStartNorm;
        this.duck.crouchY = 0;
        this.duck.flipAngle = 0;
        this.duck.mood = 'aiming';
        this.duck.recoilX = -9.5 * layout.scale;
        this.duck.blasterRecoil = 1;
        this.duck.muzzleFlash = hitStreak >= 3 ? 1.35 : 1;

        const sx = layout.W * layout.heroStartNorm + 36 * layout.scale;
        const sy = layout.groundY - 26 * layout.scale;
        const aimTargetY = this._getEncounterImpactY(layout);
        this._launchProjectile(
          sx,
          sy,
          layout.targetX - 6 * layout.scale,
          aimTargetY,
          this.subject,
          this.optionLabel,
          hitStreak
        );
        this.particles.emitSparks(sx, sy, {
          count: hitStreak >= 3 ? 12 : 7,
          color: hitStreak >= 3 ? '#FFE64D' : '#FFE066',
          biasAngle: 0,
        });
        if (this.sound) this.sound.playFire(this.subject);
        break;
      }

      case 'FIRE_RICOCHET': {
        this.streak = 0;
        this._activeHitStreak = 0;
        this.aimLocked = false;
        this.ricochetScanAlpha = 0;
        this.duck.xNorm = layout.heroStartNorm;
        this.duck.crouchY = 0;
        this.duck.flipAngle = 0;
        this.duck.mood = 'aiming';
        this.duck.recoilX = -7 * layout.scale;
        this.duck.blasterRecoil = 0.9;
        this.duck.muzzleFlash = 0.85;

        const sx = layout.W * layout.heroStartNorm + 36 * layout.scale;
        const sy = layout.groundY - 26 * layout.scale;
        this._launchProjectile(
          sx,
          sy,
          layout.targetX - 18 * layout.scale,
          this._getEncounterImpactY(layout),
          this.subject,
          this.optionLabel,
          1
        );
        if (this.sound) this.sound.playFire(this.subject);
        break;
      }

      case 'ALLY_DEMO_STRIKE': {
        this.aimLocked = false;
        this.ricochetScanAlpha = 0;
        this.duck.xNorm = layout.heroStartNorm - 0.02;
        this.duck.crouchY = 0;
        this.duck.flipAngle = 0;
        this.duck.mood = 'idle';
        this.ally.visible = true;
        this.ally.character = cmd.allyCharacter || 'penguin';
        this.ally.x = -46;
        this.ally.y = layout.groundY - 58 * layout.scale;
        this.ally.hopY = 0;
        this.ally.wavePhase = 0;
        if (this.sound) this.sound.playAllyDemo();
        break;
      }

      case 'STAGE_VICTORY': {
        this.aimLocked = false;
        this.ricochetScanAlpha = 0;
        this.targetRestored = true;
        this.gateOpenProgress = 1;
        this.flagProgress = 1;
        this.chestOpenProgress = 1;
        this.forgeFlameGlow = 1;
        this.duck.mood = 'happy';
        this.duck.crouchY = 0;
        this.duck.flipAngle = 0;
        this.ally.visible = true;
        this.ally.character = 'penguin';
        this.victoryBannerAlpha = 0;
        this.particles.emitVictoryConfetti(layout.W, layout.H);
        this.particles.spawnCallout(layout.W * 0.5, layout.H * 0.24, '🏆 完美通关!', '#FFD93D', {
          fontSize: Math.round(21 * layout.scale),
          life: 1650,
          rainbow: true,
        });
        if (this.sound) this.sound.playVictory();
        break;
      }

      default:
        break;
    }
  }

  _getEncounterImpactY(layout) {
    if (this.encounterType === 'question_block') {
      return layout.groundY - 76 * layout.scale;
    }
    if (this.encounterType === 'pipe_dash') {
      return layout.groundY - 46 * layout.scale;
    }
    if (this.encounterType === 'boss_castle') {
      return layout.groundY - 44 * layout.scale;
    }
    return layout.targetY;
  }

  _launchProjectile(sx, sy, tx, ty, kind, label, streakTier = 1) {
    this.projectile.active = true;
    this.projectile.ricocheted = false;
    this.projectile.sx = sx;
    this.projectile.sy = sy;
    this.projectile.tx = tx;
    this.projectile.ty = ty;
    this.projectile.x = sx;
    this.projectile.y = sy;
    this.projectile.t = 0;
    this.projectile.kind = kind;
    this.projectile.label = label || '';
    this.projectile.streakTier = Math.max(1, streakTier || 1);
    this.projectile.rot = 0;
  }

  _triggerHitImpact(layout) {
    const streakTier = Math.max(1, this._activeHitStreak || 1);

    // 45ms hit-stop + 随连击递增的清晰冲击震屏
    this.particles.triggerHitStop(streakTier >= 3 ? 52 : 45);
    this.particles.triggerShake(streakTier >= 3 ? 4.8 : streakTier === 2 ? 4.0 : 3.5, 130);
    this.particles.triggerFlash(streakTier >= 3 ? 0.28 : 0.22);

    this.targetRestored = true;
    this.targetBounce = 1;
    this.projectile.active = false;

    const impactX = layout.targetX;
    const impactY = this._getEncounterImpactY(layout);

    // 1) 按四大马里奥 × 我的世界机关触发专属爽感特效 + 音效
    if (this.encounterType === 'question_block') {
      this.questionBlockBump = 1;
      this.particles.spawnCoins(impactX, impactY - 14 * layout.scale, {
        count: streakTier >= 3 ? 5 : 3,
        scale: layout.scale,
        groundY: layout.groundY,
        includeMushroom: true,
        mushroomDir: -1,
      });
      this.particles.emitSparks(impactX, impactY, {
        count: 14,
        color: '#FFE047',
      });
      if (this.sound) {
        if (typeof this.sound.playCoinPop === 'function') this.sound.playCoinPop();
        if (streakTier >= 3 && typeof this.sound.playSuperStarHit === 'function') {
          this.sound.playSuperStarHit(streakTier);
        }
      }
    } else if (this.encounterType === 'craft_bridge') {
      this.particles.emitBrickShatter(impactX, impactY, {
        count: 14,
        groundY: layout.groundY + 10,
        palette: MINECRAFT_BRIDGE_PALETTE,
      });
      this.particles.emitRedstoneSparks(impactX, impactY, {
        count: 14,
        scale: layout.scale,
      });
      const slots = this._getBridgeSlots(layout, this.bridgeTargetCount);
      this.particles.emitBridgeBlocks(impactX - 8 * layout.scale, impactY, slots, {
        duration: 480,
        staggerMs: 55,
        palette: MINECRAFT_BRIDGE_PALETTE,
      });
      if (this.sound) {
        this.sound.playHitSuccess(streakTier);
      }
    } else if (this.encounterType === 'pipe_dash') {
      this.pipeLidPop = 0.01;
      this.particles.emitSonicRings(impactX, layout.groundY - 52 * layout.scale, {
        count: 4,
        colors: ['#19D97A', '#6CFFAF', '#FFE047', '#38D9FF'],
        startRadius: 12 * layout.scale,
        endRadius: 72 * layout.scale,
      });
      this.particles.emitSparks(impactX, layout.groundY - 56 * layout.scale, {
        count: 14,
        color: '#4CFF9F',
      });
      if (this.sound) {
        if (typeof this.sound.playPipeWarp === 'function') this.sound.playPipeWarp();
        if (streakTier >= 3 && typeof this.sound.playSuperStarHit === 'function') {
          this.sound.playSuperStarHit(streakTier);
        }
      }
    } else {
      // boss_castle: 击碎积木史莱姆护盾 + 升旗 + 宝箱喷泉
      this.particles.emitBrickShatter(impactX - 24 * layout.scale, impactY, {
        count: 12,
        groundY: layout.groundY,
        palette: [
          { main: '#54E37E', top: '#A6FFBE', side: '#23A84B' },
          { main: '#38D9FF', top: '#A1EEFF', side: '#1598C2' },
          { main: '#FFD43B', top: '#FFF2A6', side: '#D69800' },
        ],
      });
      this.particles.spawnTreasureBurst(impactX + 10 * layout.scale, layout.groundY - 22 * layout.scale, {
        scale: layout.scale,
        groundY: layout.groundY,
        coinCount: streakTier >= 3 ? 7 : 5,
        starCount: streakTier >= 3 ? 14 : 10,
      });
      if (this.sound) {
        if (typeof this.sound.playChestFanfare === 'function') this.sound.playChestFanfare();
        if (streakTier >= 3 && typeof this.sound.playSuperStarHit === 'function') {
          this.sound.playSuperStarHit(streakTier);
        }
      }
    }

    // 2) 学科附加反馈（如拼音熔炉金焰点亮 / 语文迷雾散开 / 英语信标声波）
    if (this.subject === 'pinyin') {
      this.particles.emitRedstoneSparks(impactX, impactY - 12 * layout.scale, {
        count: 12,
        scale: layout.scale,
      });
    } else if (this.subject === 'chinese') {
      this.particles.emitMistPuffs(impactX, impactY - 4 * layout.scale, {
        count: 8,
        color: '#F4FFF8',
        spread: 30,
        alpha: 0.78,
      });
    } else if (this.subject === 'english' && this.encounterType !== 'pipe_dash') {
      this.particles.emitSonicRings(impactX, impactY - 16 * layout.scale, {
        count: 3,
        colors: ['#7B61FF', '#29D3FF', '#19C37D'],
        endRadius: 58 * layout.scale,
      });
    }

    // 3) 三档递增连击 Callout 街机弹字 + 3连击额外金币星雨！
    const calloutX = clamp(layout.W * 0.54, layout.W * 0.28, layout.W * 0.72);
    const calloutY = clamp(layout.H * 0.27, 46, layout.H * 0.38);

    if (streakTier >= 3) {
      this.particles.spawnCallout(
        calloutX,
        calloutY,
        `⭐ SUPER ${streakTier}连击! 无敌星能量!`,
        '#FFE44D',
        {
          fontSize: Math.round((layout.isWide ? 19 : 15) * layout.scale),
          life: 1320,
          rainbow: true,
          glowColor: 'rgba(255, 224, 96, 0.36)',
        }
      );
      // 无敌星额外金币 + 彩虹星雨
      this.particles.spawnCoins(layout.W * 0.5, layout.H * 0.32, {
        count: 4,
        scale: layout.scale * 0.95,
        groundY: layout.groundY,
        spreadVx: 190,
      });
      this.particles.emitRainbowTrail(impactX, impactY, { count: 10, scale: layout.scale });
    } else if (streakTier === 2) {
      this.particles.spawnCallout(calloutX, calloutY, '🔥 2连击! 漂亮!', '#FF9F1C', {
        fontSize: Math.round((layout.isWide ? 19 : 16) * layout.scale),
        life: 1180,
        glowColor: 'rgba(255, 145, 40, 0.34)',
      });
      this.particles.emitRainbowTrail(impactX, impactY, { count: 6, scale: layout.scale });
    } else {
      const tier1Text =
        this.encounterType === 'question_block'
          ? '🪙 金币 +100!'
          : this.encounterType === 'craft_bridge'
          ? '🧱 桥通啦!'
          : this.encounterType === 'pipe_dash'
          ? '🌟 水管解锁!'
          : '👑 宝箱开启!';
      this.particles.spawnCallout(calloutX, calloutY, tier1Text, '#FFE047', {
        fontSize: Math.round((layout.isWide ? 18 : 15.5) * layout.scale),
        life: 1060,
        glowColor: 'rgba(255, 224, 96, 0.28)',
      });
    }
  }

  /**
   * 推进单帧逻辑（dtMs 自动封顶 50ms，保证切后台恢复不跳帧）
   */
  update(dtMs) {
    const dt = clamp(Number.isFinite(dtMs) ? dtMs : 16.67, 0, 50);
    const layout = this._getLayout();

    const pState = this.particles.update(dt, (slotIndex) => {
      if (this.bridgePlacedSlots.indexOf(slotIndex) === -1) {
        this.bridgePlacedSlots.push(slotIndex);
        if (this.sound && typeof this.sound.playForgeSnap === 'function') {
          this.sound.playForgeSnap();
        }
      }
    });

    // 处于 hit-stop 顿帧时冻结角色与弹道运动，突出撞击力道
    if (pState.frozen) {
      return;
    }

    this.clockMs += dt;

    // 通用弹簧衰减恢复
    const damp = Math.pow(0.84, dt / 16.67);
    this.duck.recoilX *= damp;
    this.duck.blasterRecoil *= Math.pow(0.82, dt / 16.67);
    this.duck.muzzleFlash *= Math.pow(0.75, dt / 16.67);
    this.targetBounce *= Math.pow(0.86, dt / 16.67);
    this.questionBlockBump *= Math.pow(0.84, dt / 16.67);
    this.shieldFlash *= Math.pow(0.85, dt / 16.67);
    if (this.chamberWobble > 0) {
      this.chamberWobble = Math.max(0, this.chamberWobble - dt / 460);
    }

    // 瞄准锁定缓动
    const aimTarget = this.aimLocked ? 1 : 0;
    this.aimProgress = lerp(this.aimProgress, aimTarget, clamp(dt * 0.014, 0, 1));
    this.duck.peekX = this.aimProgress * 10 * layout.scale;

    // 翅膀柔和扇动
    const wingSpeed = this.duck.mood === 'happy' || this.duck.hopY < -4 ? 0.028 : 0.0075;
    this.duck.wingFlap += dt * wingSpeed;

    // 推进当前指令时间轴
    if (this.activeCommand && !this.cmdCompleted) {
      this.cmdElapsed += dt;
      const cmd = this.activeCommand;
      const elapsed = this.cmdElapsed;

      if (cmd.type === 'FIRE_HIT') {
        this._updateFireHit(elapsed, dt, layout);
      } else if (cmd.type === 'FIRE_RICOCHET') {
        this._updateFireRicochet(elapsed, dt, layout);
      } else if (cmd.type === 'ALLY_DEMO_STRIKE') {
        this._updateAllyDemo(elapsed, layout);
      } else if (cmd.type === 'STAGE_VICTORY') {
        this._updateVictory(elapsed, layout);
      } else if (cmd.type === 'CHAMBER_LOCK_WARN') {
        if (elapsed > 440) {
          this.duck.mood = this.aimLocked ? 'aiming' : 'idle';
        }
      }

      if (elapsed >= cmd.duration) {
        this.cmdCompleted = true;
        this.duck.flipAngle = 0;
        if (cmd.type === 'ALLY_DEMO_STRIKE') {
          this.ally.visible = false;
        }
        if (cmd.type === 'FIRE_RICOCHET') {
          this.duck.crouchY = 0;
          this.duck.mood = 'idle';
        }
        if (typeof this.onCommandComplete === 'function') {
          this.onCommandComplete({ seq: cmd.seq, type: cmd.type });
        }
      }
    }
  }

  _updateFireHit(elapsed, dt, layout) {
    const flightEnd = 440;
    const streakTier = Math.max(1, this._activeHitStreak || 1);

    if (elapsed < flightEnd && this.projectile.active) {
      const t = clamp(elapsed / flightEnd, 0, 1);
      this.projectile.t = t;
      const arcLift = this.subject === 'english' ? 14 : this.encounterType === 'question_block' ? 30 : 24;
      this.projectile.x = lerp(this.projectile.sx, this.projectile.tx, t);
      this.projectile.y = lerp(this.projectile.sy, this.projectile.ty, t) - Math.sin(t * Math.PI) * arcLift * layout.scale;
      this.projectile.rot += 0.24;

      // 2连击及以上弹药发射璀璨彩虹星光尾迹！
      if (streakTier >= 2) {
        this._trailAccumMs += dt;
        if (this._trailAccumMs >= 26) {
          this._trailAccumMs = 0;
          this.particles.emitRainbowTrail(this.projectile.x, this.projectile.y, {
            count: streakTier >= 3 ? 3 : 2,
            scale: layout.scale,
          });
        }
      }
    } else if (!this.cmdImpactFired) {
      this.cmdImpactFired = true;
      this._triggerHitImpact(layout);
    }

    // 440 ~ 1060ms: 机关展开（开石门 / 放吊桥 / 绿水管盖飞出 / 城堡升旗开箱 / 熔炉点亮）
    if (elapsed >= flightEnd) {
      const p = easeOutCubic((elapsed - flightEnd) / 560);
      this.gateOpenProgress = p;
      this.forgeFlameGlow = easeOutCubic((elapsed - flightEnd) / 480);
      if (this.encounterType === 'pipe_dash') {
        this.pipeLidPop = clamp((elapsed - flightEnd) / 520, 0, 1);
      }
      if (this.encounterType === 'boss_castle') {
        this.flagProgress = easeOutBack(clamp((elapsed - flightEnd) / 520, 0, 1));
        this.chestOpenProgress = easeOutBack(clamp((elapsed - flightEnd - 120) / 440, 0, 1));
      }
    }

    // 980 ~ 1660ms: 积木鸭欢呼推进（streak >= 2 触发 360° 炫酷后空翻大跳！）
    if (elapsed >= 980) {
      this.duck.mood = 'happy';
      const hopT = clamp((elapsed - 980) / 660, 0, 1);
      const easeT = easeOutCubic(hopT);
      const targetNorm =
        this.encounterType === 'pipe_dash'
          ? layout.isWide
            ? 0.56
            : 0.54
          : this.encounterType === 'craft_bridge'
          ? 0.52
          : 0.48;
      this.duck.xNorm = lerp(layout.heroStartNorm, targetNorm, easeT);
      this.duck.walkPhase = hopT * Math.PI * 6;

      if (streakTier >= 2) {
        // 360° 英雄后空翻大跳！
        const jumpArc = Math.sin(hopT * Math.PI);
        this.duck.hopY = -jumpArc * 46 * layout.scale;
        this.duck.flipAngle = -easeOutCubic(clamp((hopT - 0.08) / 0.78, 0, 1)) * Math.PI * 2;
        this.duck.tilt = 0;
      } else {
        // 欢快两段小连跳
        const hops = Math.abs(Math.sin(hopT * Math.PI * 2));
        this.duck.hopY = -hops * 24 * layout.scale;
        this.duck.tilt = Math.sin(hopT * Math.PI * 2) * 0.1;
        this.duck.flipAngle = 0;
      }
    } else {
      this.duck.hopY = 0;
      this.duck.tilt = 0;
      this.duck.flipAngle = 0;
    }
  }

  _updateFireRicochet(elapsed, dt, layout) {
    const flightEnd = 420;
    if (elapsed < flightEnd && this.projectile.active && !this.projectile.ricocheted) {
      const t = clamp(elapsed / flightEnd, 0, 1);
      this.projectile.x = lerp(this.projectile.sx, this.projectile.tx, t);
      this.projectile.y = lerp(this.projectile.sy, this.projectile.ty, t) - Math.sin(t * Math.PI) * 14 * layout.scale;
      this.projectile.rot += 0.18;
    } else if (!this.cmdImpactFired) {
      this.cmdImpactFired = true;
      this.shieldFlash = 1;
      this.targetBounce = 0.7;
      this.particles.triggerShake(2.6, 100);
      this.particles.emitSparks(this.projectile.tx, this.projectile.ty, {
        count: 10,
        color: '#FFAA33',
        biasAngle: -Math.PI * 0.72,
      });
      if (this.sound) this.sound.playRicochet();

      // 弹药漫画式向左上高高弹飞
      this.projectile.ricocheted = true;
      this.projectile.rx = this.projectile.tx;
      this.projectile.ry = this.projectile.ty;
      this.projectile.rvx = -120 * layout.scale;
      this.projectile.rvy = -260 * layout.scale;
    }

    if (this.projectile.active && this.projectile.ricocheted) {
      const dtSec = dt * 0.001;
      this.projectile.rvy += 640 * dtSec;
      this.projectile.rx += this.projectile.rvx * dtSec;
      this.projectile.ry += this.projectile.rvy * dtSec;
      this.projectile.x = this.projectile.rx;
      this.projectile.y = this.projectile.ry;
      this.projectile.rot -= 0.35;
      if (this.projectile.ry > layout.H + 30 || this.projectile.rx < -40) {
        this.projectile.active = false;
      }
    }

    // 480 ~ 840ms: 俏皮缩头躲在掩体后（oops 表情，无痛无吓人）
    if (elapsed >= 480 && elapsed < 840) {
      this.duck.mood = 'oops';
      const u = (elapsed - 480) / 360;
      const curve = Math.sin(u * Math.PI);
      this.duck.crouchY = curve * 14 * layout.scale;
      this.duck.tilt = -curve * 0.14;
    } else if (elapsed >= 840) {
      // 840 ~ 1460ms: 探头开启护目镜蓝色线索扫描光束
      this.duck.mood = 'aiming';
      this.duck.crouchY = 0;
      this.duck.tilt = 0;
      const scanU = clamp((elapsed - 840) / 600, 0, 1);
      this.ricochetScanAlpha = Math.sin(scanU * Math.PI) * 0.92;
      this.ricochetScanSweep = scanU;
    }
  }

  _updateAllyDemo(elapsed, layout) {
    const perchX = layout.W * (layout.isWide ? 0.34 : 0.36);
    const perchY = layout.groundY - 52 * layout.scale;

    if (elapsed < 400) {
      const t = easeOutBack(elapsed / 400);
      this.ally.x = lerp(-46, perchX, t);
      this.ally.y = perchY;
      this.ally.hopY = -Math.sin(clamp(elapsed / 400, 0, 1) * Math.PI) * 20 * layout.scale;
    } else if (elapsed < 1500) {
      this.ally.x = perchX;
      this.ally.y = perchY;
      this.ally.hopY = -Math.abs(Math.sin((elapsed - 400) * 0.01)) * 7 * layout.scale;
      this.ally.wavePhase = (elapsed - 400) * 0.018;
    } else {
      const outT = easeOutCubic((elapsed - 1500) / 350);
      this.ally.x = lerp(perchX, -56, outT);
      this.ally.hopY = -Math.sin(outT * Math.PI) * 16 * layout.scale;
    }

    if (elapsed >= 560 && !this.projectile.active && !this.cmdImpactFired) {
      this._launchProjectile(
        perchX + 20 * layout.scale,
        perchY - 10 * layout.scale,
        layout.targetX - 6 * layout.scale,
        this._getEncounterImpactY(layout),
        'ally_flare',
        '示范',
        1
      );
      if (this.sound) this.sound.playFire('english');
    }

    if (elapsed >= 560 && elapsed < 940 && this.projectile.active) {
      const t = clamp((elapsed - 560) / 380, 0, 1);
      this.projectile.x = lerp(this.projectile.sx, this.projectile.tx, t);
      this.projectile.y = lerp(this.projectile.sy, this.projectile.ty, t) - Math.sin(t * Math.PI) * 28 * layout.scale;
      this.projectile.rot += 0.25;
    } else if (elapsed >= 940 && !this.cmdImpactFired) {
      this.cmdImpactFired = true;
      this.projectile.active = false;
      this.targetBounce = 0.85;
      this.duck.mood = 'happy';
      this.particles.triggerShake(2.2, 95);
      this.particles.emitSonicRings(layout.targetX, this._getEncounterImpactY(layout), {
        count: 3,
        colors: ['#FFD84D', '#38D9FF', '#FFFFFF'],
        endRadius: 56 * layout.scale,
      });
      this.particles.emitSparks(layout.targetX, this._getEncounterImpactY(layout), {
        count: 12,
        color: '#FFD84D',
      });
      this.particles.spawnCallout(layout.W * 0.54, layout.H * 0.28, '🐧 队友示范成功!', '#56E0FF', {
        fontSize: Math.round(16 * layout.scale),
        life: 950,
      });
      if (this.sound) this.sound.playHitSuccess(1);
    }
  }

  _updateVictory(elapsed, layout) {
    this.victoryBannerAlpha = easeOutCubic(clamp(elapsed / 420, 0, 1));
    this.duck.xNorm = lerp(this.duck.xNorm, 0.43, 0.08);
    this.duck.hopY = -Math.abs(Math.sin(elapsed * 0.011)) * 22 * layout.scale;
    this.duck.tilt = Math.sin(elapsed * 0.011) * 0.08;

    this.ally.x = lerp(this.ally.x, layout.W * 0.59, 0.1);
    this.ally.y = layout.groundY - 4 * layout.scale;
    this.ally.hopY = -Math.abs(Math.sin(elapsed * 0.011 + 1.2)) * 16 * layout.scale;
    this.ally.wavePhase = elapsed * 0.02;

    if (elapsed > 780 && elapsed < 830 && this.particles.getActiveCount() < 26) {
      this.particles.emitVictoryConfetti(layout.W, layout.H);
    }
  }

  /**
   * 完整渲染一帧 Canvas 2D 画面
   */
  render(ctx) {
    if (!ctx) return;
    const layout = this._getLayout();
    const { W, H, scale } = layout;

    ctx.save();
    // 施加衰减震屏偏移
    ctx.translate(this.particles.shakeX, this.particles.shakeY);

    // 1. 四大世界主题天空、worldSheet 视差柔光融合、漂浮小岛与瀑布、活态氛围粒子
    if (this.subject === 'chinese') {
      this._drawChineseWorld(ctx, layout);
    } else if (this.subject === 'english') {
      this._drawEnglishWorld(ctx, layout);
    } else if (this.subject === 'pinyin') {
      this._drawPinyinWorld(ctx, layout);
    } else if (this.subject === 'science') {
      this._drawScienceWorld(ctx, layout);
    } else {
      this._drawMathWorld(ctx, layout);
    }

    // 2. 四大马里奥 × 我的世界轮换机关前景互动层（问号砖块 / 红石拼桥 / 绿水管矿车 / 关底城堡宝箱）
    this._drawEncounterStage(ctx, layout);

    // 3. 底部积木节点进度提示条
    this._drawStepNodes(ctx, layout);

    // 4. 瞄准锁定点状激光线与靶心呼吸圈
    if (this.aimProgress > 0.02) {
      this._drawAimLaser(ctx, layout);
    }

    // 5. 护目镜蓝色线索雷达扫描光束（一错跳弹后投射）
    if (this.ricochetScanAlpha > 0.02) {
      this._drawClueScanCone(ctx, layout);
    }

    // 6. 企鹅/信鸽队友（二错示范 / 通关欢呼时出场）
    if (this.ally.visible) {
      this.drawPenguinAlly(
        ctx,
        this.ally.x,
        this.ally.y + this.ally.hopY,
        scale * 0.92,
        this.ally.wavePhase,
        this.ally.character
      );
    }

    // 7. 英雄掩体积木 + 可切换主角（战术小黄鸭 / 佛系卡皮巴拉，含 3连击无敌星彩虹光环 + 2连击后空翻）
    this._drawHeroCover(ctx, layout);
    const breathY = Math.sin(this.clockMs * 0.0052) * 2.1 * scale;
    const duckX = layout.heroBaseX + this.duck.peekX + this.duck.recoilX;
    const duckY = layout.groundY + this.duck.hopY + this.duck.crouchY + breathY;
    if (this.activeCharacter === 'capybara') {
      this.drawCapybaraHero(ctx, layout);
    } else {
      this.drawBrickDuck(ctx, duckX, duckY, scale);
    }

    // 8. 飞行弹药（含 2连击彩虹尾迹 / 3连击双倍宽度无敌星光束）
    if (this.projectile.active) {
      this._drawProjectile(ctx, layout);
    }

    // 9. 零 GC 粒子层（积木碎块、飞桥积木、红石火花、金币蘑菇、宝箱喷泉、漫画弹字）
    this.particles.draw(ctx);

    // 10. 通关星芒勋章
    if (this.victoryBannerAlpha > 0.05) {
      this._drawVictoryStar(ctx, layout);
    }

    // 11. 极轻命中瞬间高亮闪光
    if (this.particles.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 240, ${this.particles.flashAlpha.toFixed(3)})`;
      ctx.fillRect(-10, -10, W + 20, H + 20);
    }

    ctx.restore();
  }

  // ==========================================================================
  // 公共远景渲染：worldSheet 1/3 面板柔和视差融合 + 体积体素云 + 瀑布浮岛 + 萤火/蝴蝶/海鸥
  // ==========================================================================
  _drawWorldSheetBackdrop(ctx, layout, panelIndex, veilColor) {
    const sheet = this.spriteManifest && this.spriteManifest.worldSheet;
    if (!sheet) return;
    const imgW = sheet.naturalWidth || sheet.width || 0;
    const imgH = sheet.naturalHeight || sheet.height || 0;
    if (imgW < 12 || imgH < 12) return;

    const { W, H } = layout;
    const sw = imgW / 3;
    const sx = clamp(panelIndex, 0, 2) * sw;
    // 随鸭子推进与时钟产生极轻微的远景横向视差
    const parallaxX = ((this.duck.xNorm - 0.22) * -22) + Math.sin(this.clockMs * 0.0004) * 5;

    ctx.save();
    ctx.globalAlpha = 0.24;
    // 等比覆盖绘制到宽屏或竖屏画布，确保绝不拉伸变形
    const targetAspect = W / H;
    const sliceAspect = sw / imgH;
    let drawW = W + 36;
    let drawH = H + 20;
    let dx = -18 + parallaxX;
    let dy = -10;
    if (targetAspect > sliceAspect) {
      drawH = drawW / sliceAspect;
      dy = (H - drawH) * 0.45;
    } else {
      drawW = drawH * sliceAspect;
      dx = (W - drawW) * 0.5 + parallaxX;
    }
    ctx.drawImage(sheet, sx, 0, sw, imgH, dx, dy, drawW, drawH);

    // 柔和天际薄雾罩层，确保前景体素方块与角色轮廓 100% 锐利清晰
    if (veilColor) {
      ctx.globalAlpha = 0.36;
      ctx.fillStyle = veilColor;
      ctx.fillRect(-10, -10, W + 20, H + 20);
    }
    ctx.restore();
  }

  _drawDriftingClouds(ctx, layout, tint = '#FFFFFF') {
    const { W, H, scale } = layout;
    const span = W + 160 * scale;
    const clouds = [
      { base: 0.14, y: H * 0.18, s: 0.88, speed: 0.007 },
      { base: 0.52, y: H * 0.13, s: 0.72, speed: 0.005 },
      { base: 0.82, y: H * 0.21, s: 0.94, speed: 0.0085 },
    ];
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const cx = ((c.base * W + this.clockMs * c.speed) % span) - 70 * scale;
      this._drawVoxelCloud(ctx, cx, c.y, scale * c.s, tint);
    }
  }

  _drawVoxelCloud(ctx, x, y, scale, tint = '#FFFFFF') {
    ctx.save();
    ctx.translate(x, y);
    // 体积底面冷影
    ctx.fillStyle = 'rgba(130, 170, 215, 0.26)';
    roundRect(ctx, -30 * scale, -3 * scale, 60 * scale, 14 * scale, 6 * scale);
    ctx.fill();
    // 底层体积云块
    ctx.fillStyle = tint;
    ctx.globalAlpha = 0.92;
    roundRect(ctx, -30 * scale, -9 * scale, 60 * scale, 16 * scale, 7 * scale);
    ctx.fill();
    // 中层蓬松积木云顶
    roundRect(ctx, -18 * scale, -19 * scale, 34 * scale, 15 * scale, 7 * scale);
    ctx.fill();
    // 右侧小阶梯云块
    roundRect(ctx, 4 * scale, -14 * scale, 18 * scale, 11 * scale, 5 * scale);
    ctx.fill();
    // 顶部阳光亮边
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    roundRect(ctx, -14 * scale, -17.5 * scale, 26 * scale, 4.5 * scale, 2.5 * scale);
    ctx.fill();
    ctx.restore();
  }

  /** 远景漂浮迷你小岛 + 动态瀑布（宽屏极具层次感） */
  _drawScenicMiniIsletWithWaterfall(ctx, x, y, scale, waterfallColor = '#4CD3FF') {
    const bob = Math.sin(this.clockMs * 0.0018 + x * 0.02) * 3.5 * scale;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.globalAlpha = 0.78;

    // 迷你浮岛底层岩块
    drawBrickBox(ctx, -22 * scale, 5 * scale, 44 * scale, 16 * scale, {
      main: '#B87E52',
      top: '#D49A6E',
      side: '#8A5A35',
      radius: 5 * scale,
      depth: 3 * scale,
      outline: false,
    });
    drawBrickBox(ctx, -12 * scale, 19 * scale, 24 * scale, 9 * scale, {
      main: '#9E6840',
      top: '#BE8458',
      side: '#75492A',
      radius: 4 * scale,
      depth: 2 * scale,
      outline: false,
    });
    // 草绿顶板
    drawBrickBox(ctx, -26 * scale, -3 * scale, 52 * scale, 10 * scale, {
      main: '#35C982',
      top: '#84F2BC',
      side: '#219960',
      radius: 4 * scale,
      depth: 2 * scale,
      outline: false,
    });
    // 迷你小体素树
    ctx.fillStyle = '#8F5A32';
    ctx.fillRect(-16 * scale, -15 * scale, 5 * scale, 12 * scale);
    ctx.fillStyle = '#2BB874';
    roundRect(ctx, -23 * scale, -27 * scale, 19 * scale, 14 * scale, 4 * scale);
    ctx.fill();

    // 动态瀑布水流（竖向流动像素条纹 + 水花）
    const wfX = 4 * scale;
    const wfW = 10 * scale;
    const wfH = 44 * scale;
    ctx.fillStyle = waterfallColor;
    roundRect(ctx, wfX, 2 * scale, wfW, wfH, 3 * scale);
    ctx.fill();

    // 瀑布流动白色泡沫条纹
    const flowOffset = (this.clockMs * 0.036) % (12 * scale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    for (let fy = flowOffset; fy < wfH - 4 * scale; fy += 12 * scale) {
      roundRect(ctx, wfX + 2 * scale, 2 * scale + fy, 2.5 * scale, 6 * scale, 1.2 * scale);
      ctx.fill();
      roundRect(ctx, wfX + 6 * scale, 2 * scale + ((fy + 6 * scale) % (wfH - 4 * scale)), 2 * scale, 4.5 * scale, 1 * scale);
      ctx.fill();
    }
    // 瀑布底端柔和雾气
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    const mistPulse = Math.sin(this.clockMs * 0.008) * 1.6 * scale;
    ctx.beginPath();
    ctx.arc(wfX + wfW * 0.5, wfH + 2 * scale, (6.5 + mistPulse * 0.4) * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /** 活态氛围小生灵：闪烁萤火虫 / 飞舞小彩蝶 / 盘旋小海鸥 */
  _drawAmbientCritters(ctx, layout, mode) {
    const { W, H, scale } = layout;
    const t = this.clockMs * 0.001;
    ctx.save();
    if (mode === 'forest') {
      // 森林小彩蝶 & 萤火光点
      const colors = ['#FFE066', '#FF9EE5', '#87F5FF', '#FFF3B0'];
      for (let i = 0; i < 4; i++) {
        const cx = W * (0.18 + i * 0.21) + Math.sin(t * (1.2 + i * 0.25) + i * 2) * 18 * scale;
        const cy = H * (0.30 + (i % 2) * 0.14) + Math.cos(t * (1.7 + i * 0.2) + i) * 10 * scale;
        const flap = Math.abs(Math.sin(t * 10 + i * 1.5));
        ctx.fillStyle = colors[i];
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(cx - 2.5 * scale, cy, 3.2 * scale * flap, 2.4 * scale, -0.3, 0, Math.PI * 2);
        ctx.ellipse(cx + 2.5 * scale, cy, 3.2 * scale * flap, 2.4 * scale, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mode === 'sea') {
      // 远空三只自在翱翔小海鸥
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 2 * scale;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const bx = ((W * (0.3 + i * 0.22) + t * (16 + i * 4)) % (W + 40)) - 20;
        const by = H * (0.18 + i * 0.06) + Math.sin(t * 2.5 + i) * 5 * scale;
        const wing = Math.sin(t * 6.5 + i * 1.7) * 3.5 * scale;
        ctx.beginPath();
        ctx.moveTo(bx - 7 * scale, by + wing);
        ctx.quadraticCurveTo(bx - 3 * scale, by - 3 * scale, bx, by);
        ctx.quadraticCurveTo(bx + 3 * scale, by - 3 * scale, bx + 7 * scale, by + wing);
        ctx.stroke();
      }
    } else if (mode === 'forge') {
      // 拼音熔炉漂浮的金色附魔像素符文（a o e i u ü）
      const runes = ['a', 'o', 'e', 'i', 'u', 'ü'];
      ctx.font = `800 ${Math.round(12 * scale)}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < runes.length; i++) {
        const rx = W * (0.14 + i * 0.14) + Math.sin(t * 1.1 + i * 1.4) * 10 * scale;
        const cycle = (t * 0.16 + i * 0.19) % 1;
        const ry = H * 0.62 - cycle * H * 0.44;
        const alpha = Math.sin(cycle * Math.PI) * 0.62;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = '#FFE37A';
        ctx.fillText(runes[i], rx, ry);
      }
    } else {
      // 积木工坊闪烁金星尘粒
      for (let i = 0; i < 5; i++) {
        const sx = W * (0.15 + i * 0.17) + Math.sin(t * 0.9 + i) * 12 * scale;
        const sy = H * (0.28 + (i % 3) * 0.1) + Math.cos(t * 1.4 + i * 2) * 8 * scale;
        const glow = 0.35 + 0.55 * Math.abs(Math.sin(t * 2.4 + i));
        ctx.globalAlpha = glow;
        ctx.fillStyle = '#FFF3A8';
        ctx.fillRect(sx - 2 * scale, sy - 2 * scale, 4 * scale, 4 * scale);
      }
    }
    ctx.restore();
  }

  /** 阶梯状体素台阶（提升我的世界 × 马里奥立体感） */
  _drawVoxelStairs(ctx, x, groundY, steps, dir, scale, palette) {
    const stepW = 11 * scale;
    const stepH = 7.5 * scale;
    for (let i = 0; i < steps; i++) {
      const sx = dir > 0 ? x + i * stepW : x - (i + 1) * stepW;
      const sh = (steps - i) * stepH;
      drawBrickBox(ctx, sx, groundY - sh + 2 * scale, stepW + 2 * scale, sh, {
        main: palette.main,
        top: palette.top,
        side: palette.side,
        radius: 3 * scale,
        depth: 2.5 * scale,
        outlineWidth: 1.1,
      });
    }
  }

  /** 带像素草皮垂牙 + 砖缝灰浆纹理 + 底部悬崖投影的我的世界浮岛 */
  _drawFloatingIsland(ctx, x, groundY, w, scale, theme = 'grass') {
    const dirtMain = theme === 'stone' ? '#8C96A6' : theme === 'sand' ? '#DFB46B' : '#C97A4A';
    const dirtTop = theme === 'stone' ? '#B8C2D1' : theme === 'sand' ? '#F5D493' : '#E3986B';
    const dirtSide = theme === 'stone' ? '#626C7D' : theme === 'sand' ? '#B0853E' : '#96542C';

    // 浮岛下方柔和悬空投影
    ctx.fillStyle = 'rgba(28, 42, 72, 0.12)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, groundY + 66 * scale, w * 0.42, 7.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 岩壁砖砌主体（含砖缝灰浆网格）
    drawBrickBox(ctx, x + 7 * scale, groundY + 13 * scale, w - 14 * scale, 38 * scale, {
      main: dirtMain,
      top: dirtTop,
      side: dirtSide,
      radius: 10 * scale,
      depth: 6 * scale,
      mortar: true,
      outlineWidth: 1.4,
    });

    // 底部凸出小体素岩块增强立体层次
    drawBrickBox(ctx, x + w * 0.24, groundY + 46 * scale, w * 0.52, 14 * scale, {
      main: dirtSide,
      top: dirtMain,
      side: theme === 'stone' ? '#485160' : '#7A4221',
      radius: 6 * scale,
      depth: 3.5 * scale,
      outlineWidth: 1.2,
    });

    if (theme === 'sand') {
      drawBrickBox(ctx, x, groundY - 2 * scale, w, 19 * scale, {
        main: '#F5CF82',
        top: '#FFEBBA',
        side: '#C99A49',
        radius: 8 * scale,
        depth: 4.5 * scale,
        studs: Math.max(2, Math.round(w / (44 * scale))),
        outlineWidth: 1.4,
      });
    } else if (theme === 'stone') {
      drawBrickBox(ctx, x, groundY - 2 * scale, w, 19 * scale, {
        main: '#A7B4C4',
        top: '#D4DFEC',
        side: '#748294',
        radius: 7 * scale,
        depth: 4.5 * scale,
        mortar: true,
        studs: Math.max(2, Math.round(w / (44 * scale))),
        outlineWidth: 1.4,
      });
    } else {
      drawMinecraftGrassTop(ctx, x, groundY - 2 * scale, w, 18 * scale, scale, {
        main: '#2AC47B',
        top: '#7DF2B4',
        side: '#198D57',
        tooth: '#24B26C',
      });
    }
  }

  /** 等比裁切铺满背景图（避免不同宽屏比例拉伸变形） */
  _drawCoverImage(ctx, img, W, H, focusY = 0.56) {
    if (!img) return false;
    const iw = img.naturalWidth || img.width || 0;
    const ih = img.naturalHeight || img.height || 0;
    if (iw <= 0 || ih <= 0) {
      ctx.drawImage(img, 0, 0, W, H);
      return true;
    }
    const scale = Math.max(W / iw, H / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (W - dw) * 0.5;
    const dy = (H - dh) * focusY;
    ctx.drawImage(img, dx, dy, dw, dh);
    return true;
  }

  /** 按锚点绘制透明 PNG 精灵图（默认脚底中心 anchorX=0.5, anchorY=0.92） */
  _drawAnchoredSprite(ctx, img, size, anchorX = 0.5, anchorY = 0.92, ox = 0, oy = 0) {
    if (!img) return false;
    ctx.drawImage(img, ox - size * anchorX, oy - size * anchorY, size, size);
    return true;
  }

  // ==========================================================================
  // 世界一：语文 · 故事树林 (chinese)
  // ==========================================================================
  _drawChineseWorld(ctx, layout) {
    const { W, H, scale, groundY, isWide } = layout;

    if (this.spriteManifest && this.spriteManifest.bgChinese) {
      this._drawCoverImage(ctx, this.spriteManifest.bgChinese, W, H, 0.56);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#9BE2FF');
      sky.addColorStop(0.55, '#DDFBE9');
      sky.addColorStop(1, '#B4E9C4');
      ctx.fillStyle = sky;
      ctx.fillRect(-10, -10, W + 20, H + 20);

      // 柔和融合 three_worlds_sheet.jpg 左侧 1/3 面板
      this._drawWorldSheetBackdrop(ctx, layout, 0, '#DCFCEB');

      // 柔光太阳
      ctx.fillStyle = 'rgba(255, 245, 178, 0.9)';
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.19, 22 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 245, 178, 0.25)';
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.19, 34 * scale, 0, Math.PI * 2);
      ctx.fill();

      this._drawDriftingClouds(ctx, layout);

      // 远景森林瀑布迷你小浮岛
      this._drawScenicMiniIsletWithWaterfall(ctx, W * (isWide ? 0.48 : 0.52), H * 0.42, scale * (isWide ? 0.92 : 0.72), '#4FD8FF');
      if (isWide) {
        this._drawScenicMiniIsletWithWaterfall(ctx, W * 0.14, H * 0.36, scale * 0.62, '#62E2FF');
      }

      // 两侧边缘像素大树（严格靠边，视野净空）
      this._drawVoxelTree(ctx, W * 0.045, groundY - 2, scale * 0.96);
      this._drawVoxelTree(ctx, W * 0.955, groundY - 4, scale * 0.92);
    }

    this._drawAmbientCritters(ctx, layout, 'forest');

    // 根据机关类型渲染双岛（拼桥/水管）或连贯草坪双岛
    const hasChasm = this.encounterType === 'craft_bridge' || this.encounterType === 'pipe_dash';
    if (hasChasm) {
      this._drawFloatingIsland(ctx, W * 0.03, groundY, W * (isWide ? 0.29 : 0.31), scale, 'grass');
      this._drawFloatingIsland(ctx, W * (isWide ? 0.65 : 0.64), groundY, W * (isWide ? 0.32 : 0.33), scale, 'grass');
    } else {
      this._drawFloatingIsland(ctx, W * 0.03, groundY, W * 0.94, scale, 'grass');
      // 故事树林标志性阶梯小石台
      this._drawVoxelStairs(ctx, W * 0.08, groundY, 2, 1, scale * 0.85, {
        main: '#97A8B8',
        top: '#C7D3DF',
        side: '#6C7D8E',
      });
    }
  }

  // ==========================================================================
  // 世界二：数学 · 积木工坊 (math)
  // ==========================================================================
  _drawMathWorld(ctx, layout) {
    const { W, H, scale, groundY, isWide } = layout;

    if (this.spriteManifest && this.spriteManifest.bgMath) {
      this._drawCoverImage(ctx, this.spriteManifest.bgMath, W, H, 0.54);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#78C7FF');
      sky.addColorStop(0.55, '#CFEBFF');
      sky.addColorStop(1, '#B3DFFF');
      ctx.fillStyle = sky;
      ctx.fillRect(-10, -10, W + 20, H + 20);

      // 柔和融合 three_worlds_sheet.jpg 中间 1/3 面板
      this._drawWorldSheetBackdrop(ctx, layout, 1, '#CFEBFF');

      this._drawDriftingClouds(ctx, layout);

      // 远景漂浮工坊小岛 + 瀑布
      this._drawScenicMiniIsletWithWaterfall(ctx, W * 0.49, H * 0.43, scale * (isWide ? 0.88 : 0.7), '#4DCBFF');
      if (isWide) {
        // 右上漂浮装饰小金块
        const bob = Math.sin(this.clockMs * 0.0024) * 3 * scale;
        ctx.save();
        ctx.globalAlpha = 0.62;
        drawBrickBox(ctx, W * 0.86, H * 0.31 + bob, 20 * scale, 20 * scale, {
          main: '#FFB81C',
          top: '#FFE68A',
          side: '#CC8400',
          radius: 4 * scale,
          depth: 3 * scale,
        });
        ctx.restore();
      }
    }

    this._drawAmbientCritters(ctx, layout, 'workshop');

    // 左英雄浮岛 + 右目标浮岛
    this._drawFloatingIsland(ctx, W * 0.03, groundY, W * (isWide ? 0.29 : 0.31), scale, 'grass');
    this._drawFloatingIsland(ctx, W * (isWide ? 0.65 : 0.64), groundY, W * (isWide ? 0.32 : 0.33), scale, 'grass');

    // 左侧小砖阶梯装饰
    this._drawVoxelStairs(ctx, W * 0.055, groundY, 2, 1, scale * 0.82, {
      main: '#D97B48',
      top: '#F0A173',
      side: '#A65428',
    });
  }

  // ==========================================================================
  // 世界五：科学 · 探索实验站 (science)
  // ==========================================================================
  _drawScienceWorld(ctx, layout) {
    const { W, H, scale, groundY, isWide } = layout;

    if (this.spriteManifest && this.spriteManifest.bgScience) {
      this._drawCoverImage(ctx, this.spriteManifest.bgScience, W, H, 0.54);
    } else if (this.spriteManifest && this.spriteManifest.bgMath) {
      this._drawCoverImage(ctx, this.spriteManifest.bgMath, W, H, 0.54);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#5AD2C8');
      sky.addColorStop(0.55, '#CCF5F1');
      sky.addColorStop(1, '#E6FAF8');
      ctx.fillStyle = sky;
      ctx.fillRect(-10, -10, W + 20, H + 20);
      this._drawDriftingClouds(ctx, layout);
    }

    // 实验室飘升的透明实验泡泡（轻柔氛围，绝不干扰前景）
    ctx.save();
    for (let i = 0; i < 6; i += 1) {
      const phase = ((this.clockMs * 0.00032 + i * 0.19) % 1);
      const bx = W * (0.14 + i * 0.145) + Math.sin(this.clockMs * 0.0018 + i) * 10 * scale;
      const by = groundY - phase * (H * 0.62);
      const br = (4.5 + (i % 3) * 2.2) * scale;
      ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.42;
      ctx.fillStyle = i % 2 === 0 ? '#7CEEFF' : '#8CF5B9';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    this._drawAmbientCritters(ctx, layout, 'workshop');

    // 左英雄实验石台 + 右目标实验台
    this._drawFloatingIsland(ctx, W * 0.03, groundY, W * (isWide ? 0.29 : 0.31), scale, 'stone');
    this._drawFloatingIsland(ctx, W * (isWide ? 0.65 : 0.64), groundY, W * (isWide ? 0.32 : 0.33), scale, 'stone');
  }

  // ==========================================================================
  // 世界三：英语 · 鸟岛驿站 (english)
  // ==========================================================================
  _drawEnglishWorld(ctx, layout) {
    const { W, H, scale, groundY, isWide, targetX } = layout;

    if (this.spriteManifest && this.spriteManifest.bgEnglish) {
      this._drawCoverImage(ctx, this.spriteManifest.bgEnglish, W, H, 0.54);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#72C9FF');
      sky.addColorStop(0.62, '#D3F0FF');
      sky.addColorStop(1, '#5FBDF7');
      ctx.fillStyle = sky;
      ctx.fillRect(-10, -10, W + 20, H + 20);

      // 柔和融合 three_worlds_sheet.jpg 右侧 1/3 面板
      this._drawWorldSheetBackdrop(ctx, layout, 2, '#CBEFFF');

      this._drawDriftingClouds(ctx, layout);

      // 远景海岛瀑布浮岛
      this._drawScenicMiniIsletWithWaterfall(ctx, W * 0.46, H * 0.41, scale * (isWide ? 0.85 : 0.68), '#49DBFF');

      // 碧蓝海面波纹
      const waveY = groundY + 32 * scale;
      const seaGrad = ctx.createLinearGradient(0, waveY, 0, H);
      seaGrad.addColorStop(0, '#38ADF2');
      seaGrad.addColorStop(1, '#1E8AD6');
      ctx.fillStyle = seaGrad;
      ctx.fillRect(-10, waveY, W + 20, H - waveY + 20);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
      ctx.lineWidth = 2.4 * scale;
      const shift = Math.sin(this.clockMs * 0.0032) * 9 * scale;
      for (let i = 0; i < (isWide ? 6 : 4); i++) {
        const wy = waveY + 10 * scale + (i % 3) * 12 * scale;
        ctx.beginPath();
        ctx.moveTo(W * (0.08 + i * 0.15) + shift, wy);
        ctx.lineTo(W * (0.18 + i * 0.15) + shift, wy);
        ctx.stroke();
      }
    }

    this._drawAmbientCritters(ctx, layout, 'sea');

    // 左码头沙岩岛 + 右鸟岛驿站
    this._drawFloatingIsland(ctx, W * 0.03, groundY, W * (isWide ? 0.29 : 0.31), scale, 'sand');
    this._drawFloatingIsland(ctx, W * (isWide ? 0.65 : 0.64), groundY, W * (isWide ? 0.32 : 0.33), scale, 'sand');

    // 远景灯塔轮廓点缀（宽屏右侧装饰，不与机关冲突）
    if (isWide) {
      this._drawEnglishBeaconBackdrop(ctx, Math.min(W - 34 * scale, targetX + 74 * scale), groundY, scale * 0.72);
    }
  }

  _drawEnglishBeaconBackdrop(ctx, x, groundY, scale) {
    ctx.save();
    ctx.translate(x, groundY);
    drawBrickBox(ctx, -14 * scale, -32 * scale, 28 * scale, 32 * scale, {
      main: '#FFFFFF',
      top: '#FFFFFF',
      side: '#C7D3E3',
      radius: 5 * scale,
      depth: 3 * scale,
    });
    drawBrickBox(ctx, -11 * scale, -58 * scale, 22 * scale, 28 * scale, {
      main: '#7B61FF',
      top: '#B4A1FF',
      side: '#563FD1',
      radius: 5 * scale,
      depth: 3 * scale,
    });
    ctx.fillStyle = '#5B6B8C';
    ctx.fillRect(-2 * scale, -74 * scale, 4 * scale, 18 * scale);
    const active = this.targetRestored;
    ctx.fillStyle = active ? '#19C37D' : '#FFB81C';
    ctx.beginPath();
    ctx.arc(0, -78 * scale, 7.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ==========================================================================
  // 世界四：拼音特训 · 积木熔炉 (pinyin) — 温暖附魔铁砧工坊 + 汉字黄金石碑
  // ==========================================================================
  _drawPinyinWorld(ctx, layout) {
    const { W, H, scale, groundY, isWide } = layout;

    if (this.spriteManifest && this.spriteManifest.bgPinyin) {
      this._drawCoverImage(ctx, this.spriteManifest.bgPinyin, W, H, 0.56);
    } else {
      // 温暖治愈的我的世界熔炉暮光金橙天空
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#FFD49B');
      sky.addColorStop(0.52, '#FFEAC8');
      sky.addColorStop(1, '#F5BD7A');
      ctx.fillStyle = sky;
      ctx.fillRect(-10, -10, W + 20, H + 20);

      // 柔和叠加中间世界面板 + 暖琥珀光罩
      this._drawWorldSheetBackdrop(ctx, layout, 1, '#FFE4BA');

      // 柔和暖阳与飘云
      ctx.fillStyle = 'rgba(255, 232, 145, 0.85)';
      ctx.beginPath();
      ctx.arc(W * 0.48, H * 0.21, 26 * scale, 0, Math.PI * 2);
      ctx.fill();
      this._drawDriftingClouds(ctx, layout, '#FFF6E8');

      // 远景暖岩熔炉迷你浮岛 + 熔金能量流
      this._drawScenicMiniIsletWithWaterfall(ctx, W * 0.48, H * 0.43, scale * (isWide ? 0.86 : 0.68), '#FF9B38');
    }

    // 漂浮金色拼音符文（a o e i u ü）
    this._drawAmbientCritters(ctx, layout, 'forge');

    // 左石砖工坊岛 + 右附魔石碑岛
    this._drawFloatingIsland(ctx, W * 0.03, groundY, W * (isWide ? 0.29 : 0.31), scale, 'stone');
    this._drawFloatingIsland(ctx, W * (isWide ? 0.65 : 0.64), groundY, W * (isWide ? 0.32 : 0.33), scale, 'stone');

    // 左侧发光我的世界工艺熔炉 + 小附魔铁砧
    this._drawMinecraftForgeFurnace(ctx, W * 0.095, groundY, scale);
  }

  _drawMinecraftForgeFurnace(ctx, x, groundY, scale) {
    const flicker = 0.82 + Math.sin(this.clockMs * 0.018) * 0.18;
    ctx.save();
    ctx.translate(x, groundY);

    // 熔炉主体石砖块（带灰浆缝）
    drawBrickBox(ctx, -20 * scale, -44 * scale, 38 * scale, 42 * scale, {
      main: '#7C8798',
      top: '#A9B4C4',
      side: '#545F70',
      radius: 5 * scale,
      depth: 4 * scale,
      mortar: true,
    });
    // 炉膛暖光开口
    ctx.fillStyle = '#332018';
    roundRect(ctx, -12 * scale, -24 * scale, 22 * scale, 16 * scale, 4 * scale);
    ctx.fill();
    // 炉火跳动金橙光晕
    ctx.fillStyle = `rgba(255, 130, 32, ${(0.35 * flicker).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(-1 * scale, -16 * scale, 18 * scale * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF7A1A';
    roundRect(ctx, -9 * scale, -20 * scale, 16 * scale, 10 * scale, 3 * scale);
    ctx.fill();
    ctx.fillStyle = '#FFE66D';
    roundRect(ctx, -6 * scale, -18 * scale, 10 * scale, 6 * scale, 2 * scale);
    ctx.fill();

    // 顶部炉口微光条
    ctx.fillStyle = '#4B5566';
    roundRect(ctx, -13 * scale, -37 * scale, 24 * scale, 7 * scale, 2.5 * scale);
    ctx.fill();

    // 旁边迷你附魔铁砧
    drawBrickBox(ctx, 20 * scale, -14 * scale, 18 * scale, 12 * scale, {
      main: '#4B5568',
      top: '#7B879C',
      side: '#2C3442',
      radius: 3 * scale,
      depth: 2.5 * scale,
    });
    drawBrickBox(ctx, 17 * scale, -22 * scale, 24 * scale, 8 * scale, {
      main: '#5A657A',
      top: '#8F9CB3',
      side: '#363F4F',
      radius: 3 * scale,
      depth: 2 * scale,
    });
    ctx.restore();
  }

  // ==========================================================================
  // 四大马里奥 × 我的世界轮换机关前景舞台（彻底告别单调重复！）
  // ==========================================================================
  _drawEncounterStage(ctx, layout) {
    // 若是拼音世界，右侧常驻发光汉字石碑背景，命中后燃起金色附魔火焰！
    if (this.subject === 'pinyin') {
      this._drawPinyinHanziTablet(ctx, layout);
    }

    if (this.encounterType === 'question_block') {
      this._drawEncounterQuestionBlock(ctx, layout);
    } else if (this.encounterType === 'craft_bridge') {
      this._drawEncounterCraftBridge(ctx, layout);
    } else if (this.encounterType === 'pipe_dash') {
      this._drawEncounterPipeDash(ctx, layout);
    } else {
      this._drawEncounterBossCastle(ctx, layout);
    }

    // 英语鸟岛：可爱的鸽子站长在右岛边挥翅应援（不遮挡机关）
    if (this.subject === 'english' && layout.isWide) {
      const pigeonX = layout.targetX - 58 * layout.scale;
      const pigeonHop = this.targetRestored ? -Math.abs(Math.sin(this.clockMs * 0.012)) * 8 * layout.scale : 0;
      this._drawPigeonGuard(ctx, pigeonX, layout.groundY + pigeonHop, layout.scale * 0.82, this.targetLabel || 'Hi!', this.targetRestored);
    }
  }

  /** 拼音特训：巨型附魔汉字石碑（命中瞬间燃起璀璨金焰！） */
  _drawPinyinHanziTablet(ctx, layout) {
    const { scale, groundY, targetX } = layout;
    const tx = targetX + (this.encounterType === 'boss_castle' ? -46 * scale : 38 * scale);
    const glow = this.forgeFlameGlow;
    const bounceY = Math.sin(this.targetBounce * Math.PI) * -5 * scale;

    ctx.save();
    ctx.translate(tx, groundY + bounceY);

    // 命中后的金色附魔火焰光环
    if (glow > 0.05) {
      const pulse = 1 + Math.sin(this.clockMs * 0.015) * 0.1;
      ctx.fillStyle = `rgba(255, 178, 36, ${(0.34 * glow).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, -48 * scale, 44 * scale * pulse, 0, Math.PI * 2);
      ctx.fill();

      // 跳动的金橙像素火焰舌
      for (let i = -2; i <= 2; i++) {
        const fh = (14 + Math.abs(Math.sin(this.clockMs * 0.02 + i * 1.3)) * 14) * scale * glow;
        ctx.fillStyle = i % 2 === 0 ? '#FF8A1F' : '#FFE047';
        roundRect(ctx, i * 10 * scale - 4 * scale, -84 * scale - fh, 8 * scale, fh + 6 * scale, 4 * scale);
        ctx.fill();
      }
    }

    // 巨型石碑底座与石碑本体
    drawBrickBox(ctx, -28 * scale, -82 * scale, 56 * scale, 80 * scale, {
      main: glow > 0.2 ? '#B08D57' : '#7F8B9C',
      top: glow > 0.2 ? '#FFE394' : '#B5C0CF',
      side: glow > 0.2 ? '#805E2C' : '#586375',
      radius: 8 * scale,
      depth: 5 * scale,
      mortar: true,
    });
    // 内嵌符文石板
    ctx.fillStyle = glow > 0.2 ? '#FFF3C4' : '#3E4859';
    roundRect(ctx, -20 * scale, -72 * scale, 40 * scale, 52 * scale, 5 * scale);
    ctx.fill();
    ctx.strokeStyle = glow > 0.2 ? '#FFB81C' : '#9AA7B8';
    ctx.lineWidth = 2 * scale;
    ctx.stroke();

    // 汉字或拼音目标字样
    const hanzi = (this.targetLabel || '拼').slice(0, 2);
    ctx.fillStyle = glow > 0.2 ? '#C45300' : '#FFE499';
    ctx.font = `900 ${Math.round(22 * scale)}px "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hanzi, 0, -46 * scale);

    ctx.restore();
  }

  /** 机关 1：马里奥黄金问号砖块 (question_block) */
  _drawEncounterQuestionBlock(ctx, layout) {
    const { scale, groundY, targetX, bridgeStartX, bridgeEndX, bridgeY } = layout;

    // 若两岛间有断崖（数学/英语/拼音），命中后升起马里奥悬浮踏脚砖块
    if (this.subject !== 'chinese') {
      const steps = 3;
      const span = bridgeEndX - bridgeStartX;
      for (let i = 0; i < steps; i++) {
        const bx = bridgeStartX + span * ((i + 0.5) / steps);
        const rise = this.targetRestored ? easeOutBack(clamp(this.gateOpenProgress * 1.4 - i * 0.15, 0, 1)) : 0.18;
        const by = bridgeY + (1 - rise) * 26 * scale;
        ctx.save();
        ctx.globalAlpha = this.targetRestored ? 1 : 0.45;
        drawBrickBox(ctx, bx - 16 * scale, by - 6 * scale, 32 * scale, 14 * scale, {
          main: '#D97236',
          top: '#F5A572',
          side: '#9E4B1B',
          radius: 4 * scale,
          depth: 3 * scale,
          mortar: true,
        });
        ctx.restore();
      }
    }

    // 右侧红砖浮空台 + 悬浮闪耀马里奥黄金 `?` 砖块
    const bob = this.targetRestored ? 0 : Math.sin(this.clockMs * 0.006) * 3.5 * scale;
    const bumpY = -Math.sin(this.questionBlockBump * Math.PI) * 22 * scale;
    const blockY = groundY - 76 * scale + bob + bumpY;
    const blockSize = 46 * scale;

    ctx.save();
    ctx.translate(targetX, 0);

    // 底部双块马里奥红砖基座
    drawBrickBox(ctx, -40 * scale, groundY - 22 * scale, 38 * scale, 22 * scale, {
      main: '#D96A32',
      top: '#F59F70',
      side: '#9E4317',
      radius: 5 * scale,
      depth: 3.5 * scale,
      mortar: true,
    });
    drawBrickBox(ctx, 2 * scale, groundY - 22 * scale, 38 * scale, 22 * scale, {
      main: '#D96A32',
      top: '#F59F70',
      side: '#9E4317',
      radius: 5 * scale,
      depth: 3.5 * scale,
      mortar: true,
    });

    // 悬空问号块下方地面柔和阴影
    ctx.fillStyle = 'rgba(28, 42, 72, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, groundY - 24 * scale, 20 * scale, 4.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, blockY);

    if (!this.targetRestored) {
      // 未顶开：璀璨脉冲黄金光晕
      const pulse = 1 + Math.sin(this.clockMs * 0.008) * 0.1;
      ctx.fillStyle = 'rgba(255, 214, 56, 0.30)';
      ctx.beginPath();
      ctx.arc(0, 0, 34 * scale * pulse, 0, Math.PI * 2);
      ctx.fill();

      if (this.spriteManifest && this.spriteManifest.propQuestionBlock) {
        this._drawAnchoredSprite(ctx, this.spriteManifest.propQuestionBlock, 64 * scale, 0.5, 0.5);
      } else {
        drawBrickBox(ctx, -blockSize * 0.5, -blockSize * 0.5, blockSize, blockSize, {
          main: '#FFC119',
          top: '#FFF29C',
          side: '#CC8200',
          radius: 8 * scale,
          depth: 5.5 * scale,
          plasticGrad: true,
          outlineWidth: 1.8,
        });

        // 四角经典铜铆钉
        const rv = blockSize * 0.36;
        ctx.fillStyle = '#9E5800';
        const corners = [
          [-rv, -rv],
          [rv, -rv],
          [-rv, rv],
          [rv, rv],
        ];
        for (let i = 0; i < corners.length; i++) {
          ctx.beginPath();
          ctx.arc(corners[i][0], corners[i][1], 2.5 * scale, 0, Math.PI * 2);
          ctx.fill();
        }

        // 立体粗体 `?` 问号
        ctx.font = `900 ${Math.round(28 * scale)}px "PingFang SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#9A5400';
        ctx.fillText('?', 2 * scale, 3.5 * scale);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('?', 0, 1.5 * scale);
      }
    } else {
      // 顶开后：变成带铆钉的青铜已使用砖块！
      drawBrickBox(ctx, -blockSize * 0.5, -blockSize * 0.5, blockSize, blockSize, {
        main: '#A8764B',
        top: '#CCA078',
        side: '#754C2A',
        radius: 8 * scale,
        depth: 5 * scale,
        outlineWidth: 1.7,
      });
      const rv = blockSize * 0.35;
      ctx.fillStyle = '#5C3A1E';
      ctx.beginPath();
      ctx.arc(-rv, -rv, 2.5 * scale, 0, Math.PI * 2);
      ctx.arc(rv, -rv, 2.5 * scale, 0, Math.PI * 2);
      ctx.arc(-rv, rv, 2.5 * scale, 0, Math.PI * 2);
      ctx.arc(rv, rv, 2.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      // 顶开小星勾
      ctx.fillStyle = '#FFE478';
      drawStarPath(ctx, 0, 0, 10 * scale, 4.8 * scale);
      ctx.fill();
    }

    // 下方清晰题目/情境标签铭牌
    this._drawTargetPlaque(ctx, 0, blockSize * 0.5 + 15 * scale, scale, this.targetLabel || '黄金问号块', this.targetRestored);

    if (this.shieldFlash > 0.05) {
      ctx.strokeStyle = `rgba(255, 184, 28, ${this.shieldFlash.toFixed(2)})`;
      ctx.lineWidth = 4.2 * scale;
      ctx.beginPath();
      ctx.arc(0, 0, 36 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 机关 2：我的世界红石工作台拼桥 (craft_bridge) */
  _drawEncounterCraftBridge(ctx, layout) {
    const { scale, groundY, targetX, targetY, bridgeStartX } = layout;

    // 左侧岸边迷你我的世界工作台方块
    drawBrickBox(ctx, bridgeStartX - 24 * scale, groundY - 22 * scale, 22 * scale, 22 * scale, {
      main: '#B87840',
      top: '#E0A86E',
      side: '#804E22',
      radius: 4 * scale,
      depth: 3 * scale,
      outlineWidth: 1.3,
    });
    // 工作台顶面 3x3 合成格纹
    ctx.strokeStyle = 'rgba(72, 40, 14, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bridgeStartX - 20 * scale, groundY - 19 * scale, 14 * scale, 7 * scale);

    // 中央断桥虚线蓝图槽位 + 已飞入落位的我的世界彩色砖块
    const slots = this._getBridgeSlots(layout, this.bridgeTargetCount);
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const placed = this.bridgePlacedSlots.indexOf(slot.index) !== -1 || this.gateOpenProgress >= 0.98;
      if (placed) {
        const sw = MINECRAFT_BRIDGE_PALETTE[i % MINECRAFT_BRIDGE_PALETTE.length];
        drawBrickBox(
          ctx,
          slot.x - slot.width * 0.5,
          slot.y - slot.height * 0.5,
          slot.width,
          slot.height,
          {
            main: sw.main,
            top: sw.top,
            side: sw.side,
            radius: 4 * scale,
            depth: 4 * scale,
            studs: 1,
            mortar: true,
          }
        );
      } else {
        ctx.save();
        ctx.setLineDash([4.5 * scale, 3 * scale]);
        ctx.strokeStyle = 'rgba(47, 128, 237, 0.58)';
        ctx.fillStyle = 'rgba(130, 210, 255, 0.14)';
        ctx.lineWidth = 2 * scale;
        roundRect(ctx, slot.x - slot.width * 0.5, slot.y - slot.height * 0.5, slot.width, slot.height, 4 * scale);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 右侧发光装甲红石砖块靶标
    const bounceY = Math.sin(this.targetBounce * Math.PI) * -8 * scale;
    ctx.save();
    ctx.translate(targetX, targetY + bounceY);

    if (!this.targetRestored) {
      const blockW = 66 * scale;
      const blockH = 56 * scale;
      // 红石微光呼吸晕
      const glow = 0.22 + 0.12 * Math.sin(this.clockMs * 0.008);
      ctx.fillStyle = `rgba(255, 110, 32, ${glow.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, 44 * scale, 0, Math.PI * 2);
      ctx.fill();

      drawBrickBox(ctx, -blockW * 0.5, -blockH * 0.5, blockW, blockH, {
        main: '#2F80ED',
        top: '#7AC0FF',
        side: '#1B57B0',
        radius: 9 * scale,
        depth: 6 * scale,
        studs: 3,
        mortar: true,
        outlineWidth: 1.6,
      });

      // 四角红石能量晶点
      ctx.fillStyle = '#FF5526';
      const dx = blockW * 0.38;
      const dy = blockH * 0.34;
      ctx.fillRect(-dx - 3 * scale, -dy - 3 * scale, 6 * scale, 6 * scale);
      ctx.fillRect(dx - 3 * scale, -dy - 3 * scale, 6 * scale, 6 * scale);
      ctx.fillRect(-dx - 3 * scale, dy - 3 * scale, 6 * scale, 6 * scale);
      ctx.fillRect(dx - 3 * scale, dy - 3 * scale, 6 * scale, 6 * scale);

      const rawLabel = this.targetLabel || '拼桥砖';
      const shortLabel = rawLabel.length > 6 ? `${rawLabel.slice(0, 5)}…` : rawLabel;
      const fontSize = Math.round((shortLabel.length >= 5 ? 12.5 : 15) * scale);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${fontSize}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortLabel, 0, 2 * scale, blockW * 0.74);
    } else {
      // 击碎后升起欢快“通车!”绿金小旗
      drawBrickBox(ctx, -3 * scale, -34 * scale, 6 * scale, 56 * scale, {
        main: '#FFB81C',
        top: '#FFE07D',
        side: '#CC8400',
        radius: 3 * scale,
        depth: 2 * scale,
      });
      drawBrickBox(ctx, 2 * scale, -34 * scale, 38 * scale, 22 * scale, {
        main: '#19C37D',
        top: '#6BE8AD',
        side: '#118B58',
        radius: 5 * scale,
        depth: 2.5 * scale,
      });
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${Math.round(12 * scale)}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('通车!', 21 * scale, -23 * scale);
    }

    if (this.shieldFlash > 0.05) {
      ctx.strokeStyle = `rgba(255, 184, 28, ${this.shieldFlash.toFixed(2)})`;
      ctx.lineWidth = 4.5 * scale;
      ctx.beginPath();
      ctx.arc(0, 0, 42 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 机关 3：绿色砖块水管 / 红石矿车疾驰 (pipe_dash) */
  _drawEncounterPipeDash(ctx, layout) {
    const { scale, groundY, targetX, bridgeStartX, bridgeEndX } = layout;

    // 1) 跨越悬崖的红石矿车铁轨（枕木 + 双钢轨 + 发光红石火把）
    const railY = groundY - 2 * scale;
    const railStart = bridgeStartX - 10 * scale;
    const railEnd = targetX - 24 * scale;
    const railSpan = Math.max(40, railEnd - railStart);

    // 枕木桥底板
    drawBrickBox(ctx, railStart, railY, railSpan, 9 * scale, {
      main: '#8E5C34',
      top: '#BA8352',
      side: '#633D1E',
      radius: 3 * scale,
      depth: 3 * scale,
    });
    // 枕木横条
    const tieStep = 14 * scale;
    ctx.fillStyle = '#6E4320';
    for (let tx = railStart + 5 * scale; tx < railEnd - 4 * scale; tx += tieStep) {
      ctx.fillRect(tx, railY - 2 * scale, 5 * scale, 4 * scale);
    }
    // 闪亮钢轨 + 激活时的红石充能亮线
    ctx.fillStyle = this.targetRestored ? '#FF5E2B' : '#C5D3E3';
    ctx.fillRect(railStart, railY - 3 * scale, railSpan, 2.6 * scale);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(railStart, railY - 3 * scale, railSpan, 1 * scale);

    // 红石小火把（轨道起点）
    ctx.fillStyle = '#7D4E28';
    ctx.fillRect(railStart + 8 * scale, railY - 14 * scale, 4 * scale, 12 * scale);
    ctx.fillStyle = this.targetRestored ? '#FF3B1F' : '#B85645';
    ctx.beginPath();
    ctx.arc(railStart + 10 * scale, railY - 16 * scale, 4 * scale, 0, Math.PI * 2);
    ctx.fill();
    if (this.targetRestored) {
      ctx.fillStyle = 'rgba(255, 90, 32, 0.35)';
      ctx.beginPath();
      ctx.arc(railStart + 10 * scale, railY - 16 * scale, 9 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2) 右岛标志性祖母绿马里奥像素水管（带高光条 + 粗口沿 + 弹飞锁盖）
    const bounceY = Math.sin(this.targetBounce * Math.PI) * -6 * scale;
    ctx.save();
    ctx.translate(targetX, groundY + bounceY);

    // 命中后的翠绿传送漩涡光柱
    if (this.targetRestored) {
      const pulse = 0.75 + Math.sin(this.clockMs * 0.014) * 0.25;
      const beamGrad = ctx.createLinearGradient(0, -58 * scale, 0, -108 * scale);
      beamGrad.addColorStop(0, `rgba(60, 245, 148, ${(0.55 * pulse).toFixed(3)})`);
      beamGrad.addColorStop(1, 'rgba(60, 245, 148, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(-20 * scale, -108 * scale, 40 * scale, 52 * scale);
    }

    // 水管圆柱管身与顶沿（优先绘制高精盲盒绿水管贴图）
    const bodyW = 42 * scale;
    const bodyH = 44 * scale;
    const lipW = 54 * scale;
    const lipH = 18 * scale;
    if (this.spriteManifest && this.spriteManifest.propGreenPipe) {
      this._drawAnchoredSprite(ctx, this.spriteManifest.propGreenPipe, 78 * scale, 0.5, 0.92, 0, 2 * scale);
    } else {
      const pipeGrad = ctx.createLinearGradient(-bodyW * 0.5, 0, bodyW * 0.5, 0);
      pipeGrad.addColorStop(0, '#12854B');
      pipeGrad.addColorStop(0.24, '#24D174');
      pipeGrad.addColorStop(0.42, '#8CFFBE'); // 经典马里奥亮面反光竖条
      pipeGrad.addColorStop(0.68, '#1BB865');
      pipeGrad.addColorStop(1, '#0F6B3C');
      ctx.fillStyle = pipeGrad;
      roundRect(ctx, -bodyW * 0.5, -bodyH, bodyW, bodyH, 3 * scale);
      ctx.fill();
      ctx.strokeStyle = '#143825';
      ctx.lineWidth = 2 * scale;
      ctx.stroke();

      const lipGrad = ctx.createLinearGradient(-lipW * 0.5, 0, lipW * 0.5, 0);
      lipGrad.addColorStop(0, '#148F52');
      lipGrad.addColorStop(0.22, '#2AE07D');
      lipGrad.addColorStop(0.38, '#A6FFCC');
      lipGrad.addColorStop(0.7, '#1DC26B');
      lipGrad.addColorStop(1, '#0E6B3C');
      ctx.fillStyle = lipGrad;
      roundRect(ctx, -lipW * 0.5, -bodyH - lipH + 2 * scale, lipW, lipH, 5 * scale);
      ctx.fill();
      ctx.strokeStyle = '#143825';
      ctx.lineWidth = 2 * scale;
      ctx.stroke();
    }

    // 水管锁盖（未命中扣在管口；命中后向右上旋转弹飞！）
    if (!this.targetRestored || this.pipeLidPop < 0.96) {
      const pop = this.targetRestored ? this.pipeLidPop : 0;
      ctx.save();
      ctx.translate(pop * 46 * scale, -bodyH - lipH - 2 * scale - Math.sin(pop * Math.PI) * 44 * scale + pop * 18 * scale);
      ctx.rotate(pop * 2.8);
      ctx.globalAlpha = 1 - pop * 0.95;
      drawBrickBox(ctx, -22 * scale, -10 * scale, 44 * scale, 12 * scale, {
        main: '#FFB81C',
        top: '#FFF0A0',
        side: '#C97F00',
        radius: 4 * scale,
        depth: 2.5 * scale,
      });
      ctx.fillStyle = '#1F2A44';
      ctx.beginPath();
      ctx.arc(0, -4 * scale, 3 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 管身铭牌
    this._drawTargetPlaque(ctx, 0, -22 * scale, scale, this.targetLabel || '绿水管', this.targetRestored);

    if (this.shieldFlash > 0.05) {
      ctx.strokeStyle = `rgba(255, 184, 28, ${this.shieldFlash.toFixed(2)})`;
      ctx.lineWidth = 4 * scale;
      ctx.beginPath();
      ctx.arc(0, -34 * scale, 38 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 机关 4：关底城堡破盾 + 黄金升旗 + 开宝箱 (boss_castle) */
  _drawEncounterBossCastle(ctx, layout) {
    const { scale, groundY, targetX, bridgeStartX, bridgeEndX, bridgeY } = layout;

    // 若两岛间有断崖，铺设皇家石砖城堡引桥
    if (this.subject !== 'chinese') {
      const span = bridgeEndX - bridgeStartX;
      drawBrickBox(ctx, bridgeStartX - 4 * scale, bridgeY - 2 * scale, span + 8 * scale, 13 * scale, {
        main: '#97A4B5',
        top: '#CBD5E3',
        side: '#6A7688',
        radius: 4 * scale,
        depth: 3.5 * scale,
        mortar: true,
      });
    }

    const bounceY = Math.sin(this.targetBounce * Math.PI) * -5 * scale;
    ctx.save();
    ctx.translate(targetX, groundY + bounceY);

    // 1) 迷你体素石砖城堡主塔（居中偏右）
    const towerX = 16 * scale;
    drawBrickBox(ctx, towerX - 24 * scale, -72 * scale, 48 * scale, 72 * scale, {
      main: '#94A2B5',
      top: '#C7D3E3',
      side: '#667488',
      radius: 5 * scale,
      depth: 4 * scale,
      mortar: true,
    });
    // 城堡顶垛口（3 颗立体城垛）
    for (let i = -1; i <= 1; i++) {
      drawBrickBox(ctx, towerX + i * 16 * scale - 6 * scale, -82 * scale, 12 * scale, 12 * scale, {
        main: '#8A98AC',
        top: '#C2CEE0',
        side: '#5E6C80',
        radius: 2.5 * scale,
        depth: 2 * scale,
      });
    }
    // 温暖拱门窗
    ctx.fillStyle = this.targetRestored ? '#FFE57F' : '#3C4A61';
    roundRect(ctx, towerX - 10 * scale, -34 * scale, 20 * scale, 34 * scale, 10 * scale);
    ctx.fill();

    // 2) 高耸马里奥黄金升旗杆（城堡左后侧）
    const poleX = -16 * scale;
    ctx.fillStyle = '#DCE6F2';
    ctx.fillRect(poleX - 2 * scale, -104 * scale, 4 * scale, 104 * scale);
    ctx.strokeStyle = 'rgba(30, 42, 68, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(poleX - 2 * scale, -104 * scale, 4 * scale, 104 * scale);
    // 旗杆顶黄金圆球
    ctx.fillStyle = '#FFD43B';
    ctx.beginPath();
    ctx.arc(poleX, -106 * scale, 5.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9E6200';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 黄金三角胜利旗帜（命中后从底端欢快滑升到杆顶！）
    const flagY = lerp(-24 * scale, -96 * scale, clamp(this.flagProgress, 0, 1));
    ctx.save();
    ctx.translate(poleX + 2 * scale, flagY);
    const flutter = Math.sin(this.clockMs * 0.012) * 2.5 * scale;
    ctx.fillStyle = this.targetRestored ? '#FFB81C' : '#FF6B4A';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(28 * scale, 7 * scale + flutter);
    ctx.lineTo(0, 15 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7A4200';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 旗面小星星
    ctx.fillStyle = '#FFFFFF';
    drawStarPath(ctx, 10 * scale, 7.5 * scale, 4 * scale, 2 * scale);
    ctx.fill();
    ctx.restore();

    // 3) 软陶木质金边宝箱（开启态优先使用高精盲盒闪光宝箱精灵）
    const chestX = 8 * scale;
    const chestY = -20 * scale;
    if (this.targetRestored && this.spriteManifest && this.spriteManifest.propTreasureChest) {
      const popScale = 0.88 + 0.12 * easeOutBack(clamp(this.chestOpenProgress, 0, 1));
      ctx.save();
      ctx.translate(chestX, 2 * scale);
      ctx.scale(popScale, popScale);
      this._drawAnchoredSprite(ctx, this.spriteManifest.propTreasureChest, 76 * scale, 0.5, 0.92);
      ctx.restore();
    } else {
      // 宝箱底箱
      drawBrickBox(ctx, chestX - 18 * scale, chestY, 36 * scale, 20 * scale, {
        main: '#B87234',
        top: '#D99657',
        side: '#7D491B',
        radius: 4 * scale,
        depth: 2.5 * scale,
      });
      // 宝箱开启内部金色宝光
      if (this.chestOpenProgress > 0.08) {
        ctx.fillStyle = `rgba(255, 224, 76, ${(0.85 * clamp(this.chestOpenProgress, 0, 1)).toFixed(3)})`;
        roundRect(ctx, chestX - 14 * scale, chestY - 5 * scale, 28 * scale, 10 * scale, 4 * scale);
        ctx.fill();
      }
      // 宝箱盖（沿后铰链掀开）
      ctx.save();
      ctx.translate(chestX - 18 * scale, chestY + 2 * scale);
      ctx.rotate(-clamp(this.chestOpenProgress, 0, 1.15) * 0.85);
      drawBrickBox(ctx, 0, -10 * scale, 36 * scale, 11 * scale, {
        main: '#C9813F',
        top: '#EBAC6E',
        side: '#8A5220',
        radius: 4 * scale,
        depth: 2 * scale,
      });
      // 铁金锁扣
      ctx.fillStyle = '#FFE066';
      roundRect(ctx, 15 * scale, -3 * scale, 6 * scale, 7 * scale, 1.5 * scale);
      ctx.fill();
      ctx.restore();
    }

    // 4) 守门呆萌 Q 弹果冻护盾靶（优先使用高精盲盒果冻小怪护盾靶精灵）
    if (!this.targetRestored) {
      const squish = Math.sin(this.clockMs * 0.007) * 0.07;
      ctx.save();
      ctx.translate(-22 * scale, -2 * scale);
      ctx.scale(1 + squish, 1 - squish);

      if (this.spriteManifest && this.spriteManifest.propSlimeShield) {
        this._drawAnchoredSprite(ctx, this.spriteManifest.propSlimeShield, 78 * scale, 0.5, 0.92, 0, 4 * scale);
      } else {
        // 半透明 Q 弹果冻绿外层体素史莱姆
        drawBrickBox(ctx, -22 * scale, -44 * scale, 44 * scale, 42 * scale, {
          main: 'rgba(62, 219, 126, 0.86)',
          top: 'rgba(176, 255, 206, 0.92)',
          side: 'rgba(28, 158, 84, 0.9)',
          radius: 10 * scale,
          depth: 4 * scale,
          outlineColor: '#145C33',
          outlineWidth: 1.8,
        });
        // 内核小方块
        ctx.fillStyle = 'rgba(26, 175, 92, 0.6)';
        roundRect(ctx, -13 * scale, -32 * scale, 26 * scale, 22 * scale, 5 * scale);
        ctx.fill();
        // 呆萌大大搞怪眼
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-8 * scale, -28 * scale, 6 * scale, 0, Math.PI * 2);
        ctx.arc(8 * scale, -28 * scale, 5.2 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#182438';
        ctx.beginPath();
        ctx.arc(-6.5 * scale, -27.5 * scale, 2.8 * scale, 0, Math.PI * 2);
        ctx.arc(7 * scale, -28.5 * scale, 2.6 * scale, 0, Math.PI * 2);
        ctx.fill();
        // 呆萌小波浪嘴
        ctx.strokeStyle = '#145C33';
        ctx.lineWidth = 2 * scale;
        ctx.beginPath();
        ctx.arc(0, -17 * scale, 4.5 * scale, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      }

      // 史莱姆举着的目标铭牌
      this._drawTargetPlaque(ctx, 0, -68 * scale, scale, this.targetLabel || '城堡护盾', false);
      ctx.restore();
    } else {
      this._drawTargetPlaque(ctx, -10 * scale, -64 * scale, scale, '宝箱开启!', true);
    }

    if (this.shieldFlash > 0.05) {
      ctx.strokeStyle = `rgba(255, 184, 28, ${this.shieldFlash.toFixed(2)})`;
      ctx.lineWidth = 4.5 * scale;
      ctx.beginPath();
      ctx.arc(-20 * scale, -24 * scale, 36 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  /** 清晰可读的靶标铭牌气泡 */
  _drawTargetPlaque(ctx, x, y, scale, rawText, active) {
    const text = String(rawText || '').slice(0, 7);
    if (!text) return;
    const bw = Math.max(48 * scale, (text.length * 10.5 + 18) * scale);
    const bh = 21 * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = active ? '#FFF4C2' : 'rgba(255, 255, 255, 0.95)';
    ctx.strokeStyle = active ? '#E89B00' : '#263554';
    ctx.lineWidth = 1.8 * scale;
    roundRect(ctx, -bw * 0.5, -bh * 0.5, bw, bh, 8 * scale);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1D2942';
    ctx.font = `800 ${Math.round(11.5 * scale)}px "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0.5 * scale, bw - 8 * scale);
    ctx.restore();
  }

  _drawPigeonGuard(ctx, x, groundY, scale, bubbleText, happy) {
    ctx.save();
    ctx.translate(x, groundY);

    if (this.spriteManifest && this.spriteManifest.pigeon) {
      ctx.save();
      // 英语右侧站长稍微朝左面向主角应援
      ctx.scale(-1, 1);
      this._drawAnchoredSprite(ctx, this.spriteManifest.pigeon, 72 * scale, 0.5, 0.92, 0, 2 * scale);
      ctx.restore();
    } else {
      drawBrickBox(ctx, -14 * scale, -30 * scale, 28 * scale, 28 * scale, {
        main: '#6E9EEB',
        top: '#A5C6FA',
        side: '#4A77C2',
        radius: 10 * scale,
        depth: 3 * scale,
      });
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, -10 * scale, -18 * scale, 18 * scale, 14 * scale, 6 * scale);
      ctx.fill();

      drawBrickBox(ctx, -11 * scale, -37 * scale, 22 * scale, 8 * scale, {
        main: '#2F80ED',
        top: '#78B4FF',
        side: '#1B57B0',
        radius: 4 * scale,
        depth: 2 * scale,
      });

      ctx.fillStyle = '#1F2A44';
      if (happy) {
        ctx.strokeStyle = '#1F2A44';
        ctx.lineWidth = 2 * scale;
        ctx.beginPath();
        ctx.arc(-5 * scale, -22 * scale, 3 * scale, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(-5 * scale, -22 * scale, 2.7 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FF8A3D';
      ctx.beginPath();
      ctx.moveTo(-14 * scale, -19 * scale);
      ctx.lineTo(-20 * scale, -16 * scale);
      ctx.lineTo(-14 * scale, -14 * scale);
      ctx.closePath();
      ctx.fill();
    }

    const text = String(bubbleText || 'Hi!').slice(0, 10);
    const bw = Math.max(46 * scale, (text.length * 7.5 + 18) * scale);
    const bh = 22 * scale;
    const bx = -bw * 0.55;
    const by = -66 * scale;

    ctx.fillStyle = happy ? '#E5FFF2' : '#FFFFFF';
    ctx.strokeStyle = happy ? '#19C37D' : '#7B61FF';
    ctx.lineWidth = 2 * scale;
    roundRect(ctx, bx, by, bw, bh, 10 * scale);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1F2A44';
    ctx.font = `700 ${Math.round(11.5 * scale)}px "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw * 0.5, by + bh * 0.5 + 0.5);

    ctx.restore();
  }

  _drawVoxelTree(ctx, x, groundY, scale) {
    ctx.save();
    ctx.translate(x, groundY);
    drawBrickBox(ctx, -8 * scale, -44 * scale, 16 * scale, 44 * scale, {
      main: '#A96B3D',
      top: '#C7895A',
      side: '#7D4B26',
      radius: 4 * scale,
      depth: 3 * scale,
      mortar: true,
    });
    drawBrickBox(ctx, -26 * scale, -78 * scale, 52 * scale, 38 * scale, {
      main: '#24B470',
      top: '#6BE8AD',
      side: '#17824F',
      radius: 10 * scale,
      depth: 5 * scale,
    });
    drawBrickBox(ctx, -18 * scale, -104 * scale, 36 * scale, 30 * scale, {
      main: '#31C980',
      top: '#82F2BC',
      side: '#1D945B',
      radius: 9 * scale,
      depth: 4 * scale,
    });
    ctx.restore();
  }

  // ==========================================================================
  // 英雄小掩体、进度节点、激光瞄准线与蓝色线索扫描光束
  // ==========================================================================
  _drawHeroCover(ctx, layout) {
    const { W, scale, groundY, heroStartNorm } = layout;
    const coverX = W * heroStartNorm + 29 * scale;
    drawBrickBox(ctx, coverX - 12 * scale, groundY - 22 * scale, 22 * scale, 22 * scale, {
      main: '#FF8A3D',
      top: '#FFC08A',
      side: '#CC5F1A',
      radius: 5 * scale,
      depth: 3 * scale,
      studs: 1,
    });
  }

  _drawStepNodes(ctx, layout) {
    const { W, H, scale } = layout;
    const count = clamp(this.totalSteps, 1, 10);
    const dotR = 5.5 * scale;
    const spacing = Math.min(24 * scale, (W * 0.52) / Math.max(1, count));
    const startX = W * 0.5 - ((count - 1) * spacing) * 0.5;
    const y = H - 18 * scale;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.moveTo(startX, y);
    ctx.lineTo(startX + (count - 1) * spacing, y);
    ctx.stroke();

    for (let i = 0; i < count; i++) {
      const nx = startX + i * spacing;
      const done = i < this.stepIndex;
      const current = i === this.stepIndex;
      ctx.fillStyle = done ? '#19C37D' : current ? '#FFB81C' : 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(nx, y, current ? dotR * 1.28 : dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = current ? '#1E2942' : 'rgba(31, 42, 68, 0.28)';
      ctx.lineWidth = 1.8 * scale;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawAimLaser(ctx, layout) {
    const { scale, heroBaseX, groundY, targetX } = layout;
    const startX = heroBaseX + this.duck.peekX + 36 * scale;
    const startY = groundY - 26 * scale;
    const aimY = this._getEncounterImpactY(layout);
    const accent = (SUBJECT_META[this.subject] && SUBJECT_META[this.subject].accentColor) || '#2F80ED';

    ctx.save();
    ctx.globalAlpha = 0.88 * this.aimProgress;
    ctx.strokeStyle = this.streak >= 3 ? `hsl(${Math.floor((this.clockMs * 0.35) % 360)}, 95%, 56%)` : accent;
    ctx.lineWidth = (this.streak >= 3 ? 3.5 : 2.6) * scale;
    ctx.setLineDash([7 * scale, 6 * scale]);
    ctx.lineDashOffset = -(this.clockMs * 0.05);

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(targetX - 8 * scale, aimY);
    ctx.stroke();

    ctx.setLineDash([]);
    const pulse = 1 + Math.sin(this.clockMs * 0.012) * 0.1;
    const r = 18 * scale * pulse;
    ctx.lineWidth = 2.5 * scale;
    ctx.beginPath();
    ctx.arc(targetX - 2 * scale, aimY, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(targetX - 2 * scale, aimY, 3.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawClueScanCone(ctx, layout) {
    const { scale, heroBaseX, groundY, targetX } = layout;
    const originX = heroBaseX + 12 * scale;
    const originY = groundY - 56 * scale;
    const aimY = this._getEncounterImpactY(layout);

    ctx.save();
    const grad = ctx.createLinearGradient(originX, originY, targetX, aimY);
    grad.addColorStop(0, `rgba(56, 200, 255, ${(0.38 * this.ricochetScanAlpha).toFixed(3)})`);
    grad.addColorStop(1, `rgba(56, 200, 255, ${(0.08 * this.ricochetScanAlpha).toFixed(3)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(targetX + 20 * scale, aimY - 40 * scale);
    ctx.lineTo(targetX + 20 * scale, aimY + 34 * scale);
    ctx.closePath();
    ctx.fill();

    const scanX = lerp(originX + 20 * scale, targetX + 10 * scale, this.ricochetScanSweep);
    ctx.strokeStyle = `rgba(120, 232, 255, ${(0.75 * this.ricochetScanAlpha).toFixed(3)})`;
    ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    ctx.moveTo(scanX, aimY - 26 * scale);
    ctx.lineTo(scanX, aimY + 22 * scale);
    ctx.stroke();
    ctx.restore();
  }

  // ==========================================================================
  // 超级无敌星彩虹光环（streak >= 3 激活：柔和马卡龙彩虹光环 + 4 颗环绕金星）
  // ==========================================================================
  _drawSuperStarAura(ctx, scale) {
    const t = this.clockMs * 0.001;
    const hue = Math.floor((this.clockMs * 0.24) % 360);
    const pulse = 1 + Math.sin(t * 9) * 0.07;

    ctx.save();
    ctx.translate(0, -38 * scale);

    // 柔和彩色外发光环
    const grad = ctx.createRadialGradient(0, 0, 12 * scale, 0, 0, 48 * scale * pulse);
    grad.addColorStop(0, `hsla(${hue}, 95%, 72%, 0.34)`);
    grad.addColorStop(0.65, `hsla(${(hue + 75) % 360}, 95%, 70%, 0.20)`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 48 * scale * pulse, 0, Math.PI * 2);
    ctx.fill();

    // 炫彩描边能量圈
    ctx.strokeStyle = `hsla(${(hue + 40) % 360}, 96%, 68%, 0.72)`;
    ctx.lineWidth = 2.6 * scale;
    ctx.beginPath();
    ctx.ellipse(0, 4 * scale, 36 * scale * pulse, 42 * scale * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 4 颗公转像素小金星
    for (let i = 0; i < 4; i++) {
      const ang = t * 3.4 + (i * Math.PI) * 0.5;
      const sx = Math.cos(ang) * 38 * scale;
      const sy = Math.sin(ang) * 30 * scale;
      ctx.fillStyle = i % 2 === 0 ? '#FFE64D' : `hsl(${(hue + i * 90) % 360}, 95%, 72%)`;
      drawStarPath(ctx, sx, sy, 6.2 * scale, 2.8 * scale);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.restore();
  }

  // ==========================================================================
  // 哑光盲盒圆润水滴小黄鸭（胖嘟嘟软胶胶囊轮廓 · 反差萌双泪滴 · 炭灰冰蓝单镜盔）
  // ==========================================================================
  drawBrickDuck(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);

    // 地面柔和椭圆阴影（随跳跃高度动态缩放）
    const hopShadowScale = clamp(1 - Math.abs(this.duck.hopY) / (90 * scale), 0.45, 1);
    ctx.fillStyle = 'rgba(26, 36, 58, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * scale - this.duck.hopY, 24 * scale * hopShadowScale, 6 * scale * hopShadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // streak >= 3 触发马里奥超级无敌星彩虹光环
    if (this.streak >= 3) {
      this._drawSuperStarAura(ctx, scale);
    }

    // 围绕身体质心执行倾斜或 360° 炫酷后空翻
    if (Math.abs(this.duck.flipAngle) > 0.001) {
      ctx.translate(0, -36 * scale);
      ctx.rotate(this.duck.flipAngle);
      ctx.translate(0, 36 * scale);
    } else {
      ctx.rotate(this.duck.tilt);
    }

    // 3D 盲盒四态精灵图模式：根据当前 mood 自动切换 idle / aim / cheer / oops，并实时叠加盲盒穿戴配件
    if (this.spriteManifest) {
      const m = this.spriteManifest;
      let duckSprite = null;
      if (this.duck.mood === 'happy') {
        duckSprite = m.duckCheer || m.duckIdle || m.duckBody;
      } else if (this.duck.mood === 'oops') {
        duckSprite = m.duckOops || m.duckIdle || m.duckBody;
      } else if (this.duck.mood === 'aiming' || this.duck.mood === 'aim') {
        duckSprite = m.duckAim || m.duckIdle || m.duckBody;
      } else {
        duckSprite = m.duckIdle || m.duckAim || m.duckBody;
      }
      if (duckSprite) {
        const breathe = this.duck.mood === 'idle' ? Math.sin(this.clockMs * 0.0042) * 0.018 : 0;
        ctx.scale(1 - breathe, 1 + breathe);
        this._drawBlindBoxGearBack(ctx, scale, 'duck');
        this._drawAnchoredSprite(ctx, duckSprite, 102 * scale, 0.5, 0.92, 0, 2 * scale);
        this._drawBlindBoxGearFront(ctx, scale, 'duck');
        ctx.restore();
        return;
      }
    }

    // 1. 积木能量背包（back 槽位）
    if (this.equippedGear.back === 'brick_pack') {
      this._drawBrickPack(ctx, scale);
    }

    // 2. 胖乎乎珊瑚橙圆润小鸭掌（带奔跑/跳跃双脚交替循环动画）
    const stride = this.duck.hopY < -2 ? Math.sin(this.duck.walkPhase || this.clockMs * 0.025) * 4.5 * scale : 0;
    this._drawMatteDuckFoot(ctx, -9 * scale + stride * 0.4, -3.5 * scale - Math.max(0, stride), scale);
    this._drawMatteDuckFoot(ctx, 9.5 * scale - stride * 0.4, -3.5 * scale - Math.max(0, -stride), scale);

    // 3. 左侧软萌小鸭翅（轻柔扇动）
    const wingRot = Math.sin(this.duck.wingFlap) * (this.duck.mood === 'happy' ? 0.42 : 0.14);
    ctx.save();
    ctx.translate(-18.5 * scale, -25.5 * scale);
    ctx.rotate(wingRot);
    const wingGrad = ctx.createRadialGradient(-2 * scale, -2 * scale, 1 * scale, 0, 2 * scale, 12 * scale);
    wingGrad.addColorStop(0, '#FFF1A6');
    wingGrad.addColorStop(0.55, '#FFD12A');
    wingGrad.addColorStop(1, '#E3A10E');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.ellipse(-2 * scale, 3 * scale, 5.5 * scale, 9.2 * scale, 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 50, 18, 0.62)';
    ctx.lineWidth = 1.4 * scale;
    ctx.stroke();
    ctx.restore();

    // 4. 盲盒水滴胶囊体（丝滑胖圆小身板 + 柔和暖黄哑光径向高光）
    const bodyGrad = ctx.createRadialGradient(-6 * scale, -29 * scale, 3 * scale, 0, -21 * scale, 26 * scale);
    bodyGrad.addColorStop(0, '#FFF3AD');
    bodyGrad.addColorStop(0.52, '#FFD22B');
    bodyGrad.addColorStop(1, '#E4A310');
    ctx.fillStyle = bodyGrad;
    roundRect(ctx, -19 * scale, -35 * scale, 38 * scale, 29 * scale, 15 * scale);
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 50, 18, 0.64)';
    ctx.lineWidth = 1.5 * scale;
    ctx.stroke();

    // 奶黄圆润肚皮反光
    ctx.fillStyle = 'rgba(255, 250, 214, 0.72)';
    ctx.beginPath();
    ctx.ellipse(1 * scale, -20.5 * scale, 9.5 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 哑光炭灰/橄榄战术小背心贴片（精致圆角盲盒配饰）
    drawBrickBox(ctx, -17.5 * scale, -32 * scale, 9.5 * scale, 21 * scale, {
      main: '#485058',
      top: '#6B747E',
      side: '#2F353B',
      radius: 4.5 * scale,
      depth: 1.4 * scale,
      outlineWidth: 1.2,
    });
    drawBrickBox(ctx, 8.5 * scale, -32 * scale, 9.5 * scale, 21 * scale, {
      main: '#485058',
      top: '#6B747E',
      side: '#2F353B',
      radius: 4.5 * scale,
      depth: 1.4 * scale,
      outlineWidth: 1.2,
    });
    ctx.fillStyle = '#333A40';
    roundRect(ctx, -15.5 * scale, -20.5 * scale, 5.8 * scale, 5.2 * scale, 1.8 * scale);
    roundRect(ctx, 10.2 * scale, -20.5 * scale, 5.8 * scale, 5.2 * scale, 1.8 * scale);
    ctx.fill();
    // 胸前亮黄小纽扣搭扣
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(-12.5 * scale, -26.5 * scale, 1.5 * scale, 0, Math.PI * 2);
    ctx.arc(13 * scale, -26.5 * scale, 1.5 * scale, 0, Math.PI * 2);
    ctx.fill();

    // 5. 超饱满哑光软胶圆胶囊头（Teardrop Blind-Box Silhouette）
    const headGrad = ctx.createRadialGradient(-9 * scale, -60 * scale, 4 * scale, 0, -51 * scale, 30 * scale);
    headGrad.addColorStop(0, '#FFF5B8');
    headGrad.addColorStop(0.54, '#FFD229');
    headGrad.addColorStop(1, '#E6A612');
    ctx.fillStyle = headGrad;
    roundRect(ctx, -24.5 * scale, -72.5 * scale, 49 * scale, 42 * scale, 21 * scale);
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 50, 18, 0.66)';
    ctx.lineWidth = 1.6 * scale;
    ctx.stroke();

    // 左侧柔和丝绒哑光柔光斑
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-15.5 * scale, -57 * scale, 4.2 * scale, 9.5 * scale, -0.22, 0, Math.PI * 2);
    ctx.fill();

    // 6. 四态灵动表情 + 反差萌左眼双颗晶莹天蓝小泪滴 + 珊瑚橙嘟嘟嘴
    this._drawDuckFace(ctx, scale, this.duck.mood);

    // 7. 头饰槽位（炭灰圆润盲盒头盔+弯曲冰蓝单镜面 / 星光鸭舌帽 / 萌鸭呆毛）
    if (this.equippedGear.head === 'explorer_helmet') {
      this._drawExplorerHelmet(ctx, scale);
    } else if (this.equippedGear.head === 'sun_cap') {
      this._drawSunCap(ctx, scale);
    } else {
      // 无头盔时露出两簇俏皮软萌小呆毛
      ctx.strokeStyle = '#C98908';
      ctx.lineWidth = 2.6 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2 * scale, -72 * scale);
      ctx.quadraticCurveTo(-5 * scale, -80 * scale, -1 * scale, -82 * scale);
      ctx.moveTo(2 * scale, -72 * scale);
      ctx.quadraticCurveTo(6 * scale, -79 * scale, 9 * scale, -77 * scale);
      ctx.stroke();
    }

    // 8. 护目镜槽位（稳稳架在额顶/头盔眉沿之上，100% 不挡大眼睛与泪滴）
    if (this.equippedGear.eyes === 'orange_goggles') {
      this._drawOrangeGoggles(ctx, scale);
    }

    // 9. 彩色圆角玩具发射器
    this._drawColorToyBlaster(ctx, scale);

    ctx.restore();
  }

  _drawMatteDuckFoot(ctx, cx, cy, scale) {
    const fGrad = ctx.createRadialGradient(cx - 2 * scale, cy - 2 * scale, 1 * scale, cx, cy, 9 * scale);
    fGrad.addColorStop(0, '#FFA375');
    fGrad.addColorStop(0.55, '#FF6F36');
    fGrad.addColorStop(1, '#CC4816');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 7.2 * scale, 4.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110, 42, 12, 0.58)';
    ctx.lineWidth = 1.3 * scale;
    ctx.stroke();
  }

  _drawBrickPack(ctx, scale) {
    drawBrickBox(ctx, -30 * scale, -37 * scale, 16 * scale, 26 * scale, {
      main: '#24A8AD',
      top: '#6BE2E6',
      side: '#167A7E',
      radius: 5.5 * scale,
      depth: 3 * scale,
      plasticGrad: true,
    });
    drawLegoStud(ctx, -22 * scale, -37 * scale, 7.5 * scale, 4.2 * scale, '#FFD12A', '#FFF2A6', '#D69200');
    drawBrickBox(ctx, -28.5 * scale, -24 * scale, 12.5 * scale, 9.5 * scale, {
      main: '#FFB81C',
      top: '#FFE485',
      side: '#D68B00',
      radius: 3 * scale,
      depth: 1.8 * scale,
    });
    ctx.fillStyle = '#FFF9DB';
    ctx.beginPath();
    ctx.arc(-22.2 * scale, -19.5 * scale, 1.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawDuckTeardrops(ctx, leftEyeX, eyeY, scale, mood) {
    // 反差萌标志：左眼下方 2 颗晶莹剔透的天蓝小泪珠（欢呼时收起，平/瞄/惊讶时闪耀！）
    if (mood === 'happy') return;
    const pulse = 1 + Math.sin(this.clockMs * 0.0065) * 0.06;
    const drops = [
      { x: leftEyeX - 2.6 * scale, y: eyeY + 7.2 * scale, r: (mood === 'oops' ? 2.5 : 2.1) * scale * pulse },
      { x: leftEyeX + 1.8 * scale, y: eyeY + 9.2 * scale, r: (mood === 'oops' ? 1.85 : 1.55) * scale * pulse },
    ];
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      ctx.save();
      ctx.translate(d.x, d.y);
      const tGrad = ctx.createRadialGradient(-d.r * 0.3, -d.r * 0.3, d.r * 0.1, 0, 0, d.r * 1.2);
      tGrad.addColorStop(0, '#D4F8FF');
      tGrad.addColorStop(0.52, '#5BD8FF');
      tGrad.addColorStop(1, '#22A8EE');
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.moveTo(0, -d.r * 1.45);
      ctx.quadraticCurveTo(d.r * 1.25, -d.r * 0.1, 0, d.r * 1.05);
      ctx.quadraticCurveTo(-d.r * 1.25, -d.r * 0.1, 0, -d.r * 1.45);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 118, 178, 0.52)';
      ctx.lineWidth = 0.8 * scale;
      ctx.stroke();

      // 泪珠高光小星点
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-d.r * 0.32, -d.r * 0.25, Math.max(0.55, d.r * 0.34), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawDuckFace(ctx, scale, mood) {
    // 软萌蜜桃圆腮红
    ctx.fillStyle = mood === 'happy' ? 'rgba(255, 112, 120, 0.56)' : 'rgba(255, 132, 112, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-15.5 * scale, -44.2 * scale, 4.4 * scale, 2.9 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(17 * scale, -44.2 * scale, 4.4 * scale, 2.9 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    const leftEyeX = -7.8 * scale;
    const rightEyeX = 11.2 * scale;
    const eyeY = -51 * scale;
    const browBob = Math.sin(this.clockMs * 0.004) * 0.55 * scale;

    if (mood === 'happy') {
      ctx.strokeStyle = '#1D2536';
      ctx.lineWidth = 3.1 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY + 1.5 * scale, 4.8 * scale, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightEyeX, eyeY + 1.5 * scale, 4.8 * scale, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      // 开心小弯眉
      ctx.strokeStyle = '#A86200';
      ctx.lineWidth = 1.9 * scale;
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY - 4.8 * scale, 3.8 * scale, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightEyeX, eyeY - 4.8 * scale, 3.8 * scale, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
    } else if (mood === 'oops') {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY, 5.7 * scale, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY, 5.7 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1D2536';
      ctx.lineWidth = 1.6 * scale;
      ctx.stroke();

      ctx.fillStyle = '#182032';
      ctx.beginPath();
      ctx.arc(leftEyeX + 0.8 * scale, eyeY, 2.7 * scale, 0, Math.PI * 2);
      ctx.arc(rightEyeX + 0.8 * scale, eyeY, 2.7 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(leftEyeX - 0.1 * scale, eyeY - 1.1 * scale, 1.15 * scale, 0, Math.PI * 2);
      ctx.arc(rightEyeX - 0.1 * scale, eyeY - 1.1 * scale, 1.15 * scale, 0, Math.PI * 2);
      ctx.fill();

      // 惊讶八字小眉
      ctx.strokeStyle = '#9A5B00';
      ctx.lineWidth = 2 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(leftEyeX - 3.8 * scale, eyeY - 6.8 * scale);
      ctx.lineTo(leftEyeX + 3 * scale, eyeY - 8.6 * scale);
      ctx.moveTo(rightEyeX + 3.8 * scale, eyeY - 6.8 * scale);
      ctx.lineTo(rightEyeX - 3 * scale, eyeY - 8.6 * scale);
      ctx.stroke();
    } else {
      // 盲盒高光泽黑珍珠圆豆眼
      const eyeR = 5.1 * scale;
      ctx.fillStyle = '#171E2E';
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY, eyeR, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY, eyeR, 0, Math.PI * 2);
      ctx.fill();

      // 眼底柔蓝反光
      ctx.fillStyle = 'rgba(135, 195, 255, 0.34)';
      ctx.beginPath();
      ctx.arc(leftEyeX + 0.8 * scale, eyeY + 1.8 * scale, 2.3 * scale, 0, Math.PI * 2);
      ctx.arc(rightEyeX + 0.8 * scale, eyeY + 1.8 * scale, 2.3 * scale, 0, Math.PI * 2);
      ctx.fill();

      // 双颗亮晶晶珍珠高光
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(leftEyeX - 1.7 * scale, eyeY - 1.8 * scale, 2.05 * scale, 0, Math.PI * 2);
      ctx.arc(rightEyeX - 1.7 * scale, eyeY - 1.8 * scale, 2.05 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(leftEyeX + 1.8 * scale, eyeY + 1.6 * scale, 0.95 * scale, 0, Math.PI * 2);
      ctx.arc(rightEyeX + 1.8 * scale, eyeY + 1.6 * scale, 0.95 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#9A5B00';
      ctx.lineCap = 'round';
      if (mood === 'aiming') {
        ctx.lineWidth = 2.3 * scale;
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 4.2 * scale, eyeY - 7.5 * scale);
        ctx.lineTo(leftEyeX + 3.4 * scale, eyeY - 5.7 * scale);
        ctx.moveTo(rightEyeX + 4.2 * scale, eyeY - 7.5 * scale);
        ctx.lineTo(rightEyeX - 3.4 * scale, eyeY - 5.7 * scale);
        ctx.stroke();
      } else {
        ctx.lineWidth = 1.8 * scale;
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 3.4 * scale, eyeY - 6.8 * scale + browBob);
        ctx.quadraticCurveTo(leftEyeX, eyeY - 8 * scale + browBob, leftEyeX + 3 * scale, eyeY - 6.8 * scale + browBob);
        ctx.moveTo(rightEyeX - 3 * scale, eyeY - 6.8 * scale + browBob);
        ctx.quadraticCurveTo(rightEyeX, eyeY - 8 * scale + browBob, rightEyeX + 3.4 * scale, eyeY - 6.8 * scale + browBob);
        ctx.stroke();
      }
    }

    // 反差萌核心标识：左眼下方 2 颗晶莹天蓝小泪滴
    this._drawDuckTeardrops(ctx, leftEyeX, eyeY, scale, mood);

    // 胖嘟嘟珊瑚橙微翘鸭嘴（Plump Coral-Orange Pouty Bill）
    const billCx = 2.6 * scale;
    const billCy = -40.2 * scale;
    const billRx = (mood === 'happy' ? 11.4 : 10.2) * scale;
    const billRy = (mood === 'happy' ? 5.8 : 5.0) * scale;
    const billGrad = ctx.createRadialGradient(billCx - 2.5 * scale, billCy - 2 * scale, 1 * scale, billCx, billCy, billRx * 1.25);
    billGrad.addColorStop(0, '#FFB38A');
    billGrad.addColorStop(0.48, '#FF6F38');
    billGrad.addColorStop(1, '#D44816');
    ctx.fillStyle = billGrad;
    ctx.beginPath();
    ctx.ellipse(billCx, billCy, billRx, billRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 46, 14, 0.65)';
    ctx.lineWidth = 1.4 * scale;
    ctx.stroke();

    // 唇部柔润高光点
    ctx.fillStyle = 'rgba(255, 224, 200, 0.72)';
    ctx.beginPath();
    ctx.ellipse(billCx - 1.2 * scale, billCy - 2.1 * scale, billRx * 0.48, 1.4 * scale, -0.05, 0, Math.PI * 2);
    ctx.fill();

    if (mood === 'happy') {
      ctx.fillStyle = '#B8341A';
      roundRect(ctx, billCx - 5.2 * scale, billCy + 0.3 * scale, 10.4 * scale, 4.4 * scale, 2.2 * scale);
      ctx.fill();
      ctx.fillStyle = '#FF8296';
      roundRect(ctx, billCx - 3 * scale, billCy + 1.8 * scale, 6 * scale, 2.4 * scale, 1.2 * scale);
      ctx.fill();
    } else {
      // 俏皮微嘟嘴缝线
      ctx.strokeStyle = '#9E320C';
      ctx.lineWidth = 1.45 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(billCx - 6 * scale, billCy + 0.6 * scale);
      ctx.quadraticCurveTo(billCx, billCy + 2.3 * scale, billCx + 6.4 * scale, billCy + 0.4 * scale);
      ctx.stroke();
    }
  }

  _drawExplorerHelmet(ctx, scale) {
    // 哑光炭灰圆弧盲盒探险头盔 + 弯曲冰蓝单面护目镜罩（绝不遮挡眼睛与泪滴）
    const domeGrad = ctx.createRadialGradient(-7 * scale, -77 * scale, 3 * scale, 0, -69 * scale, 30 * scale);
    domeGrad.addColorStop(0, '#6B7582');
    domeGrad.addColorStop(0.55, '#424A54');
    domeGrad.addColorStop(1, '#282E36');

    // 两侧包耳圆润护颊
    ctx.fillStyle = '#383F48';
    roundRect(ctx, -26.5 * scale, -66.5 * scale, 6.2 * scale, 12.5 * scale, 3 * scale);
    roundRect(ctx, 20.3 * scale, -66.5 * scale, 6.2 * scale, 12.5 * scale, 3 * scale);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 24, 30, 0.62)';
    ctx.lineWidth = 1.3 * scale;
    ctx.stroke();

    // 圆润半球顶盔体
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.moveTo(-26 * scale, -61 * scale);
    ctx.quadraticCurveTo(-27.5 * scale, -83.5 * scale, 0, -84 * scale);
    ctx.quadraticCurveTo(27.5 * scale, -83.5 * scale, 26 * scale, -61 * scale);
    ctx.quadraticCurveTo(0, -64.5 * scale, -26 * scale, -61 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 24, 30, 0.7)';
    ctx.lineWidth = 1.6 * scale;
    ctx.stroke();

    // 顶部细微哑光高光弧
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.ellipse(-6 * scale, -77 * scale, 10 * scale, 3.2 * scale, -0.18, 0, Math.PI * 2);
    ctx.fill();

    // 标志性弯曲单面冰蓝护目镜罩（Curved Single Ice-Blue Goggle Visor）
    const visorGrad = ctx.createLinearGradient(-19 * scale, -73 * scale, 19 * scale, -62 * scale);
    visorGrad.addColorStop(0, '#A6F4FF');
    visorGrad.addColorStop(0.45, '#4DD2FF');
    visorGrad.addColorStop(1, '#1A9CE0');

    // 护目镜黑框底托
    ctx.fillStyle = '#1F2630';
    ctx.beginPath();
    ctx.moveTo(-21.5 * scale, -67.5 * scale);
    ctx.quadraticCurveTo(0, -75 * scale, 21.5 * scale, -67.5 * scale);
    ctx.quadraticCurveTo(22.5 * scale, -62.5 * scale, 19.5 * scale, -60.5 * scale);
    ctx.quadraticCurveTo(0, -65 * scale, -19.5 * scale, -60.5 * scale);
    ctx.quadraticCurveTo(-22.5 * scale, -62.5 * scale, -21.5 * scale, -67.5 * scale);
    ctx.closePath();
    ctx.fill();

    // 冰蓝曲面镜片本体
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.moveTo(-19 * scale, -66.8 * scale);
    ctx.quadraticCurveTo(0, -73 * scale, 19 * scale, -66.8 * scale);
    ctx.quadraticCurveTo(19.6 * scale, -63.4 * scale, 17.5 * scale, -62 * scale);
    ctx.quadraticCurveTo(0, -66 * scale, -17.5 * scale, -62 * scale);
    ctx.quadraticCurveTo(-19.6 * scale, -63.4 * scale, -19 * scale, -66.8 * scale);
    ctx.closePath();
    ctx.fill();

    // 镜片斜角晶莹反光条
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.1 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12 * scale, -67.4 * scale);
    ctx.lineTo(-6.5 * scale, -64.4 * scale);
    ctx.moveTo(4 * scale, -69 * scale);
    ctx.lineTo(8.5 * scale, -66.2 * scale);
    ctx.stroke();
  }

  // ==========================================================================
  // 佛系卡皮巴拉可切换主角（暖焦糖哑光花生豆身材 · 三根小呆毛 · 一字淡定眼 · 欢呼顶橘子）
  // ==========================================================================
  drawCapybaraHero(ctx, xOrLayout, yArg, scaleArg) {
    let x;
    let y;
    let scale;
    if (xOrLayout && typeof xOrLayout === 'object') {
      scale = xOrLayout.scale || 1;
      const breathY = Math.sin(this.clockMs * 0.0052) * 2.1 * scale;
      x = xOrLayout.heroBaseX + this.duck.peekX + this.duck.recoilX;
      y = xOrLayout.groundY + this.duck.hopY + this.duck.crouchY + breathY;
    } else {
      x = xOrLayout;
      y = yArg;
      scale = scaleArg || 1;
    }

    ctx.save();
    ctx.translate(x, y);

    // 地面柔和椭圆阴影
    const hopShadowScale = clamp(1 - Math.abs(this.duck.hopY) / (90 * scale), 0.45, 1);
    ctx.fillStyle = 'rgba(36, 22, 12, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * scale - this.duck.hopY, 25 * scale * hopShadowScale, 6 * scale * hopShadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // streak >= 3 触发马里奥超级无敌星彩虹光环
    if (this.streak >= 3) {
      this._drawSuperStarAura(ctx, scale);
    }

    // 围绕身体质心执行倾斜或 360° 炫酷后空翻
    if (Math.abs(this.duck.flipAngle) > 0.001) {
      ctx.translate(0, -36 * scale);
      ctx.rotate(this.duck.flipAngle);
      ctx.translate(0, 36 * scale);
    } else {
      ctx.rotate(this.duck.tilt);
    }

    // 3D 盲盒卡皮巴拉四态精灵图模式：根据 mood 自动切换 idle / aim / cheer(头顶小橘子) / oops，并实时叠加盲盒穿戴配件
    if (this.spriteManifest) {
      const m = this.spriteManifest;
      let capySprite = null;
      if (this.duck.mood === 'happy') {
        capySprite = m.capybaraCheer || m.capybaraIdle || m.capybaraBody;
      } else if (this.duck.mood === 'oops') {
        capySprite = m.capybaraOops || m.capybaraIdle || m.capybaraBody;
      } else if (this.duck.mood === 'aiming' || this.duck.mood === 'aim') {
        capySprite = m.capybaraAim || m.capybaraIdle || m.capybaraBody;
      } else {
        capySprite = m.capybaraIdle || m.capybaraAim || m.capybaraBody;
      }
      if (capySprite) {
        const breathe = this.duck.mood === 'idle' ? Math.sin(this.clockMs * 0.0038) * 0.016 : 0;
        ctx.scale(1 - breathe, 1 + breathe);
        this._drawBlindBoxGearBack(ctx, scale, 'capybara');
        this._drawAnchoredSprite(ctx, capySprite, 102 * scale, 0.5, 0.92, 0, 2 * scale);
        this._drawBlindBoxGearFront(ctx, scale, 'capybara');
        ctx.restore();
        return;
      }
    }

    // 1. 积木能量背包（back 槽位）
    if (this.equippedGear.back === 'brick_pack') {
      this._drawBrickPack(ctx, scale);
    }

    // 2. 深可可圆墩墩短脚掌（带奔跑跳跃步态）
    const stride = this.duck.hopY < -2 ? Math.sin(this.duck.walkPhase || this.clockMs * 0.025) * 4.2 * scale : 0;
    const drawCapyFoot = (fx, fy) => {
      ctx.fillStyle = '#6B3A1C';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 7.2 * scale, 4.8 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#47240F';
      ctx.lineWidth = 1.4 * scale;
      ctx.stroke();
      // 小脚趾刻痕
      ctx.strokeStyle = 'rgba(54, 24, 8, 0.55)';
      ctx.lineWidth = 1 * scale;
      ctx.beginPath();
      ctx.moveTo(fx + 1.8 * scale, fy + 1 * scale);
      ctx.lineTo(fx + 1.8 * scale, fy + 4 * scale);
      ctx.stroke();
    };
    drawCapyFoot(-10.5 * scale + stride * 0.4, -3.8 * scale - Math.max(0, stride));
    drawCapyFoot(10.5 * scale - stride * 0.4, -3.8 * scale - Math.max(0, -stride));

    // 3. 深可可圆圆小耳朵（头顶左右对称）
    const drawCapyEar = (ex, ey, rot) => {
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(rot);
      ctx.fillStyle = '#7A4322';
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.2 * scale, 7.2 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4E2811';
      ctx.lineWidth = 1.4 * scale;
      ctx.stroke();
      ctx.fillStyle = '#572C12';
      ctx.beginPath();
      ctx.ellipse(0, 0.6 * scale, 3.2 * scale, 4.1 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawCapyEar(-19.5 * scale, -66.5 * scale, -0.35);
    drawCapyEar(19.5 * scale, -66.5 * scale, 0.35);

    // 4. 暖焦糖哑光花生豆胖团子躯干（Plump Peanut-Bean Body）
    const bodyGrad = ctx.createRadialGradient(-7 * scale, -44 * scale, 5 * scale, 0, -34 * scale, 38 * scale);
    bodyGrad.addColorStop(0, '#E6AE7E');
    bodyGrad.addColorStop(0.55, '#C98552');
    bodyGrad.addColorStop(1, '#A66233');
    ctx.fillStyle = bodyGrad;

    // 饱满下身肚团
    ctx.beginPath();
    ctx.ellipse(0, -21.5 * scale, 22.5 * scale, 18.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5E3317';
    ctx.lineWidth = 1.6 * scale;
    ctx.stroke();

    // 浅暖奶油焦糖肚皮高光
    ctx.fillStyle = 'rgba(246, 206, 168, 0.56)';
    ctx.beginPath();
    ctx.ellipse(0.5 * scale, -20 * scale, 13.5 * scale, 11.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 浑圆大脑袋（与身躯温柔融合为花生豆曲线）
    const headGrad = ctx.createRadialGradient(-8 * scale, -60 * scale, 4 * scale, 0, -52 * scale, 30 * scale);
    headGrad.addColorStop(0, '#E8B385');
    headGrad.addColorStop(0.56, '#C98552');
    headGrad.addColorStop(1, '#A86435');
    ctx.fillStyle = headGrad;
    roundRect(ctx, -23.5 * scale, -72 * scale, 47 * scale, 40 * scale, 20 * scale);
    ctx.fill();
    ctx.strokeStyle = '#5E3317';
    ctx.lineWidth = 1.6 * scale;
    ctx.stroke();

    // 无缝柔化颈部过渡（消除生硬分界线，呈现整模软胶花生豆质感）
    ctx.fillStyle = '#C98552';
    ctx.beginPath();
    ctx.ellipse(0, -34 * scale, 18.5 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 左侧哑光柔光斑
    ctx.fillStyle = 'rgba(255, 236, 214, 0.30)';
    ctx.beginPath();
    ctx.ellipse(-15 * scale, -57 * scale, 4 * scale, 8.5 * scale, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // 5. 头顶 3 根标志性超萌小呆毛
    ctx.strokeStyle = '#7A4322';
    ctx.lineWidth = 2.4 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.5 * scale, -71.5 * scale);
    ctx.quadraticCurveTo(-7 * scale, -78.5 * scale, -9.5 * scale, -77.5 * scale);
    ctx.moveTo(0, -72 * scale);
    ctx.quadraticCurveTo(0.8 * scale, -80.5 * scale, 3.2 * scale, -79.5 * scale);
    ctx.moveTo(4.8 * scale, -71.5 * scale);
    ctx.quadraticCurveTo(8 * scale, -78 * scale, 10.5 * scale, -76.2 * scale);
    ctx.stroke();

    // 6. 短萌深棕小前爪（左爪柔和晃动，右爪托住玩具发射器）
    const pawWave = Math.sin(this.duck.wingFlap) * (this.duck.mood === 'happy' ? 0.35 : 0.1);
    ctx.save();
    ctx.translate(-17.5 * scale, -24.5 * scale);
    ctx.rotate(pawWave);
    ctx.fillStyle = '#7A4322';
    ctx.beginPath();
    ctx.ellipse(-1.5 * scale, 3.5 * scale, 5 * scale, 7.2 * scale, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4E2811';
    ctx.lineWidth = 1.3 * scale;
    ctx.stroke();
    ctx.restore();

    // 7. 卡皮巴拉面部：圆蜜桃橙腮红 + 每侧 3 根小胡须 + 淡定一字斜眼 + 深可可圆角梯形大鼻吻（Y字鼻+中缝）
    this._drawCapybaraFace(ctx, scale, this.duck.mood);

    // 8. 可选模块换装头饰（星光探险帽 / 护目镜）+ 欢呼时头顶平衡一颗超萌小橘子！
    if (this.equippedGear.head === 'sun_cap') {
      ctx.save();
      ctx.translate(0, -1 * scale);
      this._drawSunCap(ctx, scale);
      ctx.restore();
    }

    if (this.equippedGear.eyes === 'orange_goggles') {
      ctx.save();
      ctx.translate(0, 1.5 * scale);
      this._drawOrangeGoggles(ctx, scale);
      ctx.restore();
    }

    if (this.duck.mood === 'happy') {
      this._drawCapybaraTangerine(ctx, scale, this.equippedGear.head === 'sun_cap' ? -88 * scale : -79 * scale);
    }

    // 9. 右爪托举彩色玩具积木发射器
    this._drawColorToyBlaster(ctx, scale);

    ctx.restore();
  }

  _drawCapybaraFace(ctx, scale, mood) {
    // 1) 圆润蜜桃橙腮红（#FF9966）
    ctx.fillStyle = mood === 'happy' ? 'rgba(255, 138, 88, 0.78)' : 'rgba(255, 153, 102, 0.66)';
    ctx.beginPath();
    ctx.arc(-14.5 * scale, -44.2 * scale, 4.6 * scale, 0, Math.PI * 2);
    ctx.arc(16.2 * scale, -44.2 * scale, 4.6 * scale, 0, Math.PI * 2);
    ctx.fill();

    // 2) 每侧腮帮 3 根精致小胡须短刺（3 tiny whisker nubs on each cheek）
    ctx.strokeStyle = '#5C3016';
    ctx.lineWidth = 1.35 * scale;
    ctx.lineCap = 'round';
    const leftWhiskers = [
      [-18.5, -46.8, -22.2, -47.6],
      [-19.2, -44.2, -23.0, -44.2],
      [-18.5, -41.6, -22.0, -40.7],
    ];
    const rightWhiskers = [
      [19.5, -46.8, 23.0, -47.6],
      [20.2, -44.2, 23.8, -44.2],
      [19.5, -41.6, 22.8, -40.7],
    ];
    ctx.beginPath();
    for (let i = 0; i < leftWhiskers.length; i++) {
      const w = leftWhiskers[i];
      ctx.moveTo(w[0] * scale, w[1] * scale);
      ctx.lineTo(w[2] * scale, w[3] * scale);
    }
    for (let i = 0; i < rightWhiskers.length; i++) {
      const w = rightWhiskers[i];
      ctx.moveTo(w[0] * scale, w[1] * scale);
      ctx.lineTo(w[2] * scale, w[3] * scale);
    }
    ctx.stroke();

    // 3) 标志性情绪超稳“斜一字淡定眼”（happy 变弯弯笑眼，oops 变呆萌圆惊讶眼）
    const leftEyeX = -9.5 * scale;
    const rightEyeX = 11.2 * scale;
    const eyeY = -53.8 * scale;

    if (mood === 'happy') {
      ctx.strokeStyle = '#2B180C';
      ctx.lineWidth = 3 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY + 1.8 * scale, 4.4 * scale, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightEyeX, eyeY + 1.8 * scale, 4.4 * scale, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else if (mood === 'oops') {
      ctx.fillStyle = '#2B180C';
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY, 3.8 * scale, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY, 3.8 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(leftEyeX - 1.1 * scale, eyeY - 1.1 * scale, 1.35 * scale, 0, Math.PI * 2);
      ctx.arc(rightEyeX - 1.1 * scale, eyeY - 1.1 * scale, 1.35 * scale, 0, Math.PI * 2);
      ctx.fill();

      // 额角一滴萌萌天蓝小汗珠
      ctx.fillStyle = '#5BD8FF';
      ctx.beginPath();
      ctx.moveTo(-18.5 * scale, -62.5 * scale);
      ctx.quadraticCurveTo(-15.5 * scale, -58.5 * scale, -18.5 * scale, -56.2 * scale);
      ctx.quadraticCurveTo(-21.5 * scale, -58.5 * scale, -18.5 * scale, -62.5 * scale);
      ctx.fill();
    } else {
      // 佛系淡定斜一字眼（aiming 时微微加锐专注）
      const tiltDelta = mood === 'aiming' ? 2.1 * scale : 1.4 * scale;
      ctx.strokeStyle = '#2B180C';
      ctx.lineWidth = 3.2 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      // 左眼微斜
      ctx.moveTo(leftEyeX - 4.4 * scale, eyeY - tiltDelta * 0.6);
      ctx.lineTo(leftEyeX + 4.0 * scale, eyeY + tiltDelta * 0.7);
      // 右眼微斜
      ctx.moveTo(rightEyeX - 4.0 * scale, eyeY + tiltDelta * 0.7);
      ctx.lineTo(rightEyeX + 4.4 * scale, eyeY - tiltDelta * 0.6);
      ctx.stroke();

      // 细微眼底柔亮光点增加软胶玩具灵动感
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(leftEyeX - 1.2 * scale, eyeY - 0.5 * scale, 0.9 * scale, 0, Math.PI * 2);
      ctx.arc(rightEyeX + 1.2 * scale, eyeY - 0.5 * scale, 0.9 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4) 标志性大号深可可圆角梯形鼻吻（#8A4E29）+ Y字鼻孔 + 中央竖直唇裂
    const sx = 1.2 * scale;
    const sy = -43.5 * scale;
    const snoutGrad = ctx.createLinearGradient(sx, sy - 9 * scale, sx, sy + 9 * scale);
    snoutGrad.addColorStop(0, '#A5643B');
    snoutGrad.addColorStop(0.45, '#8A4E29');
    snoutGrad.addColorStop(1, '#6F3B1C');
    ctx.fillStyle = snoutGrad;

    ctx.beginPath();
    ctx.moveTo(sx - 8.2 * scale, sy - 7.8 * scale);
    ctx.quadraticCurveTo(sx, sy - 9.4 * scale, sx + 8.2 * scale, sy - 7.8 * scale);
    ctx.quadraticCurveTo(sx + 13.2 * scale, sy - 5.2 * scale, sx + 12.2 * scale, sy + 3.2 * scale);
    ctx.quadraticCurveTo(sx + 10.6 * scale, sy + 8.6 * scale, sx, sy + 8.4 * scale);
    ctx.quadraticCurveTo(sx - 10.6 * scale, sy + 8.6 * scale, sx - 12.2 * scale, sy + 3.2 * scale);
    ctx.quadraticCurveTo(sx - 13.2 * scale, sy - 5.2 * scale, sx - 8.2 * scale, sy - 7.8 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4B2610';
    ctx.lineWidth = 1.45 * scale;
    ctx.stroke();

    // 鼻吻顶部柔光高光
    ctx.fillStyle = 'rgba(255, 222, 194, 0.25)';
    ctx.beginPath();
    ctx.ellipse(sx, sy - 4.8 * scale, 6.2 * scale, 2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Y字鼻孔与中央竖裂（Y-nose & center vertical cleft）
    ctx.strokeStyle = '#3B1E0C';
    ctx.lineWidth = 2.1 * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    // 左右鼻孔短斜撇
    ctx.moveTo(sx - 4.6 * scale, sy - 2.6 * scale);
    ctx.lineTo(sx, sy + 0.3 * scale);
    ctx.lineTo(sx + 4.6 * scale, sy - 2.6 * scale);
    // 中央竖直唇裂
    ctx.moveTo(sx, sy + 0.3 * scale);
    ctx.lineTo(sx, sy + 6.2 * scale);
    ctx.stroke();

    // 欢呼时在竖裂下方露出小小治愈微笑弧
    if (mood === 'happy') {
      ctx.strokeStyle = '#3B1E0C';
      ctx.lineWidth = 1.8 * scale;
      ctx.beginPath();
      ctx.arc(sx - 2.2 * scale, sy + 5.2 * scale, 2.2 * scale, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx + 2.2 * scale, sy + 5.2 * scale, 2.2 * scale, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }
  }

  _drawCapybaraTangerine(ctx, scale, topY) {
    const bob = Math.sin(this.clockMs * 0.01) * 1.4 * scale;
    ctx.save();
    ctx.translate(0, topY + bob);

    // 橘子圆球本体
    const tGrad = ctx.createRadialGradient(-2.5 * scale, -2.5 * scale, 1 * scale, 0, 0, 8.5 * scale);
    tGrad.addColorStop(0, '#FFD466');
    tGrad.addColorStop(0.45, '#FF901C');
    tGrad.addColorStop(1, '#DB5E08');
    ctx.fillStyle = tGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.6 * scale, 6.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#993E04';
    ctx.lineWidth = 1.3 * scale;
    ctx.stroke();

    // 晶莹反光点
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-2.6 * scale, -2.2 * scale, 2.1 * scale, 1.1 * scale, -0.4, 0, Math.PI * 2);
    ctx.fill();

    // 翠绿小橘叶
    ctx.fillStyle = '#28C463';
    ctx.beginPath();
    ctx.ellipse(3.6 * scale, -7.2 * scale, 4.2 * scale, 2.1 * scale, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#157A3B';
    ctx.lineWidth = 1 * scale;
    ctx.stroke();

    ctx.restore();
  }

  /** 盲盒软胶精灵模式 · 后层穿戴配件（能量背包 + 能量星尘粒子） */
  _drawBlindBoxGearBack(ctx, scale, heroId) {
    if (!this.equippedGear) return;
    if (this.equippedGear.back === 'brick_pack') {
      const isCapy = heroId === 'capybara';
      const bx = (isCapy ? -31 : -32) * scale;
      const by = (isCapy ? -44 : -45) * scale;
      ctx.save();
      // 柔和圆润哑光能量背包（贴合盲盒软胶材质，紧贴背部轮廓）
      const packGrad = ctx.createLinearGradient(bx, by, bx + 18 * scale, by + 28 * scale);
      packGrad.addColorStop(0, '#4EE3D6');
      packGrad.addColorStop(0.55, '#1FB5B8');
      packGrad.addColorStop(1, '#14828A');
      ctx.fillStyle = packGrad;
      roundRect(ctx, bx, by, 18 * scale, 27 * scale, 8 * scale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(18, 72, 82, 0.52)';
      ctx.lineWidth = 1.5 * scale;
      ctx.stroke();

      // 顶盖小金扣与能源指示灯
      ctx.fillStyle = '#FFD147';
      roundRect(ctx, bx + 2.5 * scale, by + 12 * scale, 12 * scale, 9 * scale, 4 * scale);
      ctx.fill();
      const glow = 0.55 + 0.45 * Math.sin(this.clockMs * 0.008);
      ctx.fillStyle = `rgba(160, 255, 240, ${glow.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(bx + 8.5 * scale, by + 16.5 * scale, 2.4 * scale, 0, Math.PI * 2);
      ctx.fill();

      // 飘升的能量星尘粒子（3颗循环）
      for (let i = 0; i < 3; i++) {
        const phase = ((this.clockMs * 0.0012 + i * 0.33) % 1);
        const px = bx + (3.5 + i * 5) * scale - Math.sin(phase * Math.PI * 2) * 3 * scale;
        const py = by - 3 * scale - phase * 20 * scale;
        ctx.fillStyle = i % 2 === 0 ? `rgba(255, 218, 84, ${(1 - phase).toFixed(2)})` : `rgba(116, 238, 255, ${(1 - phase).toFixed(2)})`;
        drawStarPath(ctx, px, py, 3.6 * scale * (1 - phase * 0.3), 1.7 * scale);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** 盲盒软胶精灵模式 · 前层穿戴配件（卡皮巴拉自然戴帽/护目镜；战术小鸭自带头盔，升级为星光盔顶徽章与护目镜能量光效防重影） */
  _drawBlindBoxGearFront(ctx, scale, heroId) {
    if (!this.equippedGear) return;
    const isCapy = heroId === 'capybara';
    const isHappy = this.duck.mood === 'happy';
    const isOops = this.duck.mood === 'oops';
    const hasSunCap = this.equippedGear.head === 'sun_cap';
    const hasGoggles = this.equippedGear.eyes === 'orange_goggles';

    // 战术小鸭 3D 精灵已自带炭灰战术头盔与冰蓝护目镜：叠戴时渲染专属“星光战术升级徽章 + 护目镜能量扫描光”，避免双头盔穿帮
    if (!isCapy) {
      if (hasSunCap) {
        ctx.save();
        const cx = 0 * scale;
        const cy = (isHappy ? -86 : -89) * scale;
        ctx.translate(cx, cy);
        ctx.rotate(isOops ? -0.1 : -0.04);

        // 盔顶亮蓝磁吸底座 + 暖金星光探险徽章
        ctx.fillStyle = '#2A8BF2';
        roundRect(ctx, -11 * scale, -2.5 * scale, 22 * scale, 6 * scale, 3 * scale);
        ctx.fill();
        ctx.fillStyle = '#FFD02C';
        drawStarPath(ctx, 0, -5.5 * scale, 8.2 * scale, 3.8 * scale);
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 74, 8, 0.55)';
        ctx.lineWidth = 1.2 * scale;
        ctx.stroke();
        ctx.fillStyle = '#FFF9D6';
        ctx.beginPath();
        ctx.arc(0, -5.5 * scale, 2.2 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (hasGoggles) {
        ctx.save();
        const gx = 2 * scale;
        const gy = (isHappy ? -73 : -75) * scale;
        ctx.translate(gx, gy);
        ctx.rotate(isOops ? -0.08 : -0.04);

        // 沿用原头盔护目镜轮廓叠加亮橙战术边框 + 动态扫描高光
        ctx.strokeStyle = '#FF8A2B';
        ctx.lineWidth = 2.4 * scale;
        roundRect(ctx, -16 * scale, -5.8 * scale, 33 * scale, 10.6 * scale, 5.2 * scale);
        ctx.stroke();

        const sweep = ((this.clockMs * 0.0016) % 1) * 24 - 11;
        ctx.strokeStyle = 'rgba(130, 240, 255, 0.92)';
        ctx.lineWidth = 2.1 * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo((sweep - 2.5) * scale, -3.2 * scale);
        ctx.lineTo((sweep + 2.5) * scale, 2.4 * scale);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    // 卡皮巴拉（裸头造型）：自然佩戴星光探险帽与晴空护目镜
    if (hasSunCap) {
      ctx.save();
      const hx = -1 * scale;
      const hy = (isHappy ? -82 : -84) * scale;
      const rot = isOops ? -0.12 : -0.06;
      ctx.translate(hx, hy);
      ctx.rotate(rot);

      // 柔和接触阴影增强 3D 融合感
      ctx.fillStyle = 'rgba(65, 36, 16, 0.22)';
      ctx.beginPath();
      ctx.ellipse(2 * scale, 5.8 * scale, 19.5 * scale, 4.2 * scale, 0.04, 0, Math.PI * 2);
      ctx.fill();

      // 天蓝圆润帽檐（向右前方探出）
      const brimGrad = ctx.createLinearGradient(0, 1.5 * scale, 28 * scale, 6 * scale);
      brimGrad.addColorStop(0, '#59B4FF');
      brimGrad.addColorStop(1, '#1E7CE0');
      ctx.fillStyle = brimGrad;
      ctx.beginPath();
      ctx.ellipse(10.5 * scale, 4.5 * scale, 19 * scale, 5 * scale, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(18, 66, 132, 0.45)';
      ctx.lineWidth = 1.2 * scale;
      ctx.stroke();

      // 暖黄哑光圆顶帽冠
      const capGrad = ctx.createRadialGradient(-4 * scale, -8 * scale, 2 * scale, 0, -2 * scale, 20 * scale);
      capGrad.addColorStop(0, '#FFF29C');
      capGrad.addColorStop(0.55, '#FFD02C');
      capGrad.addColorStop(1, '#DE940A');
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.ellipse(0, -1 * scale, 20 * scale, 11.2 * scale, 0, Math.PI, 0, false);
      ctx.quadraticCurveTo(20 * scale, 5 * scale, 0, 5 * scale);
      ctx.quadraticCurveTo(-20 * scale, 5 * scale, -20 * scale, -1 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 74, 8, 0.42)';
      ctx.lineWidth = 1.3 * scale;
      ctx.stroke();

      // 帽顶小蓝圆纽扣
      ctx.fillStyle = '#3395FF';
      ctx.beginPath();
      ctx.arc(0, -12.2 * scale, 3.6 * scale, 0, Math.PI * 2);
      ctx.fill();

      // 正面星光小徽章（同时戴护目镜时略微上移免被遮挡）
      const badgeY = hasGoggles ? -7.2 * scale : -3.5 * scale;
      ctx.fillStyle = '#FF7A24';
      drawStarPath(ctx, 4.5 * scale, badgeY, 5.0 * scale, 2.4 * scale);
      ctx.fill();
      ctx.fillStyle = '#FFF7C2';
      ctx.beginPath();
      ctx.arc(4.5 * scale, badgeY, 1.6 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (hasGoggles) {
      ctx.save();
      const gx = 3 * scale;
      const baseGy = isHappy ? -73 : -76;
      const gy = (hasSunCap ? baseGy - 2 : baseGy) * scale;
      const rot = isOops ? -0.09 : -0.05;
      ctx.translate(gx, gy);
      ctx.rotate(rot);

      ctx.fillStyle = '#334155';
      roundRect(ctx, -23 * scale, -2.5 * scale, 45 * scale, 4.6 * scale, 2.3 * scale);
      ctx.fill();

      const frameGrad = ctx.createLinearGradient(0, -6.5 * scale, 0, 5.5 * scale);
      frameGrad.addColorStop(0, '#FFA352');
      frameGrad.addColorStop(0.5, '#FF7824');
      frameGrad.addColorStop(1, '#D4520F');
      ctx.fillStyle = frameGrad;
      roundRect(ctx, -17 * scale, -6 * scale, 35 * scale, 11.4 * scale, 5.7 * scale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 42, 8, 0.5)';
      ctx.lineWidth = 1.3 * scale;
      ctx.stroke();

      const lensGrad = ctx.createLinearGradient(-13 * scale, -4 * scale, 15 * scale, 4 * scale);
      lensGrad.addColorStop(0, '#D4F8FF');
      lensGrad.addColorStop(0.45, '#59D8FF');
      lensGrad.addColorStop(1, '#1E8FE1');
      ctx.fillStyle = lensGrad;
      roundRect(ctx, -13.5 * scale, -3.7 * scale, 28 * scale, 6.8 * scale, 3.4 * scale);
      ctx.fill();

      const sweep = ((this.clockMs * 0.0014) % 1) * 24 - 11;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 1.9 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo((sweep - 2) * scale, -2.8 * scale);
      ctx.lineTo((sweep + 2) * scale, 2.2 * scale);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawSunCap(ctx, scale) {
    drawBrickBox(ctx, -25 * scale, -79.5 * scale, 48 * scale, 17.5 * scale, {
      main: '#FFD12A',
      top: '#FFF2A6',
      side: '#D98E00',
      radius: 10 * scale,
      depth: 2.5 * scale,
      plasticGrad: true,
    });
    drawLegoStud(ctx, -1 * scale, -79.5 * scale, 10.5 * scale, 5 * scale, '#3395FF', '#91C9FF', '#1D62B8');

    drawBrickBox(ctx, 0 * scale, -66 * scale, 29 * scale, 6.2 * scale, {
      main: '#2F80ED',
      top: '#7EC0FF',
      side: '#1B57B0',
      radius: 3.2 * scale,
      depth: 1.6 * scale,
    });

    ctx.fillStyle = '#FF7A24';
    drawStarPath(ctx, 2 * scale, -71.5 * scale, 5.2 * scale, 2.4 * scale);
    ctx.fill();
    ctx.fillStyle = '#FFF2A6';
    ctx.beginPath();
    ctx.arc(2 * scale, -71.5 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawOrangeGoggles(ctx, scale) {
    ctx.fillStyle = '#2B3548';
    roundRect(ctx, -26.5 * scale, -68.5 * scale, 53 * scale, 5.2 * scale, 2.2 * scale);
    ctx.fill();

    const frames = [-9.5 * scale, 9.5 * scale];
    for (let i = 0; i < frames.length; i++) {
      const fx = frames[i];
      drawBrickBox(ctx, fx - 8 * scale, -73 * scale, 16 * scale, 11.8 * scale, {
        main: '#FF7424',
        top: '#FFB07B',
        side: '#CC4B0E',
        radius: 5 * scale,
        depth: 1.8 * scale,
      });
      ctx.fillStyle = '#74EBFF';
      roundRect(ctx, fx - 5.4 * scale, -70.4 * scale, 10.8 * scale, 6.8 * scale, 3.2 * scale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.7 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx - 2.8 * scale, -69 * scale);
      ctx.lineTo(fx + 1.4 * scale, -64.8 * scale);
      ctx.stroke();
    }
  }

  _drawColorToyBlaster(ctx, scale) {
    const recoil = this.duck.blasterRecoil * 6 * scale;
    const wobble = this.chamberWobble > 0 ? Math.sin(this.clockMs * 0.08) * 3.2 * scale * this.chamberWobble : 0;
    const accent = (SUBJECT_META[this.subject] && SUBJECT_META[this.subject].accentColor) || '#2F80ED';

    ctx.save();
    ctx.translate(15 * scale - recoil + wobble, -23.5 * scale);

    drawBrickBox(ctx, -2 * scale, 3 * scale, 8 * scale, 10 * scale, {
      main: '#FF7424',
      top: '#FFB07A',
      side: '#CC4A0D',
      radius: 3.5 * scale,
      depth: 1.5 * scale,
    });

    drawBrickBox(ctx, -4 * scale, -7.5 * scale, 24 * scale, 13.5 * scale, {
      main: '#FF7828',
      top: '#FFB680',
      side: '#CC4E0E',
      radius: 5.5 * scale,
      depth: 2.5 * scale,
      plasticGrad: true,
    });

    drawBrickBox(ctx, -1 * scale, -13.5 * scale, 16 * scale, 7.5 * scale, {
      main: '#33A6FF',
      top: '#9CE0FF',
      side: '#1B6EC2',
      radius: 3.8 * scale,
      depth: 1.4 * scale,
    });
    drawLegoStud(ctx, 3.5 * scale, -13.5 * scale, 5.8 * scale, 3 * scale, '#FFD12A', '#FFF2A6', '#D68B00');
    drawLegoStud(ctx, 10.5 * scale, -13.5 * scale, 5.8 * scale, 3 * scale, '#FFD12A', '#FFF2A6', '#D68B00');

    drawBrickBox(ctx, 7 * scale, 3.2 * scale, 11 * scale, 5.5 * scale, {
      main: '#2F80ED',
      top: '#7EC0FF',
      side: '#1B57B0',
      radius: 2.6 * scale,
      depth: 1.4 * scale,
    });

    drawBrickBox(ctx, 18.5 * scale, -5.5 * scale, 10.5 * scale, 10 * scale, {
      main: '#FFD12A',
      top: '#FFF2A6',
      side: '#D68B00',
      radius: 4.2 * scale,
      depth: 1.8 * scale,
    });

    ctx.fillStyle = this.streak >= 3 ? `hsl(${Math.floor((this.clockMs * 0.4) % 360)}, 95%, 62%)` : accent;
    ctx.beginPath();
    ctx.arc(29.5 * scale, -0.5 * scale, 3.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(28.5 * scale, -1.5 * scale, 1.2 * scale, 0, Math.PI * 2);
    ctx.fill();

    if (this.duck.muzzleFlash > 0.08) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.duck.muzzleFlash);
      ctx.fillStyle = '#FFF08A';
      drawStarPath(ctx, 34 * scale, -0.5 * scale, 12 * scale * this.duck.muzzleFlash, 5.5 * scale * this.duck.muzzleFlash);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // ==========================================================================
  // 超 Q 萌 LEGO BrickHeadz 企鹅队友 & 信鸽队友（带清晰漫画描边与塑料渐变质感）
  // ==========================================================================
  drawPenguinAlly(ctx, x, y, scale, wavePhase, character) {
    ctx.save();
    ctx.translate(x, y);

    if (this.spriteManifest) {
      if (character === 'pigeon' && this.spriteManifest.pigeon) {
        this._drawAnchoredSprite(ctx, this.spriteManifest.pigeon, 82 * scale, 0.5, 0.92, 0, 2 * scale);
        ctx.restore();
        return;
      }
      if (character !== 'pigeon' && this.spriteManifest.penguin) {
        this._drawAnchoredSprite(ctx, this.spriteManifest.penguin, 84 * scale, 0.5, 0.92, 0, 2 * scale);
        ctx.restore();
        return;
      }
    }

    ctx.fillStyle = 'rgba(31, 42, 68, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * scale, 21 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (character === 'pigeon') {
      this._drawLegoPigeon(ctx, scale, wavePhase);
      ctx.restore();
      return;
    }

    // 企鹅队友
    drawBrickBox(ctx, -13 * scale, -7.5 * scale, 11 * scale, 7 * scale, {
      main: '#FF7E2B',
      top: '#FFB682',
      side: '#CC510E',
      radius: 3.5 * scale,
      depth: 1.8 * scale,
    });
    drawBrickBox(ctx, 2 * scale, -7.5 * scale, 11 * scale, 7 * scale, {
      main: '#FF7E2B',
      top: '#FFB682',
      side: '#CC510E',
      radius: 3.5 * scale,
      depth: 1.8 * scale,
    });

    drawBrickBox(ctx, -21.5 * scale, -29 * scale, 8 * scale, 15 * scale, {
      main: '#2A3346',
      top: '#4A5978',
      side: '#171D29',
      radius: 4 * scale,
      depth: 1.8 * scale,
    });

    drawBrickBox(ctx, -17 * scale, -34 * scale, 34 * scale, 27.5 * scale, {
      main: '#2A3346',
      top: '#495875',
      side: '#171D2A',
      radius: 11 * scale,
      depth: 3.5 * scale,
      plasticGrad: true,
      outlineWidth: 1.5,
    });
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, -11 * scale, -30 * scale, 22 * scale, 21 * scale, 9 * scale);
    ctx.fill();

    drawBrickBox(ctx, -16 * scale, -32 * scale, 8.5 * scale, 20 * scale, {
      main: '#D2BC8E',
      top: '#EFE0BA',
      side: '#A58E61',
      radius: 3.2 * scale,
      depth: 1.4 * scale,
    });
    drawBrickBox(ctx, 7.5 * scale, -32 * scale, 8.5 * scale, 20 * scale, {
      main: '#D2BC8E',
      top: '#EFE0BA',
      side: '#A58E61',
      radius: 3.2 * scale,
      depth: 1.4 * scale,
    });

    ctx.fillStyle = '#2B3548';
    roundRect(ctx, 11.8 * scale, -34.5 * scale, 2 * scale, 5.5 * scale, 1 * scale);
    ctx.fill();
    drawBrickBox(ctx, 8.5 * scale, -29.8 * scale, 7 * scale, 9.2 * scale, {
      main: '#FFD43B',
      top: '#FFF2A6',
      side: '#D69800',
      radius: 2 * scale,
      depth: 1.2 * scale,
    });
    ctx.fillStyle = '#2B3548';
    roundRect(ctx, 9.8 * scale, -28.2 * scale, 4.4 * scale, 2.5 * scale, 0.8 * scale);
    ctx.fill();

    drawBrickBox(ctx, -22 * scale, -68 * scale, 44 * scale, 36.5 * scale, {
      main: '#2A3346',
      top: '#4E5F80',
      side: '#171D29',
      radius: 14 * scale,
      depth: 3.6 * scale,
      plasticGrad: true,
      outlineWidth: 1.6,
    });
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-6.5 * scale, -47 * scale, 11.5 * scale, 0, Math.PI * 2);
    ctx.arc(6.5 * scale, -47 * scale, 11.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    roundRect(ctx, -16 * scale, -46 * scale, 32 * scale, 13.5 * scale, 8 * scale);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 118, 130, 0.36)';
    roundRect(ctx, -15 * scale, -43.5 * scale, 6.2 * scale, 3.6 * scale, 1.8 * scale);
    roundRect(ctx, 8.8 * scale, -43.5 * scale, 6.2 * scale, 3.6 * scale, 1.8 * scale);
    ctx.fill();

    const pLeftX = -7.5 * scale;
    const pRightX = 7.5 * scale;
    const pEyeY = -48.5 * scale;
    ctx.fillStyle = '#182032';
    ctx.beginPath();
    ctx.arc(pLeftX, pEyeY, 4.8 * scale, 0, Math.PI * 2);
    ctx.arc(pRightX, pEyeY, 4.8 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(pLeftX - 1.6 * scale, pEyeY - 1.6 * scale, 1.9 * scale, 0, Math.PI * 2);
    ctx.arc(pRightX - 1.6 * scale, pEyeY - 1.6 * scale, 1.9 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pLeftX + 1.7 * scale, pEyeY + 1.5 * scale, 0.95 * scale, 0, Math.PI * 2);
    ctx.arc(pRightX + 1.7 * scale, pEyeY + 1.5 * scale, 0.95 * scale, 0, Math.PI * 2);
    ctx.fill();

    drawBrickBox(ctx, -5 * scale, -44.5 * scale, 10 * scale, 7 * scale, {
      main: '#FF862E',
      top: '#FFC08A',
      side: '#CC550E',
      radius: 3.6 * scale,
      depth: 1.5 * scale,
    });

    drawBrickBox(ctx, -23.5 * scale, -75.5 * scale, 47 * scale, 17 * scale, {
      main: '#D6C196',
      top: '#F3E5C3',
      side: '#A68E60',
      radius: 9.5 * scale,
      depth: 2.6 * scale,
      plasticGrad: true,
    });
    drawLegoStud(ctx, -8.5 * scale, -75.5 * scale, 10 * scale, 4.6 * scale, '#DECAA1', '#F8EED4', '#A68E60');
    drawLegoStud(ctx, 8.5 * scale, -75.5 * scale, 10 * scale, 4.6 * scale, '#DECAA1', '#F8EED4', '#A68E60');

    const pGoggles = [-7.5 * scale, 7.5 * scale];
    for (let i = 0; i < pGoggles.length; i++) {
      const gx = pGoggles[i];
      drawBrickBox(ctx, gx - 6.2 * scale, -69.2 * scale, 12.4 * scale, 8.6 * scale, {
        main: '#FF7A28',
        top: '#FFB37D',
        side: '#CC4E0E',
        radius: 3.8 * scale,
        depth: 1.2 * scale,
      });
      ctx.fillStyle = '#7CEEFF';
      roundRect(ctx, gx - 4 * scale, -67.2 * scale, 8 * scale, 4.8 * scale, 2.2 * scale);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(15.5 * scale, -24 * scale);
    ctx.rotate(-0.45 + Math.sin(wavePhase || 0) * 0.5);
    drawBrickBox(ctx, 0, -4 * scale, 12.5 * scale, 7.5 * scale, {
      main: '#2A3346',
      top: '#4E5F80',
      side: '#171D29',
      radius: 3.8 * scale,
      depth: 1.5 * scale,
    });
    ctx.restore();

    ctx.restore();
  }

  _drawLegoPigeon(ctx, scale, wavePhase) {
    drawBrickBox(ctx, -12 * scale, -7.5 * scale, 10 * scale, 7 * scale, {
      main: '#F08C7D',
      top: '#FFB9AE',
      side: '#C25F51',
      radius: 3.4 * scale,
      depth: 1.6 * scale,
    });
    drawBrickBox(ctx, 2 * scale, -7.5 * scale, 10 * scale, 7 * scale, {
      main: '#F08C7D',
      top: '#FFB9AE',
      side: '#C25F51',
      radius: 3.4 * scale,
      depth: 1.6 * scale,
    });

    drawBrickBox(ctx, -21.5 * scale, -29 * scale, 8.5 * scale, 15.5 * scale, {
      main: '#8DA3BD',
      top: '#BDD0E5',
      side: '#637892',
      radius: 4 * scale,
      depth: 1.8 * scale,
    });
    ctx.fillStyle = '#4B6382';
    roundRect(ctx, -20.5 * scale, -21 * scale, 6.5 * scale, 2.4 * scale, 1 * scale);
    roundRect(ctx, -20.5 * scale, -17 * scale, 6.5 * scale, 2.4 * scale, 1 * scale);
    ctx.fill();

    drawBrickBox(ctx, -17 * scale, -34 * scale, 34 * scale, 27.5 * scale, {
      main: '#A9BACD',
      top: '#D4E1EE',
      side: '#7A8FA8',
      radius: 11 * scale,
      depth: 3.5 * scale,
      plasticGrad: true,
      outlineWidth: 1.5,
    });
    ctx.fillStyle = '#F2F6FA';
    roundRect(ctx, -11.5 * scale, -29 * scale, 23 * scale, 19 * scale, 9 * scale);
    ctx.fill();

    ctx.strokeStyle = '#996039';
    ctx.lineWidth = 3.2 * scale;
    ctx.beginPath();
    ctx.moveTo(-13 * scale, -32 * scale);
    ctx.lineTo(10 * scale, -16 * scale);
    ctx.stroke();
    drawBrickBox(ctx, 2.5 * scale, -21 * scale, 12.5 * scale, 10.5 * scale, {
      main: '#B37345',
      top: '#D99B6C',
      side: '#824E29',
      radius: 3 * scale,
      depth: 1.6 * scale,
    });
    ctx.fillStyle = '#FFD12A';
    roundRect(ctx, 7.3 * scale, -16.8 * scale, 3 * scale, 3 * scale, 1 * scale);
    ctx.fill();

    drawBrickBox(ctx, -22 * scale, -68 * scale, 44 * scale, 36.5 * scale, {
      main: '#A9BACD',
      top: '#D9E5F2',
      side: '#7A8FA8',
      radius: 14 * scale,
      depth: 3.6 * scale,
      plasticGrad: true,
      outlineWidth: 1.6,
    });
    ctx.fillStyle = 'rgba(255, 130, 140, 0.34)';
    roundRect(ctx, -16 * scale, -44 * scale, 6.4 * scale, 3.8 * scale, 1.9 * scale);
    roundRect(ctx, 9.6 * scale, -44 * scale, 6.4 * scale, 3.8 * scale, 1.9 * scale);
    ctx.fill();

    const gLeftX = -8 * scale;
    const gRightX = 8 * scale;
    const gEyeY = -49 * scale;
    ctx.fillStyle = '#1B2436';
    ctx.beginPath();
    ctx.arc(gLeftX, gEyeY, 4.9 * scale, 0, Math.PI * 2);
    ctx.arc(gRightX, gEyeY, 4.9 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(gLeftX - 1.6 * scale, gEyeY - 1.7 * scale, 2 * scale, 0, Math.PI * 2);
    ctx.arc(gRightX - 1.6 * scale, gEyeY - 1.7 * scale, 2 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gLeftX + 1.8 * scale, gEyeY + 1.6 * scale, 0.95 * scale, 0, Math.PI * 2);
    ctx.arc(gRightX + 1.8 * scale, gEyeY + 1.6 * scale, 0.95 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#E69A87';
    ctx.beginPath();
    ctx.moveTo(-4.5 * scale, -45 * scale);
    ctx.lineTo(4.5 * scale, -45 * scale);
    ctx.lineTo(0, -37.5 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFF3EE';
    roundRect(ctx, -3.6 * scale, -46.2 * scale, 7.2 * scale, 3 * scale, 1.5 * scale);
    ctx.fill();

    drawBrickBox(ctx, -22.5 * scale, -75.5 * scale, 45 * scale, 16 * scale, {
      main: '#3D9EFF',
      top: '#91CAFF',
      side: '#1E6EC7',
      radius: 9.5 * scale,
      depth: 2.4 * scale,
      plasticGrad: true,
    });
    drawLegoStud(ctx, 0, -75.5 * scale, 10 * scale, 4.8 * scale, '#3D9EFF', '#A3D4FF', '#1E6EC7');
    drawBrickBox(ctx, -18 * scale, -63.5 * scale, 38 * scale, 5.2 * scale, {
      main: '#2D85E6',
      top: '#7EC0FF',
      side: '#195CA8',
      radius: 2.6 * scale,
      depth: 1.4 * scale,
    });

    ctx.save();
    ctx.translate(15.5 * scale, -24 * scale);
    ctx.rotate(-0.42 + Math.sin(wavePhase || 0) * 0.48);
    drawBrickBox(ctx, 0, -4 * scale, 13 * scale, 8 * scale, {
      main: '#8DA3BD',
      top: '#C4D6EA',
      side: '#637892',
      radius: 3.8 * scale,
      depth: 1.5 * scale,
    });
    ctx.fillStyle = '#4B6382';
    roundRect(ctx, 4.5 * scale, -2.5 * scale, 2.2 * scale, 5 * scale, 1 * scale);
    roundRect(ctx, 8.2 * scale, -2.5 * scale, 2.2 * scale, 5 * scale, 1 * scale);
    ctx.fill();
    ctx.restore();
  }

  // ==========================================================================
  // 飞行弹药（含 3连击双倍宽度无敌星彩虹光束）与通关星芒
  // ==========================================================================
  _drawProjectile(ctx, layout) {
    const { scale } = layout;
    const p = this.projectile;
    const tier = p.streakTier || 1;

    // 3连击无敌星能量：拉出双倍宽度璀璨彩虹星光束！
    if (tier >= 3 && !p.ricocheted) {
      ctx.save();
      const beamGrad = ctx.createLinearGradient(p.sx, p.sy, p.x, p.y);
      beamGrad.addColorStop(0, 'rgba(255, 77, 109, 0.12)');
      beamGrad.addColorStop(0.35, 'rgba(255, 224, 71, 0.58)');
      beamGrad.addColorStop(0.7, 'rgba(56, 217, 255, 0.72)');
      beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 15 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lerp(p.sx, p.x, 0.25), lerp(p.sy, p.y, 0.25));
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 5.5 * scale;
      ctx.beginPath();
      ctx.moveTo(lerp(p.sx, p.x, 0.35), lerp(p.sy, p.y, 0.35));
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    if (tier >= 3 && !p.ricocheted) {
      // 无敌星金彩虹大星弹
      ctx.save();
      ctx.rotate(p.rot * 1.4);
      ctx.fillStyle = '#FFE44D';
      drawStarPath(ctx, 0, 0, 17 * scale, 8 * scale);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2 * scale;
      ctx.stroke();
      ctx.restore();
    } else if (p.kind === 'english') {
      ctx.strokeStyle = '#7B61FF';
      ctx.lineWidth = 3.5 * scale;
      ctx.beginPath();
      ctx.arc(0, 0, 12 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#38D9FF';
      ctx.lineWidth = 2.4 * scale;
      ctx.beginPath();
      ctx.arc(0, 0, 7 * scale, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'chinese') {
      ctx.fillStyle = '#22B573';
      ctx.beginPath();
      ctx.arc(0, 0, 10.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#145C39';
      ctx.lineWidth = 1.6 * scale;
      ctx.stroke();
      ctx.fillStyle = '#A4F5CD';
      ctx.beginPath();
      ctx.arc(-3 * scale, -3 * scale, 3.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'pinyin') {
      // 拼音熔炉：合成金火能量砖弹
      ctx.save();
      ctx.rotate(p.rot);
      ctx.fillStyle = 'rgba(255, 145, 32, 0.36)';
      ctx.beginPath();
      ctx.arc(0, 0, 16 * scale, 0, Math.PI * 2);
      ctx.fill();
      drawBrickBox(ctx, -10 * scale, -8 * scale, 20 * scale, 16 * scale, {
        main: '#FF7A1A',
        top: '#FFE27A',
        side: '#C24600',
        radius: 4 * scale,
        depth: 2.2 * scale,
      });
      ctx.restore();
    } else if (p.kind === 'ally_flare') {
      ctx.fillStyle = 'rgba(255, 216, 77, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 16 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFD84D';
      ctx.beginPath();
      ctx.arc(0, 0, 9 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.save();
      ctx.rotate(p.rot);
      drawBrickBox(ctx, -9.5 * scale, -7.5 * scale, 19 * scale, 15 * scale, {
        main: '#FFB81C',
        top: '#FFE488',
        side: '#D68B00',
        radius: 4 * scale,
        depth: 2 * scale,
      });
      ctx.restore();
    }

    // 弹药上方清晰的选弹文字胶囊
    if (p.label) {
      const text = String(p.label).slice(0, 6);
      const pw = Math.max(30 * scale, (text.length * 8 + 14) * scale);
      const ph = 18 * scale;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.strokeStyle = 'rgba(26, 36, 58, 0.45)';
      ctx.lineWidth = 1.2 * scale;
      roundRect(ctx, -pw * 0.5, -28 * scale, pw, ph, 9 * scale);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1F2A44';
      ctx.font = `800 ${Math.round(10.5 * scale)}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 0, -19 * scale);
    }

    ctx.restore();
  }

  _drawVictoryStar(ctx, layout) {
    const { W, H, scale } = layout;
    const cx = W * 0.5;
    const cy = H * 0.38 + Math.sin(this.clockMs * 0.008) * 4 * scale;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = this.victoryBannerAlpha;

    ctx.fillStyle = 'rgba(255, 214, 70, 0.30)';
    ctx.beginPath();
    ctx.arc(0, 0, 34 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFB81C';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.6 * scale;
    drawStarPath(ctx, 0, 0, 21 * scale, 9.8 * scale);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

let _sharedPreviewRenderer = null;

/**
 * 独立角色预览绘制工具（供首页头像、小队选角展柜、换装与主角切换间 60fps 实时预览调用）
 * @param {CanvasRenderingContext2D} ctx
 * @param {'duck' | 'capybara' | 'pigeon' | 'penguin'} characterId
 * @param {number} x 脚底中心 X
 * @param {number} y 脚底基准 Y
 * @param {number} [scale=1]
 * @param {Record<string, string | null>} [equippedGear]
 * @param {{ mood?: string, hopY?: number, tilt?: number, wavePhase?: number, subject?: string, showPedestal?: boolean, streak?: number }} [options]
 */
function drawLegoBirdPreview(ctx, characterId, x, y, scale = 1, equippedGear = null, options = {}) {
  if (!ctx) return;
  if (!_sharedPreviewRenderer) {
    _sharedPreviewRenderer = new BattleStageRenderer({ width: 200, height: 200 });
  }
  const r = _sharedPreviewRenderer;
  r.spriteManifest = options.spriteManifest || null;
  r.subject = options.subject || 'math';
  r.streak = Number.isFinite(options.streak) ? options.streak : 0;
  r.duck.mood = options.mood || 'idle';
  r.duck.hopY = Number.isFinite(options.hopY) ? options.hopY : 0;
  r.duck.tilt = Number.isFinite(options.tilt) ? options.tilt : 0;
  r.duck.flipAngle = 0;
  r.duck.walkPhase = 0;
  r.duck.blasterRecoil = 0;
  r.duck.muzzleFlash = 0;
  r.chamberWobble = 0;

  if (equippedGear && typeof equippedGear === 'object') {
    r.setEquippedGear(equippedGear);
  } else {
    r.equippedGear = {
      head: 'explorer_helmet',
      eyes: null,
      back: null,
      blaster: 'color_toy_blaster',
    };
  }

  ctx.save();
  if (options.showPedestal) {
    drawBrickBox(ctx, x - 34 * scale, y - 3 * scale, 68 * scale, 11 * scale, {
      main: '#E6EEF8',
      top: '#FFFFFF',
      side: '#B8C9DF',
      radius: 5 * scale,
      depth: 3.5 * scale,
      studs: 4,
    });
  }

  if (characterId === 'pigeon' || characterId === 'penguin') {
    r.drawPenguinAlly(ctx, x, y + r.duck.hopY, scale, options.wavePhase || 0, characterId);
  } else if (characterId === 'capybara') {
    r.drawCapybaraHero(ctx, x, y + r.duck.hopY, scale);
  } else {
    r.drawBrickDuck(ctx, x, y + r.duck.hopY, scale);
  }
  ctx.restore();
}

BattleStageRenderer.drawLegoBirdPreview = drawLegoBirdPreview;

module.exports = {
  BattleStageRenderer,
  COMMAND_DURATIONS,
  resolveGearKey,
  drawLegoBirdPreview,
};
