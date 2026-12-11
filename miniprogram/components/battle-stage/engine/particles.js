/**
 * 轻量零 GC 抖动粒子与打击感（Juice）控制器 — 马里奥 × 我的世界升级版
 * - 固定对象池（默认 220 槽），运行期零临时对象分配
 * - 支持：
 *   1) 2.5D 圆角积木碎块、抛物线贝塞尔补桥积木（落位自带红石火花）
 *   2) 森林迷雾云团、扩散声波环、跳弹星芒、通关礼花积木
 *   3) 街机漫画弹字 Callout (spawnCallout)、马里奥旋转金币 + 弹跳星星蘑菇 (spawnCoins)
 *   4) 城堡宝箱喷泉 (spawnTreasureBurst)、我的世界红石金橙火花 (emitRedstoneSparks)、彩虹拖尾星光 (emitRainbowTrail)
 * - 内置 45ms 命中顿帧（hit-stop）与 3.5px/120ms 衰减震屏（screen shake）
 */

const POOL_SIZE = 220;

const PALETTE_BRICKS = [
  { main: '#FFB81C', top: '#FFE07D', side: '#D98E00' }, // 积木黄
  { main: '#2F80ED', top: '#78B4FF', side: '#1C5BB5' }, // 晴空蓝
  { main: '#FF6B2B', top: '#FFA377', side: '#CC4812' }, // 活力橙
  { main: '#22B573', top: '#6DE3AC', side: '#158250' }, // 森林绿
  { main: '#7B61FF', top: '#B6A5FF', side: '#563CD1' }, // 信标紫
];

const PALETTE_RAINBOW = [
  '#FF4D6D',
  '#FF9F1C',
  '#FFE047',
  '#2EE59D',
  '#38D9FF',
  '#A56EFF',
];

const PALETTE_REDSTONE = [
  '#FF3B1F',
  '#FF7A1A',
  '#FFC83D',
  '#FFF2A6',
];

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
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

function drawFivePointStar(ctx, rOuter, rInner) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function createEmptySlot() {
  return {
    active: false,
    // 'brick' | 'bridge_block' | 'mist' | 'sonic_ring' | 'spark' | 'confetti'
    // | 'coin' | 'mushroom' | 'star' | 'redstone' | 'callout'
    kind: 'brick',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    gravity: 0,
    drag: 0.98,
    size: 10,
    height: 10,
    rot: 0,
    vrot: 0,
    age: 0,
    life: 600,
    delay: 0,
    color: '#FFB81C',
    topColor: '#FFE07D',
    sideColor: '#D98E00',
    alpha: 1,
    groundY: 9999,
    bounce: 0.42,
    // Bezier bridge block fields
    sx: 0,
    sy: 0,
    cx: 0,
    cy: 0,
    ex: 0,
    ey: 0,
    slotIndex: -1,
    onLandTriggered: false,
    // Sonic ring fields
    startRadius: 8,
    endRadius: 58,
    lineWidth: 4,
    // Callout / Mario coin / Rainbow fields
    text: '',
    strokeColor: '#1E2942',
    fontSize: 16,
    spinPhase: 0,
    spinSpeed: 0.02,
    glowColor: '',
  };
}

class ParticleController {
  constructor(poolSize = POOL_SIZE) {
    const safeSize = Math.max(40, Math.floor(poolSize || POOL_SIZE));
    this._pool = new Array(safeSize);
    for (let i = 0; i < safeSize; i++) {
      this._pool[i] = createEmptySlot();
    }
    this._cursor = 0;

    // 打击感状态（Hit-stop + Decaying Screen Shake）
    this.hitStopMs = 0;
    this._shakeAmp = 0;
    this._shakeDuration = 120;
    this._shakeElapsed = 0;
    this._shakePhase = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.flashAlpha = 0;
  }

