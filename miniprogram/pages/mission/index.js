const {
  SUBJECT_META, MISSION_SUBJECTS,
  createCombatContext, skipDemo, finishDemoStep, selectOptionPreview,
  submitAnswer, completeAllyDemo, acknowledgeHitAndAdvance, continueNextSegment,
} = require('../../core');
const { getStore, navigate, returnHome, displayOptions } = require('../shared/workspace');

const CAN_ANSWER = ['AIMING', 'CHAMBER_LOCK', 'WRONG_1_HINT'];
const ANIMATED_COMMANDS = ['FIRE_HIT', 'FIRE_RICOCHET', 'ALLY_DEMO_STRIKE'];
const DEMO_ACTIONS = { read: '看怎么答', select: '看答案', result: '开始闯关' };

// promptPinyin 标注的是字表，题干仍以原文为准。
function promptTokens(question) {
  const readings = new Map((question.promptPinyin || []).map(({ char, pinyin }) => [char, pinyin]));
  const parts = [];
  let text = '';
  for (const char of question.prompt) {
    const pinyin = readings.get(char);
    if (!pinyin) {
      text += char;
      continue;
    }
    if (text) parts.push({ text });
    parts.push({ text: char, pinyin });
    text = '';
  }
  if (text) parts.push({ text });
  return parts.map((token, index) => ({ ...token, index }));
}

