/**
 * 多学科独立状态持久化工作台 Store（Workspace Store）
 *
 * 核心能力：
 * - 语文、数学、英语、科学任务各自维护进度
 * - 精确题号级断点续关（如数学第 6 题 index=5），抗切科、抗重启、抗跨天
 * - 跨天保留未完结旧关（legacy 槽位）并同步暴露今日新任务入口（active 槽位）
 * - 集成 BKT 掌握度追踪、HLR 遗忘曲线错题调度、幂等里程碑奖励与换装系统
 *
 * @module core/store/workspaceStore
 */

const {
  SUBJECT_META,
  DEFAULT_GRADE,
  GRADES,
  MISSION_SUBJECTS: ORDERED_SUBJECTS,
  SUBJECTS,
  LEARNING_PARAMS,
  MILESTONE_REWARDS,
  GEAR_CATALOG,
  CHARACTER_CATALOG,
} = require('../../types/constants');
const {
  createWxStorageAdapter,
  safeClone,
} = require('../storage/storageAdapter');
const {
  createInitialMasteryState,
  updateBktMastery,
  isMastered,
} = require('../learning/bkt');
const {
  updateHalfLife,
  isReviewDue,
  sortDueMistakes,
} = require('../learning/hlr');
const { summarizePlaytestTelemetry } = require('../learning/diagnostics');
const {
  createDefaultProfile,
  ensureDefaultPlayableCharacters,
  claimMilestoneReward,
  unlockGear: ledgerUnlockGear,
  equipGear: ledgerEquipGear,
  setActiveCharacter: ledgerSetActiveCharacter,
  setSoundMuted,
} = require('../economy/rewardLedger');
const defaultContentProvider = require('../../content/index');
const { PINYIN_DRILL_PACKS, getContentForGrade, getGradeForContentId } = defaultContentProvider;

/**
 * @typedef {import('../../types/contracts').GradeId} GradeId
 * @typedef {import('../../types/contracts').SubjectId} SubjectId
 * @typedef {import('../../types/contracts').SubjectCardStatus} SubjectCardStatus
 * @typedef {import('../../types/contracts').SubjectHomeCardSummary} SubjectHomeCardSummary
 * @typedef {import('../../types/contracts').DailyMissionPack} DailyMissionPack
 * @typedef {import('../../types/contracts').QuestionItem} QuestionItem
 * @typedef {import('../../types/contracts').CombatSessionSnapshot} CombatSessionSnapshot
 * @typedef {import('../../types/contracts').AnswerAttemptRecord} AnswerAttemptRecord
 * @typedef {import('../../types/contracts').KnowledgeMasteryState} KnowledgeMasteryState
 * @typedef {import('../../types/contracts').MistakeEntry} MistakeEntry
 * @typedef {import('../../types/contracts').PlayerProfileState} PlayerProfileState
 * @typedef {import('../../types/contracts').SettlementReport} SettlementReport
 * @typedef {import('../storage/storageAdapter').StorageAdapter} StorageAdapter
 */

/** @type {SubjectId[]} */
const ALL_VALID_SUBJECTS = [...ORDERED_SUBJECTS, SUBJECTS.PINYIN];

const STORAGE_KEYS = Object.freeze({
  PROFILE: 'block_agent_v1_profile',
  ACTIVE_GRADE: 'block_agent_active_grade',
  SESSIONS: 'block_agent_v1_sessions',
  MASTERY: 'block_agent_v1_mastery',
  MISTAKES: 'block_agent_v1_mistakes',
  HISTORY: 'block_agent_v1_history',
  ATTEMPTS: 'block_agent_v1_attempts',
  META: 'block_agent_v1_meta',
  PINYIN: 'block_agent_v2_pinyin',
});

/**
 * 将时间戳转为本地 YYYY-MM-DD。
 * @param {number} ms
 * @returns {string}
 */
function formatDateStr(ms) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 判断某个未完成会话是否已有实际推进进度。
 * @param {CombatSessionSnapshot | null | undefined} snap
 * @returns {boolean}
 */
function hasSessionProgress(snap) {
  if (!snap) return false;
  return (
    snap.currentQuestionIndex > 0 ||
    (Array.isArray(snap.answeredQuestionIds) &&
      snap.answeredQuestionIds.length > 0)
  );
}

/**
 * 创建空的学科会话双槽位结构。
 * @returns {Record<SubjectId, { active: CombatSessionSnapshot | null, legacy: CombatSessionSnapshot | null }>}
 */
function createEmptySessionsMap() {
  return {
    chinese: { active: null, legacy: null },
    math: { active: null, legacy: null },
    english: { active: null, legacy: null },
    science: { active: null, legacy: null },
  };
}

/**
 * 创建空的学科错题本结构。
 * @returns {Record<SubjectId, MistakeEntry[]>}
 */
function createEmptyMistakesMap() {
  return {
    chinese: [],
    math: [],
    english: [],
    science: [],
  };
}

/**
 * 创建多学科工作台 Store 实例。
 * @param {Object} [options]
 * @param {StorageAdapter} [options.storage]
 * @param {() => number} [options.clock]
 * @param {{ getTodayMission: (subject: SubjectId, dateStr?: string) => DailyMissionPack, getMissionById: (missionId: string) => DailyMissionPack | null, getQuestionById?: (subject: SubjectId, questionId: string) => QuestionItem | null }} [options.contentProvider]
 */
