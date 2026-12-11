const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../miniprogram/core');

const DAY_1 = '2026-12-10';
const DAY_2 = '2026-12-11';
const DAY_3 = '2026-12-12';
const START = new Date(2026, 11, 10, 9).getTime();
const SUBJECTS = ['chinese', 'math', 'english', 'science'];

function createFixture() {
  const storage = core.createMemoryStorageAdapter();
  let now = START;
  const clock = () => now;
  return {
    storage, clock,
    boot: () => core.createWorkspaceStore({ storage, clock }),
    tick: () => (now += 2000),
  };
}

function submit(store, ctx, now, isCorrect) {
  const question = ctx.currentQuestion;
  const option = question.options.find((o) => o.isCorrect === isCorrect);
  const next = core.submitAnswer(ctx, option.id, now);
  assert.equal(next.lastAttempt.questionId, question.id);
  store.recordAttempt(ctx.mission.subject, next.lastAttempt, question);
  return next;
}

function answerCorrectly(store, ctx, fixture, count) {
  for (let i = 0; i < count; i++) {
    ctx = submit(store, ctx, fixture.tick(), true);
    assert.equal(ctx.phase, 'HIT_SUCCESS');
    ctx = core.acknowledgeHitAndAdvance(ctx, fixture.tick());
  }
  return ctx;
}

test('Legacy storage defaults to grade2 and grade configs are independent of caller changes', () => {
  const original = createFixture();
  const legacy = original.boot();
  const run = legacy.startOrResumeMission('math', { todayStr: DAY_1 });
  let ctx = core.skipDemo(core.createCombatContext(run.mission, run.snapshot, START), START);
  ctx = answerCorrectly(legacy, ctx, original, 1);
  legacy.saveAndExit('math', ctx.snapshot);

  // A pre-upgrade snapshot contains only the original storage keys.
  const legacyDump = original.storage.dump();
  assert.equal(legacyDump[core.STORAGE_KEYS.ACTIVE_GRADE], undefined);
  assert.ok(legacyDump[core.STORAGE_KEYS.SESSIONS].math.active);
  const migratedStorage = core.createMemoryStorageAdapter(legacyDump);
  const store = core.createWorkspaceStore({ storage: migratedStorage, clock: original.clock });
  assert.equal(store.getActiveGrade(), 'grade2');
  assert.deepEqual(store.getAvailableGrades().map(({ id, label, subjects }) => ({ id, label, subjects })), [
    { id: 'grade2', label: '二年级上册', subjects: [...SUBJECTS, 'pinyin'] },
    { id: 'grade4', label: '四年级上册', subjects: SUBJECTS },
  ]);
  store.getAvailableGrades()[0].subjects.pop();
  store.getSubjectsForGrade('grade4').pop();
  assert.deepEqual(store.getSubjectsForGrade(), [...SUBJECTS, 'pinyin']);
  assert.deepEqual(store.getSubjectsForGrade('grade4'), SUBJECTS);
  assert.throws(() => store.setActiveGrade('grade3'), RangeError);

  store.setActiveGrade('grade4');
  assert.deepEqual(migratedStorage.get(core.STORAGE_KEYS.SESSIONS), legacyDump[core.STORAGE_KEYS.SESSIONS]);
  assert.equal(store.getHomeCards(DAY_1).find((c) => c.subject === 'math').progressCurrent, 0);
  store.setActiveGrade('grade2');
  assert.equal(store.startOrResumeMission('math', { todayStr: DAY_1 }).snapshot.currentQuestionIndex, 1);
});

