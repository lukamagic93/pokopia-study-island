/**
 * V2 核心引擎与拼音拼读实验室自动化测试
 * 覆盖：
 * 1. 确定性 Fisher-Yates 选项洗牌分布与跨断点稳定性
 * 2. Combat FSM 连击（streak）与机关轮换（encounterType）指令校验
 * 3. PinyinEngine 标调规则（a/o/e、iu/ui、j/q/x/y 去点、n/l 保留两点）
 * 4. PinyinEngine 福建/二年级专属错因诊断与声韵母智能锁定
 * 5. 24 词拼音种子包契约校验
 * 6. WorkspaceStore 拼音持久化、BKT/HLR 掌握度更新与幂等发奖（+2 星 +2 零件）
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  STORAGE_KEYS,
  shuffleOptionsDeterministic,
  resolveEncounterType,
  createCombatContext,
  skipDemo,
  submitAnswer,
  acknowledgeHitAndAdvance,
  formatToneSyllable,
  getToneRuleHint,
  evaluatePinyinAttempt,
  PINYIN_DRILL_PACKS,
  getPinyinDrillById,
  getAllPinyinItems,
  getTodayMission,
  createMemoryStorageAdapter,
  createWorkspaceStore,
} = require('../miniprogram/core/index');

test('Deterministic Shuffle: evenly distributes correct answers across 20 questions and stays 100% stable on resume', () => {
  const sessionId = 'math_seed_2026_session_A';
  const baseOptions = [
    { id: 'opt_1', label: '正确答案', isCorrect: true },
    { id: 'opt_2', label: '干扰项B', isCorrect: false },
    { id: 'opt_3', label: '干扰项C', isCorrect: false },
    { id: 'opt_4', label: '干扰项D', isCorrect: false },
  ];

  const countsByIndex = [0, 0, 0, 0];
  for (let i = 1; i <= 20; i += 1) {
    const seedKey = `${sessionId}:q_${i}`;
    const first = shuffleOptionsDeterministic(baseOptions, seedKey);
    const second = shuffleOptionsDeterministic(baseOptions, seedKey);

    // 相同 seedKey 100% 稳定一致
    assert.deepEqual(first, second);
    assert.equal(first.length, 4);

    // 原数组绝不被原地修改
    assert.equal(baseOptions[0].id, 'opt_1');

    const correctIdx = first.findIndex((o) => o.isCorrect);
    assert.ok(correctIdx >= 0 && correctIdx < 4);
    countsByIndex[correctIdx] += 1;
  }

  // 答案绝不能全部落在 A（index 0），且应覆盖至少 3 个不同位置
  assert.ok(
    countsByIndex[0] < 12,
    `Expected correct answers not concentrated at index 0, got ${JSON.stringify(countsByIndex)}`
  );
  const nonZeroBuckets = countsByIndex.filter((c) => c > 0).length;
  assert.ok(
    nonZeroBuckets >= 3,
    `Expected at least 3 distinct positions across 20 questions, got ${JSON.stringify(countsByIndex)}`
  );

  // 在 Combat FSM 保存并恢复同一会话后，当前题选项顺序保持完全一致
  const storage = createMemoryStorageAdapter();
  const store = createWorkspaceStore({ storage });
  const started = store.startOrResumeMission('math', {
    mode: 'today',
    todayStr: '2026-12-10',
  });
  let ctx1 = skipDemo(
    createCombatContext(started.mission, started.snapshot, 10000),
    10000
  );
  const q1OrderBeforeExit = ctx1.currentQuestion.options.map((o) => o.id);
  store.saveAndExit('math', ctx1.snapshot);

  const resumed = store.startOrResumeMission('math', {
    mode: 'today',
    todayStr: '2026-12-10',
  });
  const ctx2 = createCombatContext(resumed.mission, resumed.snapshot, 20000);
  const q1OrderAfterResume = ctx2.currentQuestion.options.map((o) => o.id);
  assert.deepEqual(q1OrderAfterResume, q1OrderBeforeExit);
});

test('Combat FSM: streak tracking and encounterType rotation (explicit seed + default fallback)', () => {
  // 1. 校验默认机关轮换规则（题目未显式指定 encounterType 时）
  assert.equal(resolveEncounterType(null, 0, 5), 'question_block');
  assert.equal(resolveEncounterType(null, 1, 5), 'craft_bridge');
  assert.equal(resolveEncounterType(null, 2, 5), 'pipe_dash');
  assert.equal(resolveEncounterType(null, 3, 5), 'question_block');
  assert.equal(resolveEncounterType(null, 4, 5), 'boss_castle');

  // 2. 校验种子题包三科均配置了显式机关轮换，且每段末题必为 boss_castle
  ['chinese', 'math', 'english', 'science'].forEach((subj) => {
    const m = getTodayMission(subj, '2026-12-10');
    const seenTypes = new Set();
    m.questions.forEach((q, idx) => {
      assert.ok(
        ['question_block', 'craft_bridge', 'pipe_dash', 'boss_castle'].includes(
          q.encounterType
        ),
        `${subj} q${idx + 1} should have valid explicit encounterType`
      );
      seenTypes.add(q.encounterType);
    });
    assert.equal(seenTypes.size, 4, `${subj} should rotate through all 4 encounter types`);
    assert.equal(m.questions[4].encounterType, 'boss_castle');
    if (m.questions.length === 10) {
      assert.equal(m.questions[9].encounterType, 'boss_castle');
    }
  });

  // 3. 校验连击计数：首答连中递增 -> 枪膛锁定不掉连击 -> 答错归零 -> 重试答对保持 0 -> 下一题首答回到 1
  const cnMission = getTodayMission('chinese', '2026-12-10');
  let t = 10000;
  let ctx = skipDemo(createCombatContext(cnMission, null, t), t);
  assert.equal(ctx.streak, 0);
  assert.equal(ctx.lastCanvasCommand.streak, 0);
  assert.equal(ctx.lastCanvasCommand.encounterType, cnMission.questions[0].encounterType);

  // Q1 首答正确 -> streak = 1
  t += 2000;
  let correctOpt = ctx.currentQuestion.options.find((o) => o.isCorrect);
  ctx = submitAnswer(ctx, correctOpt.id, t);
  assert.equal(ctx.streak, 1);
  assert.equal(ctx.lastCanvasCommand.streak, 1);
  assert.equal(ctx.lastCanvasCommand.encounterType, cnMission.questions[0].encounterType);
  ctx = acknowledgeHitAndAdvance(ctx, t + 500);

  // Q2 先触发 <1200ms 枪膛锁定 -> streak 仍为 1
  t += 1000;
  correctOpt = ctx.currentQuestion.options.find((o) => o.isCorrect);
  ctx = submitAnswer(ctx, correctOpt.id, t);
  assert.equal(ctx.phase, 'CHAMBER_LOCK');
  assert.equal(ctx.streak, 1);
  assert.equal(ctx.lastCanvasCommand.streak, 1);

  // Q2 正常首答正确 -> streak = 2
  t += 2000;
  ctx = submitAnswer(ctx, correctOpt.id, t);
  assert.equal(ctx.streak, 2);
  assert.equal(ctx.lastCanvasCommand.streak, 2);
  assert.equal(ctx.lastCanvasCommand.encounterType, cnMission.questions[1].encounterType);
  ctx = acknowledgeHitAndAdvance(ctx, t + 500);

  // Q3 选错一次 -> streak 归零
  t += 2500;
  const wrongOpt = ctx.currentQuestion.options.find((o) => !o.isCorrect);
  ctx = submitAnswer(ctx, wrongOpt.id, t);
  assert.equal(ctx.phase, 'WRONG_1_HINT');
  assert.equal(ctx.streak, 0);
  assert.equal(ctx.lastCanvasCommand.streak, 0);

  // Q3 重试答对（非首答）-> streak 保持 0
  t += 2000;
  correctOpt = ctx.currentQuestion.options.find((o) => o.isCorrect);
  ctx = submitAnswer(ctx, correctOpt.id, t);
  assert.equal(ctx.phase, 'HIT_SUCCESS');
  assert.equal(ctx.streak, 0);
  ctx = acknowledgeHitAndAdvance(ctx, t + 500);

  // Q4 首答正确 -> streak 重新计为 1
  t += 2000;
  correctOpt = ctx.currentQuestion.options.find((o) => o.isCorrect);
  ctx = submitAnswer(ctx, correctOpt.id, t);
  assert.equal(ctx.streak, 1);
  assert.equal(ctx.lastCanvasCommand.streak, 1);
});

test('PinyinEngine: authentic tone-mark placement rules (a/o/e, iu/ui, j/q/x/y dot-drop, n/l keep ü)', () => {
  // 有 a 不放过
  assert.equal(formatToneSyllable('ch', 'uan', 2), 'chuán');
  assert.equal(formatToneSyllable('q', 'iao', 2), 'qiáo');
  assert.equal(formatToneSyllable('l', 'iang', 4), 'liàng');
  assert.equal(formatToneSyllable('', 'an', 1), 'ān');

  // 没 a 找 o、e
  assert.equal(formatToneSyllable('h', 'ong', 2), 'hóng');
  assert.equal(formatToneSyllable('f', 'eng', 1), 'fēng');
  assert.equal(formatToneSyllable('s', 'en', 1), 'sēn');

  // i、u 并列标在后
  assert.equal(formatToneSyllable('l', 'iu', 2), 'liú');
  assert.equal(formatToneSyllable('q', 'iu', 2), 'qiú');
  assert.equal(formatToneSyllable('sh', 'ui', 3), 'shuǐ');

  // j/q/x/y 见 ü 去掉两点
  assert.equal(formatToneSyllable('q', 'v', 4), 'qù');
  assert.equal(formatToneSyllable('q', 'ü', 4), 'qù');
  assert.equal(formatToneSyllable('x', 've', 3), 'xuě');
  assert.equal(formatToneSyllable('j', 'v', 2), 'jú');
  assert.equal(formatToneSyllable('j', 'van', 3), 'juǎn');
  assert.equal(formatToneSyllable('y', 'vn', 2), 'yún');

  // n/l 见 ü 保留两点
  assert.equal(formatToneSyllable('l', 'v', 4), 'lǜ');
  assert.equal(formatToneSyllable('l', 'ü', 4), 'lǜ');
  assert.equal(formatToneSyllable('n', 'v', 3), 'nǚ');

  // 标调歌口诀
  assert.ok(getToneRuleHint('iu').includes('有a不放过'));
  assert.ok(getToneRuleHint('ui').includes('后面的 i'));
});

test('PinyinEngine: misconception diagnostics (flat/retroflex, nasal, n/l, f/h, j/q/x+ü, and tone-only smart lock)', () => {
  const chuanItem = getAllPinyinItems().find((i) => i.hanzi === '船');
  const qingItem = getAllPinyinItems().find((i) => i.hanzi === '青');
  const naItem = getAllPinyinItems().find((i) => i.hanzi === '哪');
  const hongItem = getAllPinyinItems().find((i) => i.hanzi === '红');
  const quItem = getAllPinyinItems().find((i) => i.hanzi === '去');
  const lvItem = getAllPinyinItems().find((i) => i.hanzi === '绿');

  // 1. 平翘舌混淆：船（chuan2）误拼 c + uan + 2
  const frRes = evaluatePinyinAttempt(chuanItem, {
    initial: 'c',
    finalStr: 'uan',
    tone: 2,
  });
  assert.equal(frRes.isCorrect, false);
  assert.equal(frRes.mistakeType, 'FLAT_RETROFLEX');
  assert.equal(frRes.lockInitial, false);
  assert.equal(frRes.lockFinal, true);
  assert.ok(frRes.specificClue.includes('翘舌音要卷起小舌头'));

  // 2. 前后鼻音混淆：青（qing1）误拼 q + in + 1
  const nasalRes = evaluatePinyinAttempt(qingItem, {
    initial: 'q',
    finalStr: 'in',
    tone: 1,
  });
  assert.equal(nasalRes.isCorrect, false);
  assert.equal(nasalRes.mistakeType, 'NASAL_FRONT_BACK');
  assert.equal(nasalRes.lockInitial, true);
  assert.equal(nasalRes.lockFinal, false);
  assert.ok(nasalRes.specificClue.includes('后鼻音嘴巴张大往后送气'));

  // 3. n/l 混淆：哪（na3）误拼 l + a + 3
  const nlRes = evaluatePinyinAttempt(naItem, {
    initial: 'l',
    finalStr: 'a',
    tone: 3,
  });
  assert.equal(nlRes.isCorrect, false);
  assert.equal(nlRes.mistakeType, 'NL_CONFUSION');
  assert.ok(nlRes.specificClue.includes('n 从鼻子出气'));
  assert.ok(nlRes.specificClue.includes('l 舌尖轻弹'));

  // 4. f/h 混淆：红（hong2）误拼 f + ong + 2
  const fhRes = evaluatePinyinAttempt(hongItem, {
    initial: 'f',
    finalStr: 'ong',
    tone: 2,
  });
  assert.equal(fhRes.isCorrect, false);
  assert.equal(fhRes.mistakeType, 'FH_CONFUSION');
  assert.ok(fhRes.specificClue.includes('轻咬下嘴唇'));

  // 5. j/q/x + ü 误选 u：去（q + v + 4）误拼 q + u + 4
  const jqxRes = evaluatePinyinAttempt(quItem, {
    initial: 'q',
    finalStr: 'u',
    tone: 4,
  });
  assert.equal(jqxRes.isCorrect, false);
  assert.equal(jqxRes.mistakeType, 'JQX_U_DOTS');
  assert.equal(jqxRes.lockInitial, true);
  assert.ok(jqxRes.specificClue.includes('j、q、x'));

  // 6. n/l + ü 误选 u：绿（l + v + 4）误拼 l + u + 4
  const nlVRes = evaluatePinyinAttempt(lvItem, {
    initial: 'l',
    finalStr: 'u',
    tone: 4,
  });
  assert.equal(nlVRes.isCorrect, false);
  assert.equal(nlVRes.mistakeType, 'NL_U_VS_V');
  assert.ok(nlVRes.specificClue.includes('两点不能去掉'));

  // 7. 仅声调错：声母 + 韵母智能锁定（lockInitial=true, lockFinal=true）
  const toneRes = evaluatePinyinAttempt(chuanItem, {
    initial: 'ch',
    finalStr: 'uan',
    tone: 3,
  });
  assert.equal(toneRes.isCorrect, false);
  assert.equal(toneRes.mistakeType, 'TONE_ONLY');
  assert.equal(toneRes.lockInitial, true);
  assert.equal(toneRes.lockFinal, true);
  assert.equal(toneRes.formattedAttempt, 'chuǎn');
  assert.equal(toneRes.formattedTarget, 'chuán');
  assert.ok(toneRes.specificClue.includes('1声平、2声扬、3声拐弯、4声降'));

  // 8. 正确拼出
  const okRes = evaluatePinyinAttempt(quItem, {
    initial: 'q',
    finalStr: 'v',
    tone: 4,
  });
  assert.equal(okRes.isCorrect, true);
  assert.equal(okRes.formattedAttempt, 'qù');
  assert.equal(okRes.formattedTarget, 'qù');
  assert.equal(okRes.lockInitial, true);
  assert.equal(okRes.lockFinal, true);
  assert.equal(okRes.mistakeType, null);
});

test('Pinyin Merged Pack (Seed + Pack): 8 themed drills, 48 Grade-2 words, valid PinyinDrillItem contract', () => {
  assert.equal(PINYIN_DRILL_PACKS.length, 8);
  const allItems = getAllPinyinItems();
  assert.equal(allItems.length, 48);

  let initialAtZeroCount = 0;
  let finalAtZeroCount = 0;

  PINYIN_DRILL_PACKS.forEach((pack) => {
    assert.equal(pack.items.length, 6);
    pack.items.forEach((item) => {
      assert.equal(item.initialChoices.length, 4);
      assert.equal(item.finalChoices.length, 4);
      assert.ok(item.initialChoices.includes(item.correctInitial));
      assert.ok(item.finalChoices.includes(item.correctFinal));
      assert.ok([1, 2, 3, 4].includes(item.correctTone));
      assert.ok(item.audioText && item.audioText.length > 0);
      assert.ok(item.knowledgePointId && item.knowledgePointName);

      if (item.initialChoices[0] === item.correctInitial) {
        initialAtZeroCount += 1;
      }
      if (item.finalChoices[0] === item.correctFinal) {
        finalAtZeroCount += 1;
      }

      const formatted = formatToneSyllable(
        item.correctInitial,
        item.correctFinal,
        item.correctTone
      );
      assert.ok(formatted.length >= 2, `Expected formatted pinyin for ${item.hanzi}`);
    });
  });

  // 确认声母与韵母选项都已确定性打散，绝不总是排在第 0 位
  assert.ok(initialAtZeroCount < 26, `initialChoices biased to index 0: ${initialAtZeroCount}/48`);
  assert.ok(finalAtZeroCount < 26, `finalChoices biased to index 0: ${finalAtZeroCount}/48`);
});

test('WorkspaceStore: Pinyin persistence, BKT/HLR tracking, idempotent drill reward (+2 stars +2 parts), and 4-subject home compliance', () => {
  const storage = createMemoryStorageAdapter();
  let nowMs = Date.parse('2026-12-10T10:00:00.000Z');
  const clock = () => nowMs;

  let store = createWorkspaceStore({ storage, clock });

  // 首页包含 4 个独立学科入口（验收清单①）
  const homeCards = store.getHomeCards('2026-12-10');
  assert.deepEqual(
    homeCards.map((c) => c.subject),
    ['chinese', 'math', 'english', 'science']
  );

  // 初始拼音总览（种子 4 组 + 扩展 4 组 = 8 组 48 词）
  const initSummary = store.getPinyinSummary();
  assert.equal(initSummary.masteredCount, 0);
  assert.equal(initSummary.totalWords, 48);
  assert.deepEqual(initSummary.completedDrillIds, []);
  assert.equal(initSummary.recommendedNextDrill.id, 'drill_flat_retroflex');

  const drill1 = getPinyinDrillById('drill_flat_retroflex');
  assert.ok(drill1);
  const word1 = drill1.items[0]; // 树
  const word2 = drill1.items[1]; // 船

  // 1. 拼错一次“船” -> 记入薄弱词与薄弱分类，BKT 下调
  const wrongEval = evaluatePinyinAttempt(word2, {
    initial: 'c',
    finalStr: 'uan',
    tone: 2,
  });
  const afterWrong = store.recordPinyinAttempt(word2, wrongEval);
  assert.equal(afterWrong.wordStat.mastered, false);
  assert.equal(afterWrong.wordStat.wrongCount, 1);
  assert.ok(afterWrong.summary.weakWordIds.includes(word2.id));
  assert.equal(afterWrong.summary.weakCategories[0].category, 'flat_retroflex');

  // 2. 一次拼对“树” -> 掌握数 +1，BKT 更新并落入 masteryMap('pinyin')
  nowMs += 3000;
  const rightEval = evaluatePinyinAttempt(word1, {
    initial: word1.correctInitial,
    finalStr: word1.correctFinal,
    tone: word1.correctTone,
  });
  const afterRight = store.recordPinyinAttempt(word1, rightEval);
  assert.equal(afterRight.wordStat.mastered, true);
  assert.equal(afterRight.summary.masteredCount, 1);

  const pinyinMastery = store.getMasteryMap('pinyin');
  assert.ok(pinyinMastery[word1.knowledgePointId]);
  assert.equal(pinyinMastery[word1.knowledgePointId].subject, 'pinyin');
  assert.ok(pinyinMastery[word1.knowledgePointId].pMastery > 0.7);

  // 3. 领取第 1 套拼音特训奖励（+2 星 +2 零件），重复领取必须幂等为 0
  const profileBefore = store.getProfile();
  const reward1 = store.claimPinyinDrillReward('drill_flat_retroflex');
  assert.equal(reward1.claimed, true);
  assert.equal(reward1.starsAdded, 2);
  assert.equal(reward1.partsAdded, 2);
  assert.equal(reward1.profile.stars, profileBefore.stars + 2);
  assert.equal(reward1.profile.parts, profileBefore.parts + 2);
  assert.deepEqual(reward1.summary.completedDrillIds, ['drill_flat_retroflex']);

  const rewardReplay = store.claimPinyinDrillReward('drill_flat_retroflex');
  assert.equal(rewardReplay.claimed, false);
  assert.equal(rewardReplay.starsAdded, 0);
  assert.equal(rewardReplay.partsAdded, 0);
  assert.equal(rewardReplay.profile.stars, profileBefore.stars + 2);
  assert.equal(rewardReplay.profile.parts, profileBefore.parts + 2);

  // 4. 模拟小程序重启 -> 拼音进度、已领奖状态与星星余额 100% 持久化保留
  store = createWorkspaceStore({ storage, clock });
  const rebootSummary = store.getPinyinSummary();
  assert.equal(rebootSummary.masteredCount, 1);
  assert.deepEqual(rebootSummary.completedDrillIds, ['drill_flat_retroflex']);
  assert.ok(rebootSummary.weakWordIds.includes(word2.id));
  assert.equal(store.getProfile().stars, profileBefore.stars + 2);
  assert.equal(store.getProfile().parts, profileBefore.parts + 2);
});

test('Playable Hero Switching (Duck <-> Capybara): switch, reboot persistence, legacy migration, and non-playable ally rejection', () => {
  const storage = createMemoryStorageAdapter();
  let store = createWorkspaceStore({ storage });

  // 1. 默认初始档案同时解锁 duck 与 capybara，默认出战 duck
  const initProfile = store.getProfile();
  assert.equal(initProfile.activeCharacter, 'duck');
  assert.deepEqual(initProfile.unlockedCharacters, ['duck', 'capybara']);

  const initCatalog = store.getCharacterCatalog();
  assert.equal(initCatalog.length, 4);
  assert.equal(initCatalog.find((c) => c.id === 'duck').active, true);
  assert.equal(initCatalog.find((c) => c.id === 'capybara').active, false);
  assert.equal(initCatalog.find((c) => c.id === 'capybara').playable, true);

  // 2. duck -> capybara -> duck 切换校验
  const toCapy = store.setActiveCharacter('capybara');
  assert.equal(toCapy.ok, true);
  assert.equal(toCapy.profile.activeCharacter, 'capybara');
  assert.equal(store.getProfile().activeCharacter, 'capybara');
  assert.equal(
    store.getCharacterCatalog().find((c) => c.id === 'capybara').active,
    true
  );

  const backToDuck = store.setActiveCharacter('duck');
  assert.equal(backToDuck.ok, true);
  assert.equal(backToDuck.profile.activeCharacter, 'duck');
  assert.equal(store.getProfile().activeCharacter, 'duck');

  // 3. 切回 capybara 并模拟重启 -> 持久化保留 capybara
  assert.equal(store.setActiveCharacter('capybara').ok, true);
  store = createWorkspaceStore({ storage });
  assert.equal(store.getProfile().activeCharacter, 'capybara');

  // 4. 优雅拒绝不可出战的支援伙伴与未知 ID，保持当前主角不变
  const rejectPigeon = store.setActiveCharacter('pigeon');
  assert.equal(rejectPigeon.ok, false);
  assert.equal(rejectPigeon.reason, 'CHARACTER_NOT_PLAYABLE');
  assert.equal(store.getProfile().activeCharacter, 'capybara');

  const rejectPenguin = store.setActiveCharacter('penguin');
  assert.equal(rejectPenguin.ok, false);
  assert.equal(rejectPenguin.reason, 'CHARACTER_NOT_PLAYABLE');
  assert.equal(store.getProfile().activeCharacter, 'capybara');

  const rejectUnknown = store.setActiveCharacter('t_rex');
  assert.equal(rejectUnknown.ok, false);
  assert.equal(rejectUnknown.reason, 'CHARACTER_NOT_FOUND');
  assert.equal(store.getProfile().activeCharacter, 'capybara');

  // 5. 旧存档（仅有 unlockedCharacters: ['duck']）启动时自动迁移解锁 capybara
  const legacyStorage = createMemoryStorageAdapter();
  legacyStorage.set(STORAGE_KEYS.PROFILE, {
    activeCharacter: 'duck',
    unlockedCharacters: ['duck'],
    stars: 8,
    parts: 6,
  });
  const migratedStore = createWorkspaceStore({ storage: legacyStorage });
  const migratedProfile = migratedStore.getProfile();
  assert.ok(migratedProfile.unlockedCharacters.includes('duck'));
  assert.ok(migratedProfile.unlockedCharacters.includes('capybara'));
  const switchAfterMigrate = migratedStore.setActiveCharacter('capybara');
  assert.equal(switchAfterMigrate.ok, true);
  assert.equal(switchAfterMigrate.profile.activeCharacter, 'capybara');
});
