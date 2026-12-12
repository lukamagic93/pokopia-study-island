/**
 * Pokopia V3 Balanced Learning Economy Engine
 * - Separates Honor (⭐ 星光, lifetime non-decreasing) from Spendable Currency (🧱 积木币, truly spent on skins/gear/furniture/themes!)
 * - Quality-tiered rewards: never penalizes wrong answers, rewards careful first-try accuracy (1⭐+2🧱 base / 2⭐+4🧱 ≥80% / 3⭐+6🧱 100%)
 * - Daily blind-box stamp pacing: every 2 learning tasks grants 1 capsule (max 2/day) so collection lasts weeks instead of 10 minutes
 * - Parent Supermarket difficulty presets (轻松 / 标准 / 挑战) & mistake-elimination bonus (+1 🧱)
 * - 100% backward-compatible: migrates existing player progress cleanly and NEVER revokes already-unlocked items!
 */

const ECONOMY_STORAGE_KEY = 'pokopia_v3_economy_v1';

export const PARENT_DIFFICULTY_MODES = {
  easy:     { key: 'easy',     label: '🌱 轻松档', mult: 1.5, desc: '约 1.5~2 天可换小奖励' },
  standard: { key: 'standard', label: '⭐ 标准档', mult: 1.0, desc: '约 2~3 天换小奖励，1~2 周换大奖（推荐）' },
  strict:   { key: 'strict',   label: '🏆 挑战档', mult: 0.6, desc: '约 4~5 天换小奖励，培养长期坚持' },
};

// Balanced spendable 🧱 积木币 prices (1-day -> 3-day -> 1-week -> 2-week arc!)
export const HQ_SKIN_COIN_PRICES = {
  hq_duck_classic:  0,
  hq_capy_navy:     0,
  hq_duck_midnight: 22,
  hq_duck_jungle:   38,
  hq_capy_jungle:   38,
  hq_duck_shield:   62,
  hq_capy_shield:   62,
  hq_duck_nvg:      95,
  hq_capy_copper:   95,
};

export const GEAR_COIN_PRICES = {
  head_flower_halo:      0,
  head_classic_charcoal: 8,
  blaster_classic_foam:  8,
  head_explorer_helmet:  6,
  blaster_color_toy:     8,
  head_classic_olive:    10,
  head_courier_cap:      10,
  back_classic_tactical: 14,
  head_khaki_explorer:   14,
  head_sun_cap:          18,
  back_brick_pack:       20,
  blaster_recon_rifle:   22,
  eyes_orange_goggles:   28,
  head_crown:            34,
  shield_rock_orange:    38,
  blaster_orange_pistol: 40,
  head_wizard_hat:       56,
  back_angel_wings:      62,
  blaster_magic_wand:    70,
};

export const FURNITURE_COIN_PRICES = {
  bookshelf: 16,
  toy_chest: 12,
};

