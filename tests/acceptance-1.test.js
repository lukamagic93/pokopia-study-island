/**
 * 验收清单①全链路自动化测试
 * 覆盖：三科独立、数学第 5 题分段结算、切科保断点、重启保断点、跨天旧关与今日新关并存、
 *       重玩不重复发奖（幂等锁）、换装解锁穿戴与持久化、Web localStorage 适配器。
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createMemoryStorageAdapter,
  createWebStorageAdapter,
  createWorkspaceStore,
  createCombatContext,
  skipDemo,
  submitAnswer,
  acknowledgeHitAndAdvance,
  MILESTONE_REWARDS,
} = require('../miniprogram/core/index');

/**
 * 辅助函数：连续用正确答案作答 N 题，并把每次 attempt 记入 store。
 * @param {any} store
 * @param {any} ctx
 * @param {number} count
 * @param {number} startMs
 */
function answerQuestionsCorrectly(store, ctx, count, startMs) {
  let cur = ctx;
  let t = startMs;

  if (cur.phase === 'DEMO_GUIDE') {
    cur = skipDemo(cur, t);
  }

  for (let i = 0; i < count; i += 1) {
    t += 2200; // >= 1200ms，正常思考后作答
    const q = cur.currentQuestion;
    assert.ok(q, `Expected active question at step ${i}`);
    const correctOpt = q.options.find((o) => o.isCorrect);
    assert.ok(correctOpt, `Expected correct option for ${q.id}`);

    cur = submitAnswer(cur, correctOpt.id, t);
    assert.equal(cur.phase, 'HIT_SUCCESS');
    assert.ok(cur.lastAttempt);
    store.recordAttempt(cur.mission.subject, cur.lastAttempt, q);

    t += 600;
    cur = acknowledgeHitAndAdvance(cur, t);
  }

  return { ctx: cur, nowMs: t };
}

