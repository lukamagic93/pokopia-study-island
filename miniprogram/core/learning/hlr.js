/**
 * Half-Life Regression (HLR) 记忆半衰期与艾宾浩斯复习调度引擎
 * @module core/learning/hlr
 */

const { LEARNING_PARAMS } = require('../../types/constants');

/**
 * @typedef {import('../../types/contracts').KnowledgeMasteryState} KnowledgeMasteryState
 * @typedef {import('../../types/contracts').MistakeEntry} MistakeEntry
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * 限制数值在 [min, max] 范围内。
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * 根据记忆半衰期与间隔天数计算当前回忆概率：p = 2^(-elapsedDays / halfLifeDays)。
 * @param {number} halfLifeDays 记忆半衰期（天）
 * @param {number} elapsedDays 距上次练习经过的天数
 * @returns {number} 位于 [0, 1] 的回忆概率
 */
function computeRecallProbability(halfLifeDays, elapsedDays) {
  const h =
    Number.isFinite(halfLifeDays) && halfLifeDays > 0
      ? halfLifeDays
      : LEARNING_PARAMS.HLR_MIN_HALF_LIFE_DAYS;
  const delta = Number.isFinite(elapsedDays) ? Math.max(0, elapsedDays) : 0;
  if (delta === 0) return 1;
  return clamp(Math.pow(2, -delta / h), 0, 1);
}

/**
 * 根据一次作答结果更新记忆半衰期（天）。
 * @param {number} halfLifeDays 当前半衰期（天）
 * @param {boolean} isCorrect 是否作答正确
 * @param {Object} [params]
 * @param {number} [params.initHalfLifeDays]
 * @param {number} [params.successMultiplier]
 * @param {number} [params.failMultiplier]
 * @param {number} [params.minHalfLifeDays]
 * @param {number} [params.maxHalfLifeDays]
 * @returns {number}
 */
function updateHalfLife(halfLifeDays, isCorrect, params = {}) {
  const initH =
    typeof params.initHalfLifeDays === 'number'
      ? params.initHalfLifeDays
      : LEARNING_PARAMS.HLR_INIT_HALF_LIFE_DAYS;
  const successMult =
    typeof params.successMultiplier === 'number'
      ? params.successMultiplier
      : LEARNING_PARAMS.HLR_SUCCESS_MULTIPLIER;
  const failMult =
    typeof params.failMultiplier === 'number'
      ? params.failMultiplier
      : LEARNING_PARAMS.HLR_FAIL_MULTIPLIER;
  const minH =
    typeof params.minHalfLifeDays === 'number'
      ? params.minHalfLifeDays
      : LEARNING_PARAMS.HLR_MIN_HALF_LIFE_DAYS;
  const maxH =
    typeof params.maxHalfLifeDays === 'number'
      ? params.maxHalfLifeDays
      : LEARNING_PARAMS.HLR_MAX_HALF_LIFE_DAYS;

  const current =
    Number.isFinite(halfLifeDays) && halfLifeDays > 0 ? halfLifeDays : initH;
  const next = isCorrect ? current * successMult : current * failMult;
  return clamp(next, minH, maxH);
}

/**
 * 计算某个知识点在指定时刻的回忆概率。
 * @param {Partial<KnowledgeMasteryState> | null | undefined} state
 * @param {number} [nowMs]
 * @returns {number}
 */
function computeStateRecall(state, nowMs = Date.now()) {
  if (!state || !state.lastPracticedAt) {
    return 0;
  }
  const elapsedDays = Math.max(0, (nowMs - state.lastPracticedAt) / MS_PER_DAY);
  const h =
    typeof state.halfLifeDays === 'number' && state.halfLifeDays > 0
      ? state.halfLifeDays
      : LEARNING_PARAMS.HLR_INIT_HALF_LIFE_DAYS;
  return computeRecallProbability(h, elapsedDays);
}

/**
 * 判断某个知识点是否到达复习提醒阈值（回忆概率 <= HLR_REVIEW_DUE_THRESHOLD）。
 * @param {Partial<KnowledgeMasteryState> | null | undefined} state
 * @param {number} [nowMs]
 * @param {Object} [params]
 * @param {number} [params.threshold]
 * @returns {boolean}
 */
function isReviewDue(state, nowMs = Date.now(), params = {}) {
  if (!state || !state.lastPracticedAt) {
    return false;
  }
  const threshold =
    typeof params.threshold === 'number'
      ? params.threshold
      : LEARNING_PARAMS.HLR_REVIEW_DUE_THRESHOLD;
  const recall = computeStateRecall(state, nowMs);
  return recall <= threshold;
}

/**
 * 按记忆衰减紧迫度对错题进行排序（优先返回未解决、已到期、回忆概率更低、错误次数更多的错题）。
 * @param {MistakeEntry[]} mistakes
 * @param {Record<string, KnowledgeMasteryState>} masteryMap
 * @param {number} [nowMs]
 * @param {Object} [options]
 * @param {boolean} [options.includeResolved]
 * @returns {MistakeEntry[]}
 */
function sortDueMistakes(
  mistakes,
  masteryMap = {},
  nowMs = Date.now(),
  options = {}
) {
  if (!Array.isArray(mistakes) || mistakes.length === 0) {
    return [];
  }
  const includeResolved = Boolean(options.includeResolved);
  const filtered = includeResolved
    ? mistakes.slice()
    : mistakes.filter((m) => !m.resolved);

  const scored = filtered.map((entry) => {
    const mastery = masteryMap ? masteryMap[entry.knowledgePointId] : undefined;
    const hasMastery = Boolean(mastery && mastery.lastPracticedAt);
    const recall = hasMastery ? computeStateRecall(mastery, nowMs) : 0;
    const due = hasMastery
      ? recall <= LEARNING_PARAMS.HLR_REVIEW_DUE_THRESHOLD
      : true;
    return { entry, recall, due };
  });

  scored.sort((a, b) => {
    // 未解决优先于已解决
    if (Boolean(a.entry.resolved) !== Boolean(b.entry.resolved)) {
      return a.entry.resolved ? 1 : -1;
    }
    // 已到复习期的优先
    if (a.due !== b.due) {
      return a.due ? -1 : 1;
    }
    // 回忆概率更低（遗忘风险更高）优先
    if (Math.abs(a.recall - b.recall) > 1e-9) {
      return a.recall - b.recall;
    }
    // 错误次数多的优先
    if ((b.entry.wrongCount || 0) !== (a.entry.wrongCount || 0)) {
      return (b.entry.wrongCount || 0) - (a.entry.wrongCount || 0);
    }
    // 最近出错的优先
    return (b.entry.lastWrongAt || 0) - (a.entry.lastWrongAt || 0);
  });

  return scored.map((item) => item.entry);
}

module.exports = {
  MS_PER_DAY,
  computeRecallProbability,
  updateHalfLife,
  computeStateRecall,
  isReviewDue,
  sortDueMistakes,
};