function createWorkspaceStore(options = {}) {
  const storage = options.storage || createWxStorageAdapter();
  const clock = typeof options.clock === 'function' ? options.clock : () => Date.now();
  const grade2Content = options.contentProvider || getContentForGrade(DEFAULT_GRADE);

  /** @type {GradeId} */
  let activeGrade = storage.get(STORAGE_KEYS.ACTIVE_GRADE, DEFAULT_GRADE) === 'grade4'
    ? 'grade4'
    : DEFAULT_GRADE;
  let contentProvider;
  let sessions;
  let masteryMap;
  let mistakesBySubject;
  let history;
  let allAttempts;
  let meta;

  let profile = loadProfile();
  let pinyinState = loadPinyinState();
  loadGradeState();

  function gradeKey(key, gradeId = activeGrade) {
    // Keep original keys as the grade-2 namespace so existing data needs no migration.
    return gradeId === DEFAULT_GRADE ? key : `${key}_${gradeId}`;
  }

  function loadGradeState() {
    contentProvider = activeGrade === DEFAULT_GRADE ? grade2Content : getContentForGrade(activeGrade);
    sessions = loadSessions();
    masteryMap = storage.get(gradeKey(STORAGE_KEYS.MASTERY), {}) || {};
    mistakesBySubject = loadMistakes();
    history = storage.get(gradeKey(STORAGE_KEYS.HISTORY), []) || [];
    allAttempts = storage.get(gradeKey(STORAGE_KEYS.ATTEMPTS), []) || [];
    meta = loadMeta();
  }

  function getAvailableGrades() {
    return safeClone(Object.values(GRADES));
  }

  function getActiveGrade() {
    return activeGrade;
  }

  function getSubjectsForGrade(gradeId = activeGrade) {
    return Object.prototype.hasOwnProperty.call(GRADES, gradeId) ? [...GRADES[gradeId].subjects] : [];
  }

  /** @param {GradeId} gradeId */
  function setActiveGrade(gradeId) {
    if (!Object.prototype.hasOwnProperty.call(GRADES, gradeId)) throw new RangeError('Invalid grade: ' + gradeId);
    if (gradeId !== activeGrade) {
      if (storage.set(STORAGE_KEYS.ACTIVE_GRADE, gradeId) === false) {
        throw new Error('Could not save active grade');
      }
      activeGrade = gradeId;
      loadGradeState();
    }
    return activeGrade;
  }

  function assertContentGrade(id) {
    if (getGradeForContentId(id) !== activeGrade) {
      throw new RangeError(`Content ${id} is not available in ${activeGrade}`);
    }
  }

  function getTodayMission(subject, todayStr) {
    assertSubject(subject);
    return contentProvider.getTodayMission(subject, resolveTodayStr(todayStr));
  }

  function loadProfile() {
    const saved = storage.get(STORAGE_KEYS.PROFILE, null);
    if (!saved || typeof saved !== 'object') {
      const init = createDefaultProfile();
      storage.set(STORAGE_KEYS.PROFILE, init);
      return init;
    }
    const defaults = createDefaultProfile();
    const migratedUnlocked = ensureDefaultPlayableCharacters(
      saved.unlockedCharacters,
      CHARACTER_CATALOG
    );
    const activeCharDef = CHARACTER_CATALOG.find(
      (c) => c && c.id === saved.activeCharacter && c.playable
    );
    const normalized = {
      ...defaults,
      ...saved,
      activeCharacter: activeCharDef ? activeCharDef.id : 'duck',
      unlockedCharacters: migratedUnlocked,
      equippedGear: {
        ...defaults.equippedGear,
        ...(saved.equippedGear || {}),
      },
      unlockedGearIds: Array.isArray(saved.unlockedGearIds)
        ? saved.unlockedGearIds
        : defaults.unlockedGearIds,
      claimedMilestoneIds: Array.isArray(saved.claimedMilestoneIds)
        ? saved.claimedMilestoneIds
        : [],
    };
    const needsPersist =
      !Array.isArray(saved.unlockedCharacters) ||
      !saved.unlockedCharacters.includes('capybara') ||
      normalized.activeCharacter !== saved.activeCharacter;
    if (needsPersist) {
      storage.set(STORAGE_KEYS.PROFILE, normalized);
    }
    return normalized;
  }

  function loadSessions() {
    const saved = storage.get(gradeKey(STORAGE_KEYS.SESSIONS), null);
    const base = createEmptySessionsMap();
    if (!saved || typeof saved !== 'object') {
      return base;
    }
    ORDERED_SUBJECTS.forEach((subj) => {
      if (saved[subj] && typeof saved[subj] === 'object') {
        base[subj] = {
          active: saved[subj].active || null,
          legacy: saved[subj].legacy || null,
        };
      }
    });
    return base;
  }

  function loadMistakes() {
    const saved = storage.get(gradeKey(STORAGE_KEYS.MISTAKES), null);
    const base = createEmptyMistakesMap();
    if (!saved || typeof saved !== 'object') {
      return base;
    }
    ORDERED_SUBJECTS.forEach((subj) => {
      if (Array.isArray(saved[subj])) {
        base[subj] = saved[subj];
      }
    });
    return base;
  }

  function loadMeta() {
    const saved = storage.get(gradeKey(STORAGE_KEYS.META), null);
    const base = {
      demoSeenBySubject: {
        chinese: false,
        math: false,
        english: false,
        science: false,
      },
    };
    if (saved && saved.demoSeenBySubject) {
      ORDERED_SUBJECTS.forEach((subj) => {
        base.demoSeenBySubject[subj] = Boolean(saved.demoSeenBySubject[subj]);
      });
    }
    return base;
  }

  function loadPinyinState() {
    const saved = storage.get(STORAGE_KEYS.PINYIN, null);
    if (!saved || typeof saved !== 'object') {
      return {
        wordStats: {},
        completedDrillIds: [],
        weakCategoryCounts: {},
      };
    }
    return {
      wordStats:
        saved.wordStats && typeof saved.wordStats === 'object'
          ? saved.wordStats
          : {},
      completedDrillIds: Array.isArray(saved.completedDrillIds)
        ? saved.completedDrillIds.slice()
        : [],
      weakCategoryCounts:
        saved.weakCategoryCounts && typeof saved.weakCategoryCounts === 'object'
          ? saved.weakCategoryCounts
          : {},
    };
  }

  function persistProfile() {
    storage.set(STORAGE_KEYS.PROFILE, profile);
  }

  function persistSessions() {
    storage.set(gradeKey(STORAGE_KEYS.SESSIONS), sessions);
  }

  function persistMastery() {
    storage.set(gradeKey(STORAGE_KEYS.MASTERY), masteryMap);
  }

  function persistMistakes() {
    storage.set(gradeKey(STORAGE_KEYS.MISTAKES), mistakesBySubject);
  }

  function persistHistory() {
    storage.set(gradeKey(STORAGE_KEYS.HISTORY), history);
  }

  function persistAttempts() {
    storage.set(gradeKey(STORAGE_KEYS.ATTEMPTS), allAttempts);
  }

  function persistMeta() {
    storage.set(gradeKey(STORAGE_KEYS.META), meta);
  }

  function persistPinyinState() {
    storage.set(STORAGE_KEYS.PINYIN, pinyinState);
  }

  /**
   * 校验学科 ID。
   * @param {SubjectId} subject
   */
  function assertSubject(subject) {
    if (!ORDERED_SUBJECTS.includes(subject)) {
      throw new Error(`Invalid subject: ${subject}`);
    }
  }

  /**
   * 解析今日日期字符串。
   * @param {string} [todayStr]
   * @returns {string}
   */
  function resolveTodayStr(todayStr) {
    return todayStr && typeof todayStr === 'string'
      ? todayStr
      : formatDateStr(clock());
  }

  /**
   * 跨天无损归档检查：
   * 若 active 会话属于过去日期：
   * - 未完结且已有进度 -> 升格存入 legacy 槽位（绝不覆盖/丢失断点），释放 active 供今日任务使用
   * - 已完结或零进度 -> 释放 active 供今日任务使用
   * @param {SubjectId} subject
   * @param {string} todayStr
   */
  function rolloverSubject(subject, todayStr) {
    const slot = sessions[subject];
    let changed = false;

    if (slot.active && slot.active.taskDate !== todayStr) {
      if (!slot.active.isFinished && hasSessionProgress(slot.active)) {
        const promoted = safeClone(slot.active);
        promoted.isLegacyUnfinished = true;
        // 仅在没有旧关、旧关已完成或当前待归档会话更新时更新 legacy
        if (
          !slot.legacy ||
          slot.legacy.isFinished ||
          (promoted.updatedAt || 0) >= (slot.legacy.updatedAt || 0)
        ) {
          slot.legacy = promoted;
        }
      }
      slot.active = null;
      changed = true;
    }

    if (slot.legacy && slot.legacy.isFinished) {
      slot.legacy = null;
      changed = true;
    }

    if (changed) {
      persistSessions();
    }
  }

  /**
   * 构造全新会话快照。
   * @param {SubjectId} subject
   * @param {DailyMissionPack} mission
   * @param {string} taskDate
   * @param {boolean} demoCompleted
   * @returns {CombatSessionSnapshot}
   */
  function createFreshSnapshot(subject, mission, taskDate, demoCompleted) {
    const now = clock();
    return {
      sessionId: `${subject}_${mission.missionId}_${taskDate}_${now}`,
      subject,
      missionId: mission.missionId,
      taskDate,
      currentQuestionIndex: 0,
      currentSegment: 1,
      completedSegments: [],
      answeredQuestionIds: [],
      wrongCountByQuestion: {},
      attempts: [],
      demoCompleted: Boolean(demoCompleted),
      isFinished: false,
      isLegacyUnfinished: false,
      updatedAt: now,
    };
  }

  /**
   * 统计某学科到期需要复习的知识点数量。
   * @param {SubjectId} subject
   * @param {number} nowMs
   * @returns {number}
   */
  function countDueReviews(subject, nowMs) {
    let count = 0;
    Object.keys(masteryMap).forEach((kpId) => {
      const st = masteryMap[kpId];
      if (st && st.subject === subject && isReviewDue(st, nowMs)) {
        count += 1;
      }
    });
    return count;
  }

  /**
   * 获取首页的学科工作台卡片摘要。
   * @param {string} [todayStr]
   * @returns {SubjectHomeCardSummary[]}
   */
  function getHomeCards(todayStr) {
    const dateKey = resolveTodayStr(todayStr);
    const nowMs = clock();

    return ORDERED_SUBJECTS.map((subject) => {
      rolloverSubject(subject, dateKey);

      const subjectMeta = SUBJECT_META[subject];
      const todayMission = contentProvider.getTodayMission(subject, dateKey);
      const slot = sessions[subject];
      const active = slot.active;
      const legacy = slot.legacy;

      const totalQuestions = todayMission.questions.length;
      const dueReviewCount = countDueReviews(subject, nowMs);
      const unresolvedMistakes = (mistakesBySubject[subject] || []).filter(
        (m) => !m.resolved
      );

      /** @type {SubjectCardStatus} */
      let status = 'start';
      let primaryActionLabel = '开始闯关';
      let progressCurrent = 0;

      if (active && active.taskDate === dateKey) {
        progressCurrent = Math.min(
          active.answeredQuestionIds.length,
          totalQuestions
        );
        if (active.isFinished) {
          if (dueReviewCount > 0) {
            status = 'review';
            primaryActionLabel = '复习巩固';
          } else {
            status = 'completed';
            primaryActionLabel = '再玩复习';
          }
        } else if (hasSessionProgress(active)) {
          status = 'continue';
          primaryActionLabel = `继续第${active.currentQuestionIndex + 1}题`;
        } else {
          status = 'start';
          primaryActionLabel = '开始闯关';
        }
      }

      const hasLegacySession = Boolean(legacy && !legacy.isFinished);
      /** @type {SubjectHomeCardSummary} */
      const card = {
        subject,
        displayName: subjectMeta.displayName,
        worldName: subjectMeta.worldName,
        todayMissionId: todayMission.missionId,
        todayTitle: todayMission.title,
        status,
        primaryActionLabel,
        progressCurrent,
        progressTotal: totalQuestions,
        dueReviewCount,
        mistakeCount: unresolvedMistakes.length,
        hasLegacySession,
        hasIndependentReading: Boolean(subjectMeta.hasIndependentReading),
      };

      if (hasLegacySession && legacy) {
        const legacyMission =
          contentProvider.getMissionById(legacy.missionId) || todayMission;
        card.legacySessionSummary = {
          taskDate: legacy.taskDate,
          missionId: legacy.missionId,
          resumeQuestionNumber: Math.min(
            legacy.currentQuestionIndex + 1,
            legacyMission.questions.length
          ),
          totalQuestions: legacyMission.questions.length,
        };
      }

      return card;
    });
  }

  /**
   * 开始或恢复某学科闯关任务：
   * - mode='today': 恢复今日未完结断点，或开启今日新关（绝不覆盖跨天 legacy 旧关）
   * - mode='legacy': 精确恢复跨天旧关断点（如数学昨天做到第 6 题）
   * - mode='replay': 重玩已完成关卡（保留历史奖励锁，重玩不重复发奖）
   *
   * @param {SubjectId} subject
   * @param {Object} [opts]
   * @param {'today' | 'legacy' | 'replay'} [opts.mode]
   * @param {string} [opts.todayStr]
   * @returns {{ mission: DailyMissionPack, snapshot: CombatSessionSnapshot, mode: 'today' | 'legacy' | 'replay' | 'completed' } | null}
   */
  function startOrResumeMission(subject, opts = {}) {
    assertSubject(subject);
    const mode = opts.mode || 'today';
    const dateKey = resolveTodayStr(opts.todayStr);
    rolloverSubject(subject, dateKey);

    const slot = sessions[subject];

    if (mode === 'legacy') {
      if (!slot.legacy || slot.legacy.isFinished) {
        return null;
      }
      const legacyMission =
        contentProvider.getMissionById(slot.legacy.missionId) ||
        contentProvider.getTodayMission(subject, slot.legacy.taskDate);
      return {
        mission: legacyMission,
        snapshot: safeClone(slot.legacy),
        mode: 'legacy',
      };
    }

    const todayMission = contentProvider.getTodayMission(subject, dateKey);

    if (mode === 'replay') {
      const replaySnap = createFreshSnapshot(
        subject,
        todayMission,
        dateKey,
        true
      );
      slot.active = replaySnap;
      persistSessions();
      return {
        mission: todayMission,
        snapshot: safeClone(replaySnap),
        mode: 'replay',
      };
    }

    // mode === 'today'
    if (slot.active && slot.active.taskDate === dateKey) {
      const activeMission =
        contentProvider.getMissionById(slot.active.missionId) || todayMission;
      if (slot.active.isFinished) {
        return {
          mission: activeMission,
          snapshot: safeClone(slot.active),
          mode: 'completed',
        };
      }
      return {
        mission: activeMission,
        snapshot: safeClone(slot.active),
        mode: 'today',
      };
    }

    const freshSnap = createFreshSnapshot(
      subject,
      todayMission,
      dateKey,
      Boolean(meta.demoSeenBySubject[subject])
    );
    slot.active = freshSnap;
    persistSessions();
    return {
      mission: todayMission,
      snapshot: safeClone(freshSnap),
      mode: 'today',
    };
  }

  /**
   * 随时保存单学科当前断点并安全退出，绝不影响其他学科或跨天独立槽位。
   * @param {SubjectId} subject
   * @param {CombatSessionSnapshot} snapshot
   * @returns {CombatSessionSnapshot}
   */
  function saveAndExit(subject, snapshot) {
    assertSubject(subject);
    if (!snapshot || typeof snapshot !== 'object') {
      throw new Error('saveAndExit requires a valid CombatSessionSnapshot');
    }

    assertContentGrade(snapshot.missionId);
    const saved = safeClone(snapshot);
    saved.subject = subject;
    saved.updatedAt = clock();

    if (saved.demoCompleted && !meta.demoSeenBySubject[subject]) {
      meta.demoSeenBySubject[subject] = true;
      persistMeta();
    }

    const slot = sessions[subject];
    const isLegacyTarget =
      Boolean(saved.isLegacyUnfinished) ||
      Boolean(slot.legacy && slot.legacy.sessionId === saved.sessionId);

    if (isLegacyTarget) {
      if (saved.isFinished) {
        slot.legacy = null;
      } else {
        saved.isLegacyUnfinished = true;
        slot.legacy = saved;
      }
    } else {
      slot.active = saved;
    }

    persistSessions();
    return safeClone(saved);
  }

  /**
   * 记录一次正式作答：更新 BKT 掌握概率、HLR 记忆半衰期与学科错题本，绝不倒扣已有奖励。
   * @param {SubjectId} subject
   * @param {AnswerAttemptRecord} attempt
   * @param {QuestionItem} question
   * @returns {{ mastery: KnowledgeMasteryState, mistakes: MistakeEntry[] }}
   */
  function recordAttempt(subject, attempt, question) {
    assertSubject(subject);
    if (!attempt || !question) {
      throw new Error('recordAttempt requires attempt and question');
    }

    assertContentGrade(question.id);
    const nowMs = attempt.timestamp || clock();
    const kpId = question.knowledgePointId || attempt.knowledgePointId;

    // 1. BKT + HLR 更新
    const prevMastery =
      masteryMap[kpId] ||
      createInitialMasteryState({
        knowledgePointId: kpId,
        knowledgePointName: question.knowledgePointName || kpId,
        subject,
        nowMs,
      });

    const bktUpdated = updateBktMastery(prevMastery, Boolean(attempt.isCorrect));
    const nextHalfLife = updateHalfLife(
      prevMastery.halfLifeDays,
      Boolean(attempt.isCorrect)
    );

    /** @type {KnowledgeMasteryState} */
    const nextMastery = {
      ...bktUpdated,
      knowledgePointId: kpId,
      knowledgePointName:
        question.knowledgePointName || prevMastery.knowledgePointName,
      subject,
      halfLifeDays: nextHalfLife,
      lastPracticedAt: nowMs,
    };
    masteryMap[kpId] = nextMastery;
    persistMastery();

    // 2. 学科错题本更新
    const list = mistakesBySubject[subject] || [];
    const existingIdx = list.findIndex((m) => m.questionId === question.id);

    if (!attempt.isCorrect) {
      if (existingIdx >= 0) {
        const prev = list[existingIdx];
        list[existingIdx] = {
          ...prev,
          lastWrongAt: nowMs,
          wrongCount: (prev.wrongCount || 0) + 1,
          lastMisconceptionTag:
            attempt.misconceptionTag || prev.lastMisconceptionTag,
          resolved: false,
        };
      } else {
        const activeSnap = sessions[subject].active;
        list.push({
          questionId: question.id,
          subject,
          missionId: activeGrade === 'grade4'
            ? question.id.replace(/_(?:q\d+|demo|reading)$/, '')
            : activeSnap ? activeSnap.missionId : '',
          knowledgePointId: kpId,
          lastWrongAt: nowMs,
          wrongCount: 1,
          lastMisconceptionTag: attempt.misconceptionTag,
          resolved: false,
        });
      }
    } else if (existingIdx >= 0 && attempt.attemptCountOnQuestion === 1) {
      // 仅在后续独立首答答对时才标记错题已攻克，保证同题看线索后答对仍可进入复习列表
      list[existingIdx] = {
        ...list[existingIdx],
        resolved: true,
      };
    }

    mistakesBySubject[subject] = list;
    persistMistakes();

    // 3. 记录试玩遥测日志（用于验收清单②诊断）
    allAttempts.push({
      ...safeClone(attempt),
      subject,
    });
    persistAttempts();

    return {
      mastery: safeClone(nextMastery),
      mistakes: getMistakes(subject),
    };
  }

  /**
   * 执行分段驿站结算（如数学第 5 题）或全关结算，发放幂等里程碑奖励并落盘历史记录。
   * @param {SubjectId} subject
   * @param {CombatSessionSnapshot} snapshot
   * @param {DailyMissionPack} mission
   * @returns {SettlementReport}
   */
  function settleSegmentOrMission(subject, snapshot, mission) {
    assertSubject(subject);
    if (!snapshot || !mission) {
      throw new Error(
        'settleSegmentOrMission requires snapshot and mission'
      );
    }

    assertContentGrade(snapshot.missionId);
    if (snapshot.missionId !== mission.missionId || mission.subject !== subject) {
      throw new RangeError('Settlement snapshot does not match its mission');
    }

    const isSegmentOnly =
      !snapshot.isFinished &&
      mission.totalSegments === 2 &&
      Array.isArray(snapshot.completedSegments) &&
      snapshot.completedSegments.includes(1) &&
      !snapshot.completedSegments.includes(2);

    /** @type {1 | 2} */
    const segmentNumber = isSegmentOnly
      ? 1
      : mission.totalSegments === 2
        ? 2
        : 1;

    const hasNextSegment = isSegmentOnly && mission.totalSegments === 2;
    const nextQuestionNumber = hasNextSegment
      ? snapshot.currentQuestionIndex + 1
      : undefined;

    const segmentQuestions = mission.questions.filter(
      (q) => q.segmentIndex === segmentNumber
    );
    const answeredSet = new Set(snapshot.answeredQuestionIds || []);
    const wrongMap = snapshot.wrongCountByQuestion || {};

    let answeredInBlock = 0;
    let firstTryCorrectInBlock = 0;

    /** @type {Map<string, { knowledgePointId: string, name: string }>} */
    const kpSeen = new Map();
    /** @type {string[]} */
    const reviewableQuestionIds = [];

    segmentQuestions.forEach((q) => {
      if (answeredSet.has(q.id)) {
        answeredInBlock += 1;
        if (!(wrongMap[q.id] > 0)) {
          firstTryCorrectInBlock += 1;
        }
      }

      if (!kpSeen.has(q.knowledgePointId)) {
        kpSeen.set(q.knowledgePointId, {
          knowledgePointId: q.knowledgePointId,
          name: q.knowledgePointName,
        });
      }

      const hadWrong = (wrongMap[q.id] || 0) > 0;
      const hadSlowOrWrongAttempt = (snapshot.attempts || []).some(
        (a) =>
          a.questionId === q.id &&
          (a.quadrant === 'SLOW_CORRECT' ||
            a.quadrant === 'SLOW_WRONG' ||
            a.quadrant === 'FAST_WRONG')
      );
      if (hadWrong || hadSlowOrWrongAttempt) {
        reviewableQuestionIds.push(q.id);
      }
    });

    const learnedPoints = Array.from(kpSeen.values()).map((kp) => {
      const st = masteryMap[kp.knowledgePointId];
      const pMastery =
        st && typeof st.pMastery === 'number'
          ? st.pMastery
          : LEARNING_PARAMS.BKT_P_L0;
      return {
        knowledgePointId: kp.knowledgePointId,
        name: kp.name,
        pMastery,
        badge: /** @type {'mastered' | 'practicing'} */ (
          isMastered(pMastery) ? 'mastered' : 'practicing'
        ),
      };
    });

    // 幂等里程碑奖励：按 missionId + segment 终生只发一次
    const milestoneId = `${mission.missionId}:seg${segmentNumber}`;
    const rewardDef = isSegmentOnly
      ? MILESTONE_REWARDS.SEGMENT_CLEAR
      : MILESTONE_REWARDS.MISSION_CLEAR;
    const rewardResult = claimMilestoneReward(getProfile(), milestoneId, rewardDef);

    if (rewardResult.claimed) {
      profile = rewardResult.profile;
      persistProfile();
    }

    // 同步保存当前断点/完成态
    saveAndExit(subject, snapshot);

    /** @type {SettlementReport} */
    const report = {
      ...(activeGrade === 'grade4' ? { gradeId: activeGrade } : {}),
      subject,
      missionId: mission.missionId,
      taskDate: snapshot.taskDate,
      isSegmentOnly,
      segmentNumber,
      hasNextSegment,
      nextQuestionNumber,
      answeredInBlock,
      firstTryCorrectInBlock,
      learnedPoints,
      reviewableQuestionIds,
      newlyEarnedStars: rewardResult.starsAdded,
      newlyEarnedParts: rewardResult.partsAdded,
      isReplayWithoutNewReward: !rewardResult.claimed,
    };

    history.unshift({
      ...safeClone(report),
      settledAt: clock(),
    });
    persistHistory();

    return safeClone(report);
  }

  /**
   * 语文独立阅读区故事理解题首通奖励（幂等）。
   * @param {string} missionId
   * @returns {{ claimed: boolean, starsAdded: number, partsAdded: number, profile: PlayerProfileState }}
   */
  function claimChineseStoryReward(missionId) {
    if (getGradeForContentId(missionId) !== activeGrade) {
      return { claimed: false, starsAdded: 0, partsAdded: 0, profile: getProfile() };
    }
    const milestoneId = `${missionId}:chinese_story`;
    const res = claimMilestoneReward(
      getProfile(),
      milestoneId,
      MILESTONE_REWARDS.CHINESE_STORY_CLEAR
    );
    if (res.claimed) {
      profile = res.profile;
      persistProfile();
    }
    return {
      claimed: res.claimed,
      starsAdded: res.starsAdded,
      partsAdded: res.partsAdded,
      profile: safeClone(profile),
    };
  }

  /**
   * 获取拼音拼读特训总览（掌握词数、已完成特训包、薄弱分类、推荐下一套特训）。
   */
  function getPinyinSummary() {
    if (activeGrade !== DEFAULT_GRADE) {
      return {
        masteredCount: 0, totalWords: 0, completedDrillIds: [], totalDrills: 0,
        weakWordIds: [], weakCategories: [], recommendedNextDrill: null, drills: [],
      };
    }
    let totalWords = 0;
    let masteredCount = 0;
    /** @type {string[]} */
    const weakWordIds = [];
    /** @type {Record<string, { category: string, categoryLabel: string, wrongCount: number }>} */
    const weakCatMap = {};

    const drills = PINYIN_DRILL_PACKS.map((pack) => {
      let masteredInPack = 0;
      pack.items.forEach((item) => {
        totalWords += 1;
        const stat = pinyinState.wordStats[item.id];
        if (stat && stat.mastered) {
          masteredCount += 1;
          masteredInPack += 1;
        }
        if (stat && stat.wrongCount > 0 && !stat.mastered) {
          weakWordIds.push(item.id);
        }
      });

      const catWrongCount = pinyinState.weakCategoryCounts[pack.category] || 0;
      if (catWrongCount > 0) {
        weakCatMap[pack.category] = {
          category: pack.category,
          categoryLabel: pack.categoryLabel,
          wrongCount: catWrongCount,
        };
      }

      return {
        id: pack.id,
        title: pack.title,
        subtitle: pack.subtitle,
        category: pack.category,
        categoryLabel: pack.categoryLabel,
        totalWords: pack.items.length,
        masteredWords: masteredInPack,
        completed: pinyinState.completedDrillIds.includes(pack.id),
      };
    });

    const weakCategories = Object.values(weakCatMap).sort(
      (a, b) => b.wrongCount - a.wrongCount
    );

    // 推荐下一套特训：优先推荐有薄弱项且未全掌握的主题，其次推荐未完成的主题，最后选掌握度最低的主题复习
    let recommendedDrill = null;
    if (weakCategories.length > 0) {
      for (let i = 0; i < weakCategories.length; i += 1) {
        const match = drills.find(
          (d) =>
            d.category === weakCategories[i].category &&
            d.masteredWords < d.totalWords
        );
        if (match) {
          recommendedDrill = {
            id: match.id,
            title: match.title,
            category: match.category,
            categoryLabel: match.categoryLabel,
            reason: `薄弱项强化：${match.categoryLabel}`,
          };
          break;
        }
      }
    }

    if (!recommendedDrill) {
      const nextUnfinished = drills.find((d) => !d.completed);
      if (nextUnfinished) {
        recommendedDrill = {
          id: nextUnfinished.id,
          title: nextUnfinished.title,
          category: nextUnfinished.category,
          categoryLabel: nextUnfinished.categoryLabel,
          reason: '开启新主题特训',
        };
      }
    }

    if (!recommendedDrill && drills.length > 0) {
      const sortedForReview = drills
        .slice()
        .sort((a, b) => a.masteredWords - b.masteredWords);
      const pick = sortedForReview[0];
      recommendedDrill = {
        id: pick.id,
        title: pick.title,
        category: pick.category,
        categoryLabel: pick.categoryLabel,
        reason: '巩固复习',
      };
    }

    return {
      masteredCount,
      totalWords,
      completedDrillIds: pinyinState.completedDrillIds.slice(),
      totalDrills: PINYIN_DRILL_PACKS.length,
      weakWordIds,
      weakCategories,
      recommendedNextDrill: recommendedDrill,
      drills,
    };
  }

  /**
   * 记录一次拼音拼读实验室作答：同步更新 BKT/HLR 掌握度、易错词与薄弱分类并持久化。
   * @param {import('../../types/contracts').PinyinDrillItem} item
   * @param {import('../learning/pinyinEngine').PinyinEvaluationResult} evalResult
   */
  function recordPinyinAttempt(item, evalResult) {
    if (activeGrade !== DEFAULT_GRADE) throw new RangeError('Pinyin is only available in grade2');
    if (!item || !evalResult) {
      throw new Error('recordPinyinAttempt requires item and evalResult');
    }

    const nowMs = clock();
    const isCorrect = Boolean(evalResult.isCorrect);
    const kpId = item.knowledgePointId || `py_${item.id}`;

    // 1. 更新 BKT + HLR 掌握度（subject = 'pinyin'）
    const prevMastery =
      masteryMap[kpId] ||
      createInitialMasteryState({
        knowledgePointId: kpId,
        knowledgePointName:
          item.knowledgePointName || `${item.hanzi}（${item.wordContext}）`,
        subject: 'pinyin',
        nowMs,
      });

    const bktUpdated = updateBktMastery(prevMastery, isCorrect);
    const nextHalfLife = updateHalfLife(prevMastery.halfLifeDays, isCorrect);

    /** @type {KnowledgeMasteryState} */
    const nextMastery = {
      ...bktUpdated,
      knowledgePointId: kpId,
      knowledgePointName:
        item.knowledgePointName || prevMastery.knowledgePointName,
      subject: 'pinyin',
      halfLifeDays: nextHalfLife,
      lastPracticedAt: nowMs,
    };
    masteryMap[kpId] = nextMastery;
    persistMastery();

    // 2. 更新单词级拼音特训统计与薄弱分类
    const prevStat = pinyinState.wordStats[item.id] || {
      itemId: item.id,
      hanzi: item.hanzi,
      wordContext: item.wordContext,
      category: item.category,
      categoryLabel: item.categoryLabel,
      correctCount: 0,
      wrongCount: 0,
      mastered: false,
      lastMistakeType: null,
      lastPracticedAt: nowMs,
    };

    const nextCorrectCount = prevStat.correctCount + (isCorrect ? 1 : 0);
    const nextWrongCount = prevStat.wrongCount + (isCorrect ? 0 : 1);
    // 判定单词已掌握：当前拼对且 BKT 达到 >= 0.70（首次一次拼对即 0.728 掌握；若曾拼错需再稳固拼对）
    const mastered = isCorrect && nextMastery.pMastery >= 0.7;

    const nextStat = {
      ...prevStat,
      correctCount: nextCorrectCount,
      wrongCount: nextWrongCount,
      mastered,
      lastMistakeType: isCorrect ? null : evalResult.mistakeType || null,
      lastPracticedAt: nowMs,
    };
    pinyinState.wordStats[item.id] = nextStat;

    if (!isCorrect && item.category) {
      pinyinState.weakCategoryCounts[item.category] =
        (pinyinState.weakCategoryCounts[item.category] || 0) + 1;
    }

    persistPinyinState();

    return {
      mastery: safeClone(nextMastery),
      wordStat: safeClone(nextStat),
      summary: getPinyinSummary(),
    };
  }

  /**
   * 领取单套拼音特训完成奖励（幂等锁：每套特训终生只发一次 +2 星星、+2 积木零件）。
   * @param {string} drillId
   */
  function claimPinyinDrillReward(drillId) {
    if (activeGrade !== DEFAULT_GRADE) throw new RangeError('Pinyin is only available in grade2');
    if (!drillId || typeof drillId !== 'string') {
      throw new Error('claimPinyinDrillReward requires a valid drillId');
    }

    if (!pinyinState.completedDrillIds.includes(drillId)) {
      pinyinState.completedDrillIds.push(drillId);
      persistPinyinState();
    }

    const milestoneId = `pinyin_drill:${drillId}`;
    const res = claimMilestoneReward(
      getProfile(),
      milestoneId,
      MILESTONE_REWARDS.PINYIN_DRILL_CLEAR
    );

    if (res.claimed) {
      profile = res.profile;
      persistProfile();
    }

    return {
      claimed: res.claimed,
      starsAdded: res.starsAdded,
      partsAdded: res.partsAdded,
      drillId,
      profile: safeClone(profile),
      summary: getPinyinSummary(),
    };
  }

  /**
   * 获取指定学科按 HLR 遗忘紧迫度排序的错题列表。
   * @param {SubjectId} subject
   * @param {{ includeResolved?: boolean }} [opts]
   * @returns {MistakeEntry[]}
   */
  function getMistakes(subject, opts = {}) {
    assertSubject(subject);
    const list = mistakesBySubject[subject] || [];
    return safeClone(sortDueMistakes(list, masteryMap, clock(), opts));
  }

  /**
   * 获取玩家档案快照。
   * @returns {PlayerProfileState}
   */
  function getProfile() {
    profile = loadProfile();
    return safeClone(profile);
  }

  /**
   * 获取可出战主角与支援伙伴目录及其解锁/激活状态。
   */
  function getCharacterCatalog() {
    getProfile();
    return CHARACTER_CATALOG.map((item) => ({
      ...item,
      unlocked:
        profile.unlockedCharacters.includes(item.id) ||
        Boolean(item.unlockedByDefault),
      active: profile.activeCharacter === item.id,
    }));
  }

  /**
   * 切换当前出战主角（duck / capybara）并持久化。
   * @param {string} characterId
   */
  function setActiveCharacter(characterId) {
    const res = ledgerSetActiveCharacter(getProfile(), characterId, CHARACTER_CATALOG);
    if (res.ok) {
      profile = res.profile;
      persistProfile();
    }
    return {
      ...res,
      profile: safeClone(profile),
    };
  }

  /**
   * 获取装备目录及其解锁/穿戴状态。
   */
  function getGearCatalog() {
    getProfile();
    return GEAR_CATALOG.map((item) => ({
      ...item,
      unlocked: profile.unlockedGearIds.includes(item.id),
      equipped: profile.equippedGear[item.slot] === item.id,
    }));
  }

  /**
   * 解锁换装装备并持久化。
   * @param {string} gearId
   */
  function unlockGear(gearId) {
    const res = ledgerUnlockGear(getProfile(), gearId, GEAR_CATALOG);
    if (res.ok && !res.alreadyUnlocked) {
      profile = res.profile;
      persistProfile();
    }
    return {
      ...res,
      profile: safeClone(profile),
    };
  }

  /**
   * 穿戴已解锁换装装备并持久化。
   * @param {string} gearId
   */
  function equipGear(gearId) {
    const res = ledgerEquipGear(getProfile(), gearId, GEAR_CATALOG);
    if (res.ok) {
      profile = res.profile;
      persistProfile();
    }
    return {
      ...res,
      profile: safeClone(profile),
    };
  }

  /**
   * 切换静音开关并持久化。
   * @returns {{ soundMuted: boolean, profile: PlayerProfileState }}
   */
  function toggleMute() {
    getProfile();
    profile = setSoundMuted(profile, !profile.soundMuted);
    persistProfile();
    return {
      soundMuted: profile.soundMuted,
      profile: safeClone(profile),
    };
  }

  /**
   * 获取结算历史记录（最新在前，可按学科过滤）。
   * @param {SubjectId} [subject]
   */
  function getHistory(subject) {
    if (subject) {
      assertSubject(subject);
      return safeClone(history.filter((h) => h.subject === subject));
    }
    return safeClone(history);
  }

  // Shared rewards use both logs; progress reporting continues to use getHistory().
  function getRewardHistory() {
    return Object.keys(GRADES)
      .flatMap((gradeId) => storage.get(gradeKey(STORAGE_KEYS.HISTORY, gradeId), []) || [])
      .sort((a, b) => b.settledAt - a.settledAt);
  }

  /**
   * 获取知识点掌握状态表（可按学科过滤）。
   * @param {SubjectId} [subject]
   * @returns {Record<string, KnowledgeMasteryState>}
   */
  function getMasteryMap(subject) {
    if (!subject) return safeClone(masteryMap);
    if (!ALL_VALID_SUBJECTS.includes(subject)) {
      throw new Error(`Invalid subject: ${subject}`);
    }
    /** @type {Record<string, KnowledgeMasteryState>} */
    const out = {};
    Object.keys(masteryMap).forEach((k) => {
      if (masteryMap[k] && masteryMap[k].subject === subject) {
        out[k] = safeClone(masteryMap[k]);
      }
    });
    return out;
  }

  /**
   * 汇总试玩行为遥测诊断指标（支持验收清单②：Median/IQR、Wilson 区间与四象限统计）。
   * @param {SubjectId} [subject]
   */
  function getPlaytestDiagnostics(subject) {
    const subset = subject
      ? allAttempts.filter((a) => a.subject === subject)
      : allAttempts;
    return summarizePlaytestTelemetry(subset);
  }

  return {
    getAvailableGrades,
    getActiveGrade,
    setActiveGrade,
    getSubjectsForGrade,
    getTodayMission,
    getHomeCards,
    startOrResumeMission,
    saveAndExit,
    recordAttempt,
    settleSegmentOrMission,
    claimChineseStoryReward,
    getPinyinSummary,
    recordPinyinAttempt,
    claimPinyinDrillReward,
    getMistakes,
    getProfile,
    getCharacterCatalog,
    setActiveCharacter,
    getGearCatalog,
    unlockGear,
    equipGear,
    toggleMute,
    getHistory,
    getRewardHistory,
    getMasteryMap,
    getPlaytestDiagnostics,
  };
}

module.exports = {
  STORAGE_KEYS,
  createWorkspaceStore,
};
