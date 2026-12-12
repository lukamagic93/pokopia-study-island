/**
 * Pokopia V3 Textbook Chapter Progression & Checkpoint Manager
 * - Organizes all Grade 2 & Grade 4 subjects strictly by real textbook units/chapters
 * - Auto-advances sequentially (Unit 1 -> Unit 2 -> ...), NEVER locking kids to 1 chapter per day
 * - Independent per-chapter checkpoints & permanent completion badges (replays NEVER wipe cleared status!)
 * - Unified question lookup across both frozen core packs and V3 extended textbook chapters
 */

import { EXTRA_TEXTBOOK_CHAPTERS } from '../content/textbookChaptersV3.js';

const STORAGE_KEY = 'pokopia_v3_chapters_v1';

const CHAPTER_ORDER_OVERRIDES = {
  'grade4:chinese': [
    'g4_chinese_read_and_observe',
    'g4_cn_u2_questions',
    'g4_cn_u4_myths',
    'g4_cn_u5_u6_growth',
  ],
  'grade4:math': [
    'g4_math_numbers_and_shapes',
    'g4_math_u2_angles',
    'g4_math_u4_mul',
    'g4_math_u5_u6_div',
  ],
  'grade4:english': [
    'g4_en_u1_sports',
    'g4_en_u2_home',
    'g4_en_u3_u6_way',
    'g4_english_around_the_island',
  ],
  'grade4:science': [
    'g4_sci_u1_animals',
    'g4_science_movement_and_sound',
    'g4_science_simple_circuits',
    'g4_sci_u4_rocks',
  ],
};

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function deriveShortUnitTag(mission, idx) {
  const raw = mission?.curriculum?.unitLabel || mission?.title || '';
  if (/Unit\s*\d+/i.test(raw)) {
    const m = raw.match(/Unit\s*\d+(?:\s*&\s*Unit\s*\d+)?/i);
    if (m) return m[0];
  }
  if (/This is Fujian/i.test(raw)) return '福建文化';
  if (/专项学习/.test(raw)) return '专项学习';
  if (/第[一二三四五六七八九十、]+单元/.test(raw)) {
    const m = raw.match(/第[一二三四五六七八九十、]+单元/);
    if (m) return m[0];
  }
  if (/Around the Island/i.test(raw)) return '全册综合';
  if (/万以上数/.test(raw)) return '第一单元';
  return `第${idx + 1}单元`;
}

