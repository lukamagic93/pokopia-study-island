/**
 * 积木特工队 · 成长档案、奖励小超市（亲子现实兑换）与通关盲盒扭蛋引擎
 * - 零外部依赖，兼容 WeChat Mini Program (wx.getStorageSync)、HTML5 Web (localStorage) 与 Node 单测
 * - 独立持久化键，不污染冻结的 core/store 契约字段
 * @module core/economy/growthHub
 */

const { DEFAULT_GRADE, MILESTONE_REWARDS } = require('../../types/constants');
const { getMissionById, getGradeForContentId } = require('../../content/index');

const GROWTH_STORAGE_KEY = 'block_agent:v1:growth_hub';
const POINTS_PER_STAR = 2;

const DEFAULT_REWARD_CATALOG = Object.freeze([
  {
    id: 'wish_cartoon_15',
    badge: '动画',
    badgeColor: '#C84B31',
    title: '看动画片 15 分钟',
    desc: '完成学习任务后观看',
    costPoints: 30,
  },
  {
    id: 'wish_dinner_menu',
    badge: '菜单',
    badgeColor: '#D64F7B',
    title: '选一次晚餐菜单',
    desc: '今晚吃什么由你决定',
    costPoints: 50,
  },
  {
    id: 'wish_family_game',
    badge: '游戏',
    badgeColor: '#B87424',
    title: '亲子游戏 30 分钟',
    desc: '和爸妈一起玩',
    costPoints: 60,
  },
  {
    id: 'wish_park_picnic',
    badge: '野餐',
    badgeColor: '#2A9D8F',
    title: '公园野餐一次',
    desc: '周末全家一起去',
    costPoints: 120,
  },
  {
    id: 'wish_new_book',
    badge: '新书',
    badgeColor: '#E09F3E',
    title: '挑一本喜欢的书',
    desc: '给自己添一本新书',
    costPoints: 150,
  },
  {
    id: 'wish_small_toy',
    badge: '玩具',
    badgeColor: '#E86A92',
    title: '小玩具一份',
    desc: '提前和爸妈商量好',
    costPoints: 200,
  },
]);

const BLIND_BOX_COLLECTION = Object.freeze([
  {
    id: 'box_duck_hero',
    name: '反差萌战术小黄鸭',
    series: '主角限定款',
    rarity: 'SSR',
    spriteFile: 'duck_idle.png',
    quote: '眼角挂着小泪滴，但瞄准永远最勇敢！',
  },
  {
    id: 'box_capy_orange',
    name: '顶橘子卡皮巴拉',
    series: '主角限定款',
    rarity: 'SSR',
    spriteFile: 'capybara_jump_cheer.png',
    quote: '情绪超稳一字眼，答对就顶颗小橘子庆祝！',
  },
  {
    id: 'box_penguin_scout',
    name: '企鹅领航员',
    series: '小队伙伴款',
    rarity: 'SR',
    spriteFile: 'penguin_ally.png',
    quote: '数学遇难题别慌，对讲机一响我就飞来支援！',
  },
  {
    id: 'box_pigeon_post',
    name: '信鸽小邮差',
    series: '小队伙伴款',
    rarity: 'SR',
    spriteFile: 'pigeon_ally.png',
    quote: '语文好词与英语问候，准时送到鸟岛驿站！',
  },
  {
    id: 'box_golden_question',
    name: '黄金问号软陶砖',
    series: '经典机关款',
    rarity: 'R',
    spriteFile: 'prop_question_block.png',
    quote: '轻轻一顶，弹出满满知识金星！',
  },
  {
    id: 'box_emerald_pipe',
    name: '抹茶翠绿大水管',
    series: '经典机关款',
    rarity: 'R',
    spriteFile: 'prop_green_pipe.png',
    quote: '通往下一个知识岛屿的秘密捷径！',
  },
  {
    id: 'box_sparkle_chest',
    name: '星光橡木宝箱',
    series: '关底宝藏款',
    rarity: 'SR',
    spriteFile: 'prop_treasure_chest.png',
    quote: '装满金币、宝石和通关闪耀星星！',
  },
  {
    id: 'box_jelly_slime',
    name: '果冻护盾小怪',
    series: '搞笑靶牌款',
    rarity: 'R',
    spriteFile: 'prop_slime_shield.png',
    quote: '举着红白靶心等你发射彩弹，一点也不可怕！',
  },
]);

