const {
  getPinyinDrillPacks, getPinyinDrillById, evaluatePinyinAttempt, formatFinalDisplay,
} = require('../../core');
const { getStore } = require('../shared/workspace');

const TONES = [
  { value: 1, label: '一声 ˉ' }, { value: 2, label: '二声 ˊ' },
  { value: 3, label: '三声 ˇ' }, { value: 4, label: '四声 ˋ' },
];
const GROUPS = ['initial', 'finalStr', 'tone'];

Page({
  data: {
    drills: [],
    summary: null,
    drillTitle: '',
    item: null,
    groups: [],
    index: 0,
    total: 0,
    ready: false,
    feedback: null,
    reward: null,
  },

  onLoad() {
    this._store = getStore();
    this.showDrills();
  },

  showDrills() {
    this._drill = null;
    const summary = this._store.getPinyinSummary();
    this.setData({
      drills: getPinyinDrillPacks().map(({ id, title, subtitle, items }) => ({
        id, title, subtitle, count: items.length, completed: summary.completedDrillIds.includes(id),
      })),
      summary,
      item: null,
      reward: null,
      feedback: null,
    });
  },

  startDrill(event) {
    const drill = getPinyinDrillById(event.currentTarget.dataset.id);
    if (!drill?.items.length) return;
    this._drill = drill;
    this.showWord(0);
  },

  showWord(index) {
    const item = this._drill.items[index];
    this._selection = {};
    this._groups = [
      { id: GROUPS[0], title: '声母', choices: item.initialChoices.map((value) => ({ value, label: value || '零声母' })) },
      { id: GROUPS[1], title: '韵母', choices: item.finalChoices.map((value) => ({ value, label: formatFinalDisplay(value) })) },
      { id: GROUPS[2], title: '声调', choices: TONES },
    ];
    this.setData({
      drillTitle: this._drill.title,
      item: { hanzi: item.hanzi, wordContext: item.wordContext, meaningHint: item.meaningHint },
      index,
      total: this._drill.items.length,
      feedback: null,
      reward: null,
    });
    this.showSelection();
  },

  showSelection() {
    this.setData({
      ready: GROUPS.every((key) => this._selection[key] !== undefined),
      groups: this._groups.map((group) => ({
        id: group.id,
        title: group.title,
        choices: group.choices.map(({ value, label }, index) => ({
          index, label, selected: this._selection[group.id] === value,
        })),
      })),
    });
  },

  selectChoice(event) {
    if (!this._drill || !this.data.item || this.data.feedback?.correct) return;
    const { group, index } = event.currentTarget.dataset;
    const choice = this._groups.find(({ id }) => id === group)?.choices[index];
    if (!choice) return;
    this._selection[group] = choice.value;
    this.showSelection();
  },

  checkWord() {
    if (!this.data.item || !this.data.ready || this.data.feedback?.correct) return;
    const entry = this._drill.items[this.data.index];
    const result = evaluatePinyinAttempt(entry, this._selection);
    this._store.recordPinyinAttempt(entry, result);
    this.setData({
      feedback: {
        correct: result.isCorrect,
        message: result.isCorrect ? '拼对了 · ' + result.formattedTarget : result.specificClue,
      },
    });
  },

  nextWord() {
    if (!this.data.item || !this.data.feedback?.correct) return;
    const index = this.data.index + 1;
    if (index < this._drill.items.length) {
      this.showWord(index);
      return;
    }
    const reward = this._store.claimPinyinDrillReward(this._drill.id);
    this.setData({ item: null, reward });
  },
});