test('Grade4 mistakes, BKT/HLR, practice telemetry, pinyin and legacy checkpoints are isolated', () => {
  const fixture = createFixture();
  const store = fixture.boot();
  const drillId = core.getPinyinDrillPacks()[0].id;
  store.claimPinyinDrillReward(drillId);

  const g2 = store.startOrResumeMission('math', { todayStr: DAY_1 });
  let ctx2 = core.skipDemo(core.createCombatContext(g2.mission, g2.snapshot, START), START);
  ctx2 = submit(store, ctx2, fixture.tick(), false);
  ctx2 = answerCorrectly(store, ctx2, fixture, 2);
  store.saveAndExit('math', ctx2.snapshot);
  const grade2Mastery = store.getMasteryMap();
  const grade2Mistakes = store.getMistakes('math');
  const grade2Attempts = store.getPlaytestDiagnostics('math');

  assert.equal(store.setActiveGrade('grade4'), 'grade4');
  assert.deepEqual(store.getMasteryMap(), {});
  assert.deepEqual(store.getMistakes('math'), []);
  assert.equal(store.getPinyinSummary().totalDrills, 0);
  assert.throws(() => store.claimPinyinDrillReward(drillId), /only available in grade2/);
  assert.throws(() => store.startOrResumeMission('pinyin'), /Invalid subject/);
  assert.throws(() => store.saveAndExit('math', ctx2.snapshot), /not available/);
  assert.throws(() => store.recordAttempt('math', ctx2.snapshot.attempts.at(-1), g2.mission.questions[1]), /not available/);

  const g4 = store.startOrResumeMission('math', { todayStr: DAY_1 });
  assert.match(g4.mission.missionId, /^g4_math_/);
  assert.equal(g4.snapshot.demoCompleted, false);
  let ctx4 = core.skipDemo(core.createCombatContext(g4.mission, g4.snapshot, fixture.clock()), fixture.clock());
  const q4 = ctx4.currentQuestion;
  ctx4 = submit(store, ctx4, fixture.tick(), false);
  assert.equal(ctx4.phase, 'WRONG_1_HINT');
  ctx4 = submit(store, ctx4, fixture.tick(), false);
  assert.equal(ctx4.phase, 'WRONG_2_ALLY_DEMO');
  ctx4 = core.completeAllyDemo(ctx4, fixture.tick());
  ctx4 = answerCorrectly(store, ctx4, fixture, 3);
  store.saveAndExit('math', ctx4.snapshot);
  const g4Mistakes = store.getMistakes('math');
  const g4Mastery = store.getMasteryMap();
  assert.equal(g4Mistakes[0].questionId, q4.id);
  assert.equal(g4Mistakes[0].wrongCount, 2);
  assert.equal(g4Mistakes[0].missionId, g4.mission.missionId);
  assert.ok(g4Mastery[q4.knowledgePointId].halfLifeDays > 0);
  assert.deepEqual(core.getQuestionById('math', q4.id).twinDemo, q4.twinDemo);

  store.setActiveGrade('grade2');
  assert.deepEqual(store.getMistakes('math'), grade2Mistakes);
  assert.deepEqual(store.getMasteryMap(), grade2Mastery);
  assert.deepEqual(store.getPlaytestDiagnostics('math'), grade2Attempts);
  assert.deepEqual(store.getPinyinSummary().completedDrillIds, [drillId]);
  assert.throws(() => store.saveAndExit('math', ctx4.snapshot), /not available/);
  store.getHomeCards(DAY_2);
  assert.equal(store.startOrResumeMission('math', { mode: 'legacy', todayStr: DAY_2 }).snapshot.currentQuestionIndex, 2);

  store.setActiveGrade('grade4');
  const restarted = fixture.boot();
  assert.equal(restarted.getActiveGrade(), 'grade4');
  assert.deepEqual(restarted.getMistakes('math'), g4Mistakes);
  assert.deepEqual(restarted.getMasteryMap(), g4Mastery);
  const resume = restarted.startOrResumeMission('math', { todayStr: DAY_1 });
  assert.equal(resume.snapshot.currentQuestionIndex, 3);
  assert.equal(resume.snapshot.demoCompleted, true);
  restarted.getHomeCards(DAY_2);
  assert.equal(restarted.startOrResumeMission('math', { mode: 'legacy', todayStr: DAY_2 }).mission.missionId, g4.mission.missionId);
  assert.equal(restarted.startOrResumeMission('math', { todayStr: DAY_2 }).snapshot.currentQuestionIndex, 0);
});

