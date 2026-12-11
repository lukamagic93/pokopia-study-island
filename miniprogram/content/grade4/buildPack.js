/** 三选一练习和题包公用结构。题目、错因与类题示范由各科单独编写。 */
const visualType = {
  chinese: 'signpost', math: 'bridge_shield', english: 'signal_tower', science: 'signpost',
};
const encounters = ['question_block', 'craft_bridge', 'pipe_dash', 'question_block', 'boss_castle'];

function exercise(point, prompt, answer, wrongOptions, correctExplanation, twinDemo, audioText) {
  return { point, prompt, answer, wrongOptions, correctExplanation, twinDemo, audioText };
}

function buildQuestion(missionId, subject, entry, suffix, index, correctSlot) {
  const [pointId, knowledgePointName] = entry.point;
  const [prompt, steps, answerSummary] = entry.twinDemo;
  const options = entry.wrongOptions.map(([label, tag, specificClue]) => ({
    label, isCorrect: false, misconceptionTag: 'ERR_G4_' + tag, specificClue,
  }));
  options.splice(correctSlot, 0, { label: entry.answer, isCorrect: true });
  return {
    id: missionId + '_' + suffix,
    subject,
    knowledgePointId: missionId + '_' + pointId,
    knowledgePointName,
    segmentIndex: index < 5 ? 1 : 2,
    difficultyB: index < 0 ? -0.8 : -0.5 + index * 0.15,
    targetVisualType: visualType[subject],
    encounterType: encounters[Math.max(index, 0) % encounters.length],
    ...(subject === 'math' ? { targetValue: 3 } : {}),
    prompt: entry.prompt,
    ...(entry.audioText ? { audioText: entry.audioText } : {}),
    options: options.map((option, i) => ({ id: 'abc'[i], ...option })),
    correctExplanation: entry.correctExplanation,
    twinDemo: { prompt, steps, answerSummary, allyCharacter: subject === 'math' || subject === 'science' ? 'penguin' : 'pigeon' },
  };
}

/** @returns {import('../../types/contracts').DailyMissionPack} */
function buildPack(spec) {
  const { subject, id, title, editionLabel, unitLabel, lessonLabel, basisSource, pendingVerificationNote } = spec;
  const missionId = 'g4_' + subject + '_' + id;
  const pack = {
    missionId,
    subject,
    title,
    subtitle: lessonLabel,
    totalSegments: subject === 'math' ? 2 : 1,
    segmentSize: 5,
    curriculum: {
      gradeId: 'grade4', subject, editionLabel, unitLabel, lessonLabel, basisSource,
      isSampleMission: true, pendingVerificationNote,
    },
    demoQuestion: buildQuestion(missionId, subject, spec.demo, 'demo', -1, 1),
    knowledgeCards: spec.cards.map(([title, ...bulletPoints], index) => ({
      id: missionId + '_card' + (index + 1), title, bulletPoints,
    })),
    questions: spec.questions.map((entry, i) =>
      buildQuestion(missionId, subject, entry, 'q' + (i + 1), i, spec.answerSlots[i])),
  };
  if (spec.reading) {
    const { essay, story, question } = spec.reading;
    pack.chineseReading = {
      essay: { id: missionId + '_essay', ...essay },
      story: {
        id: missionId + '_story', ...story,
        comprehensionQuestion: buildQuestion(missionId, subject, question, 'reading', 0, 2),
      },
    };
  }
  return pack;
}

module.exports = { exercise, buildPack };
