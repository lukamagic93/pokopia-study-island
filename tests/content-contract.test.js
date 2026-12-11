/**
 * 三学科种子题包与内容注册表契约校验测试
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  getTodayMission,
  getMissionById,
  getQuestionById,
  createContentRegistry,
} = require('../miniprogram/content/index');

/**
 * 校验单道 QuestionItem 满足所有教学与数据结构契约。
 * @param {any} q
 * @param {string} label
 */
function assertValidQuestion(q, label) {
  assert.ok(q && typeof q.id === 'string' && q.id.length > 0, `${label}: id required`);
  assert.ok(
    typeof q.knowledgePointId === 'string' && q.knowledgePointId.length > 0,
    `${label}: knowledgePointId required`
  );
  assert.ok(
    typeof q.knowledgePointName === 'string' && q.knowledgePointName.length > 0,
    `${label}: knowledgePointName required`
  );
  assert.ok(
    q.segmentIndex === 1 || q.segmentIndex === 2,
    `${label}: segmentIndex must be 1 or 2`
  );
  assert.ok(
    ['signpost', 'bridge_shield', 'signal_tower'].includes(q.targetVisualType),
    `${label}: valid targetVisualType required`
  );
  assert.ok(typeof q.prompt === 'string' && q.prompt.length > 4, `${label}: prompt required`);
  assert.ok(
    typeof q.correctExplanation === 'string' && q.correctExplanation.length >= 6,
    `${label}: correctExplanation required`
  );

  // 选项校验：1 正确项 + >=2 错误项，且每个错误项必须有具体错因标签与专属线索
  assert.ok(Array.isArray(q.options) && q.options.length >= 3, `${label}: >=3 options required`);
  const correctOpts = q.options.filter((o) => o.isCorrect === true);
  const wrongOpts = q.options.filter((o) => !o.isCorrect);
  assert.equal(correctOpts.length, 1, `${label}: must have exactly 1 correct option`);
  assert.ok(wrongOpts.length >= 2, `${label}: must have >=2 wrong options`);

  wrongOpts.forEach((opt) => {
    assert.ok(
      typeof opt.misconceptionTag === 'string' && opt.misconceptionTag.trim().length > 0,
      `${label}/${opt.id}: wrong option must have non-empty misconceptionTag`
    );
    assert.ok(
      typeof opt.specificClue === 'string' && opt.specificClue.trim().length >= 8,
      `${label}/${opt.id}: wrong option must have concrete specificClue`
    );
  });

  // 同类示范题 twinDemo 校验
  assert.ok(q.twinDemo && typeof q.twinDemo === 'object', `${label}: twinDemo required`);
  assert.ok(
    typeof q.twinDemo.prompt === 'string' && q.twinDemo.prompt.length > 4,
    `${label}: twinDemo.prompt required`
  );
  assert.ok(
    Array.isArray(q.twinDemo.steps) &&
      q.twinDemo.steps.length >= 2 &&
      q.twinDemo.steps.length <= 3,
    `${label}: twinDemo.steps must have 2~3 kid-friendly steps`
  );
  assert.ok(
    typeof q.twinDemo.answerSummary === 'string' && q.twinDemo.answerSummary.length > 0,
    `${label}: twinDemo.answerSummary required`
  );
  assert.ok(
    q.twinDemo.allyCharacter === 'penguin' || q.twinDemo.allyCharacter === 'pigeon',
    `${label}: twinDemo.allyCharacter must be penguin or pigeon`
  );
}

test('Seed content contract: Chinese mission + independent reading pack', () => {
  const cn = getTodayMission('chinese', '2026-12-10');
  assert.equal(cn.subject, 'chinese');
  assert.equal(cn.curriculum.isSampleMission, true);
  assert.ok(cn.curriculum.editionLabel.includes('人民教育出版社'));
  assert.equal(cn.totalSegments, 1);
  assert.equal(cn.questions.length, 5);
  assert.ok(cn.knowledgeCards.length >= 1);

  assertValidQuestion(cn.demoQuestion, 'cn.demoQuestion');
  cn.questions.forEach((q, idx) => {
    assert.equal(q.segmentIndex, 1);
    assertValidQuestion(q, `cn.q${idx + 1}`);
  });

  // 语文独立阅读区（范文 + 可模仿点 + 故事 + 1道理解题）
  assert.ok(cn.chineseReading, 'chineseReading required');
  assert.ok(cn.chineseReading.essay.paragraphs.length >= 2);
  assert.ok(cn.chineseReading.essay.imitablePoint.highlightText.length > 5);
  assert.ok(cn.chineseReading.essay.imitablePoint.tip.length > 8);
  assert.ok(cn.chineseReading.story.paragraphs.length >= 2);
  assertValidQuestion(
    cn.chineseReading.story.comprehensionQuestion,
    'cn.chineseReading.story.comprehensionQuestion'
  );

  // 通过 getQuestionById 可查到阅读理解题
  const foundReadingQ = getQuestionById(
    'chinese',
    cn.chineseReading.story.comprehensionQuestion.id
  );
  assert.ok(foundReadingQ);
  assert.equal(foundReadingQ.id, cn.chineseReading.story.comprehensionQuestion.id);
});