test('Both grades settle independently into shared stars, parts, outfits and blind boxes', () => {
  const fixture = createFixture();
  const store = fixture.boot();
  const hub = core.createGrowthHub({ storage: fixture.storage, clock: fixture.clock });
  const complete = (activeStore, mode = 'today') => {
    const run = activeStore.startOrResumeMission('english', { todayStr: DAY_1, mode });
    let ctx = core.createCombatContext(run.mission, run.snapshot, fixture.clock());
    if (ctx.phase === 'DEMO_GUIDE') ctx = core.skipDemo(ctx, fixture.clock());
    ctx = answerCorrectly(activeStore, ctx, fixture, 5);
    assert.equal(ctx.phase, 'SETTLEMENT');
    return { run, snapshot: ctx.snapshot, report: activeStore.settleSegmentOrMission('english', ctx.snapshot, run.mission) };
  };

  const g2 = complete(store);
  const g2Balance = store.getProfile();
  const day1History = store.getHistory();
  assert.equal(g2.report.newlyEarnedStars, 5);

  store.setActiveGrade('grade4');
  assert.deepEqual(store.getHistory(), []);
  assert.throws(() => store.settleSegmentOrMission('english', g2.snapshot, g2.run.mission), /not available/);
  assert.deepEqual(store.getProfile(), g2Balance);

  // The V3 entry point attaches a store to the hub on first sync.
  hub.syncFromStore(store);
  const beforeGrade4 = hub.getGrowthArchive(DAY_1);
  assert.equal(beforeGrade4.unopenedCapsules, 1);
  assert.equal(beforeGrade4.todayTasks, 0);
  assert.equal(beforeGrade4.todayStars, 0);
  assert.deepEqual(beforeGrade4.footprints, []);
  const g4 = complete(store);
  assert.equal(g4.report.newlyEarnedStars, 5);
  assert.equal(g4.report.newlyEarnedParts, 4);
  assert.deepEqual(store.getHistory().map((h) => h.missionId), [g4.run.mission.missionId]);
  assert.equal(store.getProfile().stars, g2Balance.stars + 5);
  assert.equal(store.getProfile().parts, g2Balance.parts + 4);
  const grade4Archive = hub.getGrowthArchive(DAY_1);
  assert.equal(grade4Archive.unopenedCapsules, 2);
  assert.equal(grade4Archive.todayTasks, 1);
  assert.equal(grade4Archive.todayStars, 5);
  assert.equal(grade4Archive.footprints[0].gradeId, 'grade4');
  assert.equal(grade4Archive.footprints.length, 1);
  const open = hub.openBlindBoxCapsule();
  assert.equal(open.ok, true);
  assert.ok(store.unlockGear('head_sun_cap').ok);
  assert.ok(store.equipGear('head_sun_cap').ok);
  assert.ok(store.setActiveCharacter('capybara').ok);
  const shared = store.getProfile();

  const rebooted = fixture.boot();
  assert.equal(rebooted.getActiveGrade(), 'grade4');
  assert.equal(complete(rebooted, 'replay').report.newlyEarnedStars, 0);
  rebooted.setActiveGrade('grade2');
  assert.deepEqual(rebooted.getProfile(), shared);
  assert.deepEqual(rebooted.getHistory(), day1History);
  assert.equal(complete(rebooted, 'replay').report.newlyEarnedStars, 0);
  assert.deepEqual(rebooted.getProfile(), shared);
  const archive = core.createGrowthHub({ storage: fixture.storage, store: rebooted, clock: fixture.clock }).getGrowthArchive(DAY_1);
  assert.equal(archive.unopenedCapsules, 1);
  assert.equal(archive.collectedBoxCount, 1);
  assert.equal(archive.lifetimeStars, 10);
  assert.equal(archive.todayStars, 5);
  assert.ok(archive.footprints.every((entry) => entry.gradeId !== 'grade4'));
});

test('Grade4 math settles at 5+5 and resumes its checkpoint without granting either reward twice', () => {
  const fixture = createFixture();
  const store = fixture.boot();
  store.setActiveGrade('grade4');
  const { mission, snapshot } = store.startOrResumeMission('math', { todayStr: DAY_1 });
  let ctx = core.skipDemo(core.createCombatContext(mission, snapshot, START), START);
  ctx = answerCorrectly(store, ctx, fixture, 5);
  assert.equal(ctx.phase, 'SEGMENT_CHECKPOINT');
  const first = store.settleSegmentOrMission('math', ctx.snapshot, mission);
  assert.equal(first.nextQuestionNumber, 6);
  assert.equal(first.newlyEarnedStars, 3);
  assert.equal(store.settleSegmentOrMission('math', ctx.snapshot, mission).newlyEarnedStars, 0);

  store.setActiveGrade('grade2');
  assert.equal(store.startOrResumeMission('math', { todayStr: DAY_1 }).snapshot.currentQuestionIndex, 0);
  store.setActiveGrade('grade4');
  const restarted = fixture.boot();
  const resumed = restarted.startOrResumeMission('math', { todayStr: DAY_1 });
  assert.equal(resumed.snapshot.currentQuestionIndex, 5);
  ctx = core.createCombatContext(resumed.mission, resumed.snapshot, fixture.clock());
  if (ctx.phase === 'SEGMENT_CHECKPOINT') ctx = core.continueNextSegment(ctx, fixture.clock());
  ctx = answerCorrectly(restarted, ctx, fixture, 5);
  assert.equal(ctx.phase, 'SETTLEMENT');
  const second = restarted.settleSegmentOrMission('math', ctx.snapshot, mission);
  assert.equal(second.segmentNumber, 2);
  assert.equal(second.newlyEarnedStars, 5);
  assert.equal(restarted.settleSegmentOrMission('math', ctx.snapshot, mission).newlyEarnedStars, 0);
});