test('Acceptance Checklist ①: full multi-subject, checkpoint, reboot, cross-day, replay-idempotency, and gear lifecycle', () => {
  const storage = createMemoryStorageAdapter();
  let nowMs = Date.parse('2026-12-10T09:00:00.000Z');
  const clock = () => nowMs;
  const DAY_1 = '2026-12-10';
  const DAY_2 = '2026-12-11';

  let store = createWorkspaceStore({ storage, clock });

  // -------------------------------------------------------------------------
  // 1. 单独完成英语 5 题 -> 结算退出 -> 语文/数学仍完全自由可选
  // -------------------------------------------------------------------------
  const enStart = store.startOrResumeMission('english', {
    mode: 'today',
    todayStr: DAY_1,
  });
  assert.ok(enStart);
  assert.equal(enStart.mission.questions.length, 5);

  let enCtx = createCombatContext(enStart.mission, enStart.snapshot, nowMs);
  assert.equal(enCtx.phase, 'DEMO_GUIDE');
  const enRun = answerQuestionsCorrectly(store, enCtx, 5, nowMs);
  enCtx = enRun.ctx;
  nowMs = enRun.nowMs;

  assert.equal(enCtx.phase, 'SETTLEMENT');
  assert.equal(enCtx.snapshot.isFinished, true);

  const enReport = store.settleSegmentOrMission(
    'english',
    enCtx.snapshot,
    enStart.mission
  );
  assert.equal(enReport.isSegmentOnly, false);
  assert.equal(enReport.answeredInBlock, 5);
  assert.equal(enReport.firstTryCorrectInBlock, 5);
  assert.equal(enReport.newlyEarnedStars, MILESTONE_REWARDS.MISSION_CLEAR.stars);
  assert.equal(enReport.newlyEarnedParts, MILESTONE_REWARDS.MISSION_CLEAR.parts);
  assert.equal(enReport.isReplayWithoutNewReward, false);

  const cardsAfterEn = store.getHomeCards(DAY_1);
  assert.equal(cardsAfterEn.length, 4);
  assert.equal(cardsAfterEn.find((card) => card.subject === 'science').status, 'start');
  const cnCard1 = cardsAfterEn.find((c) => c.subject === 'chinese');
  const mathCard1 = cardsAfterEn.find((c) => c.subject === 'math');
  const enCard1 = cardsAfterEn.find((c) => c.subject === 'english');
  assert.equal(enCard1.status, 'completed');
  assert.equal(enCard1.primaryActionLabel, '再玩复习');
  assert.equal(cnCard1.status, 'start');
  assert.equal(cnCard1.primaryActionLabel, '开始闯关');
  assert.equal(mathCard1.status, 'start');
  assert.equal(mathCard1.primaryActionLabel, '开始闯关');

  // -------------------------------------------------------------------------
  // 2. 数学完成 Q1-Q5 -> 第 1 段独立结算 -> 退出 -> 切到语文做 1 题保存 -> 回到数学精准续接第 6 题（index=5）
  // -------------------------------------------------------------------------
  const mathStart = store.startOrResumeMission('math', {
    mode: 'today',
    todayStr: DAY_1,
  });
  assert.ok(mathStart);
  assert.equal(mathStart.mission.questions.length, 10);
  assert.equal(mathStart.mission.totalSegments, 2);

  let mathCtx = createCombatContext(mathStart.mission, mathStart.snapshot, nowMs);
  const mathSeg1 = answerQuestionsCorrectly(store, mathCtx, 5, nowMs);
  mathCtx = mathSeg1.ctx;
  nowMs = mathSeg1.nowMs;

  assert.equal(mathCtx.phase, 'SEGMENT_CHECKPOINT');
  assert.equal(mathCtx.snapshot.currentQuestionIndex, 5); // 精确停在第 6 题 (0-based index = 5)
  assert.equal(mathCtx.snapshot.currentSegment, 2);
  assert.deepEqual(mathCtx.snapshot.completedSegments, [1]);
  assert.equal(mathCtx.snapshot.isFinished, false);

  const mathSeg1Report = store.settleSegmentOrMission(
    'math',
    mathCtx.snapshot,
    mathStart.mission
  );
  assert.equal(mathSeg1Report.isSegmentOnly, true);
  assert.equal(mathSeg1Report.segmentNumber, 1);
  assert.equal(mathSeg1Report.hasNextSegment, true);
  assert.equal(mathSeg1Report.nextQuestionNumber, 6);
  assert.equal(
    mathSeg1Report.newlyEarnedStars,
    MILESTONE_REWARDS.SEGMENT_CLEAR.stars
  );
  assert.equal(
    mathSeg1Report.newlyEarnedParts,
    MILESTONE_REWARDS.SEGMENT_CLEAR.parts
  );
  assert.equal(mathSeg1Report.isReplayWithoutNewReward, false);

  // 切到语文做 1 题并保存退出
  const cnStart = store.startOrResumeMission('chinese', {
    mode: 'today',
    todayStr: DAY_1,
  });
  assert.ok(cnStart);
  let cnCtx = createCombatContext(cnStart.mission, cnStart.snapshot, nowMs);
  const cnRun1 = answerQuestionsCorrectly(store, cnCtx, 1, nowMs);
  cnCtx = cnRun1.ctx;
  nowMs = cnRun1.nowMs;
  assert.equal(cnCtx.snapshot.currentQuestionIndex, 1);
  store.saveAndExit('chinese', cnCtx.snapshot);

  // 校验首页卡片：数学显示“继续第6题”，语文显示“继续第2题”
  const cardsAfterSwitch = store.getHomeCards(DAY_1);
  const mathCard2 = cardsAfterSwitch.find((c) => c.subject === 'math');
  const cnCard2 = cardsAfterSwitch.find((c) => c.subject === 'chinese');
  assert.equal(mathCard2.status, 'continue');
  assert.equal(mathCard2.primaryActionLabel, '继续第6题');
  assert.equal(mathCard2.progressCurrent, 5);
  assert.equal(mathCard2.progressTotal, 10);
  assert.equal(cnCard2.status, 'continue');
  assert.equal(cnCard2.primaryActionLabel, '继续第2题');

  // 返回数学 -> 精确落在第 6 题（index = 5）
  const mathResumeSameDay = store.startOrResumeMission('math', {
    mode: 'today',
    todayStr: DAY_1,
  });
  assert.ok(mathResumeSameDay);
  assert.equal(mathResumeSameDay.snapshot.currentQuestionIndex, 5);
  assert.equal(mathResumeSameDay.snapshot.currentSegment, 2);

  // -------------------------------------------------------------------------
  // 3. 模拟小程序重启（用同一持久化 storage 重新实例化 Store）-> 数学第 6 题断点仍完整保留
  // -------------------------------------------------------------------------
  store = createWorkspaceStore({ storage, clock });
  const mathAfterReboot = store.startOrResumeMission('math', {
    mode: 'today',
    todayStr: DAY_1,
  });
  assert.ok(mathAfterReboot);
  assert.equal(mathAfterReboot.snapshot.currentQuestionIndex, 5);
  assert.equal(mathAfterReboot.snapshot.answeredQuestionIds.length, 5);

  const cnAfterReboot = store.startOrResumeMission('chinese', {
    mode: 'today',
    todayStr: DAY_1,
  });
  assert.ok(cnAfterReboot);
  assert.equal(cnAfterReboot.snapshot.currentQuestionIndex, 1);

  // -------------------------------------------------------------------------
  // 4. 模拟次日（2026-12-11）跨天：数学卡片同时暴露 legacy(2026-12-10 第6题) 与今日新关，互不覆盖！
  // -------------------------------------------------------------------------
  nowMs = Date.parse('2026-12-11T08:30:00.000Z');
  const day2Cards = store.getHomeCards(DAY_2);
  const mathDay2Card = day2Cards.find((c) => c.subject === 'math');
  assert.equal(mathDay2Card.status, 'start');
  assert.equal(mathDay2Card.primaryActionLabel, '开始闯关');
  assert.equal(mathDay2Card.hasLegacySession, true);
  assert.deepEqual(mathDay2Card.legacySessionSummary, {
    taskDate: DAY_1,
    missionId: mathStart.mission.missionId,
    resumeQuestionNumber: 6,
    totalQuestions: 10,
  });

  // 先开启今日（2026-12-11）新关并做 1 题 -> 绝不覆盖昨天（2026-12-10）第 6 题旧关断点！
  const mathTodayDay2 = store.startOrResumeMission('math', {
    mode: 'today',
    todayStr: DAY_2,
  });
  assert.ok(mathTodayDay2);
  assert.equal(mathTodayDay2.snapshot.taskDate, DAY_2);
  assert.equal(mathTodayDay2.snapshot.currentQuestionIndex, 0);

  // 再从旧关入口恢复 2026-12-10 的数学断点 -> 依然精准在第 6 题（index=5）！
  const mathLegacyDay2 = store.startOrResumeMission('math', {
    mode: 'legacy',
    todayStr: DAY_2,
  });
  assert.ok(mathLegacyDay2);
  assert.equal(mathLegacyDay2.mode, 'legacy');
  assert.equal(mathLegacyDay2.snapshot.taskDate, DAY_1);
  assert.equal(mathLegacyDay2.snapshot.currentQuestionIndex, 5);
  assert.equal(mathLegacyDay2.snapshot.isLegacyUnfinished, true);

  // 把昨天数学第 6-10 题打完并结算第 2 段 -> 旧关清空、拿到第 2 段首通奖励
  let mathLegacyCtx = createCombatContext(
    mathLegacyDay2.mission,
    mathLegacyDay2.snapshot,
    nowMs
  );
  assert.equal(mathLegacyCtx.phase, 'AIMING');
  const mathSeg2 = answerQuestionsCorrectly(store, mathLegacyCtx, 5, nowMs);
  mathLegacyCtx = mathSeg2.ctx;
  nowMs = mathSeg2.nowMs;
  assert.equal(mathLegacyCtx.phase, 'SETTLEMENT');

  const mathSeg2Report = store.settleSegmentOrMission(
    'math',
    mathLegacyCtx.snapshot,
    mathLegacyDay2.mission
  );
  assert.equal(mathSeg2Report.isSegmentOnly, false);
  assert.equal(mathSeg2Report.segmentNumber, 2);
  assert.equal(
    mathSeg2Report.newlyEarnedStars,
    MILESTONE_REWARDS.MISSION_CLEAR.stars
  );
  assert.equal(
    mathSeg2Report.newlyEarnedParts,
    MILESTONE_REWARDS.MISSION_CLEAR.parts
  );

  // 旧关已完结，不再显示 legacy 横幅
  const mathCardAfterLegacyClear = store
    .getHomeCards(DAY_2)
    .find((c) => c.subject === 'math');
  assert.equal(mathCardAfterLegacyClear.hasLegacySession, false);

  // -------------------------------------------------------------------------
  // 5. 重玩已完成英语任务 -> 幂等锁生效，newlyEarnedStars === 0, newlyEarnedParts === 0
  // -------------------------------------------------------------------------
  const balanceBeforeReplay = store.getProfile();
  const enReplay = store.startOrResumeMission('english', {
    mode: 'replay',
    todayStr: DAY_1,
  });
  assert.ok(enReplay);
  assert.equal(enReplay.mission.missionId, enStart.mission.missionId);
  assert.equal(enReplay.snapshot.demoCompleted, true);
  let enReplayCtx = createCombatContext(
    enReplay.mission,
    enReplay.snapshot,
    nowMs
  );
  assert.equal(enReplayCtx.phase, 'AIMING'); // 重玩不重复播首次教学
  const enReplayRun = answerQuestionsCorrectly(store, enReplayCtx, 5, nowMs);
  enReplayCtx = enReplayRun.ctx;
  nowMs = enReplayRun.nowMs;

  const enReplayReport = store.settleSegmentOrMission(
    'english',
    enReplayCtx.snapshot,
    enReplay.mission
  );
  assert.equal(enReplayReport.newlyEarnedStars, 0);
  assert.equal(enReplayReport.newlyEarnedParts, 0);
  assert.equal(enReplayReport.isReplayWithoutNewReward, true);

  const balanceAfterReplay = store.getProfile();
  assert.equal(balanceAfterReplay.stars, balanceBeforeReplay.stars);
  assert.equal(balanceAfterReplay.parts, balanceBeforeReplay.parts);

  // -------------------------------------------------------------------------
  // 6. 用已获奖励解锁并装备护目镜 & 背包 + 切换静音 -> 重启 Store 后完全保留
  // -------------------------------------------------------------------------
  // 当前累计：英语(5星4零件) + 数学上段(3星2零件) + 数学下段(5星4零件) = 13星 10零件
  assert.equal(balanceAfterReplay.stars, 13);
  assert.equal(balanceAfterReplay.parts, 10);

  const unlockGoggles = store.unlockGear('eyes_orange_goggles'); // 3星 2零件
  assert.equal(unlockGoggles.ok, true);
  const equipGoggles = store.equipGear('eyes_orange_goggles');
  assert.equal(equipGoggles.ok, true);

  const unlockPack = store.unlockGear('back_brick_pack'); // 4星 2零件
  assert.equal(unlockPack.ok, true);
  const equipPack = store.equipGear('back_brick_pack');
  assert.equal(equipPack.ok, true);

  const muteRes = store.toggleMute();
  assert.equal(muteRes.soundMuted, true);

  // 再次模拟 App 重启
  const rebootedStore = createWorkspaceStore({ storage, clock });
  const persistedProfile = rebootedStore.getProfile();
  assert.equal(persistedProfile.stars, 13 - 3 - 4);
  assert.equal(persistedProfile.parts, 10 - 2 - 2);
  assert.equal(persistedProfile.equippedGear.eyes, 'eyes_orange_goggles');
  assert.equal(persistedProfile.equippedGear.back, 'back_brick_pack');
  assert.equal(persistedProfile.unlockedGearIds.includes('eyes_orange_goggles'), true);
  assert.equal(persistedProfile.unlockedGearIds.includes('back_brick_pack'), true);
  assert.equal(persistedProfile.soundMuted, true);
});