function createFreshSnapshot(subject, mission, demoCompleted = false) {
  return {
    sessionId: `v3_${subject}_${mission.missionId}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    subject,
    missionId: mission.missionId,
    taskDate: todayStr(),
    demoCompleted: Boolean(demoCompleted),
    currentQuestionIndex: 0,
    currentSegment: 1,
    completedSegments: [],
    answeredQuestionIds: [],
    wrongCountByQuestion: {},
    attempts: [],
    isFinished: false,
    isLegacyUnfinished: false,
    updatedAt: Date.now(),
  };
}

export class ChapterManager {
  constructor(store) {
    this.store = store;
    this.state = this._load();
    this._chapterCache = new Map();
    this._questionIndex = new Map();
    this._migrateFromCoreStore();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_e) {}
    return { buckets: {} };
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (_e) {}
  }

  _getBucket(grade, subject) {
    const key = `${grade}:${subject}`;
    if (!this.state.buckets) this.state.buckets = {};
    if (!this.state.buckets[key]) {
      this.state.buckets[key] = {
        completedIds: [],
        snapshots: {},
        demoSeen: false,
        lastMissionId: null,
      };
    }
    return this.state.buckets[key];
  }

  _migrateFromCoreStore() {
    // One-time non-destructive import of any existing WorkspaceStore today progress for active grade!
    if (!this.store || this.state._migratedCoreV1) return;
    try {
      const activeGrade = this.store.getActiveGrade?.() || 'grade2';
      const cards = this.store.getHomeCards?.() || [];
      for (const c of cards) {
        if (!c.todayMissionId) continue;
        const bucket = this._getBucket(activeGrade, c.subject);
        if (c.status === 'completed' || c.status === 'review' || (c.progressCurrent >= c.progressTotal && c.progressTotal > 0)) {
          if (!bucket.completedIds.includes(c.todayMissionId)) {
            bucket.completedIds.push(c.todayMissionId);
          }
          bucket.demoSeen = true;
        }
      }
      this.state._migratedCoreV1 = true;
      this._save();
    } catch (_e) {}
  }

  listChapters(grade = 'grade2', subject = 'chinese') {
    const cacheKey = `${grade}:${subject}`;
    if (this._chapterCache.has(cacheKey)) {
      return this._chapterCache.get(cacheKey);
    }

    const content = window.BlockAgentEngine?.content;
    const reg = content?.getContentForGrade?.(grade);
    const coreList = (reg?.listMissions?.(subject) || []).map((m) => deepClone(m));
    const extraList = (EXTRA_TEXTBOOK_CHAPTERS[grade]?.[subject] || []).map((m) => deepClone(m));

    const byId = new Map();
    for (const m of [...coreList, ...extraList]) {
      if (m?.missionId && !byId.has(m.missionId)) {
        byId.set(m.missionId, m);
      }
    }

    let ordered = [...byId.values()];
    const orderSpec = CHAPTER_ORDER_OVERRIDES[cacheKey];
    if (Array.isArray(orderSpec)) {
      ordered.sort((a, b) => {
        const ia = orderSpec.indexOf(a.missionId);
        const ib = orderSpec.indexOf(b.missionId);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
    }

    const enriched = ordered.map((m, idx) => {
      const unitTag = deriveShortUnitTag(m, idx);
      const fullUnitLabel = m.curriculum?.unitLabel || unitTag;
      const lessonLabel = m.curriculum?.lessonLabel || m.subtitle || m.title;
      const item = {
        ...m,
        chapterNo: idx + 1,
        unitTag,
        fullUnitLabel,
        lessonLabel,
      };
      // Index all questions for instant Mistake Book lookup!
      for (const q of item.questions || []) {
        if (q?.id) this._questionIndex.set(`${grade}:${subject}:${q.id}`, q);
        if (q?.id) this._questionIndex.set(`${subject}:${q.id}`, q);
      }
      return item;
    });

    this._chapterCache.set(cacheKey, enriched);
    return enriched;
  }

  getChapterById(grade, subject, missionId) {
    const list = this.listChapters(grade, subject);
    return list.find((c) => c.missionId === missionId) || null;
  }

  resolveQuestion(grade, subject, questionId) {
    if (!questionId) return null;
    // Ensure chapters for this grade+subject are indexed
    this.listChapters(grade, subject);
    const hit =
      this._questionIndex.get(`${grade}:${subject}:${questionId}`) ||
      this._questionIndex.get(`${subject}:${questionId}`);
    if (hit) return deepClone(hit);

    const content = window.BlockAgentEngine?.content;
    const reg = content?.getContentForGrade?.(grade);
    return reg?.getQuestionById?.(subject, questionId) || content?.getQuestionById?.(subject, questionId) || null;
  }

  isChapterCompleted(grade, subject, missionId) {
    const bucket = this._getBucket(grade, subject);
    return bucket.completedIds.includes(missionId);
  }

  getChapterProgress(grade, subject, missionId) {
    const ch = this.getChapterById(grade, subject, missionId);
    const total = ch?.questions?.length || 5;
    const bucket = this._getBucket(grade, subject);
    const completed = bucket.completedIds.includes(missionId);
    if (completed) {
      return { completed: true, current: total, total, inProgress: false };
    }
    const snap = bucket.snapshots?.[missionId];
    const current = Math.min(total, (snap?.answeredQuestionIds || []).length);
    return { completed: false, current, total, inProgress: current > 0 && current < total };
  }

  getSubjectOverview(grade = 'grade2', subject = 'chinese') {
    const chapters = this.listChapters(grade, subject);
    const bucket = this._getBucket(grade, subject);
    const completedSet = new Set(bucket.completedIds || []);

    const enrichedChapters = chapters.map((ch) => {
      const prog = this.getChapterProgress(grade, subject, ch.missionId);
      return {
        ...ch,
        completed: prog.completed,
        progressCurrent: prog.current,
        progressTotal: prog.total,
        inProgress: prog.inProgress,
      };
    });

    const completedCount = enrichedChapters.filter((c) => c.completed).length;
    const totalChapters = enrichedChapters.length || 1;
    const allCompleted = completedCount >= totalChapters;

    // Smart active chapter selection:
    // 1. Any unfinished chapter with saved mid-chapter progress
    // 2. First uncompleted chapter in textbook order (Unit 1 -> Unit 2 -> ...)
    // 3. Last chapter if all chapters completed
    let activeChapter =
      enrichedChapters.find((c) => !c.completed && c.inProgress) ||
      enrichedChapters.find((c) => !c.completed) ||
      enrichedChapters[enrichedChapters.length - 1] ||
      null;

    // If user had a specific unfinished lastMissionId that is still uncompleted & inProgress, prefer it
    if (bucket.lastMissionId) {
      const last = enrichedChapters.find((c) => c.missionId === bucket.lastMissionId && !c.completed && c.inProgress);
      if (last) activeChapter = last;
    }

    const nextUnfinishedChapter =
      enrichedChapters.find((c) => !completedSet.has(c.missionId) && c.missionId !== activeChapter?.missionId) ||
      enrichedChapters.find((c) => !completedSet.has(c.missionId)) ||
      null;

    return {
      chapters: enrichedChapters,
      totalChapters,
      completedCount,
      allCompleted,
      activeChapter,
      activeChapterNo: activeChapter?.chapterNo || 1,
      activeProgressCurrent: activeChapter?.progressCurrent || 0,
      activeProgressTotal: activeChapter?.progressTotal || 5,
      nextUnfinishedChapter,
    };
  }

  getNextChapterAfter(grade, subject, currentMissionId) {
    const overview = this.getSubjectOverview(grade, subject);
    const list = overview.chapters;
    const curIdx = list.findIndex((c) => c.missionId === currentMissionId);
    // Prefer the immediate next uncompleted chapter after currentMissionId; wrap to any earlier uncompleted chapter!
    for (let i = curIdx + 1; i < list.length; i++) {
      if (!list[i].completed) return list[i];
    }
    for (let i = 0; i < curIdx; i++) {
      if (!list[i].completed) return list[i];
    }
    // If all completed, return the next sequential chapter for browsing
    return curIdx >= 0 && curIdx + 1 < list.length ? list[curIdx + 1] : null;
  }

  openChapterSession(grade, subject, missionId = null, { forceReplay = false } = {}) {
    const overview = this.getSubjectOverview(grade, subject);
    const chosen = missionId
      ? overview.chapters.find((c) => c.missionId === missionId) || overview.activeChapter
      : overview.activeChapter;
    if (!chosen) return null;

    const bucket = this._getBucket(grade, subject);
    const isCompleted = bucket.completedIds.includes(chosen.missionId);
    const mission = deepClone(this.getChapterById(grade, subject, chosen.missionId) || chosen);

    if (isCompleted && !forceReplay) {
      const finishedSnap = createFreshSnapshot(subject, mission, true);
      finishedSnap.currentQuestionIndex = mission.questions.length;
      finishedSnap.answeredQuestionIds = mission.questions.map((q) => q.id);
      finishedSnap.isFinished = true;
      return {
        mission,
        snapshot: finishedSnap,
        mode: 'completed',
        isReplay: false,
        nextChapter: this.getNextChapterAfter(grade, subject, mission.missionId),
        chapterNo: chosen.chapterNo,
        totalChapters: overview.totalChapters,
      };
    }

    if (forceReplay) {
      const replaySnap = createFreshSnapshot(subject, mission, true);
      return {
        mission,
        snapshot: replaySnap,
        mode: 'replay',
        isReplay: true,
        nextChapter: this.getNextChapterAfter(grade, subject, mission.missionId),
        chapterNo: chosen.chapterNo,
        totalChapters: overview.totalChapters,
      };
    }

    let snap = bucket.snapshots?.[mission.missionId] ? deepClone(bucket.snapshots[mission.missionId]) : null;
    if (!snap || snap.isFinished || snap.missionId !== mission.missionId) {
      snap = createFreshSnapshot(subject, mission, Boolean(bucket.demoSeen));
    } else {
      // Auto-skip if saved right on an already-answered question (e.g. HIT_SUCCESS)
      const qs = mission.questions || [];
      const ansSet = new Set(snap.answeredQuestionIds || []);
      if (snap.currentQuestionIndex < qs.length && ansSet.has(qs[snap.currentQuestionIndex]?.id)) {
        const nextUnanswered = qs.findIndex((q) => !ansSet.has(q.id));
        if (nextUnanswered >= 0) snap.currentQuestionIndex = nextUnanswered;
      }
    }

    bucket.lastMissionId = mission.missionId;
    bucket.snapshots[mission.missionId] = deepClone(snap);
    this._save();

    return {
      mission,
      snapshot: snap,
      mode: 'active',
      isReplay: false,
      nextChapter: this.getNextChapterAfter(grade, subject, mission.missionId),
      chapterNo: chosen.chapterNo,
      totalChapters: overview.totalChapters,
    };
  }

  saveChapterSnapshot(grade, subject, snapshot, { isReplay = false } = {}) {
    if (!snapshot?.missionId) return;
    const bucket = this._getBucket(grade, subject);
    if (snapshot.demoCompleted) bucket.demoSeen = true;
    // Never overwrite a completed chapter's status with partial replay progress!
    if (isReplay || bucket.completedIds.includes(snapshot.missionId)) {
      this._save();
      return;
    }
    bucket.lastMissionId = snapshot.missionId;
    bucket.snapshots[snapshot.missionId] = deepClone(snapshot);
    this._save();
  }

  markChapterCompleted(grade, subject, missionId) {
    if (!missionId) return;
    const bucket = this._getBucket(grade, subject);
    bucket.demoSeen = true;
    if (!bucket.completedIds.includes(missionId)) {
      bucket.completedIds.push(missionId);
    }
    if (bucket.snapshots && bucket.snapshots[missionId]) {
      delete bucket.snapshots[missionId];
    }
    this._save();
  }
}
