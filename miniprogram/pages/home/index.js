const { getMissionById } = require('../../core');
const { getStore, navigate, HERO_PORTRAITS } = require('../shared/workspace');

Page({
  data: {
    cards: [],
    heroes: [],
    profile: null,
  },

  onShow() {
    this._store = getStore();
    const cards = this._store.getHomeCards().map((card) => {
      const legacy = card.legacySessionSummary;
      return {
        ...card,
        unitLabel: getMissionById(card.todayMissionId)?.curriculum.unitLabel || '',
        mode: ['completed', 'review'].includes(card.status) ? 'replay' : 'today',
        launchLabel: legacy && card.status === 'start' ? '开始今日新关' : card.primaryActionLabel,
        progress: Math.round(100 * card.progressCurrent / Math.max(1, card.progressTotal)),
        legacyTitle: legacy ? getMissionById(legacy.missionId)?.title || '' : '',
      };
    });
    this.setData({ cards });
    this.refreshProfile();
  },

  refreshProfile() {
    const heroes = this._store.getCharacterCatalog().filter((hero) => hero.playable && hero.unlocked)
      .map((hero) => ({ ...hero, portrait: HERO_PORTRAITS[hero.id] }));
    this.setData({ heroes, profile: this._store.getProfile() });
  },

  switchHero(event) {
    const result = this._store.setActiveCharacter(event.currentTarget.dataset.hero);
    if (result.ok) this.refreshProfile();
  },

  launchMission(event) {
    const { subject, mode } = event.currentTarget.dataset;
    navigate('mission', { subject, mode });
  },
});
