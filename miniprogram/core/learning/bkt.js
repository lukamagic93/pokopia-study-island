/**
 * Bayesian Knowledge Tracing (BKT) 贝叶斯知识追踪引擎
 * 参考标准 Corbett & Anderson (1995) 模型，使用冻结参数 LEARNING_PARAMS。
 * @module core/learning/bkt
 */

const { LEARNING_PARAMS } = require('../../types/constants');

/**
 * @typedef {import('../../types/contracts').KnowledgeMasteryState} KnowledgeMasteryState
 * @typedef {import('../../types/contracts').SubjectId} SubjectId
 */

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
 * 创建知识点的初始掌握状态。
 * @param {Object} args
 * @param {string} args.knowledgePointId
 * @param {string} args.knowledgePointName
 * @param {SubjectId} args.subject
 * @param {number} [args.nowMs]
 * @returns {KnowledgeMasteryState}
 */
function createInitialMasteryState({
  knowledgePointId,
  knowledgePointName,
  subject,
  nowMs = 0,
}) {
  return {
    knowledgePointId,
    knowledgePointName,
    subject,
    pMastery: LEARNING_PARAMS.BKT_P_L0,
    halfLifeDays: LEARNING_PARAMS.HLR_INIT_HALF_LIFE_DAYS,
    lastPracticedAt: nowMs,
    totalCorrect: 0,
    totalWrong: 0,
  };
}

/**
 * 执行一次 BKT 后验更新 + 学习转移更新（纯函数，不修改入参）。
 *
 * 设先验掌握概率为 pL：
 * - 答对时：p(L|correct) = pL*(1 - pS) / (pL*(1 - pS) + (1 - pL)*pG)
 * - 答错时：p(L|wrong)   = pL*pS       / (pL*pS + (1 - pL)*(1 - pG))
 * - 学习转移：pL_next = p(L|obs) + (1 - p(L|obs)) * pT
 *
 * @template {Partial<KnowledgeMasteryState>} T
 * @param {T | null | undefined} state 当前知识点状态（若为空则从 BKT_P_L0 初始化）
 * @param {boolean} isCorrect 本次作答是否正确
 * @param {Object} [params] 可选覆盖参数
 * @param {number} [params.pL0]
 * @param {number} [params.pT]
 * @param {number} [params.pS]
 * @param {number} [params.pG]
 * @returns {T & { pMastery: number, totalCorrect: number, totalWrong: number }}
 */
function updateBktMastery(state, isCorrect, params = {}) {
  const pL0 =
    typeof params.pL0 === 'number' ? params.pL0 : LEARNING_PARAMS.BKT_P_L0;
  const pT =
    typeof params.pT === 'number' ? params.pT : LEARNING_PARAMS.BKT_P_T;
  const pS =
    typeof params.pS === 'number' ? params.pS : LEARNING_PARAMS.BKT_P_S;
  const pG =
    typeof params.pG === 'number' ? params.pG : LEARNING_PARAMS.BKT_P_G;

  const base = state && typeof state === 'object' ? state : {};
  const prior = clamp(
    typeof base.pMastery === 'number' ? base.pMastery : pL0,
    0,
    1
  );

  let posterior;
  if (isCorrect) {
    const num = prior * (1 - pS);
    const den = num + (1 - prior) * pG;
    posterior = den > 0 ? num / den : prior;
  } else {
    const num = prior * pS;
    const den = num + (1 - prior) * (1 - pG);
    posterior = den > 0 ? num / den : prior;
  }

  const nextMastery = clamp(posterior + (1 - posterior) * pT, 0, 1);
  const prevCorrect =
    typeof base.totalCorrect === 'number' ? base.totalCorrect : 0;
  const prevWrong = typeof base.totalWrong === 'number' ? base.totalWrong : 0;

  return /** @type {any} */ ({
    ...base,
    pMastery: nextMastery,
    totalCorrect: prevCorrect + (isCorrect ? 1 : 0),
    totalWrong: prevWrong + (isCorrect ? 0 : 1),
  });
}

/**
 * 判断掌握概率是否达到掌握阈值（默认 0.85）。
 * @param {number} pMastery
 * @param {number} [threshold]
 * @returns {boolean}
 */
function isMastered(pMastery, threshold = LEARNING_PARAMS.BKT_MASTERY_THRESHOLD) {
  if (!Number.isFinite(pMastery)) return false;
  return pMastery >= threshold;
}

module.exports = {
  createInitialMasteryState,
  updateBktMastery,
  isMastered,
};
