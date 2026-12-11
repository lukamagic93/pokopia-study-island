const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const core = require('../miniprogram/core');
const appConfig = require('../miniprogram/app.json');

const MINI = path.resolve(__dirname, '../miniprogram');
const ENTRY = '/pages/home/index';
const FIRST_DAY = new Date(2026, 11, 10, 9).getTime();
const SECOND_DAY = new Date(2026, 11, 11, 9).getTime();
const event = (dataset) => ({ currentTarget: { dataset } });

function boot(t) {
  let now = FIRST_DAY;
  t.mock.method(Date, 'now', () => now);
  const stack = [];
  const saved = new Map();
  const originals = { Page: global.Page, wx: global.wx, getApp: global.getApp };
  const definitions = new Map();

  function current() {
    return stack.at(-1);
  }

  function enter(url, channel) {
    const parsed = new URL(url, 'https://miniprogram.local');
    const route = parsed.pathname.slice(1);
    assert.ok(appConfig.pages.includes(route), 'route must be registered: ' + route);
    if (!definitions.has(route)) {
      const filename = require.resolve(path.join(MINI, route));
      global.Page = (definition) => definitions.set(route, definition);
      delete require.cache[filename];
      require(filename);
    }
    const definition = definitions.get(route);
    const page = {
      ...definition,
      route,
      data: structuredClone(definition.data),
      getOpenerEventChannel() { return channel; },
      setData(patch) { Object.assign(this.data, patch); },
    };
    stack.push(page);
    page.onLoad?.(Object.fromEntries(parsed.searchParams));
    page.onShow?.();
    return page;
  }

  function back({ delta = 1 } = {}) {
    for (let index = 0; index < delta && stack.length > 1; index++) {
      stack.pop().onUnload?.();
    }
    current()?.onShow?.();
  }

  global.wx = {
    getStorageSync: (key) => saved.get(key),
    setStorageSync: (key, value) => saved.set(key, value),
    removeStorageSync: (key) => saved.delete(key),
    navigateTo({ url, events, success }) {
      const channel = new EventEmitter();
      for (const [name, handler] of Object.entries(events || {})) channel.on(name, handler);
      current()?.onHide?.();
      enter(url, channel);
      success?.({ eventChannel: channel });
    },
    navigateBack: back,
    reLaunch({ url }) {
      while (stack.length) stack.pop().onUnload?.();
      enter(url);
    },
  };

  const store = core.createWorkspaceStore({
    storage: core.createWxStorageAdapter(),
    clock: () => now,
  });
  global.getApp = () => ({ globalData: { workspaceStore: store } });
  t.after(() => {
    while (stack.length) stack.pop().onUnload?.();
    for (const [key, value] of Object.entries(originals)) {
      if (value === undefined) delete global[key];
      else global[key] = value;
    }
  });
  enter(ENTRY);
  return {
    store, current, back,
    open(url) { wx.navigateTo({ url }); return current(); },
    tick(ms = 1300) { now += ms; },
    newDay() { now = SECOND_DAY; current().onShow?.(); },
    launch(subject, mode = 'today') { current().launchMission(event({ subject, mode })); return current(); },
  };
}

function animationComplete(page) {
  const { seq, type } = page.data.canvasCommand;
  page.onBattleAnimComplete({ detail: { seq, type } });
}

function shoot(workspace, page, { correct = true, elapsed = 1300, wrongIndex = 0 } = {}) {
  const option = page._ctx.currentQuestion.options.filter((entry) => entry.isCorrect === correct)[wrongIndex];
  assert.ok(option);
  page.selectOption(event({ option: option.id }));
  assert.equal(page.data.canvasCommand.type, 'AIM_LOCK');
  workspace.tick(elapsed);
  page.fire();
  return option;
}

function finishQuestion(workspace, page) {
  shoot(workspace, page);
  assert.equal(page.data.phase, 'HIT_SUCCESS');
  animationComplete(page);
  page.nextQuestion();
}