export const HOUSE_THEME_CATALOG = [
  {
    id: 'default',
    name: '经典暖奶油',
    icon: '🏡',
    costCoins: 0,
    wallTex: null,
    wallTint: 0xfff5e4,
    wainscotColor: 0xdca974,
    floorBase: '#E8C592',
    floorAlt: '#ECCB9A',
    unlockedByDefault: true,
    desc: '经典阳光蜂蜜橡木小屋',
  },
  {
    id: 'sakura',
    name: '樱花糖果屋',
    icon: '🌸',
    costCoins: 16,
    wallTex: '../assets/v3/ui/theme_sakura.jpg',
    wallTint: 0xfff7fa,
    wainscotColor: 0xf0b5c7,
    floorBase: '#F2D5CC',
    floorAlt: '#F7DFD7',
    unlockedByDefault: false,
    desc: '柔和樱花手绘墙纸 + 暖粉木地板',
  },
  {
    id: 'forest',
    name: '森林童话屋',
    icon: '🌿',
    costCoins: 20,
    wallTex: '../assets/v3/ui/theme_forest.jpg',
    wallTint: 0xf7fbf2,
    wainscotColor: 0x99b884,
    floorBase: '#D9C096',
    floorAlt: '#E2CCA6',
    unlockedByDefault: false,
    desc: '清新植物绘本墙纸 + 原木森系地板',
  },
  {
    id: 'ocean',
    name: '蔚蓝海风屋',
    icon: '🌊',
    costCoins: 22,
    wallTex: '../assets/v3/ui/theme_ocean.jpg',
    wallTint: 0xf5fbff,
    wainscotColor: 0x89bce0,
    floorBase: '#E9D9BA',
    floorAlt: '#F0E3C9',
    unlockedByDefault: false,
    desc: '晴空海浪条纹墙纸 + 阳光沙滩白橡木',
  },
  {
    id: 'starry',
    name: '星空梦境屋',
    icon: '🌙',
    costCoins: 26,
    wallTex: '../assets/v3/ui/theme_starry.jpg',
    wallTint: 0xffffff,
    wainscotColor: 0x6273a8,
    floorBase: '#C8B9A6',
    floorAlt: '#D2C4B2',
    unlockedByDefault: false,
    desc: '童话暮蓝星月墙纸 + 柔和胡桃木地板',
  },
];

