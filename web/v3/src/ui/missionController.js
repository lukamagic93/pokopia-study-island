/**
 * Pokopia V3 Kid-Friendly Nintendo Toy-Button Mission & Pinyin Forge Controller
 * - 100% backed by BlockAgentEngine.core (CombatMachine, WorkspaceStore, PinyinEngine, GrowthHub)
 * - Huge tactile toy keys, 3 cleanly separated color-coded Pinyin trays, rich subject-specific cheer banners!
 */

import {
  getGrade4PinyinSummary,
  getGrade4PinyinDrillById,
  claimGrade4PinyinReward,
} from '../content/grade4Pinyin.js';

const { core, constants, content } = window.BlockAgentEngine;

const HIT_CHEERS = {
  chinese: '🌸 妙笔生花！樱花绽放啦！',
  math:    '⚡ 蓝图合龙！积木搭成啦！',
  english: '💖 Great Job! 小伙伴超开心！',
  science: '🔬 实验大成功！发现科学奥秘！',
  pinyin:  '🔥 符文锻造成功！汉字发光啦！',
};

export class MissionController {
  constructor(app) {
    this.app = app;
    this.panel = document.getElementById('mission-panel');
    this.ctx = null;
    this.subject = null;
    this._triedWrongIds = new Set();
    this._trackedQid = null;
    this._qResults = {}; // questionIndex -> 'first' | 'hint'
    this._sessionWrongCount = 0;
    this._settledCacheKey = null;
    this._settledReport = null;
    this._completedBackupSnapshot = null;
    this._isCompletedPrompt = false;
    this._isReplay = false;
    this._chapterMeta = null; // { chapterNo, totalChapters, nextChapter }
    this._chapterPickerOpen = false;
    this.pinyinDrill = null;
    this.pinyinIdx = 0;
    this._pinyinResults = {}; // itemIndex -> 'first' | 'hint'
    this._pinyinHadWrongOnWord = false;
    this.pinyinPick = { initial: null, finalStr: null, tone: null };
    this.pinyinLock = { initial: false, final: false };
    this.pinyinFeedback = null;
  }

  async openSubject(subject, opts = {}) {
    const allowed = this.app.getSubjectsForGrade?.() || ['chinese', 'math', 'english', 'science', 'pinyin'];
    if (!allowed.includes(subject)) {
      this.app.showToast('🚀 当前年级没有这个科目哦，已为你保留其他冒险！', 2400);
      return;
    }
    const missionId = typeof opts === 'object' ? (opts?.missionId || null) : null;
    const forceReplay = typeof opts === 'object' ? Boolean(opts?.forceReplay) : opts === 'replay';

    this.subject = subject;
    this._triedWrongIds = new Set();
    this._trackedQid = null;
    this._qResults = {};
    this._sessionWrongCount = 0;
    this._settledCacheKey = null;
    this._settledReport = null;
    this._completedBackupSnapshot = null;
    this._isCompletedPrompt = false;
    this._isReplay = forceReplay;
    this._chapterPickerOpen = false;
    if (subject === 'pinyin') {
      await this.openPinyinHub();
      return;
    }

    const grade = this.app.getActiveGrade?.() || 'grade2';
    const activeRes = this.app.chapters.openChapterSession(grade, subject, missionId, { forceReplay });
    if (!activeRes) {
      this.app.showToast('当前学科章节正在准备中~');
      return;
    }

    this._chapterMeta = {
      chapterNo: activeRes.chapterNo || 1,
      totalChapters: activeRes.totalChapters || 1,
      nextChapter: activeRes.nextChapter || null,
    };

    if (activeRes.mode === 'completed') {
      // NEVER silently wipe a completed chapter! Show a safe review / next-chapter prompt instead.
      this._completedBackupSnapshot = JSON.parse(JSON.stringify(activeRes.snapshot));
      this._isCompletedPrompt = true;
    } else if (activeRes.snapshot) {
      // Restore visual step-dot history for resumed chapters!
      const qs = activeRes.mission?.questions || [];
      const ansSet = new Set(activeRes.snapshot.answeredQuestionIds || []);
      const wrongMap = activeRes.snapshot.wrongCountByQuestion || {};
      qs.forEach((mq, idx) => {
        if (ansSet.has(mq.id)) {
          this._qResults[idx] = (wrongMap[mq.id] || 0) > 0 ? 'hint' : 'first';
        }
      });
      this._sessionWrongCount = Object.values(wrongMap).filter((n) => n > 0).length;
    }

    this.ctx = core.createCombatContext(activeRes.mission, activeRes.snapshot, Date.now());
    this.app.combatCtx = this.ctx;

    await this.app.switchView('mission');
    const firstActiveQ =
      this.ctx.mission?.questions?.[this.ctx.snapshot?.currentQuestionIndex || 0] || this.ctx.currentQuestion;
    await this.app.worlds.mission.prepareSubject(subject, firstActiveQ);
    this.app.worlds.mission.activate();
    this.renderMission();
  }

  _persistCurrentChapter() {
    if (!this.ctx?.snapshot || !this.subject || this.subject === 'pinyin') return;
    const grade = this.app.getActiveGrade?.() || 'grade2';
    this.app.chapters.saveChapterSnapshot(grade, this.subject, this.ctx.snapshot, { isReplay: this._isReplay });
  }

  _settleCurrentBlock(segNo, isFinal) {
    const grade = this.app.getActiveGrade?.() || 'grade2';
    const snap = this.ctx.snapshot;
    const mission = this.ctx.mission;
    const qs = mission.questions || [];
    const blockQs = qs.filter((item) => (mission.totalSegments === 2 ? item.segmentIndex === segNo : true));
    const wrongMap = snap.wrongCountByQuestion || {};
    const computedFirst = blockQs.filter((item) => (wrongMap[item.id] || 0) === 0).length;
    const computedTotal = blockQs.length || 5;

    let coreReport = {
      segmentNumber: segNo,
      firstTryCorrectInBlock: computedFirst,
      answeredInBlock: computedTotal,
      isReplayWithoutNewReward: this._isReplay,
    };
    try {
      const r = this.app.store.settleSegmentOrMission(this.subject, snap, mission);
      if (r && typeof r.answeredInBlock === 'number') {
        coreReport = {
          ...r,
          firstTryCorrectInBlock: r.firstTryCorrectInBlock ?? computedFirst,
          answeredInBlock: r.answeredInBlock || computedTotal,
        };
      }
    } catch (_e) {}

    if (isFinal) {
      this.app.chapters.markChapterCompleted(grade, this.subject, mission.missionId);
    } else {
      this.app.chapters.saveChapterSnapshot(grade, this.subject, snap, { isReplay: this._isReplay });
    }

    const ecoReport = this.app.economy.awardMission({
      subject: this.subject,
      missionId: mission.missionId,
      segmentNumber: coreReport.segmentNumber || segNo,
      firstTryCorrect: coreReport.firstTryCorrectInBlock || 0,
      totalQuestions: coreReport.answeredInBlock || computedTotal,
      isReplay: Boolean(this._isReplay),
    });

    this.app.growth.syncFromStore(this.app.store);
    if (ecoReport.claimed && ecoReport.starsAdded > 0) {
      try {
        this.app.growth.recordLearningEvent?.({
          eventKey: `v3_ch:${mission.missionId}:s${segNo}`,
          title: `${mission.unitTag || ''} ${mission.title}`.trim(),
          starsAdded: ecoReport.starsAdded,
          grantCapsule: false,
        });
      } catch (_e) {}
    }

    this._chapterMeta = {
      ...(this._chapterMeta || {}),
      nextChapter: this.app.chapters.getNextChapterAfter(grade, this.subject, mission.missionId),
    };
    this._settledReport = { ...coreReport, eco: ecoReport };
    this.app.refreshHud();
    return this._settledReport;
  }