test('all native page routes supply a page definition, template, styles and config', () => {
  const routes = ['home', 'mission', 'settlement', 'reading', 'mistakes', 'wardrobe', 'pinyin'];
  assert.equal(appConfig.pages[0], 'pages/home/index');
  for (const name of routes) {
    const route = 'pages/' + name + '/index';
    assert.ok(appConfig.pages.includes(route));
    for (const extension of ['js', 'json', 'wxml', 'wxss']) {
      assert.ok(fs.statSync(path.join(MINI, route + '.' + extension)).size > 0);
    }
  }
  const missionTemplate = fs.readFileSync(path.join(MINI, 'pages/mission/index.wxml'), 'utf8');
  const missionConfig = require('../miniprogram/pages/mission/index.json');
  assert.match(missionTemplate, /<battle-stage[\s\S]*?bind:animcomplete="onBattleAnimComplete"/u);
  assert.equal(missionConfig.usingComponents['battle-stage'], '../../components/battle-stage/index');
});

test('home shows four equal subjects, persists hero choice, and opens yesterday and today separately', (t) => {
  const work = boot(t);
  let home = work.current();
  assert.deepEqual(home.data.cards.map(({ subject }) => subject), ['chinese', 'math', 'english', 'science']);
  assert.ok(home.data.cards.every(({ progressCurrent }) => progressCurrent === 0));
  home.switchHero(event({ hero: 'capybara' }));
  assert.equal(home.data.profile.activeCharacter, 'capybara');
  const mission = work.launch('science');
  assert.equal(mission.data.profile.activeCharacter, 'capybara');
  const old = mission._ctx.mission.missionId;
  mission.skipWarmup();
  finishQuestion(work, mission);
  mission.saveAndExit();
  work.newDay();
  home = work.current();
  const card = home.data.cards.find(({ subject }) => subject === 'science');
  assert.equal(card.launchLabel, '开始今日新关');
  assert.notEqual(card.todayMissionId, old);
  assert.equal(card.legacySessionSummary.missionId, old);
  assert.equal(card.legacySessionSummary.resumeQuestionNumber, 2);

  const today = work.launch('science', card.mode);
  assert.equal(today._ctx.mission.missionId, card.todayMissionId);
  assert.equal(today.data.questionNumber, 1);
  today.saveAndExit();
  const legacy = work.launch('science', 'legacy');
  assert.equal(legacy._ctx.mission.missionId, old);
  assert.equal(legacy.data.questionNumber, 2);
});

