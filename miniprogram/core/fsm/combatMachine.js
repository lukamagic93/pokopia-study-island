/**
 * 确定性纯函数战斗闯关状态机（Combat FSM）
 *
 * 核心教学与防刷设计：
 * - DEMO_GUIDE：首次进入 1 题可跳过、不计分小示范（read -> select -> result）
 * - CHAMBER_LOCK：< 1200ms 冲动盲猜枪膛缓冲（友好提示，绝不计错、不扣分）
 * - WRONG_1_HINT：一错跳弹 + 专属错因线索 + FIRE_RICOCHET，允许当题立即重试
 * - WRONG_2_ALLY_DEMO：二错企鹅/信鸽队友示范 + twinDemo + ALLY_DEMO_STRIKE，示范后回到 AIMING 由孩子亲自答对
 * - HIT_SUCCESS：答对命中 + 简短原因解释 + FIRE_HIT
 * - SEGMENT_CHECKPOINT：数学 2 段关完成第 5 题（index=4）后独立分段结算，断点精确停在第 6 题（index=5）
 * - SETTLEMENT：全关完成结算 + STAGE_VICTORY
 *
 * @module core/fsm/combatMachine
 */

const { LEARNING_PARAMS } = require('../../types/constants');
const { classifyQuadrant } = require('../learning/diagnostics');

/**
 * @typedef {import('../../types/contracts').DailyMissionPack} DailyMissionPack
 * @typedef {import('../../types/contracts').QuestionItem} QuestionItem
 * @typedef {import('../../types/contracts').MisconceptionOption} MisconceptionOption
 * @typedef {import('../../types/contracts').EncounterType} EncounterType
 * @typedef {import('../../types/contracts').CombatSessionSnapshot} CombatSessionSnapshot
 * @typedef {import('../../types/contracts').CombatPhase} CombatPhase
 * @typedef {import('../../types/contracts').AnswerAttemptRecord} AnswerAttemptRecord
 * @typedef {import('../../types/contracts').BattleCanvasCommand} BattleCanvasCommand
 * @typedef {import('../../types/contracts').BattleCanvasCommandType} BattleCanvasCommandType
 * @typedef {import('../../types/contracts').TwinDemoQuestion} TwinDemoQuestion
 */

/** @type {EncounterType[]} */
const VALID_ENCOUNTER_TYPES = [
  'question_block',
  'craft_bridge',
  'pipe_dash',
  'boss_castle',
];

/** @type {EncounterType[]} */
const DEFAULT_ENCOUNTER_ROTATION = [
  'question_block',
  'craft_bridge',
  'pipe_dash',
  'question_block',
];

/**
 * 将任意字符串键哈希为雪崩均匀的 32 位无符号整数（FNV-1a + Murmur3 finalizer）。
 * @param {string} seedKey
 * @returns {number}
 */