  _buildChapterDrawerHtml() {
    if (!this._chapterPickerOpen || !this.subject || this.subject === 'pinyin') return '';
    const grade = this.app.getActiveGrade?.() || 'grade2';
    const ov = this.app.chapters.getSubjectOverview(grade, this.subject);
    const activeMid = this.ctx?.mission?.missionId;
    return `
      <div class="chapter-drawer">
        <div class="chapter-drawer-head">
          <strong>📚 课本章节目录（已通关 ${ov.completedCount}/${ov.totalChapters} 章）</strong>
          <small>按学校上课进度，点任意章节即可切换，每章独立保存断点</small>
        </div>
        <div class="chapter-drawer-list">
          ${ov.chapters
            .map((ch) => {
              const isCur = ch.missionId === activeMid;
              const statusBadge = ch.completed
                ? `<span class="ch-pill done">✅ 已通关</span>`
                : ch.inProgress
                  ? `<span class="ch-pill active">▶ ${ch.progressCurrent}/${ch.progressTotal}题</span>`
                  : `<span class="ch-pill">未开始</span>`;
              return `
                <button class="chapter-item ${isCur ? 'current' : ''} ${ch.completed ? 'is-done' : ''}" data-pick-chapter="${ch.missionId}">
                  <div class="ch-item-top">
                    <span class="ch-unit">${ch.unitTag} · ${ch.title}</span>
                    ${statusBadge}
                  </div>
                  <div class="ch-lesson">${ch.lessonLabel || ''}</div>
                </button>`;
            })
            .join('')}
        </div>
      </div>`;
  }

  _bindChapterDrawer() {
    this.panel.querySelector('#m-chapter-toggle')?.addEventListener('click', () => {
      this._chapterPickerOpen = !this._chapterPickerOpen;
      this.app.sound.playPop();
      this.renderMission();
    });
    this.panel.querySelectorAll('[data-pick-chapter]').forEach((b) => {
      b.addEventListener('click', async () => {
        const targetId = b.dataset.pickChapter;
        this._chapterPickerOpen = false;
        this.app.sound.playPop();
        if (targetId === this.ctx?.mission?.missionId && !this._isCompletedPrompt) {
          this.renderMission();
          return;
        }
        // Bank current chapter progress cleanly before jumping!
        if (this.ctx?.phase === 'HIT_SUCCESS') {
          this.ctx = core.acknowledgeHitAndAdvance(this.ctx, Date.now());
          this.app.combatCtx = this.ctx;
        }
        this._persistCurrentChapter();
        await this.openSubject(this.subject, { missionId: targetId });
      });
    });
  }

  async skipDemo() {
    if (!this.ctx || this.ctx.phase !== 'DEMO_GUIDE') return;
    this.ctx = core.skipDemo(this.ctx, Date.now());
    this.app.combatCtx = this.ctx;
    this._persistCurrentChapter();
    if (this.subject === 'math' || this.subject === 'science') {
      await this.app.worlds.mission.prepareSubject(this.subject, this.ctx.currentQuestion);
    }
    this.renderMission();
  }