test('mission drives demo, chamber lock, targeted hint, teammate demo, and the math 5+5 checkpoint', (t) => {
  const work = boot(t);
  const mission = work.launch('math');
  assert.equal(mission.data.phase, 'DEMO_GUIDE');
  assert.equal(mission.data.totalSteps, 5);
  mission.advanceDemo();
  assert.equal(mission.data.canvasCommand.type, 'AIM_LOCK');
  mission.advanceDemo();
  assert.equal(mission.data.canvasCommand.type, 'FIRE_HIT');
  animationComplete(mission);
  mission.advanceDemo();
  assert.equal(mission.data.phase, 'AIMING');
  assert.equal(work.store.getPlaytestDiagnostics('math').totalAttempts, 0);
  mission.toggleMute();
  assert.equal(work.store.getProfile().soundMuted, true);

  shoot(work, mission, { correct: false, elapsed: 100 });
  assert.equal(mission.data.phase, 'CHAMBER_LOCK');
  assert.equal(mission.data.canvasCommand.type, 'CHAMBER_LOCK_WARN');
  assert.equal(mission._ctx.snapshot.attempts.length, 0);
  const wrong = shoot(work, mission, { correct: false });
  assert.equal(mission.data.phase, 'WRONG_1_HINT');
  assert.equal(mission.data.feedback.message, wrong.specificClue);
  mission.onBattleAnimComplete({ detail: { seq: mission.data.canvasCommand.seq - 1 } });
  assert.equal(mission.data.animating, true);
  animationComplete(mission);
  shoot(work, mission, { correct: false, wrongIndex: 1 });
  assert.equal(mission.data.phase, 'WRONG_2_ALLY_DEMO');
  assert.deepEqual(mission.data.teammate, mission._ctx.currentQuestion.twinDemo);
  animationComplete(mission);
  mission.retryAfterDemo();
  assert.equal(mission.data.phase, 'AIMING');

  for (let i = 0; i < 5; i++) finishQuestion(work, mission);
  let settlement = work.current();
  assert.equal(settlement.route, 'pages/settlement/index');
  assert.equal(settlement.data.report.isSegmentOnly, true);
  assert.equal(settlement.data.report.nextQuestionNumber, 6);
  assert.equal(settlement.data.report.firstTryCorrectInBlock, 4);
  assert.equal(settlement.data.report.newlyEarnedStars, core.MILESTONE_REWARDS.SEGMENT_CLEAR.stars);
  assert.ok(settlement.data.report.learnedPoints.length);
  assert.equal(settlement.data.reviewQuestions.length, 1);
  settlement.reviewQuestion(event({ id: settlement.data.reviewQuestions[0].id }));
  assert.ok(work.current().data.question);
  work.back();
  assert.equal(work.current(), settlement);

  // Using system back and reopening the report must not settle a second time.
  work.back();
  assert.equal(work.current(), mission);
  mission.openSettlement();
  settlement = work.current();
  assert.equal(work.store.getHistory('math').length, 1);
  settlement.continueSegment();
  assert.equal(work.current(), mission);
  assert.equal(mission.data.phase, 'AIMING');
  assert.equal(mission.data.questionNumber, 6);
  assert.equal(mission.data.stepIndex, 0);
  assert.equal(mission.data.segmentLabel, '第 2 段');

  for (let i = 0; i < 5; i++) finishQuestion(work, mission);
  settlement = work.current();
  assert.equal(settlement.data.report.hasNextSegment, false);
  assert.equal(settlement.data.report.newlyEarnedStars, core.MILESTONE_REWARDS.MISSION_CLEAR.stars);
  const balance = work.store.getProfile().stars;
  settlement.returnToSubjects();
  assert.equal(work.current().route, 'pages/home/index');

  let replay = work.launch('math', 'replay');
  for (let i = 0; i < 5; i++) finishQuestion(work, replay);
  settlement = work.current();
  assert.equal(settlement.data.report.isReplayWithoutNewReward, true);
  settlement.stopForNow();
  replay = work.launch('math');
  assert.equal(replay.data.questionNumber, 6);
  for (let i = 0; i < 5; i++) finishQuestion(work, replay);
  assert.equal(work.current().data.report.newlyEarnedStars, 0);
  assert.equal(work.store.getProfile().stars, balance);
});

test('exiting while the positive feedback is visible preserves the following question', (t) => {
  const work = boot(t);
  let mission = work.launch('english');
  mission.skipWarmup();
  shoot(work, mission);
  assert.equal(mission.data.phase, 'HIT_SUCCESS');
  mission.saveAndExit();
  mission = work.launch('english');
  assert.equal(mission.data.phase, 'AIMING');
  assert.equal(mission.data.questionNumber, 2);
  assert.equal(work.store.getPlaytestDiagnostics('english').totalAttempts, 1);
});

test('reading opens the same daily pack, highlights the writing point, and rewards the story once', (t) => {
  const work = boot(t);
  const card = work.current().data.cards.find(({ subject }) => subject === 'chinese');
  let reading = work.open('/pages/reading/index');
  assert.equal(reading._missionId, card.todayMissionId);
  assert.ok(reading.data.essay.paragraphs.some(({ highlight }) => highlight));
  const wrong = reading._question.options.find(({ isCorrect }) => !isCorrect);
  const correct = reading._question.options.find(({ isCorrect }) => isCorrect);
  reading.answerStory(event({ option: wrong.id }));
  assert.equal(reading.data.feedback.message, wrong.specificClue);
  assert.equal(work.store.getProfile().stars, 0);
  reading.answerStory(event({ option: correct.id }));
  const stars = work.store.getProfile().stars;
  assert.equal(stars, core.MILESTONE_REWARDS.CHINESE_STORY_CLEAR.stars);
  work.back();
  reading = work.open('/pages/reading/index');
  assert.equal(reading.data.rewardClaimed, true);
  reading.answerStory(event({ option: correct.id }));
  assert.equal(work.store.getProfile().stars, stars);
});