const ACHIEVEMENT_BADGES = Object.freeze([
  {
    id: 'badge_first_mission',
    title: '初来乍到',
    desc: '完成第一次学习任务',
    icon: '⭐',
  },
  {
    id: 'badge_streak_3',
    title: '坚持不懈',
    desc: '连续学习打卡 3 天',
    icon: '🔥',
  },
  {
    id: 'badge_star_30',
    title: '学习达人',
    desc: '累计获得 30 颗星星',
    icon: '🏆',
  },
  {
    id: 'badge_all_subjects',
    title: '全科小特工',
    desc: '语/数/英/科至少体验 3 科',
    icon: '🧭',
  },
  {
    id: 'badge_pinyin_forge',
    title: '拼音锻造师',
    desc: '完成 1 组拼音拼写特训',
    icon: '🧱',
  },
  {
    id: 'badge_blindbox_collector',
    title: '盲盒收藏家',
    desc: '拆开并收集 3 款盲盒手办',
    icon: '🎁',
  },
]);

function safeClone(val) {
  return JSON.parse(JSON.stringify(val));
}

function pad2(n) {
  return n < 10 ? `0${n}` : `${n}`;
}

function formatDateFromMs(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function shiftDateStr(baseDateStr, deltaDays) {
  const parts = String(baseDateStr || '').split('-').map((x) => parseInt(x, 10));
  const dt =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0)
      : new Date();
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function formatShortDate(dateStr) {
  const parts = String(dateStr || '').split('-');
  return parts.length === 3 ? `${parts[1]}-${parts[2]}` : dateStr;
}

function weekdayLabel(dateStr) {
  const labels = ['日', '一', '二', '三', '四', '五', '六'];
  const parts = String(dateStr || '').split('-').map((x) => parseInt(x, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '-';
  const dt = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  return labels[dt.getDay()];
}

function createInitialGrowthState() {
  return {
    version: 1,
    dailyStars: {}, // { 'YYYY-MM-DD': number }
    dailyTasks: {}, // { 'YYYY-MM-DD': number }
    grade4Daily: { dailyStars: {}, dailyTasks: {} },
    lifetimeEarnedStars: 0,
    spentPoints: 0,
    customRewards: [],
    vouchers: [],
    grantedCapsuleKeys: [],
    unopenedCapsules: 0,
    collectedBoxes: [], // [{ boxId, count, firstOpenedAt }]
    footprints: [], // [{ id, dateStr, timestamp, icon, title, detail, starsAdded }]
    syncedHistoryKeys: [],
  };
}

/**
 * 创建成长档案 / 奖励小超市 / 盲盒开箱管理器
 * @param {{ storage: { get: Function, set: Function, remove?: Function }, store?: any, clock?: () => number }} options
 */
function createGrowthHub(options = {}) {
  const storage = options.storage;
  if (!storage || typeof storage.get !== 'function' || typeof storage.set !== 'function') {
    throw new Error('createGrowthHub requires a valid storage adapter');
  }
  let store = options.store || null;
  const clock = typeof options.clock === 'function' ? options.clock : () => Date.now();

  let data = loadState();

  function loadState() {
    const raw = storage.get(GROWTH_STORAGE_KEY, null);
    const base = createInitialGrowthState();
    if (!raw || typeof raw !== 'object') {
      storage.set(GROWTH_STORAGE_KEY, base);
      return base;
    }
    return {
      ...base,
      ...raw,
      dailyStars: { ...(raw.dailyStars || {}) },
      dailyTasks: { ...(raw.dailyTasks || {}) },
      grade4Daily: {
        dailyStars: { ...(raw.grade4Daily?.dailyStars || {}) },
        dailyTasks: { ...(raw.grade4Daily?.dailyTasks || {}) },
      },
      customRewards: Array.isArray(raw.customRewards) ? raw.customRewards : [],
      vouchers: Array.isArray(raw.vouchers) ? raw.vouchers : [],
      grantedCapsuleKeys: Array.isArray(raw.grantedCapsuleKeys) ? raw.grantedCapsuleKeys : [],
      collectedBoxes: Array.isArray(raw.collectedBoxes) ? raw.collectedBoxes : [],
      footprints: Array.isArray(raw.footprints) ? raw.footprints : [],
      syncedHistoryKeys: Array.isArray(raw.syncedHistoryKeys) ? raw.syncedHistoryKeys : [],
    };
  }

  function persist() {
    storage.set(GROWTH_STORAGE_KEY, data);
  }

  function getRewardHistory() {
    return store?.getRewardHistory?.() || store?.getHistory?.() || [];
  }

  function getActiveGrade() {
    return store?.getActiveGrade?.() || DEFAULT_GRADE;
  }

  function getDailyStats(gradeId) {
    return gradeId === 'grade4' ? data.grade4Daily : data;
  }

  function countLearningEvent(gradeId, dateStr, stars) {
    const { dailyStars, dailyTasks } = getDailyStats(gradeId);
    dailyStars[dateStr] = (dailyStars[dateStr] || 0) + stars;
    dailyTasks[dateStr] = (dailyTasks[dateStr] || 0) + 1;
    data.lifetimeEarnedStars += stars;
  }

  /**
   * 同步两套学习记录，按年级统计每日完成量，共用星光和盲盒账本。
   */
  function syncFromStore(todayStr) {
    // V3 passes its WorkspaceStore here after creating the hub with shared storage.
    if (todayStr && typeof todayStr.getHistory === 'function') {
      store = todayStr;
      todayStr = undefined;
    }
    if (!store) return;
    const refDate = todayStr || formatDateFromMs(clock());
    let changed = false;

    const history = getRewardHistory();
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      if (!h) continue;
      const segNum =
        h.segmentNumber !== undefined && h.segmentNumber !== null
          ? h.segmentNumber
          : h.segmentIndex !== undefined && h.segmentIndex !== null
            ? h.segmentIndex
            : 1;
      const settledTs = Number(h.settledAt || h.completedAt || 0);
      const dStr = h.taskDate || h.dateStr || formatDateFromMs(settledTs || clock());
      const stableStamp = settledTs > 0 ? settledTs : `${dStr}_${h.subject || 's'}`;
      const hKey = `${h.missionId || 'm'}:${segNum}:${stableStamp}`;
      if (data.syncedHistoryKeys.includes(hKey)) continue;
      data.syncedHistoryKeys.push(hKey);
      const rawStars =
        h.newlyEarnedStars !== undefined && h.newlyEarnedStars !== null
          ? h.newlyEarnedStars
          : h.starsEarned;
      const stars = Math.max(0, Number(rawStars) || 0);
      const gradeId = h.gradeId || getGradeForContentId(h.missionId);
      countLearningEvent(gradeId, dStr, stars);

      const subjectLabel =
        h.subject === 'chinese'
          ? '语文'
          : h.subject === 'math'
            ? '数学'
            : h.subject === 'english'
              ? '英语'
              : h.subject === 'science'
                ? '科学'
                : '学习';
      let missionTitle = h.missionTitle || '';
      if (!missionTitle && h.missionId) {
        const missionMeta = getMissionById(h.missionId);
        if (missionMeta && missionMeta.title) {
          missionTitle = missionMeta.title;
        }
      }
      const segSuffix = h.totalSegments === 2 ? `（第 ${segNum} 段）` : '';
      data.footprints.unshift({
        id: `fp_${hKey}`,
        gradeId,
        dateStr: dStr,
        timestamp: settledTs || clock(),
        icon: h.isReplayWithoutNewReward ? '🔁' : '🚀',
        title: `${subjectLabel} · ${missionTitle || '闯关完成'}${segSuffix}`,
        detail: h.isReplayWithoutNewReward
          ? '复习巩固完成 · 熟练度 UP'
          : `完成闯关，获得 +${stars} ⭐（+${stars * POINTS_PER_STAR} 积分）`,
        starsAdded: stars,
      });

      // 首次通关幂等赠送 1 颗通关盲盒扭蛋
      if (!h.isReplayWithoutNewReward && stars > 0) {
        const capKey = `mission:${h.missionId || 'm'}:${segNum}`;
        if (!data.grantedCapsuleKeys.includes(capKey)) {
          data.grantedCapsuleKeys.push(capKey);
          data.unopenedCapsules += 1;
        }
      }
      changed = true;
    }

    // 同步未通过 recordLearningEvent 显式上报的里程碑（如离线/微信端完成的拼音或故事奖励）
    const profile = typeof store.getProfile === 'function' ? store.getProfile() : null;
    if (profile && Array.isArray(profile.claimedMilestoneIds)) {
      for (let mIdx = 0; mIdx < profile.claimedMilestoneIds.length; mIdx += 1) {
        const mid = String(profile.claimedMilestoneIds[mIdx] || '');
        if (mid.startsWith('pinyin_drill:') || mid.startsWith('pinyin_drill_clear:')) {
          const drillId = mid.slice(mid.indexOf(':') + 1);
          const evKey = `pinyin:${drillId}`;
          if (!data.syncedHistoryKeys.includes(evKey)) {
            data.syncedHistoryKeys.push(evKey);
            countLearningEvent(DEFAULT_GRADE, refDate, MILESTONE_REWARDS.PINYIN_DRILL_CLEAR.stars);
            data.footprints.unshift({
              id: `fp_${evKey}`,
              dateStr: refDate,
              timestamp: clock(),
              gradeId: DEFAULT_GRADE,
              icon: '🔥',
              title: '拼音特训 · 锻造通关',
              detail: `首次完成拼音拼写，获得 +2 ⭐（+${2 * POINTS_PER_STAR} 积分）并获赠 1 颗盲盒扭蛋！`,
              starsAdded: 2,
            });
            if (!data.grantedCapsuleKeys.includes(evKey)) {
              data.grantedCapsuleKeys.push(evKey);
              data.unopenedCapsules += 1;
            }
            changed = true;
          }
        } else if (mid.endsWith(':chinese_story') || mid.startsWith('chinese_story:')) {
          const [first, second] = mid.split(':');
          const missionId = first === 'chinese_story' ? second : first;
          const stars = first === 'chinese_story' ? 1 : MILESTONE_REWARDS.CHINESE_STORY_CLEAR.stars;
          const evKey = `story:${missionId}`;
          if (!data.syncedHistoryKeys.includes(evKey)) {
            data.syncedHistoryKeys.push(evKey);
            const gradeId = getGradeForContentId(missionId);
            countLearningEvent(gradeId, refDate, stars);
            data.footprints.unshift({
              id: `fp_${evKey}`,
              dateStr: refDate,
              timestamp: clock(),
              gradeId,
              icon: '📖',
              title: '语文树屋阅读 · 短故事',
              detail: `读懂短故事获得 +${stars} ⭐（+${stars * POINTS_PER_STAR} 积分）`,
              starsAdded: stars,
            });
            changed = true;
          }
        }
      }
    }

    if (data.footprints.length > 60) {
      data.footprints = data.footprints.slice(0, 60);
      changed = true;
    }

    if (changed) persist();
  }

  /**
   * 显式记录一次学习事件（如通关、拼音特训、故事奖励），幂等发放盲盒扭蛋与足迹
   */
  function recordLearningEvent(evt) {
    if (!evt || !evt.eventKey) return { capsuleGranted: false };
    const dateStr = evt.dateStr || formatDateFromMs(clock());
    const stars = Math.max(0, Number(evt.starsAdded) || 0);
    let capsuleGranted = false;

    if (!data.syncedHistoryKeys.includes(evt.eventKey)) {
      data.syncedHistoryKeys.push(evt.eventKey);
      const gradeId = getActiveGrade();
      countLearningEvent(gradeId, dateStr, stars);
      data.footprints.unshift({
        id: `fp_${evt.eventKey}`,
        gradeId,
        dateStr,
        timestamp: clock(),
        icon: evt.icon || '✨',
        title: evt.title || '完成一次学习挑战',
        detail:
          evt.detail ||
          (stars > 0 ? `获得 +${stars} ⭐（+${stars * POINTS_PER_STAR} 积分）` : '完成练习，熟练度提升'),
        starsAdded: stars,
      });
      if (data.footprints.length > 60) {
        data.footprints = data.footprints.slice(0, 60);
      }
    }

    if (evt.grantCapsule && !data.grantedCapsuleKeys.includes(evt.eventKey)) {
      data.grantedCapsuleKeys.push(evt.eventKey);
      data.unopenedCapsules += 1;
      capsuleGranted = true;
    }

    persist();
    return {
      capsuleGranted,
      unopenedCapsules: data.unopenedCapsules,
    };
  }

  /**
   * 拆开一颗通关盲盒扭蛋（优先抽取尚未集齐的盲盒款式，降低二年级挫败感）
   */
  function openBlindBoxCapsule() {
    if (data.unopenedCapsules <= 0) {
      return { ok: false, reason: 'NO_CAPSULE', unopenedCapsules: 0 };
    }
    data.unopenedCapsules -= 1;

    const ownedIds = new Set(data.collectedBoxes.map((b) => b.boxId));
    const missing = BLIND_BOX_COLLECTION.filter((item) => !ownedIds.has(item.id));
    const pool = missing.length > 0 ? missing : BLIND_BOX_COLLECTION;
    const pickIdx = (data.collectedBoxes.length + data.grantedCapsuleKeys.length + Math.floor(clock() / 1000)) % pool.length;
    const picked = pool[pickIdx];

    const existing = data.collectedBoxes.find((b) => b.boxId === picked.id);
    const isNew = !existing;
    if (existing) {
      existing.count += 1;
    } else {
      data.collectedBoxes.push({
        boxId: picked.id,
        count: 1,
        firstOpenedAt: clock(),
      });
    }

    const dateStr = formatDateFromMs(clock());
    data.footprints.unshift({
      id: `fp_box_${clock()}_${picked.id}`,
      dateStr,
      timestamp: clock(),
      icon: '🎁',
      title: `拆开盲盒：${picked.name}`,
      detail: isNew ? `解锁全新 ${picked.rarity} 款盲盒手办！` : `再次抽中 ${picked.name}（已拥有 ×${existing.count}）`,
      starsAdded: 0,
    });
    if (data.footprints.length > 60) data.footprints = data.footprints.slice(0, 60);

    persist();
    return {
      ok: true,
      isNew,
      item: safeClone(picked),
      unopenedCapsules: data.unopenedCapsules,
      collectedCount: data.collectedBoxes.length,
      totalCount: BLIND_BOX_COLLECTION.length,
    };
  }

  function getRewardCatalog() {
    return [...DEFAULT_REWARD_CATALOG, ...data.customRewards].map((item) => ({ ...item }));
  }

  function getAvailablePoints(todayStr) {
    syncFromStore(todayStr);
    const lifetimePoints = data.lifetimeEarnedStars * POINTS_PER_STAR;
    return {
      lifetimeStars: data.lifetimeEarnedStars,
      lifetimePoints,
      spentPoints: data.spentPoints,
      availablePoints: Math.max(0, lifetimePoints - data.spentPoints),
    };
  }

  function getMarketSnapshot(todayStr) {
    const pts = getAvailablePoints(todayStr);
    const catalog = getRewardCatalog().map((item) => ({
      ...item,
      canAfford: pts.availablePoints >= item.costPoints,
    }));
    return {
      ...pts,
      pointsPerStar: POINTS_PER_STAR,
      catalog,
      vouchers: safeClone(data.vouchers),
    };
  }

  /**
   * 兑换一份现实亲子奖励，生成待爸妈确认凭证
   */
  function redeemReward(rewardId, todayStr) {
    const pts = getAvailablePoints(todayStr);
    const item = getRewardCatalog().find((r) => r.id === rewardId);
    if (!item) {
      return { ok: false, reason: 'NOT_FOUND' };
    }
    if (pts.availablePoints < item.costPoints) {
      return {
        ok: false,
        reason: 'INSUFFICIENT_POINTS',
        needed: item.costPoints - pts.availablePoints,
        availablePoints: pts.availablePoints,
      };
    }

    data.spentPoints += item.costPoints;
    const now = clock();
    const dateStr = todayStr || formatDateFromMs(now);
    const voucher = {
      voucherId: `vch_${now}_${Math.floor(Math.random() * 10000)}`,
      rewardId: item.id,
      title: item.title,
      badge: item.badge,
      badgeColor: item.badgeColor || '#E09F3E',
      costPoints: item.costPoints,
      status: 'pending_parent', // 'pending_parent' | 'fulfilled' | 'cancelled'
      createdAt: now,
      dateStr,
      fulfilledAt: null,
    };
    data.vouchers.unshift(voucher);

    data.footprints.unshift({
      id: `fp_${voucher.voucherId}`,
      dateStr,
      timestamp: now,
      icon: '🎟️',
      title: `兑换心愿：${item.title}`,
      detail: `消耗 ${item.costPoints} 积分，待爸爸妈妈确认兑现`,
      starsAdded: 0,
    });
    if (data.footprints.length > 60) data.footprints = data.footprints.slice(0, 60);

    persist();
    return {
      ok: true,
      voucher: safeClone(voucher),
      availablePoints: Math.max(0, pts.lifetimePoints - data.spentPoints),
    };
  }

  function confirmVoucher(voucherId) {
    const v = data.vouchers.find((x) => x.voucherId === voucherId);
    if (!v || v.status !== 'pending_parent') {
      return { ok: false, reason: 'INVALID_VOUCHER' };
    }
    v.status = 'fulfilled';
    v.fulfilledAt = clock();
    persist();
    return { ok: true, voucher: safeClone(v) };
  }

  function cancelVoucher(voucherId) {
    const v = data.vouchers.find((x) => x.voucherId === voucherId);
    if (!v || v.status !== 'pending_parent') {
      return { ok: false, reason: 'INVALID_VOUCHER' };
    }
    v.status = 'cancelled';
    data.spentPoints = Math.max(0, data.spentPoints - v.costPoints);
    persist();
    return { ok: true, voucher: safeClone(v), refundedPoints: v.costPoints };
  }

  function addCustomReward({ title, desc, costPoints, badge }) {
    const cleanTitle = String(title || '').trim().slice(0, 24);
    const pts = Math.max(10, Math.min(999, Math.round(Number(costPoints) || 40)));
    if (!cleanTitle) return { ok: false, reason: 'EMPTY_TITLE' };
    const item = {
      id: `wish_custom_${clock()}_${Math.floor(Math.random() * 1000)}`,
      badge: String(badge || '心愿').trim().slice(0, 4) || '心愿',
      badgeColor: '#6B5CE7',
      title: cleanTitle,
      desc: String(desc || '爸爸妈妈专属定制奖励').trim().slice(0, 40),
      costPoints: pts,
      isCustom: true,
    };
    data.customRewards.push(item);
    persist();
    return { ok: true, item: safeClone(item) };
  }

  /**
   * 计算连续打卡天数（截至 todayStr）
   */
  function computeStreakDays(todayStr, { dailyTasks, dailyStars }) {
    let streak = 0;
    for (let offset = 0; offset < 365; offset++) {
      const d = shiftDateStr(todayStr, -offset);
      const active = (dailyTasks[d] || 0) > 0 || (dailyStars[d] || 0) > 0;
      if (active) {
        streak += 1;
      } else if (offset === 0) {
        // 今天尚未学习时，继续看昨天是否连着打卡
        continue;
      } else {
        break;
      }
    }
    return streak;
  }

  /**
   * 汇总成长档案数据（近 14 天星星柱图 + 本周打卡 + 盲盒图鉴 + 自动勋章 + 学习足迹）
   */
  function getGrowthArchive(todayStr) {
    const refDate = todayStr || formatDateFromMs(clock());
    syncFromStore(refDate);
    const gradeId = getActiveGrade();
    const daily = getDailyStats(gradeId);
    const { dailyStars, dailyTasks } = daily;

    const last14Days = [];
    for (let i = 13; i >= 0; i--) {
      const dStr = shiftDateStr(refDate, -i);
      last14Days.push({
        dateStr: dStr,
        shortLabel: formatShortDate(dStr),
        stars: dailyStars[dStr] || 0,
        tasks: dailyTasks[dStr] || 0,
        isToday: i === 0,
      });
    }

    const weekCheckin = [];
    for (let i = 6; i >= 0; i--) {
      const dStr = shiftDateStr(refDate, -i);
      const stars = dailyStars[dStr] || 0;
      const tasks = dailyTasks[dStr] || 0;
      weekCheckin.push({
        dateStr: dStr,
        weekday: weekdayLabel(dStr),
        stars,
        tasks,
        checked: stars > 0 || tasks > 0,
        isToday: i === 0,
      });
    }

    const streakDays = computeStreakDays(refDate, daily);
    const history = store?.getHistory?.() || [];
    const pinyinSum = store && typeof store.getPinyinSummary === 'function' ? store.getPinyinSummary() : null;
    const distinctSubjects = new Set(history.map((h) => h.subject).filter(Boolean));
    const totalTasksCount = Object.values(dailyTasks).reduce((acc, n) => acc + (Number(n) || 0), 0);

    const badges = ACHIEVEMENT_BADGES.map((b) => {
      let unlocked = false;
      if (b.id === 'badge_first_mission') unlocked = totalTasksCount >= 1 || data.lifetimeEarnedStars >= 1;
      else if (b.id === 'badge_streak_3') unlocked = streakDays >= 3;
      else if (b.id === 'badge_star_30') unlocked = data.lifetimeEarnedStars >= 30;
      else if (b.id === 'badge_all_subjects') unlocked = distinctSubjects.size >= 3;
      else if (b.id === 'badge_pinyin_forge') {
        const completedCount = pinyinSum
          ? Array.isArray(pinyinSum.completedDrillIds)
            ? pinyinSum.completedDrillIds.length
            : Number(pinyinSum.completedDrills) || 0
          : 0;
        unlocked = completedCount >= 1 || Boolean(store?.getProfile?.()?.claimedMilestoneIds
          ?.some((id) => id.startsWith('pinyin_drill:')));
      }
      else if (b.id === 'badge_blindbox_collector') unlocked = data.collectedBoxes.length >= 3;
      return { ...b, unlocked };
    });

    const ownedMap = {};
    data.collectedBoxes.forEach((entry) => {
      ownedMap[entry.boxId] = entry;
    });

    const blindBoxes = BLIND_BOX_COLLECTION.map((box) => ({
      ...box,
      collected: Boolean(ownedMap[box.id]),
      count: ownedMap[box.id] ? ownedMap[box.id].count : 0,
      firstOpenedAt: ownedMap[box.id] ? ownedMap[box.id].firstOpenedAt : null,
    }));

    const todayStars = dailyStars[refDate] || 0;
    const todayTasks = dailyTasks[refDate] || 0;
    const pts = getAvailablePoints(refDate);

    return {
      todayStr: refDate,
      todayStars,
      todayTasks,
      streakDays,
      lifetimeStars: pts.lifetimeStars,
      availablePoints: pts.availablePoints,
      unopenedCapsules: data.unopenedCapsules,
      collectedBoxCount: data.collectedBoxes.length,
      totalBoxCount: BLIND_BOX_COLLECTION.length,
      unlockedBadgeCount: badges.filter((b) => b.unlocked).length,
      totalBadgeCount: badges.length,
      last14Days,
      weekCheckin,
      badges,
      blindBoxes,
      footprints: safeClone(data.footprints.filter((entry) =>
        (entry.gradeId || DEFAULT_GRADE) === gradeId || entry.id.startsWith('fp_box_') || entry.id.startsWith('fp_vch_')
      ).slice(0, 30)),
    };
  }

  function resetGrowthData() {
    data = createInitialGrowthState();
    persist();
  }

  return {
    syncFromStore,
    recordLearningEvent,
    openBlindBoxCapsule,
    getMarketSnapshot,
    redeemReward,
    confirmVoucher,
    cancelVoucher,
    addCustomReward,
    getGrowthArchive,
    resetGrowthData,
  };
}

module.exports = {
  GROWTH_STORAGE_KEY,
  POINTS_PER_STAR,
  DEFAULT_REWARD_CATALOG,
  BLIND_BOX_COLLECTION,
  ACHIEVEMENT_BADGES,
  createGrowthHub,
};
