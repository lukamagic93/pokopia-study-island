const {
  MISSION_SUBJECTS, SUBJECT_META, getQuestionById, classifyQuadrant, isReviewDue,
} = require('../../core');
const { getStore, displayOptions } = require('../shared/workspace');

Page({
  data: {
    subjects: MISSION_SUBJECTS.map((id) => ({ id, name: SUBJECT_META[id].displayName })),
    subject: '',
    entries: [],
    history: [],
    historyOpen: false,
    question: null,
    options: [],
    feedback: null,
  },

  onLoad({ subject, questionId } = {}) {
    this._store = getStore();
    this.setData({ subject: MISSION_SUBJECTS.includes(subject) ? subject : MISSION_SUBJECTS[0] });
    this.refreshQueue();
    if (questionId) this.openQuestionById(questionId);
  },

  onShow() {
    if (this._store && !this._question) this.refreshQueue();
  },

  refreshQueue() {
    const subject = this.data.subject;
    const mastery = this._store.getMasteryMap(subject);
    const entries = this._store.getMistakes(subject).flatMap((entry) => {
      const question = getQuestionById(subject, entry.questionId);
      if (!question) return [];
      const state = mastery[entry.knowledgePointId];
      return [{
        ...entry,
        prompt: question.prompt,
        name: question.knowledgePointName,
        due: !state?.lastPracticedAt || isReviewDue(state),
      }];
    });
    const history = this._store.getHistory(subject).slice(0, 5).map((entry, index) => ({ ...entry, index }));
    this.setData({ entries, history });
  },

  switchSubject(event) {
    const { subject } = event.currentTarget.dataset;
    if (!MISSION_SUBJECTS.includes(subject) || subject === this.data.subject) return;
    this.setData({ subject });
    this.closeQuestion();
  },

  toggleHistory() {
    this.setData({ historyOpen: !this.data.historyOpen });
  },

  openQuestion(event) {
    this.openQuestionById(event.currentTarget.dataset.id);
  },

  openQuestionById(id) {
    const question = getQuestionById(this.data.subject, id);
    if (!question) return;
    this._question = question;
    this._startedAt = Date.now();
    this._tries = 0;
    this.setData({ question: { name: question.knowledgePointName, prompt: question.prompt },
      options: displayOptions(question.options), feedback: null });
  },

  chooseAnswer(event) {
    const question = this._question;
    if (!question || this.data.feedback?.correct) return;
    const option = question.options.find((entry) => entry.id === event.currentTarget.dataset.option);
    if (!option) return;
    const timestamp = Date.now();
    const responseTimeMs = Math.max(0, timestamp - this._startedAt);
    this._tries += 1;
    this._store.recordAttempt(this.data.subject, {
      questionId: question.id,
      knowledgePointId: question.knowledgePointId,
      timestamp,
      selectedOptionId: option.id,
      isCorrect: option.isCorrect,
      attemptCountOnQuestion: this._tries,
      responseTimeMs,
      quadrant: classifyQuadrant(option.isCorrect, responseTimeMs),
      misconceptionTag: option.misconceptionTag,
    }, question);
    this._startedAt = timestamp;
    this.setData({
      feedback: {
        optionId: option.id,
        correct: option.isCorrect,
        message: option.isCorrect ? question.correctExplanation : option.specificClue,
        note: option.isCorrect && this._tries > 1 ? '已经答对，下次试试独立首答。' : '',
      },
    });
  },

  closeQuestion() {
    this._question = null;
    this.setData({ question: null, options: [], feedback: null });
    this.refreshQueue();
  },
});