test('StorageAdapter: createWebStorageAdapter wraps window.localStorage cleanly and falls back safely in Node', () => {
  // Node 下无 window -> 自动降级内存存储
  const fallbackAdapter = createWebStorageAdapter('test_');
  fallbackAdapter.set('k1', { a: 1 });
  assert.deepEqual(fallbackAdapter.get('k1'), { a: 1 });

  // 模拟浏览器 window.localStorage
  const backing = new Map();
  const prevWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (k) => (backing.has(k) ? backing.get(k) : null),
      setItem: (k, v) => backing.set(k, String(v)),
      removeItem: (k) => backing.delete(k),
    },
  };

  try {
    const webAdapter = createWebStorageAdapter('ba_web_');
    assert.equal(webAdapter.set('profile', { stars: 9 }), true);
    assert.equal(backing.has('ba_web_profile'), true);
    assert.deepEqual(webAdapter.get('profile'), { stars: 9 });
    webAdapter.remove('profile');
    assert.equal(webAdapter.get('profile', null), null);
  } finally {
    if (prevWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = prevWindow;
    }
  }
});

test('Science mini-program: finds today’s lesson, gives a hint, and resumes at the next question after exit', (t) => {
  const app = require('../miniprogram/app.json');
  assert.ok(app.pages.includes('pages/science/index'));
  const backing = new Map();
  let definition;
  t.mock.method(Date, 'now', () => Date.parse('2026-12-10T09:00:00+08:00'));
  const oldPage = global.Page;
  const oldWx = global.wx;
  global.Page = (value) => { definition = value; };
  global.wx = {
    getStorageSync: (key) => backing.get(key),
    setStorageSync: (key, value) => backing.set(key, value),
    removeStorageSync: (key) => backing.delete(key),
  };
  t.after(() => {
    if (oldPage === undefined) delete global.Page;
    else global.Page = oldPage;
    if (oldWx === undefined) delete global.wx;
    else global.wx = oldWx;
  });
  require('../miniprogram/pages/science/index');

  function openPage() {
    const page = {
      ...definition,
      data: structuredClone(definition.data),
      setData(patch) { Object.assign(this.data, patch); },
    };
    page.onLoad();
    page.onShow();
    return page;
  }

  const start = (page) => page.startMission({ currentTarget: { dataset: { mode: page.data.home.mode } } });
  const answer = (page, isCorrect) => {
    page._ctx.questionEnteredAt -= 1500;
    const option = page._ctx.currentQuestion.options.find((entry) => entry.isCorrect === isCorrect);
    page.chooseAnswer({ currentTarget: { dataset: { option: option.id } } });
  };

  let page = openPage();
  assert.match(page.data.home.curriculum.editionLabel, /苏教版/u);
  start(page);
  assert.equal(page.data.phase, 'DEMO_GUIDE');
  page.skipWarmup();
  answer(page, false);
  assert.equal(page.data.phase, 'WRONG_1_HINT');
  assert.ok(page.data.feedback.message);
  answer(page, true);
  assert.equal(page.data.phase, 'HIT_SUCCESS');

  // 模拟读讲解时关闭页面，再从首页重进。
  page = openPage();
  assert.equal(page.data.home.card.progressCurrent, 1);
  start(page);
  assert.equal(page.data.stepIndex, 1);
  assert.equal(page.data.phase, 'AIMING');

  for (let index = 1; index < 5; index++) {
    answer(page, true);
    page.nextQuestion();
  }
  assert.equal(page.data.phase, 'SETTLEMENT');
  assert.equal(page.data.report.answeredInBlock, 5);
  assert.equal(page.data.report.firstTryCorrectInBlock, 4);
  assert.equal(page.data.report.newlyEarnedStars, MILESTONE_REWARDS.MISSION_CLEAR.stars);
  assert.equal(openPage().data.home.card.status, 'completed');
});