  async renderMission() {
    if (!this.panel || !this.ctx) return;
    this.panel.classList.remove('hidden');

    const meta = constants.SUBJECT_META[this.subject] || {};
    const snap = this.ctx.snapshot;
    const q = this.ctx.currentQuestion;
    const phase = this.ctx.phase;
    const total = this.ctx.mission.questions.length;
    const qNum = Math.min(snap.currentQuestionIndex + 1, total);
    const gradeTag = this.app.getActiveGrade?.() === 'grade4' ? '四上' : '二上';
    const chNo = this._chapterMeta?.chapterNo || this.ctx.mission.chapterNo || 1;
    const chTot = this._chapterMeta?.totalChapters || 1;
    const unitTag = this.ctx.mission.unitTag || `第${chNo}单元`;
    const chapterToggleBtn = `<button class="action-btn secondary" id="m-chapter-toggle" aria-expanded="${this._chapterPickerOpen ? 'true' : 'false'}">📚 章节目录 (${chNo}/${chTot}) ${this._chapterPickerOpen ? '▴' : '▾'}</button>`;
    const drawerHtml = this._buildChapterDrawerHtml();

    // 0. COMPLETED REVIEW PROMPT (prevents accidental 5/5 -> 0/5 reset & offers Next Chapter!)
    if (this._isCompletedPrompt) {
      const nextCh = this._chapterMeta?.nextChapter;
      this.panel.innerHTML = `
        <div class="mission-head">
          <span class="mission-badge" style="background:#dff9eb;color:#0f5c37;">🏆 ${gradeTag}·${meta.displayName} · ${unitTag} 已通关（${total}/${total}）</span>
          <div class="btn-row">
            ${chapterToggleBtn}
            <button class="action-btn secondary" id="m-exit">🏝️ 回生态岛</button>
          </div>
        </div>
        ${drawerHtml}
        <div class="mission-prompt">🎉 ${unitTag}「${this.ctx.mission.title || meta.displayName}」已经通关啦！</div>
        <div class="mission-feedback">
          <span>${nextCh ? `下一章「${nextCh.unitTag} · ${nextCh.title}」等你来挑战，或重温本章（不清除通关记录）！` : '本学科全册章节已全部通关，太厉害了！随时可以点「章节目录」重温任意单元~'}</span>
          <div class="btn-row">
            ${nextCh ? `<button class="action-btn orange-mega" id="m-go-next-ch">➡️ 挑战下一章：${nextCh.unitTag}</button>` : ''}
            <button class="action-btn gold" id="m-start-replay">🔄 重温本章</button>
            <button class="action-btn secondary" id="m-go-mistakes">📕 去错题本</button>
            <button class="action-btn" id="m-back-island">🏝️ 回生态岛</button>
          </div>
        </div>
      `;
      this._bindChapterDrawer();
      this.panel.querySelector('#m-exit')?.addEventListener('click', () => this.saveAndReturn());
      this.panel.querySelector('#m-back-island')?.addEventListener('click', () => this.saveAndReturn());
      this.panel.querySelector('#m-go-next-ch')?.addEventListener('click', async () => {
        if (nextCh) await this.openSubject(this.subject, { missionId: nextCh.missionId });
      });
      this.panel.querySelector('#m-go-mistakes')?.addEventListener('click', async () => {
        await this.saveAndReturn();
        this.app.openModal('mistakes');
      });
      this.panel.querySelector('#m-start-replay')?.addEventListener('click', async () => {
        await this.openSubject(this.subject, { missionId: this.ctx.mission.missionId, forceReplay: true });
      });
      return;
    }

    // 1. DEMO_GUIDE
    if (phase === 'DEMO_GUIDE') {
      const dq = this.ctx.mission.demoQuestion;
      this.panel.innerHTML = `
        <div class="mission-head">
          <span class="mission-badge">🌟 ${gradeTag}·${meta.displayName} · ${unitTag} 战前热身（不计分）</span>
          <div class="btn-row">
            ${chapterToggleBtn}
            <button class="action-btn secondary" id="m-exit">🏝️ 回生态岛</button>
          </div>
        </div>
        ${drawerHtml}
        <div class="mission-prompt">👀 先看一小步：${dq ? dq.prompt : '看清题目再点大按钮哦！'}</div>
        <div class="mission-feedback">
          <span>💡 先想一想再点选项，答错不扣星，还有线索和队友帮忙！</span>
          <button class="action-btn orange-mega" id="m-go-aim">🚀 开始第 1 题！</button>
        </div>
      `;
      this._bindChapterDrawer();
      this.panel.querySelector('#m-go-aim')?.addEventListener('click', () => this.skipDemo());
      this.panel.querySelector('#m-exit')?.addEventListener('click', () => this.saveAndReturn());
      return;
    }

    // 2. SEGMENT_CHECKPOINT (Math 5+5)
    if (phase === 'SEGMENT_CHECKPOINT') {
      const settleKey = `${this.ctx.mission.missionId}:seg:${snap.currentQuestionIndex}`;
      if (this._settledCacheKey !== settleKey) {
        this._settledCacheKey = settleKey;
        this._settleCurrentBlock(1, false);
        this.app.sound.playVictory();
      }
      const eco = this._settledReport?.eco || {};
      const wallet = this.app.economy.getWallet();
      const capHint = eco.capsuleGranted
        ? '🎁 集章达成，获得 1 颗盲盒扭蛋！'
        : wallet.stampsNeededForNext > 0
          ? `再完成 ${wallet.stampsNeededForNext} 项学习任务即可领 1 颗盲盒！`
          : '今日 2 颗盲盒已全部领完，明天继续加油！';
      const rewardLine = !eco.claimed
        ? '🎉 前半段复习通关！（本段首通奖励已领过）'
        : `${eco.tierLabel}！收获 ⭐+${eco.starsAdded} 🧱+${eco.coinsAdded}（独立首答 ${this._settledReport.firstTryCorrectInBlock || 0}/${this._settledReport.answeredInBlock || 5}）`;
      this.panel.innerHTML = `
        <div class="mission-head">
          <span class="mission-badge">🏁 ${unitTag} · 前半段（5 题）完成！</span>
          <div class="btn-row">
            ${chapterToggleBtn}
            <button class="action-btn secondary" id="m-exit">🏝️ 回生态岛</button>
          </div>
        </div>
        ${drawerHtml}
        <div class="mission-prompt">${rewardLine}</div>
        <div class="mission-feedback">
          <span>${capHint} 进度已保存到第 ${snap.currentQuestionIndex + 1} 题。</span>
          <button class="action-btn orange-mega" id="m-next-seg">继续后半段（第 6～10 题）→</button>
        </div>
      `;
      this._bindChapterDrawer();
      this.panel.querySelector('#m-exit')?.addEventListener('click', () => this.saveAndReturn());
      this.panel.querySelector('#m-next-seg')?.addEventListener('click', async () => {
        this.ctx = core.continueNextSegment(this.ctx, Date.now());
        this.app.combatCtx = this.ctx;
        this._triedWrongIds.clear();
        this._persistCurrentChapter();
        await this.app.worlds.mission.prepareSubject(this.subject, this.ctx.currentQuestion);
        this.renderMission();
      });
      return;
    }

    // 3. SETTLEMENT
    if (phase === 'SETTLEMENT') {
      const settleKey = `${this.ctx.mission.missionId}:done`;
      if (this._settledCacheKey !== settleKey) {
        this._settledCacheKey = settleKey;
        this._settleCurrentBlock(this.ctx.mission.totalSegments === 2 ? 2 : 1, true);
        this.app.sound.playVictory();
      }
      const eco = this._settledReport?.eco || {};
      const wallet = this.app.economy.getWallet();
      const nextCh = this._chapterMeta?.nextChapter;
      const capHint = eco.capsuleGranted
        ? '🎁 集章达成，获得 1 颗新盲盒扭蛋！快去成长中心拆开吧！'
        : wallet.stampsNeededForNext > 0
          ? `今日集章 ${wallet.dailyStampCount % 2}/2 · 再完成 ${wallet.stampsNeededForNext} 项即得 1 颗盲盒！`
          : '今日 2 颗盲盒已全部领齐，可以继续闯下一章或装扮小屋啦！';
      const rewardLine = !eco.claimed
        ? `🎊 ${unitTag}「${this.ctx.mission.title}」复习通关！越练越熟练！`
        : `${eco.tierLabel}！${unitTag}通关收获 ⭐+${eco.starsAdded} 🧱+${eco.coinsAdded}（首答 ${this._settledReport.firstTryCorrectInBlock || 0}/${this._settledReport.answeredInBlock || 5}）`;
      this.panel.innerHTML = `
        <div class="mission-head">
          <span class="mission-badge">🏆 ${meta.displayName} · ${unitTag} 通关大捷！</span>
          <div class="btn-row">
            ${chapterToggleBtn}
            <button class="action-btn secondary" id="m-exit">🏝️ 回生态岛</button>
          </div>
        </div>
        ${drawerHtml}
        <div class="mission-prompt">${rewardLine}</div>
        <div class="mission-feedback">
          <span>${capHint}</span>
          <div class="btn-row">
            ${nextCh ? `<button class="action-btn orange-mega" id="m-go-next-ch" style="min-height:46px;font-size:16px;padding:8px 18px;">➡️ 挑战下一章：${nextCh.unitTag} · ${nextCh.title}</button>` : ''}
            ${eco.capsuleGranted ? `<button class="action-btn gold" id="m-go-box">🎁 去拆盲盒</button>` : ''}
            <button class="action-btn gold" id="m-go-house">🏠 装扮小屋</button>
            <button class="action-btn secondary" id="m-go-island">🏝️ 回生态岛</button>
          </div>
        </div>
      `;
      this._bindChapterDrawer();
      this.panel.querySelector('#m-go-next-ch')?.addEventListener('click', async () => {
        if (nextCh) await this.openSubject(this.subject, { missionId: nextCh.missionId });
      });
      this.panel.querySelector('#m-exit')?.addEventListener('click', () => this.app.switchView('island'));
      this.panel.querySelector('#m-go-island')?.addEventListener('click', () => this.app.switchView('island'));
      this.panel.querySelector('#m-go-house')?.addEventListener('click', () => this.app.switchView('house'));
      this.panel.querySelector('#m-go-box')?.addEventListener('click', async () => {
        await this.app.switchView('island');
        this.app.openModal('growth');
      });
      return;
    }

    // Reset tried-wrong set whenever we move to a fresh question
    if (q && this._trackedQid !== q.id) {
      this._trackedQid = q.id;
      this._triedWrongIds = new Set();
    }

    // Auto-speak English listening prompt smoothly when a fresh question appears!
    if (this.subject === 'english' && phase === 'AIMING' && q && this._lastAutoSpokenQid !== q.id) {
      this._lastAutoSpokenQid = q.id;
      setTimeout(() => {
        if (this.app.view === 'mission' && this.subject === 'english' && this.ctx?.currentQuestion?.id === q.id) {
          this.app.sound.speak(q.audioText || q.prompt, { lang: 'en-US', slow: false });
        }
      }, 360);
    }

    // 4. Active Question (Big Kid-Friendly Tactile Cards + Visual Question Step Progress Bar!)
    const toolsHtml = this._buildSubjectToolbarHtml(q);
    const fb = this.ctx.feedback;
    const isHit = phase === 'HIT_SUCCESS';
    const isAllyDemo = phase === 'WRONG_2_ALLY_DEMO';
    const demoAllyLabel = q?.twinDemo?.allyCharacter === 'pigeon' ? '🕊️ 信鸽队友来示范：' : '🐧 企鹅队友来示范：';
    const demoAnswer = q?.twinDemo?.answerSummary || q?.twinDemo?.answer || '';
    const answeredSet = new Set(snap.answeredQuestionIds || []);
    const firstTryCount = Object.values(this._qResults).filter((r) => r === 'first').length;
    const stepDotsHtml = (this.ctx.mission.questions || [])
      .map((mq, idx) => {
        const res = this._qResults[idx];
        const isCurrent = idx === snap.currentQuestionIndex;
        const alreadyDone = res || answeredSet.has(mq.id);
        const cls = isCurrent
          ? (isHit ? (res === 'hint' ? 'hint' : 'done') : 'current')
          : res === 'hint'
            ? 'hint'
            : alreadyDone
              ? 'done'
              : '';
        const txt = cls === 'done' ? '✓' : cls === 'hint' ? '!' : String(idx + 1);
        return `<span class="step-dot ${cls}" title="第 ${idx + 1} 题">${txt}</span>`;
      })
      .join('');

    this.panel.innerHTML = `
      <div class="mission-head">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="mission-badge">${gradeTag}·${meta.displayName} · ${unitTag} · 第 ${qNum}/${total} 题</span>
          <span class="mission-badge" style="background:#ffe7d6;color:#b84300;">🔥 连击 ${this.ctx.streak || 0}</span>
          ${this._sessionWrongCount > 0 ? `<span class="mission-badge" style="background:#ffe5e2;color:#b42318;">📕 本关错 ${this._sessionWrongCount}</span>` : ''}
          ${toolsHtml}
        </div>
        <div class="btn-row">
          ${chapterToggleBtn}
          <button class="action-btn secondary" id="m-exit">🏝️ 回生态岛</button>
        </div>
      </div>
      ${drawerHtml}
      <div class="step-progress-row">
        <div class="step-dots">${stepDotsHtml}</div>
        <span class="step-summary">${this.ctx.mission.fullUnitLabel || unitTag} · ${this.ctx.mission.title || meta.displayName}${firstTryCount > 0 ? ` · 首答对 ${firstTryCount}` : ''}</span>
      </div>
      <div class="mission-prompt">${q ? q.prompt : ''}</div>
      ${
        isAllyDemo && q?.twinDemo
          ? `
        <div class="mission-feedback" style="background:#eef7ff;border-color:#93c5fd;">
          <div>
            <strong>${demoAllyLabel}</strong>${q.twinDemo.prompt}<br/>
            <span>${(q.twinDemo.steps || []).join(' → ')}${demoAnswer ? ` → <strong>${demoAnswer}</strong>` : ''}</span>
          </div>
          <button class="action-btn orange-mega" id="m-finish-demo">看懂啦，我来答！</button>
        </div>`
          : `
        <div class="mission-options">
          ${(q?.options || [])
            .map((opt, idx) => {
              const isTriedWrong = !isHit && this._triedWrongIds.has(opt.id);
              const cls =
                isHit && opt.isCorrect
                  ? 'correct'
                  : isTriedWrong
                    ? 'wrong tried-wrong'
                    : '';
              const badge = ['🅰️', '🅱️', '🅲'][idx] || `${String.fromCharCode(65 + idx)}.`;
              return `<button class="opt-btn ${cls}" data-opt="${opt.id}" ${isHit || isTriedWrong ? 'disabled' : ''}><span>${badge}</span><span>${opt.label}</span>${isTriedWrong ? '<small class="opt-tried-tag">已试过</small>' : ''}</button>`;
            })
            .join('')}
        </div>`
      }
      ${
        fb && !isAllyDemo
          ? `
        <div class="mission-feedback">
          <span>${isHit ? '🌟 ' : '💡 '}${fb.message || fb.hint || ''}</span>
          ${isHit ? `<button class="action-btn orange-mega" id="m-next-q">${qNum >= total ? '查看本关收获 →' : '下一题 →'}</button>` : ''}
        </div>`
          : ''
      }
    `;

    this._bindChapterDrawer();
    this.panel.querySelector('#m-exit')?.addEventListener('click', () => this.saveAndReturn());
    this._bindSubjectToolbar(q);

    this.panel.querySelectorAll('[data-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const optId = btn.dataset.opt;
        const nextCtx = core.submitAnswer(this.ctx, optId, Date.now());
        this.ctx = nextCtx;
        this.app.combatCtx = nextCtx;

        if (nextCtx.lastAttempt && q) {
          this.app.store.recordAttempt(this.subject, nextCtx.lastAttempt, q);
        }
        this._persistCurrentChapter();

        if (nextCtx.phase === 'HIT_SUCCESS') {
          const isFirst = this._triedWrongIds.size === 0;
          this._qResults[snap.currentQuestionIndex] = isFirst ? 'first' : 'hint';
          this.app.economy.recordStudyAttempt({ isCorrect: true, isFirstTry: isFirst });
          const streak = nextCtx.streak || 1;
          this.app.worlds.mission.playHitCelebration(streak);
          const msg = streak >= 3 ? `🌈 ${streak} 连击！${HIT_CHEERS[this.subject]}` : HIT_CHEERS[this.subject];
          this.app.showCheerBanner(msg);
        } else if (nextCtx.phase === 'CHAMBER_LOCK') {
          // Friendly anti-rapid-guessing warm-up — NEVER treat as wrong answer!
          this.app.sound.playPop();
          this.app.showToast('⏱️ 先看清题目，1 秒后就能作答哦（不算错）', 1800);
        } else if (nextCtx.phase === 'WRONG_2_ALLY_DEMO') {
          if (this._triedWrongIds.size === 0) this._sessionWrongCount += 1;
          this._triedWrongIds.add(optId);
          this.app.economy.recordStudyAttempt({ isCorrect: false, isFirstTry: false });
          this.app.worlds.mission.showAllyDemoHelper();
          this.app.showToast('📕 已自动收入错题本，看完队友示范再答一次！', 2200);
        } else {
          if (this._triedWrongIds.size === 0) this._sessionWrongCount += 1;
          this._triedWrongIds.add(optId);
          this.app.economy.recordStudyAttempt({ isCorrect: false, isFirstTry: false });
          this.app.worlds.mission.playSoftHintFeedback();
          this.app.showToast('📕 已自动记入错题本，看看线索再试一次~', 2000);
        }
        this.app.refreshHud();
        this.renderMission();
      });
    });

    this.panel.querySelector('#m-finish-demo')?.addEventListener('click', () => {
      // Child already spent time reading the demo -> pre-warm questionEnteredAt so they can answer right away without hitting CHAMBER_LOCK!
      this.ctx = core.completeAllyDemo(this.ctx, Date.now() - 1300);
      this.app.combatCtx = this.ctx;
      this.renderMission();
    });

    this.panel.querySelector('#m-next-q')?.addEventListener('click', async () => {
      this.ctx = core.acknowledgeHitAndAdvance(this.ctx, Date.now());
      this.app.combatCtx = this.ctx;
      this._triedWrongIds.clear();
      this._persistCurrentChapter();
      if (this.ctx.phase === 'AIMING' && (this.subject === 'math' || this.subject === 'science')) {
        await this.app.worlds.mission.prepareSubject(this.subject, this.ctx.currentQuestion);
      }
      this.renderMission();
      // Gently show deferred 20-min eye rest between questions, never mid-question!
      if (this.app.eyeRestPending) {
        this.app.flushDeferredEyeRest();
      }
    });
  }

  _buildSubjectToolbarHtml(q) {
    if (this.subject === 'math') {
      const bp = this.app.worlds.mission.mathBlueprint;
      if (bp?.mode === 'scale') {
        return `
          <button class="action-btn gold" id="tool-math-scale">📏 比一比长度尺度</button>
          <button class="action-btn secondary" id="tool-read-zh">🔊 读题</button>
        `;
      }
      return `
        <button class="action-btn gold" id="tool-math-stack">🧱 啪啪摞积木（${bp.placed}/${bp.slots.length}）</button>
        <button class="action-btn secondary" id="tool-read-zh">🔊 读题</button>
      `;
    }
    if (this.subject === 'english') {
      return `
        <button class="action-btn" id="tool-en-normal">🔊 再听一遍</button>
        <button class="action-btn gold" id="tool-en-slow">🐢 慢速读</button>
      `;
    }
    if (this.subject === 'science') {
      const mode = this.app.worlds.mission.scienceState.mode;
      const label =
        mode === 'magnet'
          ? '🧲 吸一吸实验'
          : mode === 'bridge'
            ? '🚗 小车过桥'
            : mode === 'light'
              ? '🔦 打开手电筒'
              : '🔍 放大镜观察';
      return `
        <button class="action-btn gold" id="tool-sci-exp">${label}</button>
        <button class="action-btn secondary" id="tool-read-zh">🔊 读题</button>
      `;
    }
    return `<button class="action-btn secondary" id="tool-read-zh">🔊 听老师读题</button>`;
  }

  _bindSubjectToolbar(q) {
    this.panel.querySelector('#tool-read-zh')?.addEventListener('click', () => {
      this.app.sound.speak(q?.audioText || q?.prompt, { lang: 'zh-CN', slow: false });
    });
    this.panel.querySelector('#tool-en-normal')?.addEventListener('click', () => {
      this.app.sound.speak(q?.audioText || q?.prompt, { lang: 'en-US', slow: false });
    });
    this.panel.querySelector('#tool-en-slow')?.addEventListener('click', () => {
      this.app.sound.speak(q?.audioText || q?.prompt, { lang: 'en-US', slow: true });
    });
    this.panel.querySelector('#tool-math-scale')?.addEventListener('click', () => {
      this.app.worlds.mission.pulseMathScaleDemo();
    });
    this.panel.querySelector('#tool-math-stack')?.addEventListener('click', () => {
      const count = this.app.worlds.mission.stackOneMathBrick();
      const btn = this.panel.querySelector('#tool-math-stack');
      const bp = this.app.worlds.mission.mathBlueprint;
      if (btn) btn.textContent = `🧱 啪啪摞积木（${count}/${bp.slots.length}）`;
    });
    this.panel.querySelector('#tool-sci-exp')?.addEventListener('click', () => {
      this.app.worlds.mission.triggerScienceExperiment();
    });
  }

  saveAndReturn() {
    // Exiting a completed-chapter prompt or replay NEVER erases chapter completion!
    if ((this._isCompletedPrompt || this._isReplay) && this.subject && this.subject !== 'pinyin') {
      this._completedBackupSnapshot = null;
      this._isCompletedPrompt = false;
      this._isReplay = false;
      this.app.refreshHud();
      this.app.switchView('island');
      this.app.showToast('✅ 已保留本章通关记录！', 1800);
      return;
    }

    let savedDone = 0;
    let savedTotal = 5;
    let isFinished = false;
    let unitTag = '';
    if (this.ctx && this.subject && this.subject !== 'pinyin') {
      unitTag = this.ctx.mission?.unitTag || '';
      // If child clicks Exit right while HIT_SUCCESS is showing, auto-advance first so the answered question is cleanly banked!
      if (this.ctx.phase === 'HIT_SUCCESS') {
        this.ctx = core.acknowledgeHitAndAdvance(this.ctx, Date.now());
        this.app.combatCtx = this.ctx;
        if (this.ctx.phase === 'SETTLEMENT' || this.ctx.phase === 'SEGMENT_CHECKPOINT') {
          const isFinal = this.ctx.phase === 'SETTLEMENT';
          const segNo = this.ctx.phase === 'SEGMENT_CHECKPOINT' ? 1 : (this.ctx.mission.totalSegments === 2 ? 2 : 1);
          const settleKey = `${this.ctx.mission.missionId}:${isFinal ? 'done' : `seg:${this.ctx.snapshot.currentQuestionIndex}`}`;
          if (this._settledCacheKey !== settleKey) {
            this._settledCacheKey = settleKey;
            this._settleCurrentBlock(segNo, isFinal);
          }
        }
      }
      this._persistCurrentChapter();
      savedDone = (this.ctx.snapshot.answeredQuestionIds || []).length;
      savedTotal = this.ctx.mission?.questions?.length || 5;
      isFinished = Boolean(this.ctx.snapshot.isFinished);
    }

    this.app.refreshHud();
    this.app.switchView('island');
    if (isFinished) {
      this.app.showToast(`🏆 ${unitTag} ${savedTotal}/${savedTotal} 题已完成并保存，下次进入自动开启下一章！`, 2400);
    } else if (savedDone > 0) {
      this.app.showToast(`💾 已保存${unitTag}进度（${savedDone}/${savedTotal} 题），随时回来接着闯关！`, 2200);
    }
  }

  // ---- PINYIN 3D RUNE CRUCIBLE FORGE (Huge Color-Coded 3-Tray Toy Keys!) ----
  _isGrade4Pinyin() {
    return this.app.getActiveGrade?.() === 'grade4';
  }

  _getPinyinSummary() {
    return this._isGrade4Pinyin() ? getGrade4PinyinSummary() : this.app.store.getPinyinSummary();
  }

  _getPinyinDrill(drillId) {
    return this._isGrade4Pinyin() ? getGrade4PinyinDrillById(drillId) : content.getPinyinDrillById(drillId);
  }

  _savePinyinProgress(advanceIfCorrect = false) {
    if (!this.pinyinDrill) return 0;
    const total = (this.pinyinDrill.items || []).length || 6;
    const doneIdx = advanceIfCorrect && this.pinyinFeedback?.isCorrect
      ? Math.min(total, this.pinyinIdx + 1)
      : this.pinyinIdx;
    const grade = this.app.getActiveGrade?.() || 'grade2';
    if (doneIdx > 0 && doneIdx < total) {
      this.app.economy.savePinyinDraft(grade, {
        drillId: this.pinyinDrill.id,
        drillTitle: this.pinyinDrill.title,
        idx: doneIdx,
        total,
        results: this._pinyinResults,
      });
    }
    return doneIdx;
  }

  async openPinyinHub(drillId = null, targetItemId = null) {
    this.subject = 'pinyin';
    const grade = this.app.getActiveGrade?.() || 'grade2';
    const summary = this._getPinyinSummary();
    const draft = !drillId && !targetItemId ? this.app.economy.getPinyinDraft(grade) : null;
    const chosenId = drillId || draft?.drillId || summary.recommendedNextDrill?.id || summary.nextDrillId || summary.drills[0]?.id;
    this.pinyinDrill = this._getPinyinDrill(chosenId);
    const totalItems = (this.pinyinDrill?.items || []).length || 6;
    let targetIdx = 0;
    let restoredResults = {};
    if (targetItemId) {
      targetIdx = Math.max(0, (this.pinyinDrill?.items || []).findIndex((it) => it.id === targetItemId));
    } else if (draft && draft.drillId === this.pinyinDrill?.id && draft.idx > 0 && draft.idx < totalItems) {
      targetIdx = draft.idx;
      restoredResults = { ...(draft.results || {}) };
    }
    this.pinyinIdx = targetIdx;
    this._pinyinResults = restoredResults;
    this._resetPinyinItem();

    await this.app.switchView('mission');
    await this.app.worlds.mission.prepareSubject('pinyin');
    this.app.worlds.mission.activate();
    this.renderPinyinForge();
    if (draft && targetIdx > 0 && !targetItemId) {
      this.app.showToast(`💾 已续接上次拼音进度：${this.pinyinDrill.title}（第 ${targetIdx + 1}/${totalItems} 字）`, 2200);
    }
  }

  _resetPinyinItem() {
    // ZERO illegal pre-filled syllable like "sǖ"! Start cleanly empty so kids choose step-by-step!
    this.pinyinPick = {
      initial: null,
      finalStr: null,
      tone: null,
    };
    this.pinyinLock = { initial: false, final: false };
    this.pinyinFeedback = null;
    this._pinyinHadWrongOnWord = false;
    this._pinyinPickerOpen = false;
    this.app.worlds.mission?.updatePinyinSlotLabel?.(0, '声', false);
    this.app.worlds.mission?.updatePinyinSlotLabel?.(1, '韵', false);
    this.app.worlds.mission?.updatePinyinSlotLabel?.(2, '调', false);
  }

  renderPinyinForge() {
    if (!this.panel || !this.pinyinDrill) return;
    this.panel.classList.remove('hidden');

    const summary = this._getPinyinSummary();
    const gradeTag = this._isGrade4Pinyin() ? '四上·三四年级汇总' : '二上';
    const drillIndex = Math.max(0, summary.drills.findIndex((d) => d.id === this.pinyinDrill.id)) + 1;
    const item = this.pinyinDrill.items[this.pinyinIdx];
    const hasInit = this.pinyinPick.initial !== null;
    const hasFin = this.pinyinPick.finalStr !== null;
    const hasTone = this.pinyinPick.tone !== null;
    const allPicked = hasInit && hasFin && hasTone;
    const toneIcons = { 1: 'ˉ', 2: 'ˊ', 3: 'ˇ', 4: 'ˋ' };
    const preview = allPicked
      ? core.formatToneSyllable(this.pinyinPick.initial, this.pinyinPick.finalStr, this.pinyinPick.tone)
      : `${hasInit ? (this.pinyinPick.initial || '零') : '_'} · ${hasFin ? this.pinyinPick.finalStr.replace(/v/g, 'ü') : '_'} · ${hasTone ? toneIcons[this.pinyinPick.tone] : '_'}`;

    const pyDotsHtml = (this.pinyinDrill.items || [])
      .map((w, idx) => {
        const res = this._pinyinResults[idx];
        const cls = idx === this.pinyinIdx
          ? (this.pinyinFeedback?.isCorrect ? (res === 'hint' ? 'hint' : 'done') : 'current')
          : res === 'hint'
            ? 'hint'
            : res === 'first'
              ? 'done'
              : '';
        return `<span class="step-dot ${cls}" title="${w.hanzi}">${cls === 'done' ? '✓' : w.hanzi}</span>`;
      })
      .join('');

    this.panel.classList.add('pinyin-compact');
    this.panel.innerHTML = `
      <div class="mission-head py-top-row">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="mission-badge">🔥 ${gradeTag}·${this.pinyinDrill.title}（${this.pinyinIdx + 1}/${this.pinyinDrill.items.length} · 组 ${drillIndex}/${summary.totalDrills || 8}）</span>
          <div class="step-dots">${pyDotsHtml}</div>
        </div>
        <div class="btn-row">
          <button class="action-btn secondary" id="py-drill-toggle" aria-expanded="${this._pinyinPickerOpen ? 'true' : 'false'}">📚 切换关卡 ${this._pinyinPickerOpen ? '▴' : '▾'}</button>
          <button class="action-btn secondary" id="py-exit">🏝️ 回生态岛</button>
        </div>
      </div>

      ${
        this._pinyinPickerOpen
          ? `<div class="py-drill-drawer">
               ${summary.drills.map((d) => `
                 <button class="chip-btn ${d.id === this.pinyinDrill.id ? 'active' : ''}" data-pick-drill="${d.id}">${d.completed ? '✅ ' : ''}${d.title}</button>
               `).join('')}
             </div>`
          : ''
      }

      <div class="py-header-bar">
        <div class="py-hanzi-tile">${item.hanzi}</div>
        <div style="flex:1;min-width:120px;">
          <div style="font-size:14px;color:var(--ink-soft);font-weight:800;">词语：「${item.wordContext}」</div>
          <div style="font-size:15.5px;font-weight:900;">${
            this.pinyinFeedback
              ? `${this.pinyinFeedback.isCorrect ? '🎉 ' : '💡 '}${this.pinyinFeedback.isCorrect ? (this.pinyinFeedback.ruleTip || '拼读完全正确！') : this.pinyinFeedback.specificClue}`
              : allPicked
                ? '✨ 3 块符文就位！点「投入锻造」验证'
                : '按 ①声母 → ②韵母 → ③声调 依次选出（再点可取消）'
          }</div>
        </div>
        <div class="py-preview-pill ${allPicked ? 'ready' : ''}">${preview}</div>
        <button class="action-btn" id="py-speak" style="min-height:42px;padding:7px 14px;font-size:15px;">🔊 听读音</button>
      </div>

      <div class="py-trays">
        <div class="py-tray py-tray-init ${!hasInit && !this.pinyinLock.initial ? 'step-focus' : ''} ${this.pinyinLock.initial ? 'locked-ok' : ''}">
          <span class="py-tray-label">${this.pinyinLock.initial ? '✅ 声母对啦' : '🔵 ① 声母'}</span>
          <div class="py-keys">
            ${(item.initialChoices || []).map((c) => `
              <button class="py-key ${this.pinyinPick.initial === c ? 'active' : ''} ${this.pinyinLock.initial && this.pinyinPick.initial === c ? 'locked' : ''}" data-py-init="${c}" ${this.pinyinLock.initial ? 'disabled' : ''}>${c || '零'}</button>
            `).join('')}
          </div>
        </div>

        <div class="py-tray py-tray-fin ${hasInit && !hasFin && !this.pinyinLock.final ? 'step-focus' : ''} ${this.pinyinLock.final ? 'locked-ok' : ''}">
          <span class="py-tray-label">${this.pinyinLock.final ? '✅ 韵母对啦' : '🟢 ② 韵母'}</span>
          <div class="py-keys">
            ${(item.finalChoices || []).map((c) => `
              <button class="py-key ${this.pinyinPick.finalStr === c ? 'active' : ''} ${this.pinyinLock.final && this.pinyinPick.finalStr === c ? 'locked' : ''}" data-py-fin="${c}" ${this.pinyinLock.final ? 'disabled' : ''}>${c.replace(/v/g, 'ü')}</button>
            `).join('')}
          </div>
        </div>

        <div class="py-tray py-tray-tone ${hasInit && hasFin && !hasTone ? 'step-focus' : ''}">
          <div style="display:flex;align-items:center;gap:8px;flex:1;flex-wrap:wrap;">
            <span class="py-tray-label">🟡 ③ 声调</span>
            <div class="py-keys">
              ${[
                [1, 'ˉ 一声'],
                [2, 'ˊ 二声'],
                [3, 'ˇ 三声'],
                [4, 'ˋ 四声'],
              ].map(([t, lbl]) => `
                <button class="py-key ${this.pinyinPick.tone === t ? 'active' : ''}" data-py-tone="${t}">${lbl}</button>
              `).join('')}
            </div>
          </div>
          ${
            this.pinyinFeedback?.isCorrect
              ? `<button class="action-btn orange-mega py-cta-btn" id="py-next">${this.pinyinIdx + 1 < this.pinyinDrill.items.length ? '✨ 下一个字 →' : '🎁 完成领奖！'}</button>`
              : `<button class="action-btn orange-mega py-cta-btn" id="py-forge" ${allPicked ? '' : 'disabled'}>🔥 投入锻造！</button>`
          }
        </div>
      </div>
    `;

    this.panel.querySelector('#py-exit')?.addEventListener('click', () => {
      const total = (this.pinyinDrill?.items || []).length || 6;
      const finishedLast = Boolean(this.pinyinFeedback?.isCorrect && this.pinyinIdx + 1 >= total);
      this.panel.classList.remove('pinyin-compact');
      if (finishedLast) {
        if (this._isGrade4Pinyin()) {
          claimGrade4PinyinReward(this.pinyinDrill.id);
        } else {
          this.app.store.claimPinyinDrillReward(this.pinyinDrill.id);
          this.app.growth.syncFromStore(this.app.store);
        }
        this.app.economy.clearPinyinDraft(this.app.getActiveGrade());
        const eco = this.app.economy.awardPinyinDrill(this.pinyinDrill.id);
        this.app.refreshHud();
        this.app.switchView('island');
        this.app.showToast(
          eco.claimed
            ? `🔥 「${this.pinyinDrill.title}」已完成！收获 ⭐+${eco.starsAdded} 🧱+${eco.coinsAdded}`
            : `🔥 「${this.pinyinDrill.title}」已完成并保存！`,
          2600
        );
        return;
      }
      const savedCount = this._savePinyinProgress(true);
      this.app.refreshHud();
      this.app.switchView('island');
      if (savedCount > 0) {
        this.app.showToast(`💾 拼音进度已保存（当前组 ${savedCount}/${total} 字），回来接着拼！`, 2200);
      }
    });
    this.panel.querySelector('#py-speak')?.addEventListener('click', () => {
      this.app.sound.speak(`${item.wordContext}，${item.hanzi}`, { lang: 'zh-CN' });
    });
    this.panel.querySelector('#py-drill-toggle')?.addEventListener('click', () => {
      this._pinyinPickerOpen = !this._pinyinPickerOpen;
      this.app.sound.playPop();
      this.renderPinyinForge();
    });
    this.panel.querySelectorAll('[data-pick-drill]').forEach((b) =>
      b.addEventListener('click', () => {
        this._pinyinPickerOpen = false;
        this.openPinyinHub(b.dataset.pickDrill);
      })
    );
    this.panel.querySelectorAll('[data-py-init]').forEach((b) =>
      b.addEventListener('click', () => {
        if (this.pinyinLock.initial) return;
        const val = b.dataset.pyInit;
        if (this.pinyinPick.initial === val) {
          this.pinyinPick.initial = null;
          this.app.sound.playPop();
          this.app.worlds.mission.updatePinyinSlotLabel?.(0, '声', false);
        } else {
          this.pinyinPick.initial = val;
          this.app.worlds.mission.pulsePinyinSlot(0, val || '零');
        }
        this.renderPinyinForge();
      })
    );
    this.panel.querySelectorAll('[data-py-fin]').forEach((b) =>
      b.addEventListener('click', () => {
        if (this.pinyinLock.final) return;
        const val = b.dataset.pyFin;
        if (this.pinyinPick.finalStr === val) {
          this.pinyinPick.finalStr = null;
          this.app.sound.playPop();
          this.app.worlds.mission.updatePinyinSlotLabel?.(1, '韵', false);
        } else {
          this.pinyinPick.finalStr = val;
          this.app.worlds.mission.pulsePinyinSlot(1, val.replace(/v/g, 'ü'));
        }
        this.renderPinyinForge();
      })
    );
    this.panel.querySelectorAll('[data-py-tone]').forEach((b) =>
      b.addEventListener('click', () => {
        const val = Number(b.dataset.pyTone);
        if (this.pinyinPick.tone === val) {
          this.pinyinPick.tone = null;
          this.app.sound.playPop();
          this.app.worlds.mission.updatePinyinSlotLabel?.(2, '调', false);
        } else {
          this.pinyinPick.tone = val;
          this.app.worlds.mission.pulsePinyinSlot(2, ['ˉ', 'ˊ', 'ˇ', 'ˋ'][val - 1]);
        }
        this.renderPinyinForge();
      })
    );
    this.panel.querySelector('#py-forge')?.addEventListener('click', () => {
      if (this.pinyinPick.initial === null || this.pinyinPick.finalStr === null || this.pinyinPick.tone === null) return;
      const res = core.evaluatePinyinAttempt(item, this.pinyinPick);
      this.pinyinFeedback = res;
      this.pinyinLock.initial = Boolean(res.lockInitial);
      this.pinyinLock.final = Boolean(res.lockFinal);
      if (this.pinyinLock.initial) {
        this.app.worlds.mission.updatePinyinSlotLabel(0, this.pinyinPick.initial || '零', true);
      }
      if (this.pinyinLock.final) {
        this.app.worlds.mission.updatePinyinSlotLabel(1, this.pinyinPick.finalStr.replace(/v/g, 'ü'), true);
      }
      if (!this._isGrade4Pinyin()) {
        this.app.store.recordPinyinAttempt(item, res);
      }
      if (res.isCorrect) {
        const isFirst = !this._pinyinHadWrongOnWord;
        this._pinyinResults[this.pinyinIdx] = isFirst ? 'first' : 'hint';
        this.app.economy.recordStudyAttempt({ isCorrect: true, isFirstTry: isFirst });
        if (isFirst) {
          const cleared = this.app.economy.resolvePinyinMistake(item.id);
          if (cleared) {
            const bonus = this.app.economy.awardMistakeSolved(`py_${item.id}`);
            if (bonus.claimed) this.app.showToast('🎉 攻克拼音易错字！奖励 🧱+1 积木币！', 2200);
          }
        }
        this.app.worlds.mission.updatePinyinSlotLabel(2, ['ˉ', 'ˊ', 'ˇ', 'ˋ'][this.pinyinPick.tone - 1], true);
        this.app.worlds.mission.playHitCelebration(2);
        this.app.showCheerBanner(HIT_CHEERS.pinyin);
        this._savePinyinProgress(true);
      } else {
        this._pinyinHadWrongOnWord = true;
        this.app.economy.recordStudyAttempt({ isCorrect: false, isFirstTry: false });
        this.app.economy.recordPinyinMistake({
          item,
          drillId: this.pinyinDrill.id,
          drillTitle: this.pinyinDrill.title,
          grade: this.app.getActiveGrade(),
          clue: res.specificClue,
        });
        this.app.worlds.mission.playSoftHintFeedback();
        this.app.showToast(`📕 「${item.hanzi}」已自动收入错题本！`, 2000);
      }
      this.app.refreshHud();
      this.renderPinyinForge();
    });
    const goNext = () => {
      if (this.pinyinIdx + 1 < this.pinyinDrill.items.length) {
        this.pinyinIdx += 1;
        this._resetPinyinItem();
        this.renderPinyinForge();
      } else {
        this.panel.classList.remove('pinyin-compact');
        if (this._isGrade4Pinyin()) {
          claimGrade4PinyinReward(this.pinyinDrill.id);
        } else {
          this.app.store.claimPinyinDrillReward(this.pinyinDrill.id);
          this.app.growth.syncFromStore(this.app.store);
        }
        this.app.economy.clearPinyinDraft(this.app.getActiveGrade());
        const eco = this.app.economy.awardPinyinDrill(this.pinyinDrill.id);
        this.app.refreshHud();
        this.app.sound.playVictory();
        this.app.showToast(
          eco.claimed
            ? `🔥 拼音特训通关！收获 ⭐+${eco.starsAdded} 🧱+${eco.coinsAdded}${eco.capsuleGranted ? ' + 🎁盲盒×1！' : ''}`
            : `🔥 拼音复习通关！「${this.pinyinDrill.title}」已巩固完成（本组首通奖励已领过）`,
          3200
        );
        this.app.switchView('island');
      }
    };
    this.panel.querySelector('#py-next')?.addEventListener('click', goNext);
  }
}