Page({
  data: {
    subject: '',
    subjectName: '',
    profile: null,
    title: '',
    phase: '',
    stepIndex: 0,
    totalSteps: 5,
    questionNumber: 1,
    questionTotal: 0,
    segmentLabel: '',
    canvasCommand: null,
    question: null,
    options: [],
    selection: '',
    feedback: null,
    teammate: null,
    warmingUp: false,
    demoAction: '',
    canAnswer: false,
    animating: false,
    helpOpen: false,
    error: '',
  },

  onLoad({ subject, mode = 'today' } = {}) {
    this._store = getStore();
    if (!MISSION_SUBJECTS.includes(subject) || !['today', 'legacy', 'replay'].includes(mode)) {
      this.setData({ error: '请从首页选择要玩的学科。' });
      return;
    }

    const launch = this._store.startOrResumeMission(subject, { mode });
    if (!launch || launch.mode === 'completed') {
      this.setData({ error: launch ? '这关已经完成了，可以回首页再玩。' : '上次的关卡已结束，回首页开始今日新关。' });
      return;
    }

    const { mission, snapshot } = launch;
    this._report = null;
    this._settlementOpen = false;
    this.setData({
      subject,
      subjectName: SUBJECT_META[subject].displayName,
      title: mission.title,
      questionTotal: mission.questions.length,
      profile: this._store.getProfile(),
      knowledgeCards: mission.knowledgeCards,
    });
    this.renderContext(createCombatContext(mission, snapshot));
  },

  onShow() {
    if (this._store) this.setData({ profile: this._store.getProfile() });
    if (this._continueOnShow && this._ctx?.phase === 'SEGMENT_CHECKPOINT') {
      this._continueOnShow = false;
      this._report = null;
      this.renderContext(continueNextSegment(this._ctx));
    }
  },

  onUnload() {
    clearTimeout(this._animationTimer);
  },

  renderContext(ctx, selection) {
    const previous = this._ctx;
    const { currentQuestion: question, phase, feedback, mission, snapshot, lastCanvasCommand } = ctx;
    const questionChanged = previous?.currentQuestion?.id !== question?.id;
    const showTeammate = phase === 'WRONG_2_ALLY_DEMO';
    const warmingUp = phase === 'DEMO_GUIDE';
    this._ctx = ctx;
    this.setData({
      phase,
      stepIndex: lastCanvasCommand.stepIndex,
      totalSteps: lastCanvasCommand.totalSteps,
      questionNumber: Math.min(snapshot.currentQuestionIndex + 1, mission.questions.length),
      segmentLabel: mission.totalSegments === 2 ? '第 ' + snapshot.currentSegment + ' 段' : '',
      canvasCommand: lastCanvasCommand,
      question: question
        ? {
            id: question.id,
            tokens: promptTokens(question),
            audioText: question.audioText || '',
            showAudioTranscript: false,
          }
        : null,
      options: question ? displayOptions(question.options) : [],
      selection: selection ?? feedback?.selectedOptionId ?? (questionChanged ? '' : this.data.selection),
      feedback: feedback ? {
        title: feedback.title,
        message: feedback.specificClue || feedback.explanation || feedback.message,
      } : null,
      teammate: showTeammate ? feedback.twinDemo : null,
      warmingUp,
      demoAction: warmingUp ? DEMO_ACTIONS[ctx.demoSubStep] : '',
      canAnswer: CAN_ANSWER.includes(phase),
    });

    if (previous?.commandSeq !== ctx.commandSeq) {
      clearTimeout(this._animationTimer);
      const animating = ANIMATED_COMMANDS.includes(lastCanvasCommand.type);
      this.setData({ animating });
      if (animating) {
        this._animationTimer = setTimeout(() => this.finishAnimation(lastCanvasCommand.seq), 2400);
      }
    }
  },

  finishAnimation(seq) {
    if (this._ctx?.lastCanvasCommand.seq !== seq || !this.data.animating) return;
    clearTimeout(this._animationTimer);
    this.setData({ animating: false });
  },

  onBattleAnimComplete(event) {
    this.finishAnimation(event.detail.seq);
  },

  toggleMute() {
    this.setData({ profile: this._store.toggleMute().profile });
  },

  toggleHelp() {
    this.setData({ helpOpen: !this.data.helpOpen });
  },

  toggleAudioTranscript() {
    if (!this.data.question || !this.data.question.audioText) return;
    this.setData({
      'question.showAudioTranscript': !this.data.question.showAudioTranscript,
    });
  },

  advanceDemo() {
    if (this._ctx?.phase !== 'DEMO_GUIDE' || this.data.animating) return;
    const next = finishDemoStep(this._ctx);
    if (next.snapshot.demoCompleted) this._store.saveAndExit(this.data.subject, next.snapshot);
    this.renderContext(next);
  },

  skipWarmup() {
    if (this._ctx?.phase !== 'DEMO_GUIDE') return;
    const next = skipDemo(this._ctx);
    this._store.saveAndExit(this.data.subject, next.snapshot);
    this.renderContext(next);
  },

  selectOption(event) {
    const previous = this._ctx;
    if (!previous || !CAN_ANSWER.includes(previous.phase) || this.data.animating) return;
    const { option } = event.currentTarget.dataset;
    if (!previous.currentQuestion.options.some((entry) => entry.id === option)) return;
    this.renderContext(selectOptionPreview(previous, option), option);
  },

  fire() {
    const previous = this._ctx;
    if (!previous || !CAN_ANSWER.includes(previous.phase) || this.data.animating || !this.data.selection) return;
    const next = submitAnswer(previous, this.data.selection);
    if (next === previous) return;

    if (next.lastAttempt) {
      const { subject } = next.mission;
      this._store.recordAttempt(subject, next.lastAttempt, previous.currentQuestion);

      // 在展示命中讲解前存好下一个断点，离开或重启不会重复计入已答对的题。
      const afterFeedback = next.phase === 'HIT_SUCCESS' ? acknowledgeHitAndAdvance(next) : next;
      if (['SEGMENT_CHECKPOINT', 'SETTLEMENT'].includes(afterFeedback.phase)) {
        this._report = this._store.settleSegmentOrMission(subject, afterFeedback.snapshot, next.mission);
      } else {
        this._store.saveAndExit(subject, afterFeedback.snapshot);
      }
    }
    this.renderContext(next);
  },

  retryAfterDemo() {
    if (this._ctx?.phase !== 'WRONG_2_ALLY_DEMO' || this.data.animating) return;
    this.setData({ selection: '' });
    this.renderContext(completeAllyDemo(this._ctx));
  },

  nextQuestion() {
    if (this._ctx?.phase !== 'HIT_SUCCESS' || this.data.animating) return;
    const next = acknowledgeHitAndAdvance(this._ctx);
    this.renderContext(next);
    if (this._report) this.openSettlement();
  },

  openSettlement() {
    if (!this._report || this._settlementOpen) return;
    this._settlementOpen = true;
    navigate('settlement', {}, {
      events: {
        continueSegment: () => { this._continueOnShow = true; },
        closed: () => { this._settlementOpen = false; },
      },
      success: ({ eventChannel }) => eventChannel.emit('report', this._report),
      fail: () => { this._settlementOpen = false; },
    });
  },

  saveAndExit() {
    // 正式作答、热身结束与分段结算都已同步落盘。
    returnHome();
  },
});