function hashSeed32(seedKey) {
  const str = String(seedKey || '');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * 确定性 Mulberry32 伪随机数生成器，输出 [0, 1)。
 * @param {number} seed
 * @returns {() => number}
 */
function createMulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 纯函数确定性 Fisher-Yates 选项洗牌器。
 * 相同 seedKey 必然产生完全一致的选项顺序（支持断点续玩稳定复现），
 * 不同题目/会话则均匀分散正确答案位置，彻底杜绝“答案总是 A”。
 *
 * @template T
 * @param {T[]} options
 * @param {string} seedKey
 * @returns {T[]}
 */
function shuffleOptionsDeterministic(options, seedKey) {
  if (!Array.isArray(options)) return [];
  const cloned = options.map((opt) =>
    opt && typeof opt === 'object' ? { ...opt } : opt
  );
  if (cloned.length <= 1) return cloned;

  const rand = createMulberry32(hashSeed32(seedKey));
  for (let i = cloned.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = cloned[i];
    cloned[i] = cloned[j];
    cloned[j] = tmp;
  }
  return cloned;
}

/**
 * 为指定会话确定性准备题目副本（按 `${sessionId}:${question.id}` 洗牌选项，不污染原题包）。
 * @param {QuestionItem | null} question
 * @param {string} sessionId
 * @returns {QuestionItem | null}
 */
function prepareQuestionForSession(question, sessionId) {
  if (!question) return null;
  const seedKey = `${sessionId || ''}:${question.id}`;
  return {
    ...question,
    options: shuffleOptionsDeterministic(question.options, seedKey),
  };
}

/**
 * 解析本回合发往舞台的机关类型：优先使用题目显式 encounterType，
 * 否则按段内步序自动轮换（问号砖 -> 补桥 -> 水管矿车 -> 问号砖 -> 关底城堡）。
 * @param {QuestionItem | null} question
 * @param {number} stepIndex
 * @param {number} totalSteps
 * @returns {EncounterType}
 */
function resolveEncounterType(question, stepIndex, totalSteps) {
  if (
    question &&
    typeof question.encounterType === 'string' &&
    VALID_ENCOUNTER_TYPES.includes(/** @type {EncounterType} */ (question.encounterType))
  ) {
    return /** @type {EncounterType} */ (question.encounterType);
  }
  if (totalSteps > 0 && stepIndex === totalSteps - 1) {
    return 'boss_castle';
  }
  const idx = Math.max(0, stepIndex);
  return DEFAULT_ENCOUNTER_ROTATION[idx % DEFAULT_ENCOUNTER_ROTATION.length];
}

/**
 * 从历史作答快照推算当前连续首答命中连击数（streak）。
 * @param {AnswerAttemptRecord[] | undefined} attempts
 * @returns {number}
 */
function computeInitialStreak(attempts) {
  if (!Array.isArray(attempts) || attempts.length === 0) return 0;
  let count = 0;
  for (let i = attempts.length - 1; i >= 0; i -= 1) {
    const a = attempts[i];
    if (a && a.isCorrect && a.attemptCountOnQuestion === 1) {
      count += 1;
    } else {
      break;
    }
  }
  return count;
}

/**
 * @typedef {'read' | 'select' | 'result' | null} DemoSubStep
 */

/**
 * @typedef {Object} CombatFeedback
 * @property {'chamber_lock' | 'hit' | 'hint' | 'ally_demo' | 'retry_after_demo' | 'demo'} type
 * @property {string} [title]
 * @property {string} [message]
 * @property {string} [explanation]
 * @property {string} [specificClue]
 * @property {string} [misconceptionTag]
 * @property {TwinDemoQuestion} [twinDemo]
 * @property {string} [selectedOptionId]
 */

/**
 * @typedef {Object} CombatContext
 * @property {DailyMissionPack} mission
 * @property {CombatSessionSnapshot} snapshot
 * @property {CombatPhase} phase
 * @property {DemoSubStep} demoSubStep
 * @property {QuestionItem | null} currentQuestion
 * @property {number} streak
 * @property {number} questionEnteredAt
 * @property {number} commandSeq
 * @property {BattleCanvasCommand | null} lastCanvasCommand
 * @property {CombatFeedback | null} feedback
 * @property {AnswerAttemptRecord | null} lastAttempt
 */

/**
 * 深拷贝会话快照。
 * @param {CombatSessionSnapshot} snapshot
 * @returns {CombatSessionSnapshot}
 */
function cloneSnapshot(snapshot) {
  return {
    sessionId: snapshot.sessionId,
    subject: snapshot.subject,
    missionId: snapshot.missionId,
    taskDate: snapshot.taskDate,
    currentQuestionIndex: snapshot.currentQuestionIndex,
    currentSegment: snapshot.currentSegment,
    completedSegments: Array.isArray(snapshot.completedSegments)
      ? snapshot.completedSegments.slice()
      : [],
    answeredQuestionIds: Array.isArray(snapshot.answeredQuestionIds)
      ? snapshot.answeredQuestionIds.slice()
      : [],
    wrongCountByQuestion: { ...(snapshot.wrongCountByQuestion || {}) },
    attempts: Array.isArray(snapshot.attempts)
      ? snapshot.attempts.map((a) => ({ ...a }))
      : [],
    demoCompleted: Boolean(snapshot.demoCompleted),
    isFinished: Boolean(snapshot.isFinished),
    isLegacyUnfinished: snapshot.isLegacyUnfinished,
    updatedAt: snapshot.updatedAt,
  };
}

/**
 * 计算当前题在本段中的 0-based 节点索引与本段总步数。
 * @param {DailyMissionPack} mission
 * @param {number} questionIndex
 * @returns {{ stepIndex: number, totalSteps: number }}
 */
function computeSegmentStep(mission, questionIndex) {
  const segSize = Math.max(1, mission.segmentSize || mission.questions.length);
  const clampedIdx = Math.max(
    0,
    Math.min(questionIndex, Math.max(0, mission.questions.length - 1))
  );
  const stepIndex = clampedIdx % segSize;
  const segmentStart = Math.floor(clampedIdx / segSize) * segSize;
  const remaining = Math.max(1, mission.questions.length - segmentStart);
  const totalSteps = Math.min(segSize, remaining);
  return { stepIndex, totalSteps };
}

/**
 * 生成发往 <battle-stage> 的递增序号指令对象。
 * @param {Object} args
 * @param {number} args.seq
 * @param {BattleCanvasCommandType} args.type
 * @param {DailyMissionPack} args.mission
 * @param {number} args.questionIndex
 * @param {QuestionItem | null} args.question
 * @param {number} [args.streak]
 * @param {string} [args.optionLabel]
 * @param {'penguin' | 'pigeon'} [args.allyCharacter]
 * @returns {BattleCanvasCommand}
 */
function buildCanvasCommand({
  seq,
  type,
  mission,
  questionIndex,
  question,
  streak = 0,
  optionLabel,
  allyCharacter,
}) {
  const { stepIndex, totalSteps } = computeSegmentStep(mission, questionIndex);
  const encounterType = resolveEncounterType(question, stepIndex, totalSteps);
  /** @type {BattleCanvasCommand} */
  const cmd = {
    seq,
    type,
    subject: mission.subject,
    encounterType,
    streak: typeof streak === 'number' && streak > 0 ? streak : 0,
    stepIndex,
    totalSteps,
  };
  if (question) {
    cmd.targetLabel = question.sceneContext || question.knowledgePointName;
    if (typeof question.targetValue === 'number') {
      cmd.bridgeBlocks = question.targetValue;
    }
  }
  if (optionLabel !== undefined) {
    cmd.optionLabel = optionLabel;
  }
  if (allyCharacter) {
    cmd.allyCharacter = allyCharacter;
  }
  return cmd;
}

/**
 * 格式化本地 YYYY-MM-DD 日期字符串。
 * @param {number} ms
 * @returns {string}
 */
function formatDate(ms) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 获取当前活跃题目（DEMO_GUIDE 阶段返回 demoQuestion）。
 * @param {DailyMissionPack} mission
 * @param {CombatSessionSnapshot} snapshot
 * @param {CombatPhase} phase
 * @returns {QuestionItem | null}
 */
function resolveCurrentQuestion(mission, snapshot, phase) {
  if (phase === 'DEMO_GUIDE' && mission.demoQuestion) {
    return prepareQuestionForSession(mission.demoQuestion, snapshot.sessionId);
  }
  if (
    snapshot.currentQuestionIndex >= 0 &&
    snapshot.currentQuestionIndex < mission.questions.length
  ) {
    return prepareQuestionForSession(
      mission.questions[snapshot.currentQuestionIndex],
      snapshot.sessionId
    );
  }
  return null;
}

/**
 * 创建或从断点快照恢复战斗状态机上下文。
 * @param {DailyMissionPack} mission
 * @param {CombatSessionSnapshot | null | undefined} [snapshot]
 * @param {number} [nowMs]
 * @returns {CombatContext}
 */
function createCombatContext(mission, snapshot, nowMs = Date.now()) {
  if (!mission || !Array.isArray(mission.questions)) {
    throw new Error('createCombatContext requires a valid DailyMissionPack');
  }

  /** @type {CombatSessionSnapshot} */
  const snap = snapshot
    ? cloneSnapshot(snapshot)
    : {
        sessionId: `${mission.subject}_${mission.missionId}_${nowMs}`,
        subject: mission.subject,
        missionId: mission.missionId,
        taskDate: formatDate(nowMs),
        currentQuestionIndex: 0,
        currentSegment: 1,
        completedSegments: [],
        answeredQuestionIds: [],
        wrongCountByQuestion: {},
        attempts: [],
        demoCompleted: false,
        isFinished: false,
        updatedAt: nowMs,
      };

  // 安全修正游标边界
  if (snap.currentQuestionIndex < 0) {
    snap.currentQuestionIndex = 0;
  }
  if (
    !snap.isFinished &&
    snap.currentQuestionIndex >= mission.questions.length
  ) {
    snap.isFinished = true;
  }

  /** @type {CombatPhase} */
  let phase = 'AIMING';
  /** @type {DemoSubStep} */
  let demoSubStep = null;

  if (snap.isFinished) {
    phase = 'SETTLEMENT';
  } else if (!snap.demoCompleted && mission.demoQuestion) {
    phase = 'DEMO_GUIDE';
    demoSubStep = 'read';
  } else {
    phase = 'AIMING';
  }

  const currentQuestion = resolveCurrentQuestion(mission, snap, phase);
  const streak = computeInitialStreak(snap.attempts);
  const commandSeq = 1;
  const lastCanvasCommand = buildCanvasCommand({
    seq: commandSeq,
    type: phase === 'SETTLEMENT' ? 'STAGE_VICTORY' : 'RESET_STAGE',
    mission,
    questionIndex: snap.currentQuestionIndex,
    question: currentQuestion,
    streak,
  });

  return {
    mission,
    snapshot: snap,
    phase,
    demoSubStep,
    currentQuestion,
    streak,
    questionEnteredAt: nowMs,
    commandSeq,
    lastCanvasCommand,
    feedback:
      phase === 'DEMO_GUIDE'
        ? {
            type: 'demo',
            title: '小特工热身示范',
            message: '先看清题目，再选一颗积木弹药瞄准发射（不计分，随时可跳过）。',
          }
        : null,
    lastAttempt: null,
  };
}

/**
 * 跳过首次进入的不计分 1 题示范，直接进入正式瞄准答题。
 * @param {CombatContext} ctx
 * @param {number} [nowMs]
 * @returns {CombatContext}
 */
function skipDemo(ctx, nowMs = Date.now()) {
  if (ctx.phase !== 'DEMO_GUIDE') {
    return ctx;
  }

  const snap = cloneSnapshot(ctx.snapshot);
  snap.demoCompleted = true;
  snap.updatedAt = nowMs;

  const nextQuestion = resolveCurrentQuestion(ctx.mission, snap, 'AIMING');
  const nextSeq = ctx.commandSeq + 1;

  return {
    ...ctx,
    snapshot: snap,
    phase: 'AIMING',
    demoSubStep: null,
    currentQuestion: nextQuestion,
    questionEnteredAt: nowMs,
    commandSeq: nextSeq,
    lastCanvasCommand: buildCanvasCommand({
      seq: nextSeq,
      type: 'RESET_STAGE',
      mission: ctx.mission,
      questionIndex: snap.currentQuestionIndex,
      question: nextQuestion,
      streak: ctx.streak || 0,
    }),
    feedback: null,
    lastAttempt: null,
  };
}

/**
 * 推进小示范步骤：read -> select -> result -> AIMING（不计分、不产生正式作答日志）。
 * @param {CombatContext} ctx
 * @param {number} [nowMs]
 * @returns {CombatContext}
 */
function finishDemoStep(ctx, nowMs = Date.now()) {
  if (ctx.phase !== 'DEMO_GUIDE') {
    return ctx;
  }

  const demoQ = ctx.currentQuestion || ctx.mission.demoQuestion;
  const correctOpt = demoQ
    ? demoQ.options.find((o) => o.isCorrect) || demoQ.options[0]
    : null;
  const nextSeq = ctx.commandSeq + 1;

  if (ctx.demoSubStep === 'read') {
    return {
      ...ctx,
      demoSubStep: 'select',
      commandSeq: nextSeq,
      lastCanvasCommand: buildCanvasCommand({
        seq: nextSeq,
        type: 'AIM_LOCK',
        mission: ctx.mission,
        questionIndex: 0,
        question: demoQ,
        streak: 0,
        optionLabel: correctOpt ? correctOpt.label : undefined,
      }),
      feedback: {
        type: 'demo',
        title: '瞄准锁定！',
        message: correctOpt
          ? `选中“${correctOpt.label}”后，积木激光就会锁定目标。`
          : '选中答案即可瞄准锁定目标。',
        selectedOptionId: correctOpt ? correctOpt.id : undefined,
      },
      lastAttempt: null,
    };
  }

  if (ctx.demoSubStep === 'select') {
    return {
      ...ctx,
      demoSubStep: 'result',
      commandSeq: nextSeq,
      lastCanvasCommand: buildCanvasCommand({
        seq: nextSeq,
        type: 'FIRE_HIT',
        mission: ctx.mission,
        questionIndex: 0,
        question: demoQ,
        streak: 0,
        optionLabel: correctOpt ? correctOpt.label : undefined,
      }),
      feedback: {
        type: 'demo',
        title: '热身命中！',
        message: demoQ
          ? demoQ.correctExplanation
          : '发射命中目标，准备开始正式闯关！',
        explanation: demoQ ? demoQ.correctExplanation : undefined,
        selectedOptionId: correctOpt ? correctOpt.id : undefined,
      },
      lastAttempt: null,
    };
  }

  // result -> 正式进入 AIMING
  return skipDemo(ctx, nowMs);
}

/**
 * 选中选项预览瞄准（向 Canvas 发出 AIM_LOCK 激光锁定指令，不提交判定）。
 * @param {CombatContext} ctx
 * @param {string} optionId
 * @returns {CombatContext}
 */
function selectOptionPreview(ctx, optionId) {
  if (
    ctx.phase !== 'AIMING' &&
    ctx.phase !== 'WRONG_1_HINT' &&
    ctx.phase !== 'CHAMBER_LOCK' &&
    ctx.phase !== 'DEMO_GUIDE'
  ) {
    return ctx;
  }
  const question = ctx.currentQuestion;
  if (!question) return ctx;
  const opt = question.options.find((o) => o.id === optionId);
  if (!opt) return ctx;

  const nextSeq = ctx.commandSeq + 1;
  return {
    ...ctx,
    commandSeq: nextSeq,
    lastCanvasCommand: buildCanvasCommand({
      seq: nextSeq,
      type: 'AIM_LOCK',
      mission: ctx.mission,
      questionIndex: ctx.snapshot.currentQuestionIndex,
      question,
      streak: ctx.streak || 0,
      optionLabel: opt.label,
    }),
  };
}

/**
 * 提交答案选项（含 <1200ms 防盲猜枪膛锁、一错专属线索、二错队友示范与命中推进前置）。
 * @param {CombatContext} ctx
 * @param {string} optionId
 * @param {number} [nowMs]
 * @returns {CombatContext}
 */
function submitAnswer(ctx, optionId, nowMs = Date.now()) {
  // 若仍在示范阶段直接点击选项：走不计分示范反馈
  if (ctx.phase === 'DEMO_GUIDE' && ctx.mission.demoQuestion) {
    const demoQ = ctx.currentQuestion || ctx.mission.demoQuestion;
    const demoOpt = demoQ.options.find((o) => o.id === optionId);
    if (!demoOpt) return ctx;
    const nextSeq = ctx.commandSeq + 1;
    return {
      ...ctx,
      demoSubStep: 'result',
      commandSeq: nextSeq,
      lastCanvasCommand: buildCanvasCommand({
        seq: nextSeq,
        type: demoOpt.isCorrect ? 'FIRE_HIT' : 'FIRE_RICOCHET',
        mission: ctx.mission,
        questionIndex: 0,
        question: demoQ,
        streak: 0,
        optionLabel: demoOpt.label,
      }),
      feedback: {
        type: 'demo',
        title: demoOpt.isCorrect ? '热身命中！' : '示范跳弹小提示',
        message: demoOpt.isCorrect
          ? demoQ.correctExplanation
          : demoOpt.specificClue || '这是一次热身试射，不计分哦，准备进入正式闯关！',
        explanation: demoOpt.isCorrect ? demoQ.correctExplanation : undefined,
        specificClue: demoOpt.isCorrect ? undefined : demoOpt.specificClue,
        selectedOptionId: demoOpt.id,
      },
      lastAttempt: null,
    };
  }

  if (
    ctx.phase !== 'AIMING' &&
    ctx.phase !== 'CHAMBER_LOCK' &&
    ctx.phase !== 'WRONG_1_HINT'
  ) {
    return ctx;
  }

  const question = ctx.currentQuestion;
  if (!question) {
    return ctx;
  }

  const option = question.options.find((o) => o.id === optionId);
  if (!option) {
    return ctx;
  }

  const responseTimeMs = Math.max(0, nowMs - ctx.questionEnteredAt);
  const nextSeq = ctx.commandSeq + 1;

  // < 1200ms 防盲猜枪膛缓冲：不计错、不记入 attempts、不重置 questionEnteredAt
  if (responseTimeMs < LEARNING_PARAMS.CHAMBER_LOCK_MS) {
    return {
      ...ctx,
      phase: 'CHAMBER_LOCK',
      commandSeq: nextSeq,
      lastCanvasCommand: buildCanvasCommand({
        seq: nextSeq,
        type: 'CHAMBER_LOCK_WARN',
        mission: ctx.mission,
        questionIndex: ctx.snapshot.currentQuestionIndex,
        question,
        streak: ctx.streak || 0,
        optionLabel: option.label,
      }),
      feedback: {
        type: 'chamber_lock',
        title: '炮口正在预热充能',
        message: '小特工别着急，先看清题目再发射哦（这次不算错）！',
        selectedOptionId: option.id,
      },
      lastAttempt: null,
    };
  }

  const snap = cloneSnapshot(ctx.snapshot);
  const prevWrongCount = snap.wrongCountByQuestion[question.id] || 0;
  const attemptCountOnQuestion = prevWrongCount + 1;
  const quadrant = classifyQuadrant(option.isCorrect, responseTimeMs);

  /** @type {AnswerAttemptRecord} */
  const attempt = {
    questionId: question.id,
    knowledgePointId: question.knowledgePointId,
    timestamp: nowMs,
    selectedOptionId: option.id,
    isCorrect: option.isCorrect,
    attemptCountOnQuestion,
    responseTimeMs,
    quadrant,
    misconceptionTag: option.isCorrect ? undefined : option.misconceptionTag,
  };

  snap.attempts.push(attempt);
  snap.updatedAt = nowMs;

  if (option.isCorrect) {
    if (!snap.answeredQuestionIds.includes(question.id)) {
      snap.answeredQuestionIds.push(question.id);
    }
    const nextStreak = attemptCountOnQuestion === 1 ? (ctx.streak || 0) + 1 : 0;

    return {
      ...ctx,
      snapshot: snap,
      phase: 'HIT_SUCCESS',
      streak: nextStreak,
      commandSeq: nextSeq,
      lastCanvasCommand: buildCanvasCommand({
        seq: nextSeq,
        type: 'FIRE_HIT',
        mission: ctx.mission,
        questionIndex: snap.currentQuestionIndex,
        question,
        streak: nextStreak,
        optionLabel: option.label,
      }),
      feedback: {
        type: 'hit',
        title: nextStreak >= 3 ? `超级 ${nextStreak} 连击命中！` : '精准命中！',
        message: question.correctExplanation,
        explanation: question.correctExplanation,
        selectedOptionId: option.id,
      },
      lastAttempt: attempt,
    };
  }

  // 答错分支：连击归零
  const nextWrongCount = prevWrongCount + 1;
  snap.wrongCountByQuestion[question.id] = nextWrongCount;

  if (nextWrongCount === 1) {
    return {
      ...ctx,
      snapshot: snap,
      phase: 'WRONG_1_HINT',
      streak: 0,
      questionEnteredAt: nowMs,
      commandSeq: nextSeq,
      lastCanvasCommand: buildCanvasCommand({
        seq: nextSeq,
        type: 'FIRE_RICOCHET',
        mission: ctx.mission,
        questionIndex: snap.currentQuestionIndex,
        question,
        streak: 0,
        optionLabel: option.label,
      }),
      feedback: {
        type: 'hint',
        title: '彩弹跳弹啦，护目镜扫描到线索！',
        message: option.specificClue || '再仔细看看题目里的关键信息哦。',
        specificClue: option.specificClue,
        misconceptionTag: option.misconceptionTag,
        selectedOptionId: option.id,
      },
      lastAttempt: attempt,
    };
  }

  // 第 2 次及以上答错 -> 队友示范弹 + twinDemo 同类题步骤演示
  return {
    ...ctx,
    snapshot: snap,
    phase: 'WRONG_2_ALLY_DEMO',
    streak: 0,
    questionEnteredAt: nowMs,
    commandSeq: nextSeq,
    lastCanvasCommand: buildCanvasCommand({
      seq: nextSeq,
      type: 'ALLY_DEMO_STRIKE',
      mission: ctx.mission,
      questionIndex: snap.currentQuestionIndex,
      question,
      streak: 0,
      optionLabel: option.label,
      allyCharacter: question.twinDemo
        ? question.twinDemo.allyCharacter
        : 'penguin',
    }),
    feedback: {
      type: 'ally_demo',
      title:
        question.twinDemo && question.twinDemo.allyCharacter === 'pigeon'
          ? '信鸽队友来帮忙示范啦！'
          : '企鹅队友来帮忙示范啦！',
      message: question.twinDemo
        ? question.twinDemo.answerSummary
        : '看完队友的示范，再亲自发射拿下这一关！',
      specificClue: option.specificClue,
      misconceptionTag: option.misconceptionTag,
      twinDemo: question.twinDemo,
      selectedOptionId: option.id,
    },
    lastAttempt: attempt,
  };
}

/**
 * 队友示范完毕后回到 AIMING，由孩子亲自解决当前这道题。
 * @param {CombatContext} ctx
 * @param {number} [nowMs]
 * @returns {CombatContext}
 */
function completeAllyDemo(ctx, nowMs = Date.now()) {
  if (ctx.phase !== 'WRONG_2_ALLY_DEMO') {
    return ctx;
  }

  const nextSeq = ctx.commandSeq + 1;
  return {
    ...ctx,
    phase: 'AIMING',
    questionEnteredAt: nowMs,
    commandSeq: nextSeq,
    lastCanvasCommand: buildCanvasCommand({
      seq: nextSeq,
      type: 'RESET_STAGE',
      mission: ctx.mission,
      questionIndex: ctx.snapshot.currentQuestionIndex,
      question: ctx.currentQuestion,
      streak: ctx.streak || 0,
    }),
    feedback: {
      type: 'retry_after_demo',
      title: '轮到你大显身手啦！',
      message: '照着刚才队友的小方法，选出正确答案发射吧！',
      twinDemo: ctx.currentQuestion ? ctx.currentQuestion.twinDemo : undefined,
    },
    lastAttempt: null,
  };
}

/**
 * 确认命中反馈并推进至下一题 / 分段驿站（如数学第 5 题后） / 全关结算。
 * 若当前已处于 SEGMENT_CHECKPOINT，则从第 6 题（index=5）继续闯关。
 * @param {CombatContext} ctx
 * @param {number} [nowMs]
 * @returns {CombatContext}
 */
function acknowledgeHitAndAdvance(ctx, nowMs = Date.now()) {
  // 若在分段驿站点击“继续第 6 题”
  if (ctx.phase === 'SEGMENT_CHECKPOINT') {
    const snap = cloneSnapshot(ctx.snapshot);
    snap.updatedAt = nowMs;
    const nextQuestion = resolveCurrentQuestion(ctx.mission, snap, 'AIMING');
    const nextSeq = ctx.commandSeq + 1;
    return {
      ...ctx,
      snapshot: snap,
      phase: 'AIMING',
      currentQuestion: nextQuestion,
      questionEnteredAt: nowMs,
      commandSeq: nextSeq,
      lastCanvasCommand: buildCanvasCommand({
        seq: nextSeq,
        type: 'RESET_STAGE',
        mission: ctx.mission,
        questionIndex: snap.currentQuestionIndex,
        question: nextQuestion,
        streak: ctx.streak || 0,
      }),
      feedback: null,
      lastAttempt: null,
    };
  }

  if (ctx.phase !== 'HIT_SUCCESS') {
    return ctx;
  }

  const snap = cloneSnapshot(ctx.snapshot);
  const currentIdx = snap.currentQuestionIndex;
  const currentQ = ctx.mission.questions[currentIdx];
  const nextIdx = currentIdx + 1;
  const totalQuestions = ctx.mission.questions.length;
  const nextSeq = ctx.commandSeq + 1;

  snap.updatedAt = nowMs;

  // 1. 完成最后一题 -> 进入完整结算 SETTLEMENT
  if (nextIdx >= totalQuestions) {
    const finalSeg = currentQ ? currentQ.segmentIndex : snap.currentSegment;
    if (!snap.completedSegments.includes(finalSeg)) {
      snap.completedSegments.push(finalSeg);
    }
    snap.currentQuestionIndex = totalQuestions;
    snap.isFinished = true;

    return {
      ...ctx,
      snapshot: snap,
      phase: 'SETTLEMENT',
      currentQuestion: null,
      commandSeq: nextSeq,
      lastCanvasCommand: buildCanvasCommand({
        seq: nextSeq,
        type: 'STAGE_VICTORY',
        mission: ctx.mission,
        questionIndex: currentIdx,
        question: currentQ || null,
        streak: ctx.streak || 0,
      }),
      feedback: null,
      lastAttempt: null,
    };
  }

  const nextQRaw = ctx.mission.questions[nextIdx];
  const nextQ = prepareQuestionForSession(nextQRaw || null, snap.sessionId);

  // 2. 两段式任务（如数学 5+5）完成第 1 段最后一题（index=4 -> nextIdx=5）-> SEGMENT_CHECKPOINT
  const crossedSegment =
    ctx.mission.totalSegments === 2 &&
    currentQ &&
    nextQ &&
    currentQ.segmentIndex === 1 &&
    nextQ.segmentIndex === 2;

  if (crossedSegment) {
    if (!snap.completedSegments.includes(1)) {
      snap.completedSegments.push(1);
    }
    snap.currentQuestionIndex = nextIdx; // 精确停在第 6 题（index = 5）
    snap.currentSegment = 2;

    return {
      ...ctx,
      snapshot: snap,
      phase: 'SEGMENT_CHECKPOINT',
      currentQuestion: nextQ,
      commandSeq: nextSeq,
      lastCanvasCommand: buildCanvasCommand({
        seq: nextSeq,
        type: 'STAGE_VICTORY',
        mission: ctx.mission,
        questionIndex: currentIdx,
        question: currentQ,
        streak: ctx.streak || 0,
      }),
      feedback: null,
      lastAttempt: null,
    };
  }

  // 3. 普通推进至本段下一题
  snap.currentQuestionIndex = nextIdx;
  if (nextQ) {
    snap.currentSegment = nextQ.segmentIndex;
  }

  return {
    ...ctx,
    snapshot: snap,
    phase: 'AIMING',
    currentQuestion: nextQ || null,
    questionEnteredAt: nowMs,
    commandSeq: nextSeq,
    lastCanvasCommand: buildCanvasCommand({
      seq: nextSeq,
      type: 'RESET_STAGE',
      mission: ctx.mission,
      questionIndex: nextIdx,
      question: nextQ || null,
      streak: ctx.streak || 0,
    }),
    feedback: null,
    lastAttempt: null,
  };
}

/**
 * 从分段驿站继续下一段（acknowledgeHitAndAdvance 的语义化别名）。
 * @param {CombatContext} ctx
 * @param {number} [nowMs]
 * @returns {CombatContext}
 */
function continueNextSegment(ctx, nowMs = Date.now()) {
  return acknowledgeHitAndAdvance(ctx, nowMs);
}

module.exports = {
  shuffleOptionsDeterministic,
  resolveEncounterType,
  createCombatContext,
  skipDemo,
  finishDemoStep,
  selectOptionPreview,
  submitAnswer,
  completeAllyDemo,
  acknowledgeHitAndAdvance,
  continueNextSegment,
};
