const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createMemoryStorageAdapter,
  createWorkspaceStore,
  createGrowthHub,
  POINTS_PER_STAR,
  BLIND_BOX_COLLECTION,
} = require('../miniprogram/core/index');

test('GrowthHub: parent-child reward market redemption, voucher confirmation, refund, and custom wishes', () => {
  const storage = createMemoryStorageAdapter();
  let nowMs = Date.parse('2026-12-10T10:00:00+08:00');
  const clock = () => nowMs;

  const store = createWorkspaceStore({ storage, clock });
  const hub = createGrowthHub({ storage, store, clock });

  // 初始余额为 0，无法兑换 30 积分动画片奖励
  let market = hub.getMarketSnapshot('2026-12-10');
  assert.equal(market.availablePoints, 0);
  const failRes = hub.redeemReward('wish_cartoon_15', '2026-12-10');
  assert.equal(failRes.ok, false);
  assert.equal(failRes.reason, 'INSUFFICIENT_POINTS');

  // 模拟获得 20 颗星星（= 40 亲子积分）并获得 1 颗盲盒扭蛋
  const ev = hub.recordLearningEvent({
    eventKey: 'test_mission_clear_1',
    dateStr: '2026-12-10',
    starsAdded: 20,
    title: '数学 · 乘除法通关',
    grantCapsule: true,
  });
  assert.equal(ev.capsuleGranted, true);
  assert.equal(ev.unopenedCapsules, 1);

  // 同一 eventKey 重复调用必须幂等，不重复加星、不重复送盲盒
  const dup = hub.recordLearningEvent({
    eventKey: 'test_mission_clear_1',
    dateStr: '2026-12-10',
    starsAdded: 20,
    title: '数学 · 乘除法通关',
    grantCapsule: true,
  });
  assert.equal(dup.capsuleGranted, false);
  assert.equal(dup.unopenedCapsules, 1);

  market = hub.getMarketSnapshot('2026-12-10');
  assert.equal(market.availablePoints, 20 * POINTS_PER_STAR);

  // 兑换 30 积分动画片 -> 剩余 10 积分，状态 pending_parent
  const okRedeem = hub.redeemReward('wish_cartoon_15', '2026-12-10');
  assert.equal(okRedeem.ok, true);
  assert.equal(okRedeem.availablePoints, 10);
  assert.equal(okRedeem.voucher.status, 'pending_parent');

  // 退回凭证 -> 积分全额退回 40
  const cancelRes = hub.cancelVoucher(okRedeem.voucher.voucherId);
  assert.equal(cancelRes.ok, true);
  assert.equal(cancelRes.refundedPoints, 30);
  assert.equal(hub.getMarketSnapshot('2026-12-10').availablePoints, 40);

  // 自定义家庭奖励 + 再次兑换 + 爸妈确认兑现
  const added = hub.addCustomReward({ title: '周六去动物园', desc: '看真卡皮巴拉', costPoints: 36, badge: '出游' });
  assert.equal(added.ok, true);
  const r2 = hub.redeemReward(added.item.id, '2026-12-10');
  assert.equal(r2.ok, true);
  assert.equal(r2.availablePoints, 4);
  const conf = hub.confirmVoucher(r2.voucher.voucherId);
  assert.equal(conf.ok, true);
  assert.equal(conf.voucher.status, 'fulfilled');
});

test('GrowthHub: blind-box gacha opening, 14-day star chart, streak days, and badge auto-unlock', () => {
  const storage = createMemoryStorageAdapter();
  let nowMs = Date.parse('2026-12-10T10:00:00+08:00');
  const clock = () => nowMs;

  const store = createWorkspaceStore({ storage, clock });
  const hub = createGrowthHub({ storage, store, clock });

  // 连续 3 天完成任务并获取 3 颗盲盒扭蛋
  ['2026-12-08', '2026-12-09', '2026-12-10'].forEach((dStr, idx) => {
    hub.recordLearningEvent({
      eventKey: `streak_day_${idx}`,
      dateStr: dStr,
      starsAdded: 10,
      title: `第${idx + 1}天闯关`,
      grantCapsule: true,
    });
  });

  // 拆开全部 3 颗盲盒，应全部抽到互不重复的新款（防挫败优先出新）
  const openedIds = new Set();
  for (let i = 0; i < 3; i++) {
    const res = hub.openBlindBoxCapsule();
    assert.equal(res.ok, true);
    assert.equal(res.isNew, true);
    openedIds.add(res.item.id);
  }
  assert.equal(openedIds.size, 3);
  assert.equal(hub.openBlindBoxCapsule().ok, false);

  const archive = hub.getGrowthArchive('2026-12-10');
  assert.equal(archive.last14Days.length, 14);
  assert.equal(archive.weekCheckin.length, 7);
  assert.equal(archive.streakDays, 3);
  assert.equal(archive.lifetimeStars, 30);
  assert.equal(archive.collectedBoxCount, 3);
  assert.equal(archive.totalBoxCount, BLIND_BOX_COLLECTION.length);

  // 自动点亮：初来乍到 + 坚持不懈(3天) + 学习达人(30星) + 盲盒收藏家(3款)
  const unlockedIds = new Set(archive.badges.filter((b) => b.unlocked).map((b) => b.id));
  assert.ok(unlockedIds.has('badge_first_mission'));
  assert.ok(unlockedIds.has('badge_streak_3'));
  assert.ok(unlockedIds.has('badge_star_30'));
  assert.ok(unlockedIds.has('badge_blindbox_collector'));

  // 重启重建 GrowthHub，持久化数据完整保留
  const hub2 = createGrowthHub({ storage, store, clock });
  const archive2 = hub2.getGrowthArchive('2026-12-10');
  assert.equal(archive2.collectedBoxCount, 3);
  assert.equal(archive2.streakDays, 3);
});