  reset() {
    for (let i = 0; i < this._pool.length; i++) {
      this._pool[i].active = false;
    }
    this.hitStopMs = 0;
    this._shakeAmp = 0;
    this._shakeElapsed = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.flashAlpha = 0;
  }

  _acquire() {
    const len = this._pool.length;
    for (let i = 0; i < len; i++) {
      const idx = (this._cursor + i) % len;
      if (!this._pool[idx].active) {
        this._cursor = (idx + 1) % len;
        return this._initSlot(this._pool[idx]);
      }
    }
    // 池满时优先避免覆盖正在显示的 callout，寻找最近非 callout 槽
    for (let i = 0; i < len; i++) {
      const idx = (this._cursor + i) % len;
      if (this._pool[idx].kind !== 'callout') {
        this._cursor = (idx + 1) % len;
        return this._initSlot(this._pool[idx]);
      }
    }
    const p = this._pool[this._cursor];
    this._cursor = (this._cursor + 1) % len;
    return this._initSlot(p);
  }

  _initSlot(p) {
    p.active = true;
    p.age = 0;
    p.life = 600;
    p.delay = 0;
    p.rot = 0;
    p.vrot = 0;
    p.alpha = 1;
    p.onLandTriggered = false;
    p.slotIndex = -1;
    p.text = '';
    p.strokeColor = '#1E2942';
    p.glowColor = '';
    p.spinPhase = 0;
    p.spinSpeed = 0.02;
    return p;
  }

  /** 触发命中顿帧（默认 45ms） */
  triggerHitStop(ms = 45) {
    this.hitStopMs = Math.max(this.hitStopMs, ms);
  }

  /** 触发衰减震屏（默认 3.5px 振幅，120ms 衰减） */
  triggerShake(amplitude = 3.5, durationMs = 120) {
    this._shakeAmp = Math.max(this._shakeAmp, amplitude);
    this._shakeDuration = Math.max(40, durationMs);
    this._shakeElapsed = 0;
    this._shakePhase = 0;
  }

