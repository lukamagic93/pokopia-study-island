const { getMissionById } = require('../../core');
const { getStore, displayOptions } = require('../shared/workspace');

function highlightParagraphs(paragraphs, highlight) {
  const candidates = [highlight, highlight.replace(/[。！？]+$/u, '')].filter(Boolean);
  return paragraphs.map((paragraph, id) => {
    const match = candidates.find((candidate) => paragraph.includes(candidate));
    if (!match) return { id, before: paragraph, highlight: '', after: '' };
    const index = paragraph.indexOf(match);
    return { id, before: paragraph.slice(0, index), highlight: match, after: paragraph.slice(index + match.length) };
  });
}

Page({
  data: {
    unitLabel: '',
    essay: null,
    story: null,
    question: '',
    options: [],
    answered: false,
    rewardClaimed: false,
    feedback: null,
  },

  onLoad() {
    this._store = getStore();
    // 闯关首页与阅读舱共用同一天对应的关卡 ID。
    const card = this._store.getHomeCards().find((entry) => entry.subject === 'chinese');
    const readingMission = card ? getMissionById(card.todayMissionId) : null;
    if (!readingMission?.chineseReading) return;
    this._missionId = readingMission.missionId;
    const { essay, story } = readingMission.chineseReading;
    this._question = story.comprehensionQuestion;
    this.setData({
      unitLabel: readingMission.curriculum.unitLabel,
      essay: { ...essay, paragraphs: highlightParagraphs(essay.paragraphs, essay.imitablePoint.highlightText) },
      story: { title: story.title, paragraphs: story.paragraphs.map((text, id) => ({ id, text })) },
      question: this._question.prompt,
      options: displayOptions(this._question.options),
      rewardClaimed: this._store.getProfile().claimedMilestoneIds.includes(this._missionId + ':chinese_story'),
    });
  },

  answerStory(event) {
    if (!this._question || this.data.answered) return;
    const option = this._question.options.find((entry) => entry.id === event.currentTarget.dataset.option);
    if (!option) return;
    if (!option.isCorrect) {
      this.setData({ feedback: { optionId: option.id, message: option.specificClue } });
      return;
    }

    const reward = this._store.claimChineseStoryReward(this._missionId);
    this.setData({
      answered: true,
      rewardClaimed: true,
      feedback: {
        optionId: option.id,
        message: this._question.correctExplanation,
        reward: reward.claimed ? '获得 ' + reward.starsAdded + ' 颗星、' + reward.partsAdded + ' 个零件' : '本篇故事的奖励已领取',
      },
    });
  },
});