test('HLR mistake queue stays ordered and a fresh correct review clears that question only', (t) => {
  const work = boot(t);
  const card = work.current().data.cards.find(({ subject }) => subject === 'science');
  const mission = core.getMissionById(card.todayMissionId);
  const [older, newer] = mission.questions;
  for (const [index, question] of [older, newer].entries()) {
    work.store.recordAttempt('science', {
      questionId: question.id,
      knowledgePointId: question.knowledgePointId,
      selectedOptionId: question.options.find(({ isCorrect }) => !isCorrect).id,
      timestamp: Date.now() - (index ? 1000 : core.MS_PER_DAY * 3),
      isCorrect: false, attemptCountOnQuestion: 1, responseTimeMs: 2500, quadrant: 'FAST_WRONG',
    }, question);
  }

  const page = work.open('/pages/mistakes/index?subject=science');
  assert.deepEqual(page.data.entries.map(({ questionId }) => questionId), [older.id, newer.id]);
  assert.equal(page.data.entries[0].due, true);
  page.openQuestion(event({ id: older.id }));
  const correct = older.options.find((option) => option.isCorrect);
  page.chooseAnswer(event({ option: correct.id }));
  assert.equal(page.data.feedback.correct, true);
  page.closeQuestion();
  assert.deepEqual(page.data.entries.map(({ questionId }) => questionId), [newer.id]);
  page.switchSubject(event({ subject: 'math' }));
  assert.equal(page.data.subject, 'math');
  assert.deepEqual(page.data.entries, []);
});

test('wardrobe changes the hero and unlocks and equips an item without charging twice', (t) => {
  const work = boot(t);
  const wardrobe = work.open('/pages/wardrobe/index');
  const gear = event({ gear: 'head_sun_cap' });
  wardrobe.useGear(gear);
  assert.match(wardrobe.data.message, /不够/u);
  work.store.claimChineseStoryReward('wardrobe-test-1');
  work.store.claimChineseStoryReward('wardrobe-test-2');
  wardrobe.onShow();
  wardrobe.switchHero(event({ hero: 'capybara' }));
  wardrobe.useGear(gear);
  const starsAfterUnlock = work.store.getProfile().stars;
  assert.ok(wardrobe.data.gear.find(({ id }) => id === 'head_sun_cap').unlocked);
  wardrobe.useGear(gear);
  wardrobe.useGear(gear);
  assert.equal(work.store.getProfile().stars, starsAfterUnlock);
  assert.equal(work.store.getProfile().equippedGear.head, 'head_sun_cap');
  work.back();
  assert.equal(work.current().data.profile.activeCharacter, 'capybara');
  assert.equal(work.current().data.profile.equippedGear.head, 'head_sun_cap');
});

test('pinyin entry runs an available drill through feedback, saved practice and completion', (t) => {
  const work = boot(t);
  const page = work.open('/pages/pinyin/index');
  const drill = core.getPinyinDrillById(page.data.drills[0].id);
  page.startDrill(event({ id: drill.id }));
  assert.equal(page.data.ready, false);
  function fill(item, tone) {
    for (const [group, index] of [
      ['initial', item.initialChoices.indexOf(item.correctInitial)],
      ['finalStr', item.finalChoices.indexOf(item.correctFinal)],
      ['tone', tone - 1],
    ]) page.selectChoice(event({ group, index }));
  }
  fill(drill.items[0], drill.items[0].correctTone % 4 + 1);
  page.checkWord();
  assert.equal(page.data.feedback.correct, false);
  for (const item of drill.items) {
    fill(item, item.correctTone);
    page.checkWord();
    assert.equal(page.data.feedback.correct, true);
    page.nextWord();
  }
  assert.equal(page.data.reward.claimed, true);
  assert.ok(work.store.getPinyinSummary().completedDrillIds.includes(drill.id));
  page.showDrills();
  assert.equal(page.data.drills[0].completed, true);
});
