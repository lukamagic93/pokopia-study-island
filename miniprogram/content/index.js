/**
 * 学科内容注册表（Content Registry）
 *
 * 加载各学科的扩展任务，并保留 seed.js 中旧关的 missionId 查询能力。
 *
 * @module content/index
 */

const { DEFAULT_GRADE, MISSION_SUBJECTS } = require('../types/constants');
const { SEED_MISSIONS } = require('./seed');
const sciencePack = require('./science.pack');
const grade4Packs = require('./grade4');
const { PINYIN_DRILL_PACKS: SEED_PINYIN_DRILLS } = require('./pinyin.seed');

function loadMergedPinyinDrillPacks() {
  const merged = [];
  const seenIds = new Set();
  const pushList = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach((pack) => {
      if (pack && pack.id && Array.isArray(pack.items) && pack.items.length > 0 && !seenIds.has(pack.id)) {
        seenIds.add(pack.id);
        merged.push(pack);
      }
    });
  };
  pushList(SEED_PINYIN_DRILLS);
  try {
    // @ts-ignore 可选拼音扩展题包
    const extraPinyin = require('./pinyin.pack.js');
    pushList(Array.isArray(extraPinyin) ? extraPinyin : extraPinyin && extraPinyin.drills);
  } catch (_err) {
    // 扩展包不存在时回落种子包
  }
  return merged;
}

const PINYIN_DRILL_PACKS = loadMergedPinyinDrillPacks();

function getPinyinDrillPacks() {
  return cloneContent(PINYIN_DRILL_PACKS);
}

function getPinyinDrillById(drillId) {
  const found = PINYIN_DRILL_PACKS.find((p) => p.id === drillId);
  return found ? cloneContent(found) : null;
}

function getAllPinyinItems() {
  const all = [];
  PINYIN_DRILL_PACKS.forEach((pack) => {
    pack.items.forEach((item) => all.push(item));
  });
  return cloneContent(all);
}

/**
 * @typedef {import('../types/contracts').DailyMissionPack} DailyMissionPack
 * @typedef {import('../types/contracts').QuestionItem} QuestionItem
 * @typedef {import('../types/contracts').SubjectId} SubjectId
 */

/**
 * 深拷贝内容对象，避免外部修改污染缓存题包。
 * @template T
 * @param {T} data
 * @returns {T}
 */
function cloneContent(data) {
  return JSON.parse(JSON.stringify(data));
}

/**
 * 将外部题包模块导出的多种可能形态统一规范为 DailyMissionPack[]。
 * 支持：单个 DailyMissionPack、DailyMissionPack[]、{ missions: [...] }、{ defaultMission, missions }。
 * @param {any} exported
 * @param {SubjectId} subject
 * @returns {DailyMissionPack[]}
 */
function normalizePackExport(exported, subject) {
  if (!exported) return [];
  /** @type {any[]} */
  let list = [];
  if (Array.isArray(exported)) {
    list = exported;
  } else if (Array.isArray(exported.missions)) {
    list = exported.missions;
  } else if (exported.missionId && Array.isArray(exported.questions)) {
    list = [exported];
  } else if (
    exported.defaultMission &&
    exported.defaultMission.missionId &&
    Array.isArray(exported.defaultMission.questions)
  ) {
    list = [exported.defaultMission];
  }

  return list.filter(
    (m) =>
      m &&
      typeof m.missionId === 'string' &&
      m.subject === subject &&
      Array.isArray(m.questions) &&
      m.questions.length > 0
  );
}

/**
 * 静态路径尝试加载可选正式题包（兼容微信小程序打包器静态 require 分析）。
 * @param {SubjectId} subject
 * @returns {DailyMissionPack[]}
 */
function tryLoadExternalPack(subject) {
  if (subject === 'science') return normalizePackExport(sciencePack, subject);
  try {
    if (subject === 'chinese') {
      // @ts-ignore 可选覆盖包，未交付时回落 seed
      return normalizePackExport(require('./chinese.pack.js'), 'chinese');
    }
    if (subject === 'math') {
      // @ts-ignore 可选覆盖包，未交付时回落 seed
      return normalizePackExport(require('./math.pack.js'), 'math');
    }
    if (subject === 'english') {
      // @ts-ignore 可选覆盖包，未交付时回落 seed
      return normalizePackExport(require('./english.pack.js'), 'english');
    }
  } catch (_err) {
    // 正式题包尚未放入时安静回落到 seed.js
  }
  return [];
}

/**
 * 根据日期字符串确定性计算索引（若同一学科有多套日常题包时自动按日期轮换）。
 * @param {string | undefined} dateStr
 * @param {number} count
 * @returns {number}
 */
function pickIndexByDate(dateStr, count) {
  if (count <= 1 || !dateStr || typeof dateStr !== 'string') {
    return 0;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return 0;
  const utcDay = Math.floor(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) /
      (24 * 60 * 60 * 1000)
  );
  return ((utcDay % count) + count) % count;
}

/**
 * 构建当前可用题库快照（支持测试或运行期动态覆盖）。
 * @param {Partial<Record<SubjectId, DailyMissionPack[]>>} [overrides]
 * @param {import('../types/contracts').GradeId} [gradeId]
 */
