/**
 * 反应时 × 正确率四象限诊断 + 小样本非参数统计（Median/IQR & Wilson 置信区间）
 * 用于支持验收清单②（3~5 名儿童试玩行为诊断，拒绝滥用大样本正态近似）。
 * @module core/learning/diagnostics
 */

const { LEARNING_PARAMS } = require('../../types/constants');

/**
 * @typedef {import('../../types/contracts').QuadrantTag} QuadrantTag
 * @typedef {import('../../types/contracts').AnswerAttemptRecord} AnswerAttemptRecord
 */

/**
 * 将单次作答划分至 RT × Accuracy 四象限。
 * @param {boolean} isCorrect 是否答对
 * @param {number} responseTimeMs 作答反应时（毫秒）
 * @param {number} [fastThresholdMs] 快慢分界阈值（默认 5500ms）
 * @returns {QuadrantTag}
 */
function classifyQuadrant(
  isCorrect,
  responseTimeMs,
  fastThresholdMs = LEARNING_PARAMS.FAST_RT_MS
) {
  const rt = Number.isFinite(responseTimeMs) ? Math.max(0, responseTimeMs) : 0;
  const isFast = rt < fastThresholdMs;
  if (isCorrect) {
    return isFast ? 'FAST_CORRECT' : 'SLOW_CORRECT';
  }
  return isFast ? 'FAST_WRONG' : 'SLOW_WRONG';
}

/**
 * 线性插值分位数（R Type-7 / NumPy 默认算法，稳健支持小样本）。
 * @param {number[]} sortedAsc 已升序排列的有限数组
 * @param {number} p 分位点 [0, 1]
 * @returns {number}
 */
function linearQuantile(sortedAsc, p) {
  const n = sortedAsc.length;
  if (n === 0) return 0;
  if (n === 1) return sortedAsc[0];
  const pos = (n - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sortedAsc[lo];
  const weight = pos - lo;
  return sortedAsc[lo] * (1 - weight) + sortedAsc[hi] * weight;
}

/**
 * 计算小样本中位数（Median）与四分位距（IQR = Q3 - Q1）。
 * @param {number[]} values
 * @returns {{ count: number, median: number, q1: number, q3: number, iqr: number, min: number, max: number }}
 */
function computeMedianAndIQR(values) {
  if (!Array.isArray(values)) {
    return { count: 0, median: 0, q1: 0, q3: 0, iqr: 0, min: 0, max: 0 };
  }
  const clean = values
    .filter((v) => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);

  const count = clean.length;
  if (count === 0) {
    return { count: 0, median: 0, q1: 0, q3: 0, iqr: 0, min: 0, max: 0 };
  }

  const q1 = linearQuantile(clean, 0.25);
  const median = linearQuantile(clean, 0.5);
  const q3 = linearQuantile(clean, 0.75);

  return {
    count,
    median,
    q1,
    q3,
    iqr: q3 - q1,
    min: clean[0],
    max: clean[count - 1],
  };
}

/**
 * 计算小样本二项比例的 Wilson Score 置信区间（适用于 5~10 题或 N=3~5 儿童试玩）。
 * @param {number} successes 成功次数
 * @param {number} total 总次数
 * @param {number} [z] 正态分位数（默认 1.96 对应 95% 置信区间）
 * @returns {{ rate: number, lower: number, upper: number, successes: number, total: number, z: number }}
 */
function computeWilsonInterval(successes, total, z = 1.96) {
  const n = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
  if (n === 0) {
    return { rate: 0, lower: 0, upper: 0, successes: 0, total: 0, z };
  }
  const k = Number.isFinite(successes)
    ? Math.min(n, Math.max(0, successes))
    : 0;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const halfWidth =
    (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denom;

  return {
    rate: p,
    lower: Math.max(0, center - halfWidth),
    upper: Math.min(1, center + halfWidth),
    successes: k,
    total: n,
    z,
  };
}

/**
 * 汇总试玩作答日志，输出验收清单②所需诊断指标。
 * @param {AnswerAttemptRecord[]} attempts
 */
function summarizePlaytestTelemetry(attempts) {
  const list = Array.isArray(attempts) ? attempts : [];
  /** @type {Record<QuadrantTag, number>} */
  const quadrantCounts = {
    FAST_CORRECT: 0,
    SLOW_CORRECT: 0,
    FAST_WRONG: 0,
    SLOW_WRONG: 0,
  };
  /** @type {Record<string, number>} */
  const misconceptionFreq = {};
  /** @type {number[]} */
  const responseTimes = [];

  let correctCount = 0;
  let firstTryTotal = 0;
  let firstTryCorrectCount = 0;

  for (let i = 0; i < list.length; i += 1) {
    const rec = list[i];
    if (!rec) continue;

    const rt = Number.isFinite(rec.responseTimeMs) ? rec.responseTimeMs : 0;
    responseTimes.push(rt);

    const q = rec.quadrant || classifyQuadrant(Boolean(rec.isCorrect), rt);
    if (Object.prototype.hasOwnProperty.call(quadrantCounts, q)) {
      quadrantCounts[q] += 1;
    }

    if (rec.isCorrect) {
      correctCount += 1;
    } else if (rec.misconceptionTag) {
      misconceptionFreq[rec.misconceptionTag] =
        (misconceptionFreq[rec.misconceptionTag] || 0) + 1;
    }

    if (rec.attemptCountOnQuestion === 1) {
      firstTryTotal += 1;
      if (rec.isCorrect) {
        firstTryCorrectCount += 1;
      }
    }
  }

  const topMisconceptions = Object.keys(misconceptionFreq)
    .map((tag) => ({ misconceptionTag: tag, count: misconceptionFreq[tag] }))
    .sort((a, b) => b.count - a.count || a.misconceptionTag.localeCompare(b.misconceptionTag));

  const totalAttempts = list.length;

  return {
    totalAttempts,
    correctCount,
    firstTryTotal,
    firstTryCorrectCount,
    accuracyWilson: computeWilsonInterval(correctCount, totalAttempts),
    firstTryAccuracyWilson: computeWilsonInterval(
      firstTryCorrectCount,
      firstTryTotal
    ),
    rapidGuessWilson: computeWilsonInterval(
      quadrantCounts.FAST_WRONG,
      totalAttempts
    ),
    responseTimeStats: computeMedianAndIQR(responseTimes),
    quadrantCounts,
    topMisconceptions,
  };
}

module.exports = {
  classifyQuadrant,
  computeMedianAndIQR,
  computeWilsonInterval,
  summarizePlaytestTelemetry,
};