test('GrowthHub E2E with real WorkspaceStore: subject settlement grants capsules without duplicate footprints, Pinyin 8 drills wired & badge unlocks', () => {
  const { createCombatContext, skipDemo, submitAnswer, acknowledgeHitAndAdvance } = require('../miniprogram/core/index');
  const { getPinyinDrillPacks } = require('../miniprogram/content/index');

  const storage = createMemoryStorageAdapter();
  let nowMs = Date.parse('2026-12-10T10:00:00+08:00');
  const clock = () => nowMs;

  // 验证拼音扩展包已真实接入运行时（8 组 / 48 词）
  const allDrills = getPinyinDrillPacks();
  assert.equal(allDrills.length, 8);
  const store = createWorkspaceStore({ storage, clock });
  assert.equal(store.getPinyinSummary().totalDrills, 8);
  assert.equal(store.getPinyinSummary().totalWords, 48);

  const hub = createGrowthHub({ storage, store, clock });

  // 真实通关英语与科学两个学科
  ['english', 'science'].forEach((subject) => {
    const started = store.startOrResumeMission(subject, { todayStr: '2026-12-10' });
    const mission = started.mission;
    let ctx = createCombatContext(mission, started.snapshot, nowMs);
    if (ctx.phase === 'DEMO_GUIDE') {
      ctx = skipDemo(ctx, nowMs);
    }
    for (let i = 0; i < mission.questions.length; i += 1) {
      nowMs += 2000;
      const correctOpt = ctx.currentQuestion.options.find((o) => o.isCorrect);
      ctx = submitAnswer(ctx, correctOpt.id, nowMs);
      if (ctx.lastAttempt) {
        store.recordAttempt(subject, ctx.lastAttempt, ctx.currentQuestion);
      }
      ctx = acknowledgeHitAndAdvance(ctx, nowMs);
    }
    const report = store.settleSegmentOrMission(subject, ctx.snapshot, mission);
    assert.ok(report.newlyEarnedStars > 0);
    hub.syncFromStore('2026-12-10');
  });

  let archive = hub.getGrowthArchive('2026-12-10');
  // 真实通关 2 科必须拿到 2 颗盲盒扭蛋，且足迹恰好 2 条不翻倍！
  assert.equal(archive.unopenedCapsules, 2);
  assert.equal(archive.todayTasks, 2);
  assert.equal(archive.footprints.length, 2);
  assert.ok(archive.lifetimeStars >= 10);
  assert.ok(!archive.footprints[0].detail.includes('+0 ⭐'));

  // 多次调用 syncFromStore 必须严格幂等
  hub.syncFromStore('2026-12-10');
  archive = hub.getGrowthArchive('2026-12-10');
  assert.equal(archive.unopenedCapsules, 2);
  assert.equal(archive.todayTasks, 2);
  assert.equal(archive.footprints.length, 2);

  // 完成 1 组拼音特训：不重复刷星，且自动解锁 badge_pinyin_forge
  const reward = store.claimPinyinDrillReward(allDrills[0].id);
  assert.equal(reward.claimed, true);
  hub.syncFromStore('2026-12-10');
  hub.recordLearningEvent({
    eventKey: `pinyin:${allDrills[0].id}`,
    dateStr: '2026-12-10',
    starsAdded: reward.starsAdded,
    title: `拼音特训 · ${allDrills[0].title}`,
    grantCapsule: true,
  });
  archive = hub.getGrowthArchive('2026-12-10');
  assert.equal(archive.unopenedCapsules, 3);
  const pinyinBadge = archive.badges.find((b) => b.id === 'badge_pinyin_forge');
  assert.equal(pinyinBadge.unlocked, true);
  // 星星数应精准等于 2 科 + 拼音(+2)，无双倍刷星
  assert.equal(archive.lifetimeStars, store.getProfile().stars);
});
