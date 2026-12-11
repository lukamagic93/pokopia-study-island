const {
  createWorkspaceStore,
  getMissionById,
  createCombatContext,
  skipDemo,
  finishDemoStep,
  submitAnswer,
  completeAllyDemo,
  acknowledgeHitAndAdvance,
} = require('../../core');

const SUBJECT = 'science';
const ANSWER_PHASES = ['AIMING', 'CHAMBER_LOCK', 'WRONG_1_HINT'];

Page({
  data: {
    home: null,
    title: '',
    phase: '',
    question: null,
    options: [],
    feedback: null,
    demo: null,
    demoButtonLabel: '',
    canAnswer: false,
    command: null,
    stepIndex: 0,
    totalSteps: 5,
    muted: false,
    report: null,
  },

  onLoad() {
    this._store = createWorkspaceStore();
    this._commandSeq = 0;
    this.setData({ muted: this._store.getProfile().soundMuted });
  },

  onShow() {
    if (!this._ctx) this.showLessons();
  },

  showLessons() {
    this._ctx = null;
    this._report = null;
    const card = this._store.getHomeCards().find((entry) => entry.subject === SUBJECT);
    const mission = getMissionById(card.todayMissionId);
    this.setData({
      home: {
        card,
        curriculum: mission.curriculum,
        cards: mission.knowledgeCards,
        mode: card.status === 'completed' || card.status === 'review' ? 'replay' : 'today',
      },
      phase: '',
      report: null,
      command: null,
    });
  },

  startMission(event) {
    const { mode } = event.currentTarget.dataset;
    const launch = this._store.startOrResumeMission(SUBJECT, { mode });
    if (!launch || launch.mode === 'completed') {
      this.showLessons();
      return;
    }
    this._report = null;
    this.setData({ home: null, report: null });
    this.renderContext(createCombatContext(launch.mission, launch.snapshot));
  },

  renderContext(ctx) {
    this._ctx = ctx;
    const { mission, currentQuestion, phase, feedback, snapshot, demoSubStep } = ctx;
    const nextButtonLabel = { read: '看怎么答', select: '看答案', result: '开始闯关' };
    const showDemo = phase === 'WRONG_2_ALLY_DEMO';
    this._commandSeq += 1;
    this.setData({
      title: mission.title,
      phase,
      question: currentQuestion?.prompt || null,
      options: (currentQuestion?.options || []).map(({ id, label }) => ({ id, label })),
      feedback: feedback ? {
        title: feedback.title,
        message: showDemo ? feedback.message : feedback.specificClue || feedback.explanation || feedback.message,
        selectedOptionId: feedback.selectedOptionId || '',
      } : null,
      demo: showDemo ? feedback.twinDemo : null,
      canAnswer: ANSWER_PHASES.includes(phase),
      demoButtonLabel: phase === 'DEMO_GUIDE' ? nextButtonLabel[demoSubStep] : '',
      command: { ...ctx.lastCanvasCommand, seq: this._commandSeq },
      stepIndex: Math.min(snapshot.currentQuestionIndex, mission.questions.length - 1),
      totalSteps: mission.questions.length,
      report: phase === 'SETTLEMENT' ? this._report : null,
    });
  },

  advanceDemo() {
    const ctx = finishDemoStep(this._ctx);
    if (ctx.snapshot.demoCompleted) this._store.saveAndExit(SUBJECT, ctx.snapshot);
    this.renderContext(ctx);
  },

  skipWarmup() {
    const ctx = skipDemo(this._ctx);
    this._store.saveAndExit(SUBJECT, ctx.snapshot);
    this.renderContext(ctx);
  },

  chooseAnswer(event) {
    const previous = this._ctx;
    if (!previous || !ANSWER_PHASES.includes(previous.phase)) return;
    const ctx = submitAnswer(previous, event.currentTarget.dataset.option);
    if (ctx === previous) return;
    if (ctx.lastAttempt) {
      this._store.recordAttempt(SUBJECT, ctx.lastAttempt, previous.currentQuestion);
      // 即使在读答对的讲解时离开，重进也从下一题开始。
      const afterFeedback = ctx.phase === 'HIT_SUCCESS' ? acknowledgeHitAndAdvance(ctx) : ctx;
      if (afterFeedback.phase === 'SETTLEMENT') {
        this._report = this._store.settleSegmentOrMission(SUBJECT, afterFeedback.snapshot, afterFeedback.mission);
      } else {
        this._store.saveAndExit(SUBJECT, afterFeedback.snapshot);
      }
    }
    this.renderContext(ctx);
  },

  nextQuestion() {
    if (this._ctx?.phase === 'HIT_SUCCESS') this.renderContext(acknowledgeHitAndAdvance(this._ctx));
  },

  retryAfterDemo() {
    if (this._ctx?.phase === 'WRONG_2_ALLY_DEMO') this.renderContext(completeAllyDemo(this._ctx));
  },
});