test('Seed content contract: Math mission (10 questions = 5+5, strictly 1~6 multiplication & division)', () => {
  const math = getTodayMission('math', '2026-12-10');
  assert.equal(math.subject, 'math');
  assert.equal(math.curriculum.isSampleMission, true);
  assert.ok(math.curriculum.editionLabel.includes('人民教育出版社'));
  assert.equal(math.totalSegments, 2);
  assert.equal(math.segmentSize, 5);
  assert.equal(math.questions.length, 10);
  assert.ok(math.knowledgeCards.length >= 2);

  assertValidQuestion(math.demoQuestion, 'math.demoQuestion');

  const seg1 = math.questions.filter((q) => q.segmentIndex === 1);
  const seg2 = math.questions.filter((q) => q.segmentIndex === 2);
  assert.equal(seg1.length, 5);
  assert.equal(seg2.length, 5);

  math.questions.forEach((q, idx) => {
    assert.equal(q.segmentIndex, idx < 5 ? 1 : 2);
    assert.equal(q.targetVisualType, 'bridge_shield');
    assert.ok(typeof q.targetValue === 'number' && q.targetValue > 0);
    assertValidQuestion(q, `math.q${idx + 1}`);
    // 禁止出现旧版 100 以内两位数加减竖式题
    assert.equal(/100以内|进位加|退位减/.test(q.prompt), false);
  });
});

test('Seed content contract: English mission (新交际英语 3 福建版标注 + 5 questions + audioText)', () => {
  const en = getTodayMission('english', '2026-12-10');
  assert.equal(en.subject, 'english');
  assert.equal(en.curriculum.isSampleMission, true);
  assert.equal(
    en.curriculum.editionLabel,
    '外研社《新交际英语 3》（福建版，主编罗少茜）'
  );
  assert.ok(
    en.curriculum.pendingVerificationNote &&
      en.curriculum.pendingVerificationNote.includes('新交际英语 3（福建版）')
  );
  assert.equal(en.totalSegments, 1);
  assert.equal(en.questions.length, 5);
  assert.ok(en.knowledgeCards.length >= 1);

  assertValidQuestion(en.demoQuestion, 'en.demoQuestion');
  en.questions.forEach((q, idx) => {
    assert.equal(q.segmentIndex, 1);
    assert.equal(q.targetVisualType, 'signal_tower');
    assert.ok(typeof q.audioText === 'string' && q.audioText.length > 0);
    q.options.forEach((opt) => {
      assert.ok(typeof opt.audioText === 'string' && opt.audioText.length > 0);
    });
    assertValidQuestion(q, `en.q${idx + 1}`);
  });
});

test('Content registry: lookup by missionId/questionId and seamless pack override', () => {
  const { SEED_MATH_MISSION: seedMath } = require('../miniprogram/content/seed');
  const activeMath = getTodayMission('math', '2026-12-10');
  const byId = getMissionById(activeMath.missionId);
  assert.deepEqual(byId, activeMath);

  const q6 = getQuestionById('math', activeMath.questions[5].id);
  assert.ok(q6);
  assert.equal(q6.segmentIndex, 2);

  // 模拟 Codex 交付正式 math.pack.js 覆盖 seed，且旧关 missionId 依然可查
  const customMath = {
    ...activeMath,
    missionId: 'official_math_2025_u2_l1',
    title: '正式课包：2~6乘法口诀第1课',
    curriculum: {
      ...activeMath.curriculum,
      isSampleMission: false,
    },
  };
  const reg = createContentRegistry({ math: [customMath] });
  assert.equal(
    reg.getTodayMission('math', '2026-12-10').missionId,
    'official_math_2025_u2_l1'
  );
  // 旧 seed missionId 仍可恢复跨天旧关
  assert.equal(
    reg.getMissionById(seedMath.missionId).missionId,
    seedMath.missionId
  );
});
