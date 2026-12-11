/**
 * Combat FSM + BKT + HLR + Diagnostics 单元测试
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  LEARNING_PARAMS,
  getTodayMission,
  createCombatContext,
  finishDemoStep,
  skipDemo,
  selectOptionPreview,
  submitAnswer,
  completeAllyDemo,
  acknowledgeHitAndAdvance,
  updateBktMastery,
  isMastered,
  computeRecallProbability,
  updateHalfLife,
  isReviewDue,
  sortDueMistakes,
  MS_PER_DAY,
  classifyQuadrant,
  computeMedianAndIQR,
  computeWilsonInterval,
  summarizePlaytestTelemetry,
} = require('../miniprogram/core/index');

test('Combat FSM: ungraded DEMO_GUIDE (read -> select -> result -> AIMING) and skipDemo', () => {
  const mathMission = getTodayMission('math', '2026-12-10');
  const t0 = 10000;

  let ctx = createCombatContext(mathMission, null, t0);
  assert.equal(ctx.phase, 'DEMO_GUIDE');
  assert.equal(ctx.demoSubStep, 'read');
  assert.equal(ctx.currentQuestion.id, mathMission.demoQuestion.id);

  ctx = finishDemoStep(ctx, t0 + 1000);
  assert.equal(ctx.phase, 'DEMO_GUIDE');
  assert.equal(ctx.demoSubStep, 'select');
  assert.equal(ctx.lastCanvasCommand.type, 'AIM_LOCK');

  ctx = finishDemoStep(ctx, t0 + 2000);
  assert.equal(ctx.phase, 'DEMO_GUIDE');
  assert.equal(ctx.demoSubStep, 'result');
  assert.equal(ctx.lastCanvasCommand.type, 'FIRE_HIT');

  ctx = finishDemoStep(ctx, t0 + 3000);
  assert.equal(ctx.phase, 'AIMING');
  assert.equal(ctx.snapshot.demoCompleted, true);
  assert.equal(ctx.snapshot.attempts.length, 0); // 示范完全不计分、不记作答日志
  assert.equal(ctx.currentQuestion.id, mathMission.questions[0].id);

  // 直接跳过示范
  let ctx2 = createCombatContext(mathMission, null, t0);
  ctx2 = skipDemo(ctx2, t0 + 500);
  assert.equal(ctx2.phase, 'AIMING');
  assert.equal(ctx2.snapshot.demoCompleted, true);
  assert.equal(ctx2.snapshot.attempts.length, 0);
});

test('Combat FSM: <1200ms CHAMBER_LOCK anti-rapid-guessing, WRONG_1_HINT, WRONG_2_ALLY_DEMO, and retry HIT_SUCCESS', () => {
  const mathMission = getTodayMission('math', '2026-12-10');
  let t = 50000;
  let ctx = skipDemo(createCombatContext(mathMission, null, t), t);

  const q1 = ctx.currentQuestion;
  const wrongOpts = q1.options.filter((o) => !o.isCorrect);
  const correctOpt = q1.options.find((o) => o.isCorrect);
  assert.ok(wrongOpts.length >= 2);
  assert.ok(correctOpt);

  // 预览锁定瞄准发出 AIM_LOCK
  const previewCtx = selectOptionPreview(ctx, wrongOpts[0].id);
  assert.equal(previewCtx.lastCanvasCommand.type, 'AIM_LOCK');
  assert.ok(previewCtx.lastCanvasCommand.seq > ctx.lastCanvasCommand.seq);

  // 1. < 1200ms 冲动快点 -> CHAMBER_LOCK，绝不计错、不加 attempts
  ctx = submitAnswer(ctx, wrongOpts[0].id, t + 600);
  assert.equal(ctx.phase, 'CHAMBER_LOCK');
  assert.equal(ctx.lastCanvasCommand.type, 'CHAMBER_LOCK_WARN');
  assert.equal(ctx.snapshot.wrongCountByQuestion[q1.id] || 0, 0);
  assert.equal(ctx.snapshot.attempts.length, 0);
  assert.equal(ctx.lastAttempt, null);
  assert.ok(ctx.feedback && ctx.feedback.message.length > 0);

  // 2. 超过 1200ms 选错第 1 次 -> WRONG_1_HINT + 专属错因线索 + FIRE_RICOCHET
  t += 2000;
  ctx = submitAnswer(ctx, wrongOpts[0].id, t);
  assert.equal(ctx.phase, 'WRONG_1_HINT');
  assert.equal(ctx.lastCanvasCommand.type, 'FIRE_RICOCHET');
  assert.equal(ctx.snapshot.wrongCountByQuestion[q1.id], 1);
  assert.equal(ctx.feedback.specificClue, wrongOpts[0].specificClue);
  assert.equal(ctx.feedback.misconceptionTag, wrongOpts[0].misconceptionTag);
  assert.equal(ctx.lastAttempt.attemptCountOnQuestion, 1);
  assert.equal(ctx.lastAttempt.isCorrect, false);

  // 3. 在同一题再选错第 2 次 -> WRONG_2_ALLY_DEMO + twinDemo + ALLY_DEMO_STRIKE
  t += 2500;
  ctx = submitAnswer(ctx, wrongOpts[1].id, t);
  assert.equal(ctx.phase, 'WRONG_2_ALLY_DEMO');
  assert.equal(ctx.lastCanvasCommand.type, 'ALLY_DEMO_STRIKE');
  assert.equal(ctx.lastCanvasCommand.allyCharacter, q1.twinDemo.allyCharacter);
  assert.deepEqual(ctx.feedback.twinDemo, q1.twinDemo);
  assert.equal(ctx.snapshot.wrongCountByQuestion[q1.id], 2);
  assert.equal(ctx.lastAttempt.attemptCountOnQuestion, 2);

  // 4. 看完企鹅队友示范 -> completeAllyDemo 回到 AIMING，仍停在当前题让孩子亲手答对
  t += 3000;
  ctx = completeAllyDemo(ctx, t);
  assert.equal(ctx.phase, 'AIMING');
  assert.equal(ctx.currentQuestion.id, q1.id);

  // 5. 孩子亲手选对 -> HIT_SUCCESS + FIRE_HIT + correctExplanation
  t += 2400;
  ctx = submitAnswer(ctx, correctOpt.id, t);
  assert.equal(ctx.phase, 'HIT_SUCCESS');
  assert.equal(ctx.lastCanvasCommand.type, 'FIRE_HIT');
  assert.equal(ctx.feedback.explanation, q1.correctExplanation);
  assert.equal(ctx.lastAttempt.attemptCountOnQuestion, 3);
  assert.equal(ctx.lastAttempt.isCorrect, true);

  // 6. 推进到下一题
  ctx = acknowledgeHitAndAdvance(ctx, t + 500);
  assert.equal(ctx.phase, 'AIMING');
  assert.equal(ctx.snapshot.currentQuestionIndex, 1);
  assert.equal(ctx.currentQuestion.id, mathMission.questions[1].id);
});

test('BKT: posterior & transition math accuracy and mastery threshold', () => {
  // 初始 pL0 = 0.35, pT = 0.20, pS = 0.10, pG = 0.25
  const s1 = updateBktMastery(null, true);
  // posterior = (0.35 * 0.9) / (0.35 * 0.9 + 0.65 * 0.25) = 0.315 / 0.4775
  const expectedPost1 = (0.35 * 0.9) / (0.35 * 0.9 + 0.65 * 0.25);
  const expectedNext1 = expectedPost1 + (1 - expectedPost1) * 0.2;
  assert.ok(Math.abs(s1.pMastery - expectedNext1) < 1e-9);
  assert.equal(s1.totalCorrect, 1);
  assert.equal(s1.totalWrong, 0);
  assert.equal(isMastered(s1.pMastery), false);

  // 再连续答对 2 次，应跨过 0.85 掌握线
  const s2 = updateBktMastery(s1, true);
  const s3 = updateBktMastery(s2, true);
  assert.ok(s2.pMastery > s1.pMastery);
  assert.ok(s3.pMastery >= LEARNING_PARAMS.BKT_MASTERY_THRESHOLD);
  assert.equal(isMastered(s3.pMastery), true);

  // 答错一次应显著回落掌握概率
  const sWrong = updateBktMastery(s2, false);
  const expectedWrongPost =
    (s2.pMastery * 0.1) / (s2.pMastery * 0.1 + (1 - s2.pMastery) * 0.75);
  const expectedWrongNext =
    expectedWrongPost + (1 - expectedWrongPost) * 0.2;
  assert.ok(Math.abs(sWrong.pMastery - expectedWrongNext) < 1e-9);
  assert.ok(sWrong.pMastery < s2.pMastery);
  assert.equal(sWrong.totalWrong, 1);
});

test('HLR: recall probability decay, half-life bounds, review due trigger, and mistake urgency sorting', () => {
  assert.equal(computeRecallProbability(1.0, 0), 1);
  assert.ok(Math.abs(computeRecallProbability(1.0, 1.0) - 0.5) < 1e-9);
  assert.ok(Math.abs(computeRecallProbability(2.0, 2.0) - 0.5) < 1e-9);
  assert.ok(Math.abs(computeRecallProbability(1.0, 2.0) - 0.25) < 1e-9);

  // 半衰期更新与上下限截断
  assert.ok(Math.abs(updateHalfLife(1.0, true) - 2.2) < 1e-9);
  assert.ok(Math.abs(updateHalfLife(1.0, false) - 0.55) < 1e-9);
  assert.equal(
    updateHalfLife(0.5, false),
    LEARNING_PARAMS.HLR_MIN_HALF_LIFE_DAYS
  );
  assert.equal(
    updateHalfLife(25.0, true),
    LEARNING_PARAMS.HLR_MAX_HALF_LIFE_DAYS
  );

  // 复习到期判定（阈值 0.70）
  const baseMs = Date.parse('2026-12-10T08:00:00.000Z');
  const st = {
    knowledgePointId: 'kp_a',
    knowledgePointName: 'A',
    subject: 'math',
    pMastery: 0.6,
    halfLifeDays: 1.0,
    lastPracticedAt: baseMs,
    totalCorrect: 1,
    totalWrong: 1,
  };
  assert.equal(isReviewDue(st, baseMs + 2 * 3600 * 1000), false); // 2h -> recall ~0.94
  assert.equal(isReviewDue(st, baseMs + 1 * MS_PER_DAY), true); // 1d -> recall 0.50 <= 0.70

  // 错题紧迫度排序：已到期且遗忘最严重的排最前，已解决默认过滤
  const nowMs = baseMs + 3 * MS_PER_DAY;
  const masteryMap = {
    kp_urgent: { ...st, knowledgePointId: 'kp_urgent', halfLifeDays: 0.5, lastPracticedAt: baseMs },
    kp_recent: { ...st, knowledgePointId: 'kp_recent', halfLifeDays: 5.0, lastPracticedAt: nowMs - 1000 },
  };
  const mistakes = [
    {
      questionId: 'q_recent',
      subject: 'math',
      missionId: 'm1',
      knowledgePointId: 'kp_recent',
      lastWrongAt: nowMs - 1000,
      wrongCount: 1,
      resolved: false,
    },
    {
      questionId: 'q_resolved',
      subject: 'math',
      missionId: 'm1',
      knowledgePointId: 'kp_urgent',
      lastWrongAt: baseMs,
      wrongCount: 3,
      resolved: true,
    },
    {
      questionId: 'q_urgent',
      subject: 'math',
      missionId: 'm1',
      knowledgePointId: 'kp_urgent',
      lastWrongAt: baseMs,
      wrongCount: 2,
      resolved: false,
    },
  ];
  const sorted = sortDueMistakes(mistakes, masteryMap, nowMs);
  assert.deepEqual(
    sorted.map((m) => m.questionId),
    ['q_urgent', 'q_recent']
  );
});

test('Diagnostics: RT×Accuracy 4-quadrant, Median/IQR, Wilson interval, and playtest telemetry summary', () => {
  assert.equal(classifyQuadrant(true, 3000), 'FAST_CORRECT');
  assert.equal(classifyQuadrant(true, 6500), 'SLOW_CORRECT');
  assert.equal(classifyQuadrant(false, 2000), 'FAST_WRONG');
  assert.equal(classifyQuadrant(false, 7000), 'SLOW_WRONG');

  const stats = computeMedianAndIQR([2000, 3000, 4000, 5000, 10000]);
  assert.equal(stats.count, 5);
  assert.equal(stats.median, 4000);
  assert.equal(stats.q1, 3000);
  assert.equal(stats.q3, 5000);
  assert.equal(stats.iqr, 2000);

  // 小样本 Wilson 区间（如 5 题对 4 题 -> rate=0.8，置信区间严格落在 (0, 1) 内）
  const wilson = computeWilsonInterval(4, 5, 1.96);
  assert.equal(wilson.rate, 0.8);
  assert.ok(wilson.lower > 0.35 && wilson.lower < 0.45);
  assert.ok(wilson.upper > 0.95 && wilson.upper < 1.0);

  const summary = summarizePlaytestTelemetry([
    {
      questionId: 'q1',
      knowledgePointId: 'k1',
      timestamp: 1,
      selectedOptionId: 'a',
      isCorrect: true,
      attemptCountOnQuestion: 1,
      responseTimeMs: 3200,
      quadrant: 'FAST_CORRECT',
    },
    {
      questionId: 'q2',
      knowledgePointId: 'k2',
      timestamp: 2,
      selectedOptionId: 'b',
      isCorrect: false,
      attemptCountOnQuestion: 1,
      responseTimeMs: 2100,
      quadrant: 'FAST_WRONG',
      misconceptionTag: 'ERR_ADD_FOR_MUL',
    },
    {
      questionId: 'q2',
      knowledgePointId: 'k2',
      timestamp: 3,
      selectedOptionId: 'a',
      isCorrect: true,
      attemptCountOnQuestion: 2,
      responseTimeMs: 6200,
      quadrant: 'SLOW_CORRECT',
    },
  ]);

  assert.equal(summary.totalAttempts, 3);
  assert.equal(summary.correctCount, 2);
  assert.equal(summary.firstTryTotal, 2);
  assert.equal(summary.firstTryCorrectCount, 1);
  assert.equal(summary.quadrantCounts.FAST_CORRECT, 1);
  assert.equal(summary.quadrantCounts.FAST_WRONG, 1);
  assert.equal(summary.quadrantCounts.SLOW_CORRECT, 1);
  assert.equal(summary.quadrantCounts.SLOW_WRONG, 0);
  assert.equal(summary.responseTimeStats.median, 3200);
  assert.deepEqual(summary.topMisconceptions, [
    { misconceptionTag: 'ERR_ADD_FOR_MUL', count: 1 },
  ]);
});