// Single source of truth for Pokopia V3 blind-box figurines across Growth Center & Cozy House 3D Showcase!
export const V3_BOX_THEME = {
  box_duck_hero:       { icon: '🦆', alias: '反差萌战术小黄鸭', img: '../assets/v3/ui/box_duck_hero.jpg' },
  box_capy_orange:     { icon: '🦫', alias: '顶橘子卡皮巴拉',   img: '../assets/v3/ui/box_capy_orange.jpg' },
  box_penguin_scout:   { icon: '🐧', alias: '企鹅领航员',       img: '../assets/v3/ui/box_penguin_scout.jpg' },
  box_pigeon_post:     { icon: '🕊️', alias: '信鸽小邮差',       img: '../assets/v3/ui/box_pigeon_post.jpg' },
  box_golden_question: { icon: '🌸', alias: '黄金问号软陶砖',   img: '../assets/v3/ui/box_golden_question.jpg' },
  box_emerald_pipe:    { icon: '🗼', alias: '抹茶翠绿大水管',   img: '../assets/v3/ui/box_emerald_pipe.jpg' },
  box_sparkle_chest:   { icon: '📦', alias: '星光橡木宝箱',     img: '../assets/v3/ui/box_sparkle_chest.jpg' },
  box_jelly_slime:     { icon: '✨', alias: '果冻护盾小怪',     img: '../assets/v3/ui/box_jelly_slime.jpg' },
};

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export class EconomyV3 {
  constructor(store, growth) {
    this.store = store;
    this.growth = growth;
    this.state = this._loadOrMigrate();
  }

  _loadOrMigrate() {
    try {
      const raw = localStorage.getItem(ECONOMY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            stars: Number(parsed.stars) || 0,
            coins: Number(parsed.coins) || 0,
            parentPoints: Number(parsed.parentPoints) || 0,
            parentDifficulty: PARENT_DIFFICULTY_MODES[parsed.parentDifficulty] ? parsed.parentDifficulty : 'standard',
            capsules: Number(parsed.capsules) || 0,
            dailyDate: parsed.dailyDate || todayStr(),
            dailyStampCount: Number(parsed.dailyStampCount) || 0,
            dailyCapsulesGranted: Number(parsed.dailyCapsulesGranted) || 0,
            dailyPinyinStamps: Number(parsed.dailyPinyinStamps) || 0,
            rewardedKeys: Array.isArray(parsed.rewardedKeys) ? parsed.rewardedKeys : [],
            unlockedThemes: Array.isArray(parsed.unlockedThemes) ? parsed.unlockedThemes : ['default'],
            activeTheme: parsed.activeTheme || 'default',
            vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : [],
            dailyAnswered: Number(parsed.dailyAnswered) || 0,
            dailyFirstTryCorrect: Number(parsed.dailyFirstTryCorrect) || 0,
            dailyWrongCount: Number(parsed.dailyWrongCount) || 0,
            pinyinMistakes: parsed.pinyinMistakes && typeof parsed.pinyinMistakes === 'object' ? parsed.pinyinMistakes : {},
            pinyinDrafts: parsed.pinyinDrafts && typeof parsed.pinyinDrafts === 'object' ? parsed.pinyinDrafts : {},
          };
        }
      }
    } catch (_e) {}

    // First-time seamless migration from legacy store + growthHub (never wipes existing earnings!)
    const prof = this.store?.getProfile?.() || {};
    const arch = this.growth?.getGrowthArchive?.() || {};
    const mkt = this.growth?.getMarketSnapshot?.() || {};
    const init = {
      stars: Math.max(Number(prof.stars) || 0, Number(arch.lifetimeStars) || 0),
      coins: Math.max(Number(prof.parts) || 0, Math.round((Number(prof.stars) || 0) * 1.2)),
      parentPoints: Number(mkt.availablePoints) || 0,
      parentDifficulty: 'standard',
      capsules: Number(arch.unopenedCapsules) || 0,
      dailyDate: todayStr(),
      dailyStampCount: 0,
      dailyCapsulesGranted: 0,
      dailyPinyinStamps: 0,
      rewardedKeys: [...(prof.claimedMilestoneIds || [])],
      unlockedThemes: ['default'],
      activeTheme: 'default',
      vouchers: Array.isArray(mkt.vouchers) ? mkt.vouchers.map((v) => ({ ...v })) : [],
      dailyAnswered: 0,
      dailyFirstTryCorrect: 0,
      dailyWrongCount: 0,
      pinyinMistakes: {},
      pinyinDrafts: {},
    };
    this._save(init);
    return init;
  }

  _save(st = this.state) {
    try {
      localStorage.setItem(ECONOMY_STORAGE_KEY, JSON.stringify(st));
    } catch (_e) {}
  }

  _rollDayIfNeeded() {
    const t = todayStr();
    if (this.state.dailyDate !== t) {
      this.state.dailyDate = t;
      this.state.dailyStampCount = 0;
      this.state.dailyCapsulesGranted = 0;
      this.state.dailyPinyinStamps = 0;
      this.state.dailyAnswered = 0;
      this.state.dailyFirstTryCorrect = 0;
      this.state.dailyWrongCount = 0;
      this._save();
    }
  }

  recordStudyAttempt({ isCorrect, isFirstTry }) {
    this._rollDayIfNeeded();
    if (isCorrect) {
      this.state.dailyAnswered += 1;
      if (isFirstTry) this.state.dailyFirstTryCorrect += 1;
    } else {
      this.state.dailyWrongCount += 1;
    }
    this._save();
  }

  getTodayStudyStats() {
    this._rollDayIfNeeded();
    return {
      dailyAnswered: this.state.dailyAnswered || 0,
      dailyFirstTryCorrect: this.state.dailyFirstTryCorrect || 0,
      dailyWrongCount: this.state.dailyWrongCount || 0,
    };
  }

  recordPinyinMistake({ item, drillId, drillTitle, grade = 'grade2', clue = '' }) {
    if (!item?.id) return;
    const map = this.state.pinyinMistakes || {};
    const prev = map[item.id];
    map[item.id] = {
      id: item.id,
      hanzi: item.hanzi,
      wordContext: item.wordContext || item.hanzi,
      drillId,
      drillTitle: drillTitle || '拼音特训',
      grade,
      wrongCount: (prev?.wrongCount || 0) + 1,
      lastClue: clue || item.meaningHint || '注意声母、韵母和声调搭配',
      resolved: false,
      updatedAt: Date.now(),
    };
    this.state.pinyinMistakes = map;
    this._save();
  }

  resolvePinyinMistake(itemId) {
    const map = this.state.pinyinMistakes || {};
    if (map[itemId] && !map[itemId].resolved) {
      map[itemId].resolved = true;
      map[itemId].updatedAt = Date.now();
      this._save();
      return true;
    }
    return false;
  }

  getPinyinMistakes(grade = 'grade2', { includeResolved = false } = {}) {
    const map = this.state.pinyinMistakes || {};
    return Object.values(map)
      .filter((m) => m && m.grade === grade && (includeResolved || !m.resolved))
      .sort((a, b) => (b.wrongCount || 1) - (a.wrongCount || 1) || (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  savePinyinDraft(grade = 'grade2', draft) {
    if (!draft?.drillId) return;
    if (!this.state.pinyinDrafts || typeof this.state.pinyinDrafts !== 'object') {
      this.state.pinyinDrafts = {};
    }
    this.state.pinyinDrafts[grade] = {
      drillId: draft.drillId,
      drillTitle: draft.drillTitle || '拼音特训',
      idx: Math.max(0, Number(draft.idx) || 0),
      total: Math.max(1, Number(draft.total) || 6),
      results: draft.results && typeof draft.results === 'object' ? { ...draft.results } : {},
      updatedAt: Date.now(),
    };
    this._save();
  }

  getPinyinDraft(grade = 'grade2') {
    const d = this.state.pinyinDrafts?.[grade];
    if (!d || !d.drillId || d.idx <= 0) return null;
    return { ...d, results: { ...(d.results || {}) } };
  }

  clearPinyinDraft(grade = 'grade2') {
    if (this.state.pinyinDrafts && this.state.pinyinDrafts[grade]) {
      delete this.state.pinyinDrafts[grade];
      this._save();
    }
  }

  getWallet() {
    this._rollDayIfNeeded();
    const diff = PARENT_DIFFICULTY_MODES[this.state.parentDifficulty] || PARENT_DIFFICULTY_MODES.standard;
    return {
      stars: this.state.stars,
      coins: this.state.coins,
      capsules: this.state.capsules,
      parentPoints: this.state.parentPoints,
      parentDifficulty: diff.key,
      parentDifficultyLabel: diff.label,
      parentDifficultyMult: diff.mult,
      dailyStampCount: this.state.dailyStampCount,
      dailyCapsulesGranted: this.state.dailyCapsulesGranted,
      dailyCapsuleLimit: 2,
      stampsNeededForNext: this.state.dailyCapsulesGranted >= 2 ? 0 : (2 - (this.state.dailyStampCount % 2)),
      unlockedThemes: [...this.state.unlockedThemes],
      activeTheme: this.state.activeTheme || 'default',
    };
  }

  setParentDifficulty(modeKey) {
    if (!PARENT_DIFFICULTY_MODES[modeKey]) return;
    this.state.parentDifficulty = modeKey;
    this._save();
  }

  _advanceDailyStamp(isPinyin = false) {
    this._rollDayIfNeeded();
    if (this.state.dailyCapsulesGranted >= 2) return false;
    if (isPinyin) {
      if (this.state.dailyPinyinStamps >= 2) return false;
      this.state.dailyPinyinStamps += 1;
    }
    this.state.dailyStampCount += 1;
    if (this.state.dailyStampCount % 2 === 0 && this.state.dailyCapsulesGranted < 2) {
      this.state.dailyCapsulesGranted += 1;
      this.state.capsules += 1;
      // Keep growthHub capsule counter aligned so openBlindBoxCapsule() can always open it!
      this._syncCapsuleIntoGrowthHub();
      return true;
    }
    return false;
  }

  _syncCapsuleIntoGrowthHub() {
    try {
      const key = `v3_cap_${this.state.dailyDate}_${this.state.dailyCapsulesGranted}_${Date.now()}`;
      this.growth?.recordLearningEvent?.({
        eventKey: key,
        title: '今日集章盲盒达成',
        starsAdded: 0,
        grantCapsule: true,
      });
    } catch (_e) {}
  }

  _addParentPointsFromStars(stars) {
    const diff = PARENT_DIFFICULTY_MODES[this.state.parentDifficulty] || PARENT_DIFFICULTY_MODES.standard;
    const pts = Math.max(1, Math.round(stars * 2 * diff.mult));
    this.state.parentPoints += pts;
    return pts;
  }

  awardMission({ subject, missionId, segmentNumber = 1, firstTryCorrect = 0, totalQuestions = 5, isReplay = false }) {
    const key = `v3_mission:${missionId}:s${segmentNumber}`;
    if (isReplay || this.state.rewardedKeys.includes(key)) {
      return { claimed: false, starsAdded: 0, coinsAdded: 0, pointsAdded: 0, tierLabel: '复习巩固', capsuleGranted: false };
    }
    this.state.rewardedKeys.push(key);

    const total = Math.max(1, Number(totalQuestions) || 5);
    const ratio = (Number(firstTryCorrect) || 0) / total;
    let stars = 1;
    let coins = 2;
    let tierLabel = '🌱 稳步通关';

    if (subject === 'math' && segmentNumber === 1) {
      if (ratio >= 0.999) { stars = 2; coins = 4; tierLabel = '🌟 完美前半段'; }
      else if (ratio >= 0.8) { stars = 2; coins = 3; tierLabel = '✨ 优秀前半段'; }
      else { stars = 1; coins = 2; tierLabel = '🌱 稳步前半段'; }
    } else {
      if (ratio >= 0.999) { stars = 3; coins = 6; tierLabel = '🌟 三星完美通关'; }
      else if (ratio >= 0.8) { stars = 2; coins = 4; tierLabel = '✨ 优秀通关'; }
      else { stars = 1; coins = 2; tierLabel = '🌱 基础通关保底'; }
    }

    this.state.stars += stars;
    this.state.coins += coins;
    const pointsAdded = this._addParentPointsFromStars(stars);
    const capsuleGranted = this._advanceDailyStamp(false);
    this._save();
    return { claimed: true, starsAdded: stars, coinsAdded: coins, pointsAdded, tierLabel, capsuleGranted };
  }

  awardPinyinDrill(drillId) {
    const key = `v3_pinyin:${drillId}`;
    if (this.state.rewardedKeys.includes(key)) {
      return { claimed: false, starsAdded: 0, coinsAdded: 0, pointsAdded: 0, capsuleGranted: false };
    }
    this.state.rewardedKeys.push(key);
    const stars = 1;
    const coins = 2;
    this.state.stars += stars;
    this.state.coins += coins;
    const pointsAdded = this._addParentPointsFromStars(stars);
    const capsuleGranted = this._advanceDailyStamp(true);
    this._save();
    return { claimed: true, starsAdded: stars, coinsAdded: coins, pointsAdded, capsuleGranted };
  }

  awardReadingStory(missionId) {
    const key = `v3_story:${missionId}`;
    if (this.state.rewardedKeys.includes(key)) {
      return { claimed: false, starsAdded: 0, coinsAdded: 0, pointsAdded: 0, capsuleGranted: false };
    }
    this.state.rewardedKeys.push(key);
    const stars = 1;
    const coins = 2;
    this.state.stars += stars;
    this.state.coins += coins;
    const pointsAdded = this._addParentPointsFromStars(stars);
    const capsuleGranted = this._advanceDailyStamp(false);
    this._save();
    return { claimed: true, starsAdded: stars, coinsAdded: coins, pointsAdded, capsuleGranted };
  }

  awardMistakeSolved(questionId) {
    this._rollDayIfNeeded();
    const key = `v3_mistake:${this.state.dailyDate}:${questionId}`;
    if (this.state.rewardedKeys.includes(key)) {
      return { claimed: false, coinsAdded: 0 };
    }
    this.state.rewardedKeys.push(key);
    this.state.coins += 1;
    this._save();
    return { claimed: true, coinsAdded: 1 };
  }

  spendCoins(cost) {
    const need = Math.max(0, Math.floor(Number(cost) || 0));
    if (this.state.coins < need) {
      return { ok: false, needed: need - this.state.coins, coins: this.state.coins };
    }
    this.state.coins -= need;
    this._save();
    return { ok: true, coins: this.state.coins };
  }

  openCapsule() {
    if (this.state.capsules <= 0) {
      return { ok: false, reason: 'NO_CAPSULE' };
    }
    // Ensure growthHub has at least 1 capsule to draw a real figurine from BLIND_BOX_COLLECTION!
    const arch = this.growth?.getGrowthArchive?.();
    if (arch && (arch.unopenedCapsules || 0) <= 0) {
      this._syncCapsuleIntoGrowthHub();
    }
    const res = this.growth.openBlindBoxCapsule();
    if (res?.ok) {
      this.state.capsules = Math.max(0, this.state.capsules - 1);
      this._save();
    }
    return res;
  }

  spendParentPoints(pts) {
    const need = Math.max(0, Math.floor(Number(pts) || 0));
    if (this.state.parentPoints < need) return { ok: false, needed: need - this.state.parentPoints };
    this.state.parentPoints -= need;
    this._save();
    return { ok: true, parentPoints: this.state.parentPoints };
  }

  refundParentPoints(pts) {
    const add = Math.max(0, Math.floor(Number(pts) || 0));
    this.state.parentPoints += add;
    this._save();
    return { ok: true, parentPoints: this.state.parentPoints };
  }

  getVouchers() {
    return (this.state.vouchers || []).map((v) => ({ ...v }));
  }

  redeemRewardItem(item) {
    if (!item) return { ok: false, reason: 'NOT_FOUND' };
    const pay = this.spendParentPoints(item.costPoints);
    if (!pay.ok) return pay;
    const v = {
      voucherId: `v3_vch_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      rewardId: item.id,
      title: item.title,
      costPoints: item.costPoints,
      status: 'pending_parent',
      dateStr: todayStr(),
    };
    this.state.vouchers = [v, ...(this.state.vouchers || [])].slice(0, 40);
    this._save();
    return { ok: true, voucher: v, parentPoints: this.state.parentPoints };
  }

  confirmVoucher(voucherId) {
    const v = (this.state.vouchers || []).find((x) => (x.voucherId || x.id) === voucherId);
    if (!v || (v.status !== 'pending_parent' && v.status !== 'pending')) return { ok: false };
    v.status = 'fulfilled';
    this._save();
    return { ok: true, voucher: { ...v } };
  }

  cancelVoucher(voucherId) {
    const v = (this.state.vouchers || []).find((x) => (x.voucherId || x.id) === voucherId);
    if (!v || (v.status !== 'pending_parent' && v.status !== 'pending')) return { ok: false };
    v.status = 'cancelled';
    this.state.parentPoints += Number(v.costPoints) || 0;
    this._save();
    return { ok: true, voucher: { ...v }, parentPoints: this.state.parentPoints };
  }

  isThemeUnlocked(themeId) {
    return themeId === 'default' || this.state.unlockedThemes.includes(themeId);
  }

  unlockAndApplyTheme(themeId) {
    const meta = HOUSE_THEME_CATALOG.find((t) => t.id === themeId);
    if (!meta) return { ok: false, reason: 'NOT_FOUND' };
    if (!this.isThemeUnlocked(themeId)) {
      const pay = this.spendCoins(meta.costCoins);
      if (!pay.ok) return { ok: false, reason: 'INSUFFICIENT_COINS', needed: pay.needed };
      this.state.unlockedThemes.push(themeId);
    }
    this.state.activeTheme = themeId;
    this._save();
    return { ok: true, theme: meta, coins: this.state.coins };
  }
}
