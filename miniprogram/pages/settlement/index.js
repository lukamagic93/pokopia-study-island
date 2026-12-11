const { getMissionById, getQuestionById, SUBJECT_META } = require('../../core');
const { navigate, returnHome } = require('../shared/workspace');

Page({
  data: {
    report: null,
    title: '',
    subjectName: '',
    reviewQuestions: [],
  },

  onLoad() {
    this._opener = this.getOpenerEventChannel?.();
    this._opener?.on('report', (report) => {
      const mission = getMissionById(report.missionId);
      const reviewQuestions = (report.reviewableQuestionIds || [])
        .map((id) => getQuestionById(report.subject, id)).filter(Boolean)
        .map(({ id, knowledgePointName }) => ({ id, label: knowledgePointName }));
      this.setData({
        report,
        title: mission?.title || '',
        subjectName: SUBJECT_META[report.subject]?.displayName || '',
        reviewQuestions,
      });
    });
  },

  onUnload() {
    this._opener?.emit('closed');
  },

  continueSegment() {
    if (!this.data.report?.hasNextSegment || !this._opener || this._leaving) return;
    this._leaving = true;
    this._opener.emit('continueSegment');
    wx.navigateBack({ delta: 1, fail: () => { this._leaving = false; } });
  },

  reviewQuestion(event) {
    navigate('mistakes', { subject: this.data.report.subject, questionId: event.currentTarget.dataset.id });
  },

  stopForNow() {
    returnHome();
  },

  returnToSubjects() {
    returnHome();
  },
});