  /** 触发微弱命中闪光 */
  triggerFlash(alpha = 0.24) {
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  /** 街机漫画风格浮动连击/动作弹字（零 GC 复用池） */
  spawnCallout(x, y, text, color = '#FFD83B', options = {}) {
    if (!text) return;
    const p = this._acquire();
    p.kind = 'callout';
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = -(options.riseSpeed || 34);
    p.gravity = 0;
    p.drag = 0.96;
    p.text = String(text);
    p.color = color;
    p.strokeColor = options.strokeColor || '#1C2540';
    p.glowColor = options.glowColor || 'rgba(255, 224, 96, 0.42)';
    p.fontSize = Math.max(12, Math.round(options.fontSize || 17));
    p.life = options.life || 1120;
    p.delay = options.delay || 0;
    p.alpha = 1;
    p.spinPhase = options.rainbow ? 1 : 0; // 用作彩虹流光标记
  }

  /** 马里奥旋转黄金金币 + 可选弹跳星星蘑菇 */
  spawnCoins(x, y, options = {}) {
    const count = Math.max(1, options.count || 3);
    const groundY = options.groundY || y + 95;
    const scale = options.scale || 1;
    const spreadVx = (options.spreadVx || 110) * scale;

    for (let i = 0; i < count; i++) {
      const p = this._acquire();
      const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
      p.kind = 'coin';
      p.x = x + frac * 18 * scale;
      p.y = y;
      p.vx = frac * spreadVx + (Math.random() - 0.5) * 28 * scale;
      p.vy = -(220 + (count === 3 && i === 1 ? 45 : 0) + Math.random() * 45) * scale;
      p.gravity = 620 * scale;
      p.drag = 0.99;
      p.size = 11.5 * scale;
      p.height = 13.5 * scale;
      p.life = 920 + i * 70;
      p.delay = i * 55;
      p.groundY = groundY;
      p.bounce = 0.48;
      p.spinPhase = i * 1.1;
      p.spinSpeed = 0.022;
      p.color = '#FFD426';
      p.topColor = '#FFF5A8';
      p.sideColor = '#D48300';
    }

    if (options.includeMushroom) {
      const m = this._acquire();
      m.kind = 'mushroom';
      m.x = x;
      m.y = y - 6 * scale;
      m.vx = (options.mushroomDir || -1) * 76 * scale;
      m.vy = -195 * scale;
      m.gravity = 520 * scale;
      m.drag = 0.992;
      m.size = 18 * scale;
      m.height = 18 * scale;
      m.life = 1150;
      m.delay = 85;
      m.groundY = groundY;
      m.bounce = 0.62;
      m.color = '#FF4238';
      m.topColor = '#FFF5D6';
      m.sideColor = '#FFE15A';
    }
  }

  /** 关底城堡宝箱开启：金币 + 金星 + 彩砖喷泉 */
  spawnTreasureBurst(x, y, options = {}) {
    const scale = options.scale || 1;
    const groundY = options.groundY || y + 90;

    // 5 枚喷涌金币
    this.spawnCoins(x, y - 6 * scale, {
      count: options.coinCount || 5,
      scale,
      groundY,
      spreadVx: 175,
    });

    // 10 颗闪耀黄金星星
    const starCount = options.starCount || 10;
    for (let i = 0; i < starCount; i++) {
      const p = this._acquire();
      const ang = -Math.PI * 0.16 - Math.random() * Math.PI * 0.68;
      const spd = (145 + Math.random() * 175) * scale;
      p.kind = 'star';
      p.x = x + (Math.random() - 0.5) * 16 * scale;
      p.y = y - 4 * scale;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 30 * scale;
      p.gravity = 320 * scale;
      p.drag = 0.978;
      p.size = (6.5 + Math.random() * 5) * scale;
      p.rot = Math.random() * Math.PI;
      p.vrot = (Math.random() - 0.5) * 8;
      p.life = 780 + Math.random() * 440;
      p.delay = Math.random() * 140;
      p.color = i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#FFE14D' : '#FF9F1C';
      p.strokeColor = '#C97A00';
    }

    // 14 块彩带积木喷泉
    const confCount = options.confettiCount || 14;
    for (let i = 0; i < confCount; i++) {
      const p = this._acquire();
      const swatch = PALETTE_BRICKS[i % PALETTE_BRICKS.length];
      const ang = -Math.PI * 0.12 - Math.random() * Math.PI * 0.76;
      const spd = (155 + Math.random() * 195) * scale;
      p.kind = 'confetti';
      p.x = x + (Math.random() - 0.5) * 18 * scale;
      p.y = y - 6 * scale;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 20 * scale;
      p.gravity = 310 * scale;
      p.drag = 0.982;
      p.size = (7 + Math.random() * 4.5) * scale;
      p.height = (5 + Math.random() * 3.5) * scale;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 13;
      p.life = 1050 + Math.random() * 520;
      p.delay = Math.random() * 150;
      p.color = swatch.main;
      p.topColor = swatch.top;
    }
  }

  /** 我的世界红石金橙像素火花（补桥入槽 & 熔炉锻造高亮反馈） */
  emitRedstoneSparks(x, y, options = {}) {
    const count = options.count || 10;
    const scale = options.scale || 1;
    for (let i = 0; i < count; i++) {
      const p = this._acquire();
      const ang = -Math.PI * 0.1 - Math.random() * Math.PI * 0.85;
      const spd = (65 + Math.random() * 130) * scale;
      p.kind = 'redstone';
      p.x = x + (Math.random() - 0.5) * 14 * scale;
      p.y = y + (Math.random() - 0.5) * 10 * scale;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 24 * scale;
      p.gravity = 210 * scale;
      p.drag = 0.94;
      p.size = (3.8 + Math.random() * 3.8) * scale;
      p.life = 300 + Math.random() * 240;
      p.color = PALETTE_REDSTONE[i % PALETTE_REDSTONE.length];
      p.glowColor = 'rgba(255, 110, 32, 0.5)';
    }
  }

  /** 2连击 / 3连击超级无敌星彩虹像素尾迹 */
  emitRainbowTrail(x, y, options = {}) {
    const count = options.count || 3;
    const scale = options.scale || 1;
    for (let i = 0; i < count; i++) {
      const p = this._acquire();
      const col = PALETTE_RAINBOW[(Math.floor(Math.random() * PALETTE_RAINBOW.length) + i) % PALETTE_RAINBOW.length];
      p.kind = i % 2 === 0 ? 'star' : 'redstone';
      p.x = x + (Math.random() - 0.5) * 12 * scale;
      p.y = y + (Math.random() - 0.5) * 12 * scale;
      p.vx = (-35 - Math.random() * 55) * scale;
      p.vy = (Math.random() - 0.5) * 48 * scale;
      p.gravity = 45 * scale;
      p.drag = 0.93;
      p.size = (4.2 + Math.random() * 3.8) * scale;
      p.rot = Math.random() * Math.PI;
      p.vrot = (Math.random() - 0.5) * 8;
      p.life = 280 + Math.random() * 200;
      p.color = col;
      p.strokeColor = '#FFFFFF';
      p.glowColor = col;
    }
  }

  /** 爆出彩色 2.5D 圆角积木碎块 */
  emitBrickShatter(x, y, options = {}) {
    const count = options.count || 14;
    const groundY = options.groundY || y + 70;
    const speedScale = options.speedScale || 1;
    const palette = options.palette || PALETTE_BRICKS;

    for (let i = 0; i < count; i++) {
      const p = this._acquire();
      const swatch = palette[i % palette.length];
      const angle = -Math.PI * 0.1 - Math.random() * Math.PI * 0.85;
      const speed = (110 + Math.random() * 190) * speedScale;
      p.kind = 'brick';
      p.x = x + (Math.random() - 0.5) * 20;
      p.y = y + (Math.random() - 0.5) * 18;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 40;
      p.gravity = 560;
      p.drag = 0.985;
      p.size = 7 + Math.random() * 6;
      p.height = p.size * (0.78 + Math.random() * 0.3);
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 10;
      p.life = 580 + Math.random() * 340;
      p.groundY = groundY;
      p.bounce = 0.44;
      p.color = swatch.main;
      p.topColor = swatch.top;
      p.sideColor = swatch.side;
    }
  }

  /** 发射沿贝塞尔抛物线飞向断桥槽位的补桥积木 */
  emitBridgeBlocks(originX, originY, targetSlots, options = {}) {
    const duration = options.duration || 540;
    const staggerMs = options.staggerMs || 65;
    const palette = options.palette || PALETTE_BRICKS;
    for (let i = 0; i < targetSlots.length; i++) {
      const slot = targetSlots[i];
      const p = this._acquire();
      const swatch = palette[i % palette.length];
      p.kind = 'bridge_block';
      p.sx = originX + (Math.random() - 0.5) * 14;
      p.sy = originY + (Math.random() - 0.5) * 10;
      p.ex = slot.x;
      p.ey = slot.y;
      p.cx = (p.sx + p.ex) * 0.5 + (i % 2 === 0 ? -12 : 12);
      p.cy = Math.min(p.sy, p.ey) - (58 + (i % 3) * 16);
      p.x = p.sx;
      p.y = p.sy;
      p.size = slot.width || 18;
      p.height = slot.height || 13;
      p.rot = (i % 2 === 0 ? -1 : 1) * 1.4;
      p.life = duration;
      p.delay = i * staggerMs;
      p.slotIndex = slot.index !== undefined ? slot.index : i;
      p.color = swatch.main;
      p.topColor = swatch.top;
      p.sideColor = swatch.side;
    }
  }

  /** 森林迷雾云团 / 轻盈起跳云朵 */
  emitMistPuffs(x, y, options = {}) {
    const count = options.count || 9;
    const color = options.color || '#FFFFFF';
    const spread = options.spread || 32;
    for (let i = 0; i < count; i++) {
      const p = this._acquire();
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 45 + Math.random() * 85;
      p.kind = 'mist';
      p.x = x + (Math.random() - 0.5) * spread;
      p.y = y + (Math.random() - 0.5) * spread * 0.7;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 18;
      p.gravity = -18;
      p.drag = 0.94;
      p.size = 12 + Math.random() * 14;
      p.life = 460 + Math.random() * 280;
      p.color = color;
      p.alpha = options.alpha || 0.78;
    }
  }

  /** 同心扩散声波环（英语信标塔命中 & 水管传送光环） */
  emitSonicRings(x, y, options = {}) {
    const count = options.count || 3;
    const colors = options.colors || ['#7B61FF', '#29D3FF', '#19C37D'];
    for (let i = 0; i < count; i++) {
      const p = this._acquire();
      p.kind = 'sonic_ring';
      p.x = x;
      p.y = y;
      p.startRadius = options.startRadius || 10;
      p.endRadius = (options.endRadius || 66) + i * 14;
      p.lineWidth = 4.5 - i * 0.7;
      p.life = 500 + i * 90;
      p.delay = i * 85;
      p.color = colors[i % colors.length];
    }
  }

  /** 跳弹亮火花 / 命中星芒 */
  emitSparks(x, y, options = {}) {
    const count = options.count || 10;
    const color = options.color || '#FFD84D';
    const biasAngle = options.biasAngle;
    for (let i = 0; i < count; i++) {
      const p = this._acquire();
      const ang =
        biasAngle !== undefined
          ? biasAngle + (Math.random() - 0.5) * 1.4
          : Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 165;
      p.kind = 'spark';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.gravity = 190;
      p.drag = 0.94;
      p.size = 4 + Math.random() * 4.5;
      p.rot = ang;
      p.life = 280 + Math.random() * 220;
      p.color = i % 3 === 0 ? '#FFFFFF' : color;
    }
  }

  /** 通关积木彩带礼花 */
  emitVictoryConfetti(width, height) {
    const origins = [
      { x: width * 0.16, y: height * 0.72, dir: -Math.PI * 0.36 },
      { x: width * 0.84, y: height * 0.72, dir: -Math.PI * 0.64 },
    ];
    for (let o = 0; o < origins.length; o++) {
      const org = origins[o];
      for (let i = 0; i < 20; i++) {
        const p = this._acquire();
        const swatch = PALETTE_BRICKS[i % PALETTE_BRICKS.length];
        const ang = org.dir + (Math.random() - 0.5) * 0.72;
        const spd = 195 + Math.random() * 220;
        p.kind = 'confetti';
        p.x = org.x;
        p.y = org.y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd;
        p.gravity = 290;
        p.drag = 0.982;
        p.size = 7 + Math.random() * 5;
        p.height = 5 + Math.random() * 4;
        p.rot = Math.random() * Math.PI * 2;
        p.vrot = (Math.random() - 0.5) * 12;
        p.life = 1350 + Math.random() * 650;
        p.delay = Math.random() * 160;
        p.color = swatch.main;
        p.topColor = swatch.top;
      }
    }
  }

  /**
   * 推进粒子与打击感状态
   * @param {number} dtMs 帧间隔毫秒（建议上限 50ms）
   * @param {Function} [onBridgeBlockLand] 补桥块落地回调 (slotIndex, x, y)
   * @returns {{ frozen: boolean, shakeX: number, shakeY: number, activeCount: number }}
   */
  update(dtMs, onBridgeBlockLand) {
    const dt = Math.min(50, Math.max(0, Number.isFinite(dtMs) ? dtMs : 16.67));

    // 更新震屏（即使处于顿帧也保持清晰冲击震动）
    if (this._shakeAmp > 0.05) {
      this._shakeElapsed += dt;
      if (this._shakeElapsed >= this._shakeDuration) {
        this._shakeAmp = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      } else {
        const progress = this._shakeElapsed / this._shakeDuration;
        const decay = (1 - progress) * (1 - progress);
        this._shakePhase += dt * 0.085;
        this.shakeX = Math.sin(this._shakePhase * 3.1) * this._shakeAmp * decay;
        this.shakeY = Math.cos(this._shakePhase * 4.3) * this._shakeAmp * 0.75 * decay;
      }
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    if (this.flashAlpha > 0.005) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.0018);
    } else {
      this.flashAlpha = 0;
    }

    // 命中顿帧判定（45ms freeze-frame）
    if (this.hitStopMs > 0) {
      this.hitStopMs = Math.max(0, this.hitStopMs - dt);
      return {
        frozen: true,
        shakeX: this.shakeX,
        shakeY: this.shakeY,
        activeCount: this.getActiveCount(),
      };
    }

    const dtSec = dt * 0.001;
    let activeCount = 0;

    for (let i = 0; i < this._pool.length; i++) {
      const p = this._pool[i];
      if (!p.active) continue;

      if (p.delay > 0) {
        p.delay -= dt;
        activeCount++;
        continue;
      }

      p.age += dt;
      if (p.age >= p.life) {
        if (p.kind === 'bridge_block' && !p.onLandTriggered) {
          p.onLandTriggered = true;
          if (typeof onBridgeBlockLand === 'function') {
            onBridgeBlockLand(p.slotIndex, p.ex, p.ey);
          }
          // 红石金橙火花闪耀
          this.emitRedstoneSparks(p.ex, p.ey - 2, { count: 7 });
        }
        p.active = false;
        continue;
      }

      const safeLife = Math.max(1, p.life);
      const t = p.age / safeLife;
      activeCount++;

      if (p.kind === 'bridge_block') {
        // 缓出二次贝塞尔抛物线，落地瞬间齐平入槽
        const ease = 1 - Math.pow(1 - t, 2.2);
        const inv = 1 - ease;
        p.x = inv * inv * p.sx + 2 * inv * ease * p.cx + ease * ease * p.ex;
        p.y = inv * inv * p.sy + 2 * inv * ease * p.cy + ease * ease * p.ey;
        p.rot = p.rot * (1 - ease * 0.18);
        if (t > 0.85) p.rot *= 0.6;
        continue;
      }

      if (p.kind === 'sonic_ring') {
        continue;
      }

      if (p.kind === 'callout') {
        p.y += p.vy * dtSec;
        p.vy *= p.drag;
        continue;
      }

      // 物理粒子通用积分
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.rot += p.vrot * dtSec;

      if (p.kind === 'coin') {
        p.spinPhase += dt * p.spinSpeed;
      }

      if ((p.kind === 'brick' || p.kind === 'coin' || p.kind === 'mushroom') && p.y > p.groundY) {
        p.y = p.groundY;
        p.vy = -Math.abs(p.vy) * p.bounce;
        p.vx *= p.kind === 'mushroom' ? 0.92 : 0.72;
        p.vrot *= 0.65;
      }
    }

    return {
      frozen: false,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      activeCount,
    };
  }