test('The grade4 registry validates all scored, demo and reading questions against the runtime contract', () => {
  const ids = new Set();
  let scored = 0;
  for (const subject of SUBJECTS) {
    for (const mission of core.listMissions(subject, 'grade4')) {
      assert.match(mission.missionId, new RegExp('^g4_' + subject + '_'));
      assert.equal(core.getMissionById(mission.missionId, 'grade2'), null);
      assert.deepEqual(core.getMissionById(mission.missionId), mission);
      assert.equal(mission.curriculum.gradeId, 'grade4');
      for (const field of ['editionLabel', 'unitLabel', 'lessonLabel', 'basisSource', 'pendingVerificationNote']) {
        assert.ok(mission.curriculum[field], field);
      }
      assert.equal(mission.segmentSize, 5);
      assert.equal(mission.totalSegments, subject === 'math' ? 2 : 1);
      assert.equal(mission.questions.length, mission.totalSegments * mission.segmentSize);
      mission.questions.forEach((question, index) => assert.equal(question.segmentIndex, index < 5 ? 1 : 2));

      const questions = [mission.demoQuestion, ...mission.questions];
      if (subject === 'chinese') {
        assert.ok(mission.chineseReading.essay.imitablePoint.tip);
        questions.push(mission.chineseReading.story.comprehensionQuestion);
      }
      for (const question of questions) {
        assert.equal(ids.has(question.id), false);
        ids.add(question.id);
        assert.equal(question.subject, subject);
        assert.deepEqual(core.getQuestionById(subject, question.id), question);
        assert.equal(core.getQuestionById(subject, question.id, 'grade2'), null);
        assert.ok(question.knowledgePointId && question.knowledgePointName && question.prompt);
        assert.ok(Math.abs(question.difficultyB) <= 1.5);
        assert.equal(question.options.length, 3);
        assert.equal(new Set(question.options.map((o) => o.label)).size, 3);
        assert.equal(question.options.filter((o) => o.isCorrect).length, 1);
        assert.ok(question.options.filter((o) => !o.isCorrect).every((o) => o.specificClue && o.misconceptionTag));
        assert.ok(question.correctExplanation && question.twinDemo.prompt && question.twinDemo.answerSummary);
        assert.equal(question.twinDemo.steps.length, 2);
        if (subject === 'english') assert.ok(question.audioText);
      }
      scored += mission.questions.length;
    }
  }
  assert.equal(scored, 30);
  assert.equal(ids.size, 36);
  assert.notEqual(core.getTodayMission('science', DAY_2, 'grade4').missionId, core.getTodayMission('science', DAY_3, 'grade4').missionId);
  assert.equal(core.listMissions('pinyin', 'grade4').length, 0);
  assert.equal(core.getTodayMission('math', DAY_1).curriculum.gradeId, undefined);
});

test('The rebuilt browser bundle exposes the new grade APIs and resolves a grade4 mistake by ID', () => {
  const entries = new Map();
  const window = {
    localStorage: {
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value),
      removeItem: (key) => entries.delete(key),
    },
  };
  const filename = path.join(__dirname, '../web/engine-bundle.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { window }, { filename });
  const { core: webCore, content } = window.BlockAgentEngine;
  const storage = webCore.createWebStorageAdapter();
  const store = webCore.createWorkspaceStore({ storage });
  assert.equal(store.getActiveGrade(), 'grade2');
  assert.equal(store.getAvailableGrades().length, 2);
  store.setActiveGrade('grade4');
  assert.equal(store.getSubjectsForGrade('grade4').join(','), SUBJECTS.join(','));
  const mission = store.getTodayMission('english', DAY_1);
  const question = mission.questions[0];
  assert.equal(content.getQuestionById('english', question.id).audioText, question.audioText);
  assert.equal(webCore.createWorkspaceStore({ storage }).getActiveGrade(), 'grade4');
});