function createContentRegistry(overrides = {}, gradeId = DEFAULT_GRADE) {
  if (gradeId !== 'grade2' && gradeId !== 'grade4') throw new RangeError('Invalid grade: ' + gradeId);
  const isGrade2 = gradeId === 'grade2';
  /** @type {Partial<Record<SubjectId, DailyMissionPack[]>>} */
  const activeBySubject = {};

  /** @type {Map<string, DailyMissionPack>} */
  const missionIndex = new Map();

  // 先注册 seed 以便旧关 missionId 始终可查
  MISSION_SUBJECTS.forEach((subj) => {
    const seedPack = SEED_MISSIONS[subj];
    if (isGrade2 && seedPack) {
      missionIndex.set(seedPack.missionId, seedPack);
    }
  });

  // 再加载覆盖或外部正式题包
  MISSION_SUBJECTS.forEach((subj) => {
    const injected = overrides[subj];
    const external =
      Array.isArray(injected) && injected.length > 0
        ? injected
        : isGrade2 ? tryLoadExternalPack(subj) : grade4Packs[subj];

    if (external.length > 0) {
      activeBySubject[subj] = external;
      external.forEach((m) => missionIndex.set(m.missionId, m));
    } else if (isGrade2 && SEED_MISSIONS[subj]) {
      activeBySubject[subj] = [SEED_MISSIONS[subj]];
    }
  });

  /**
   * 获取指定学科在某日的任务包。
   * @param {SubjectId} subject
   * @param {string} [dateStr]
   * @returns {DailyMissionPack}
   */
  function getTodayMission(subject, dateStr) {
    const list = activeBySubject[subject];
    if (!list || list.length === 0) {
      throw new Error(`No mission pack registered for subject: ${subject}`);
    }
    const idx = pickIndexByDate(dateStr, list.length);
    return cloneContent(list[idx]);
  }

  /**
   * 按 missionId 精确查找任务包（支持跨天旧关恢复）。
   * @param {string} missionId
   * @returns {DailyMissionPack | null}
   */
  function getMissionById(missionId) {
    if (!missionId) return null;
    const found = missionIndex.get(missionId);
    return found ? cloneContent(found) : null;
  }

  /**
   * 在指定学科的所有任务（含示范题与语文阅读理解题）中按 questionId 查找题目。
   * @param {SubjectId} subject
   * @param {string} questionId
   * @returns {QuestionItem | null}
   */
  function getQuestionById(subject, questionId) {
    if (!questionId) return null;
    /** @type {DailyMissionPack[]} */
    const candidates = [];
    missionIndex.forEach((m) => {
      if (m.subject === subject) {
        candidates.push(m);
      }
    });

    for (let i = 0; i < candidates.length; i += 1) {
      const m = candidates[i];
      if (m.demoQuestion && m.demoQuestion.id === questionId) {
        return cloneContent(m.demoQuestion);
      }
      if (Array.isArray(m.questions)) {
        const hit = m.questions.find((q) => q.id === questionId);
        if (hit) return cloneContent(hit);
      }
      if (
        m.chineseReading &&
        m.chineseReading.story &&
        m.chineseReading.story.comprehensionQuestion &&
        m.chineseReading.story.comprehensionQuestion.id === questionId
      ) {
        return cloneContent(m.chineseReading.story.comprehensionQuestion);
      }
    }
    return null;
  }

  /**
   * 列出指定学科当前激活的全部任务包。
   * @param {SubjectId} subject
   * @returns {DailyMissionPack[]}
   */
  function listMissions(subject) {
    return (activeBySubject[subject] || []).map((m) => cloneContent(m));
  }

  return {
    getTodayMission,
    getMissionById,
    getQuestionById,
    listMissions,
  };
}

const registries = {
  grade2: createContentRegistry(),
  grade4: createContentRegistry({}, 'grade4'),
};

function getContentForGrade(gradeId = DEFAULT_GRADE) {
  if (gradeId !== 'grade2' && gradeId !== 'grade4') throw new RangeError('Invalid grade: ' + gradeId);
  return registries[gradeId];
}

// ID-based entry points also resolve existing grade-4 references in the web and mini program UIs.
function getGradeForContentId(id) {
  return typeof id === 'string' && id.startsWith('g4_') ? 'grade4' : DEFAULT_GRADE;
}

module.exports = {
  createContentRegistry,
  getContentForGrade,
  getGradeForContentId,
  getTodayMission: (subject, dateStr, gradeId) => getContentForGrade(gradeId).getTodayMission(subject, dateStr),
  getMissionById: (id, gradeId = getGradeForContentId(id)) => getContentForGrade(gradeId).getMissionById(id),
  getQuestionById: (subject, id, gradeId = getGradeForContentId(id)) => getContentForGrade(gradeId).getQuestionById(subject, id),
  listMissions: (subject, gradeId) => getContentForGrade(gradeId).listMissions(subject),
  PINYIN_DRILL_PACKS,
  getPinyinDrillPacks,
  getPinyinDrillById,
  getAllPinyinItems,
};