  getActiveCount() {
    let count = 0;
    for (let i = 0; i < this._pool.length; i++) {
      if (this._pool[i].active) count++;
    }
    return count;
  }

  draw(ctx) {
    // 先绘普通粒子，再绘顶层 Callout 弹字，确保街机提示永远不被粒子遮挡
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this._pool.length; i++) {
        const p = this._pool[i];
        if (!p.active || p.delay > 0) continue;
        const isCallout = p.kind === 'callout';
        if ((pass === 0 && isCallout) || (pass === 1 && !isCallout)) continue;

        const t = Math.min(1, p.age / Math.max(1, p.life));

        if (isCallout) {
          this._drawCallout(ctx, p, t);
          continue;
        }

        if (p.kind === 'mist') {
          const radius = p.size * (0.85 + t * 0.75);
          const alpha = p.alpha * (1 - t);
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === 'sonic_ring') {
          const ease = 1 - Math.pow(1 - t, 2);
          const radius = p.startRadius + (p.endRadius - p.startRadius) * ease;
          ctx.save();
          ctx.globalAlpha = Math.max(0, (1 - t) * 0.92);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.2, p.lineWidth * (1 - t * 0.5));
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        if (p.kind === 'spark') {
          const alpha = 1 - t;
          const len = p.size * (1.2 - t * 0.5);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(len * 1.4, 0);
          ctx.lineTo(0, len * 0.45);
          ctx.lineTo(-len * 1.1, 0);
          ctx.lineTo(0, -len * 0.45);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === 'redstone') {
          const alpha = Math.max(0, 1 - t);
          const s = p.size * (1.1 - t * 0.45);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.globalAlpha = alpha;
          // 外层微光方块
          ctx.fillStyle = p.glowColor || 'rgba(255, 110, 32, 0.45)';
          ctx.fillRect(-s * 0.85, -s * 0.85, s * 1.7, s * 1.7);
          // 像素红石方块核
          ctx.fillStyle = p.color;
          ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(-s * 0.22, -s * 0.22, s * 0.44, s * 0.44);
          ctx.restore();
          continue;
        }

        if (p.kind === 'star') {
          const alpha = t < 0.7 ? 1 : (1 - t) / 0.3;
          const sc = 1 + Math.sin(t * Math.PI) * 0.25;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(sc, sc);
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = p.color;
          drawFivePointStar(ctx, p.size, p.size * 0.46);
          ctx.fill();
          ctx.strokeStyle = p.strokeColor || '#C97A00';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
          continue;
        }

        if (p.kind === 'coin') {
          const alpha = t < 0.76 ? 1 : (1 - t) / 0.24;
          const spinW = Math.max(0.18, Math.abs(Math.cos(p.spinPhase)));
          const r = p.size * 0.68;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.globalAlpha = Math.max(0, alpha);
          // 金币外光晕
          ctx.fillStyle = 'rgba(255, 224, 96, 0.28)';
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
          ctx.fill();

          ctx.scale(spinW, 1);
          // 厚边阴影
          ctx.fillStyle = p.sideColor;
          ctx.beginPath();
          ctx.ellipse(1.6, 0.8, r, r * 1.12, 0, 0, Math.PI * 2);
          ctx.fill();
          // 金币本体
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, r, r * 1.12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#7A4600';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          // 中央竖条浮雕
          ctx.fillStyle = p.topColor;
          drawRoundedRectPath(ctx, -r * 0.22, -r * 0.56, r * 0.44, r * 1.12, 1.5);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === 'mushroom') {
          const alpha = t < 0.75 ? 1 : (1 - t) / 0.25;
          const s = p.size;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.globalAlpha = Math.max(0, alpha);
          // 蘑菇白胖伞柄
          ctx.fillStyle = p.topColor;
          drawRoundedRectPath(ctx, -s * 0.28, -s * 0.08, s * 0.56, s * 0.44, s * 0.14);
          ctx.fill();
          ctx.strokeStyle = '#25314D';
          ctx.lineWidth = 1.3;
          ctx.stroke();
          // 呆萌小黑眼
          ctx.fillStyle = '#1E273B';
          ctx.fillRect(-s * 0.14, s * 0.04, s * 0.08, s * 0.18);
          ctx.fillRect(s * 0.06, s * 0.04, s * 0.08, s * 0.18);
          // 亮红带金星斑点的积木蘑菇帽
          ctx.fillStyle = p.color;
          drawRoundedRectPath(ctx, -s * 0.5, -s * 0.52, s, s * 0.52, s * 0.26);
          ctx.fill();
          ctx.strokeStyle = '#25314D';
          ctx.lineWidth = 1.3;
          ctx.stroke();
          // 金色圆点斑纹
          ctx.fillStyle = p.sideColor;
          ctx.beginPath();
          ctx.arc(0, -s * 0.28, s * 0.16, 0, Math.PI * 2);
          ctx.arc(-s * 0.3, -s * 0.2, s * 0.1, 0, Math.PI * 2);
          ctx.arc(s * 0.3, -s * 0.2, s * 0.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === 'confetti') {
          const alpha = t < 0.75 ? 1 : (1 - t) / 0.25;
          const flip = Math.cos(p.age * 0.015 + i);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, Math.max(0.25, Math.abs(flip)));
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = flip >= 0 ? p.color : p.topColor;
          drawRoundedRectPath(ctx, -p.size * 0.5, -p.height * 0.5, p.size, p.height, 2.2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        // 'brick' 和 'bridge_block'：2.5D 圆角高光积木块（带清脆漫画深色描边）
        const alpha = p.kind === 'bridge_block' ? 1 : t < 0.72 ? 1 : (1 - t) / 0.28;
        const w = p.size;
        const h = p.height;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, alpha);

        // 底部深色厚边
        ctx.fillStyle = p.sideColor;
        drawRoundedRectPath(ctx, -w * 0.5, -h * 0.5 + 2.2, w, h, 3);
        ctx.fill();

        // 正面主色
        ctx.fillStyle = p.color;
        drawRoundedRectPath(ctx, -w * 0.5, -h * 0.5, w, h, 3);
        ctx.fill();

        // 顶部高光条与积木小凸点
        ctx.fillStyle = p.topColor;
        drawRoundedRectPath(ctx, -w * 0.42, -h * 0.42, w * 0.84, h * 0.34, 2);
        ctx.fill();

        if (w >= 11) {
          ctx.fillStyle = p.topColor;
          drawRoundedRectPath(ctx, -w * 0.26, -h * 0.5 - 2.4, w * 0.52, 3.2, 1.5);
          ctx.fill();
        }

        ctx.strokeStyle = 'rgba(24, 34, 56, 0.42)';
        ctx.lineWidth = 1;
        drawRoundedRectPath(ctx, -w * 0.5, -h * 0.5, w, h, 3);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  _drawCallout(ctx, p, t) {
    // 前 18% 弹性弹出，后 26% 柔和淡出
    let popScale = 1;
    if (t < 0.18) {
      const u = t / 0.18;
      const c1 = 1.9;
      const c3 = c1 + 1;
      popScale = 0.35 + 0.65 * (1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2));
    } else if (t < 0.32) {
      popScale = 1 + Math.sin(((t - 0.18) / 0.14) * Math.PI) * 0.06;
    }
    const alpha = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(popScale, popScale);
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${p.fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 柔和外发光光晕底
    if (p.glowColor) {
      ctx.fillStyle = p.glowColor;
      const approxW = Math.max(82, p.text.length * p.fontSize * 0.86);
      drawRoundedRectPath(ctx, -approxW * 0.52, -p.fontSize * 0.78, approxW * 1.04, p.fontSize * 1.56, p.fontSize * 0.78);
      ctx.fill();
    }

    // 底部硬质卡通投影
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, p.fontSize * 0.28);
    ctx.strokeStyle = p.strokeColor || '#1C2540';
    ctx.strokeText(p.text, 0, 2);

    // 彩虹流光或高饱和主字色
    if (p.spinPhase > 0.5) {
      const hue = Math.floor((p.age * 0.36) % 360);
      ctx.fillStyle = `hsl(${hue}, 95%, 64%)`;
    } else {
      ctx.fillStyle = p.color;
    }
    ctx.fillText(p.text, 0, 0);

    // 顶部细白高光边缘
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillText(p.text, 0, -0.8);

    ctx.restore();
  }
}

module.exports = {
  ParticleController,
  PALETTE_BRICKS,
};
