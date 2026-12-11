#!/usr/bin/env node
/**
 * 离线教研校验。直接读取题包，避免注册表回退和作答时洗牌掩盖源数据的问题。
 * node scripts/validate-content.js
 */
const fs = require('node:fs');
const { MISSION_SUBJECTS: SUBJECTS } = require('../miniprogram/types/constants');
const path = require('node:path');
const { formatToneSyllable } = require('../miniprogram/core/learning/pinyinEngine');

const CONTENT = path.resolve(__dirname, '../miniprogram/content');
const SEED_SUBJECTS = ['chinese', 'math', 'english'];
const VISUALS = { chinese: 'signpost', math: 'bridge_shield', english: 'signal_tower', science: 'signpost' };
const ENCOUNTERS = ['question_block', 'craft_bridge', 'pipe_dash', 'boss_castle'];
const CATEGORIES = ['flat_retroflex', 'nasal_front_back', 'nl_fh', 'tone_jqx'];
const ENGLISH_UNITS = [
  'Unit 1 · Feelings (p.3)', 'Unit 2 · Yummy, yummy food! (p.9)',
  'Unit 3 · Weather (p.15)', 'Unit 4 · Seasons (p.21)', 'Unit 5 · Clothes (p.27)',
  'Unit 6 · Happy holiday! (p.33)', 'This is Fujian! (p.43)',
];
const MATH_UNITS = [
  '第一单元 · 分类与整理', '第二单元 · 1～6的表内乘法', '第三单元 · 1～6的表内除法',
  '第四单元 · 厘米和米', '第五单元 · 7～9的表内乘、除法',
];
const CHINESE_UNITS = ['第一单元 · 阅读', '第二单元 · 识字', '第三单元 · 阅读', '第四单元 · 阅读'];
const SCIENCE_UNITS = new Map([
  ['第一单元 · 它们是用什么做的', '认识常见材料（第 2 页） / 各种各样的杯子（第 6 页） / 金属（第 10 页）'],
  ['第二单元 · 玩磁铁', '磁铁能吸什么（第 16 页） / 隔物吸铁（第 20 页） / 磁铁的妙用（第 24 页）'],
  ['第三单元 · 用力以后', '推和拉（第 28 页） / 形状改变了（第 32 页） / 动起来与停下来（第 36 页）'],
  ['第四单元 · 打开工具箱', '认识常用工具（第 42 页） / 拧螺丝（第 46 页） / 做个穿绳板（第 51 页）'],
  ['专项学习 · 像工程师那样', '像工程师那样（第 55 页）'],
]);
const ENGLISH_EDITION = '外研社《新交际英语 3》（福建版，主编罗少茜）';
const READING_ALERTS = [...'蝌蚪鲤裳蹲蹬翠稻潭瀑鹳蟹叼枫柏拱瞧磁螺拧凹楞'];
const GENERIC_CLUE = /^(?:请|你可以|不妨|要)?(?:再想一想|再想想|再算一算|再算算|想一想|算一算|仔细想想|仔细看看|认真读题|仔细读题|再看看|再试一次|选错了|不对|加油|答案是.*)+(?:吧|哦|呀|啦)?$/u;
const ENGLISH_AUDIO = /^[A-Za-z0-9\s’'.,!?;:()-]+$/;
const INITIALS = new Set('b p m f d t n l g k h j q x zh ch sh r z c s y w'.split(' ').concat(''));
const FINALS = new Set('a o e i u v ai ei ui ao ou iu ie ve er an en in un vn ang eng ing ong ia ua uo uai iao ian uan van iang uang iong ueng'.split(' '));

const errors = [];
const warnings = [];
const missionIds = new Set();
const questionIds = new Set();
const readingIds = new Set();
const cardIds = new Set();
const drillIds = new Set();
const drillItemIds = new Set();
const drillHanzi = new Set();
const drillWords = new Set();
const stats = Object.fromEntries(SUBJECTS.map((subject) => [subject, { missions: 0, stage: 0, extra: 0, first: 0 }]));
const mathStats = { checked: 0, qualitative: 0 };
const pinyinStats = { packs: 0, items: 0 };

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim().length > 0;
const normalized = (value) => value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
const plain = (value) => normalized(value).replace(/[\p{P}\p{S}\s]/gu, '');
const list = (value) => Array.isArray(value) ? value : [];

function check(condition, where, message) {
  if (!condition) errors.push(where + '：' + message);
  return Boolean(condition);
}

function fields(value, keys, where) {
  for (const key of keys) check(isText(value[key]), where, key + ' 必须是非空文本');
}

function optionalText(value, keys, where) {
  for (const key of keys) {
    if (value[key] !== undefined) check(isText(value[key]), where, key + ' 必须是非空文本');
  }
}

function uniqueId(ids, id, where) {
  if (!isText(id)) return;
  const key = normalized(id);
  check(!ids.has(key), where, '重复 ID：' + id);
  ids.add(key);
}

function textList(value, min, max, where) {
  check(Array.isArray(value) && value.length >= min && value.length <= max &&
    Array.from(value).every(isText), where, '应包含 ' + (min === max ? min : min + '～' + max) + ' 条非空文本');
}

function loadFile(fileName) {
  try {
    return require(path.join(CONTENT, fileName));
  } catch (error) {
    check(false, fileName, '加载失败：' + error.message);
    return null;
  }
}

function validAudio(value) {
  return isText(value) && ENGLISH_AUDIO.test(value) && /[A-Za-z]/.test(value);
}

function validateQuestion(question, subject, segment, where) {
  if (!check(isObject(question), where, '缺少 QuestionItem')) return;
  fields(question, ['id', 'knowledgePointId', 'knowledgePointName', 'prompt', 'correctExplanation'], where);
  uniqueId(questionIds, question.id, where);
  optionalText(question, ['audioText', 'sceneContext'], where);
  check(question.subject === subject, where, 'subject 与关卡不一致');
  check(question.segmentIndex === segment, where, 'segmentIndex 应为 ' + segment);
  check(Number.isFinite(question.difficultyB) && Math.abs(question.difficultyB) <= 1.5,
    where, 'difficultyB 必须在 [-1.5, 1.5] 内');
  check(question.targetVisualType === VISUALS[subject], where, 'targetVisualType 与学科不一致');
  if (question.encounterType !== undefined) {
    check(ENCOUNTERS.includes(question.encounterType), where, 'encounterType 无效');
  }
  if (question.targetValue !== undefined || subject === 'math') {
    check(Number.isFinite(question.targetValue) && question.targetValue > 0, where, 'targetValue 应为正数');
  }
  if (subject === 'english') check(validAudio(question.audioText), where, '题干须有纯英文 audioText');

  if (question.promptPinyin !== undefined) {
    check(Array.isArray(question.promptPinyin) && question.promptPinyin.length > 0, where, 'promptPinyin 须有注音条目');
    for (const token of list(question.promptPinyin)) {
      if (!check(isObject(token) && typeof token.char === 'string' && /^\p{Script=Han}$/u.test(token.char),
        where, '注音条目 char 必须是单个汉字')) continue;
      check(!isText(question.prompt) || question.prompt.includes(token.char), where, '注音字不在题干中：' + token.char);
      if (token.pinyin !== undefined) {
        check(isText(token.pinyin) && /^[a-züê\p{Mark}]+$/iu.test(token.pinyin.normalize('NFD')), where, '注音格式无效');
      }
    }
  }
  if (subject !== 'english' && isText(question.prompt) && !isText(question.audioText)) {
    const annotated = new Set(list(question.promptPinyin).filter((token) => isText(token?.pinyin)).map((token) => token.char));
    const missing = READING_ALERTS.filter((char) => question.prompt.includes(char) && !annotated.has(char));
    if (missing.length) warnings.push(where + '：建议为 ' + missing.join('、') + ' 注音或提供朗读');
  }

  const options = list(question.options);
  check(options.length >= 3 && options.length <= 4, where, '每题须有 3～4 个选项');
  const labels = new Set();
  const optionIds = new Set();
  const clues = new Set();
  for (const [index, option] of options.entries()) {
    const location = where + '/options[' + index + ']';
    if (!check(isObject(option), location, '选项必须是对象')) continue;
    fields(option, ['id', 'label'], location);
    uniqueId(optionIds, option.id, location);
    if (isText(option.label)) {
      const label = normalized(option.label).toLowerCase().replace(/[’‘]/gu, "'");
      check(!labels.has(label), location, 'label 重复：' + option.label);
      labels.add(label);
    }
    check(typeof option.isCorrect === 'boolean', location, 'isCorrect 必须是布尔值');
    optionalText(option, ['audioText', 'misconceptionTag', 'specificClue'], location);
    if (subject === 'english') check(validAudio(option.audioText), location, '选项须有纯英文 audioText');
    if (option.isCorrect === false) {
      fields(option, ['misconceptionTag', 'specificClue'], location);
      if (isText(option.specificClue)) {
        const clue = plain(option.specificClue);
        check(clue.length >= 8 && !GENERIC_CLUE.test(clue), location, '错因线索须指出具体错误或下一步');
        check(!clues.has(clue), location, '同题的干扰项不可共用相同线索');
        clues.add(clue);
      }
    }
  }

  const correct = options.filter((option) => option?.isCorrect === true);
  check(correct.length === 1, where, '每题必须恰有一个 isCorrect: true');
  if (subject === 'math' && correct.length === 1 && isText(question.prompt) && options.length >= 3 &&
    options.every((option) => isText(option?.label))) {
    validateMath(question.prompt, options, where);
  }

  const demo = question.twinDemo;
  if (check(isObject(demo), where, '缺少 twinDemo')) {
    fields(demo, ['prompt', 'answerSummary'], where + '/twinDemo');
    check(['penguin', 'pigeon'].includes(demo.allyCharacter), where, 'twinDemo.allyCharacter 无效');
    textList(demo.steps, 2, 3, where + '/twinDemo.steps');
    const steps = list(demo.steps).filter(isText).map((step) => plain(step.replace(/^第\s*\d+\s*步[：:]/u, '')));
    check(new Set(steps).size === steps.length && steps.every((step) => step.length >= 4 && !GENERIC_CLUE.test(step)),
      where, '示范步骤须写出不同的可执行操作');
  }
}

function validateReading(reading, where, isSeed) {
  if (!check(isObject(reading), where, '语文关缺少 chineseReading')) return;
  for (const key of ['essay', 'story']) {
    const item = reading[key];
    const location = where + '/' + key;
    if (!check(isObject(item), location, '缺少阅读材料')) continue;
    fields(item, ['id', 'title'], location);
    uniqueId(readingIds, item.id, location);
    textList(item.paragraphs, 2, Infinity, location + '/paragraphs');
    if (key === 'story') {
      validateQuestion(item.comprehensionQuestion, 'chinese', 1, location + '/comprehensionQuestion');
    } else if (check(isObject(item.imitablePoint), location, '缺少 imitablePoint')) {
      fields(item.imitablePoint, ['highlightText', 'tip'], location + '/imitablePoint');
      if (!isSeed && isText(item.imitablePoint.highlightText)) {
        check(list(item.paragraphs).some((paragraph) => isText(paragraph) && paragraph.includes(item.imitablePoint.highlightText)),
          location, '范文亮点必须能在正文中找到');
      }
    }
  }
}

function validateSegment(questions, where) {
  const encounters = questions.map((question) => question?.encounterType);
  const firstCorrect = questions.filter((question) => question?.options?.[0]?.isCorrect === true).length;
  check(firstCorrect <= questions.length * 0.4, where, '本段静态正确项在首位的比例超过 40%');
  check(encounters[4] === 'boss_castle' && !encounters.slice(0, 4).includes('boss_castle'), where, '仅末题使用 boss_castle');
  check(ENCOUNTERS.slice(0, 3).every((type) => encounters.slice(0, 4).includes(type)), where, '前四题须覆盖三种基础机关');
  check(encounters.every((type, index) => index === 0 || type !== encounters[index - 1]), where, '相邻题不能使用同一种机关');
  const stems = questions.map((question) => isText(question?.prompt) ?
    plain(question.prompt.replace(/^.{1,16}[：:]/u, '').replace(/[0-9０-９]+/gu, '#')) : '');
  check(new Set(stems).size >= 3, where, '题干只替换数字或照抄的比例过高');
  check(new Set(questions.map((question) => question?.knowledgePointId)).size >= 2, where, '每段须覆盖至少两个微知识点');
}

function validateMission(mission, subject, where, isSeed) {
  if (!check(isObject(mission), where, '缺少 DailyMissionPack')) return;
  fields(mission, ['missionId', 'title', 'subtitle'], where);
  uniqueId(missionIds, mission.missionId, where);
  check(mission.subject === subject, where, 'subject 与文件中的学科不一致');
  const segmentCount = subject === 'math' ? 2 : 1;
  check(mission.totalSegments === segmentCount && mission.segmentSize === 5, where, '每段 5 题，分段数应为 ' + segmentCount);
  const curriculum = mission.curriculum;
  if (check(isObject(curriculum), where, '缺少 curriculum')) {
    fields(curriculum, ['editionLabel', 'unitLabel', 'lessonLabel', 'basisSource'], where + '/curriculum');
    check(curriculum.subject === subject, where, 'curriculum.subject 与关卡不一致');
    check(typeof curriculum.isSampleMission === 'boolean', where, 'isSampleMission 必须是布尔值');
    optionalText(curriculum, ['pendingVerificationNote'], where + '/curriculum');
    if (curriculum.isSampleMission) fields(curriculum, ['pendingVerificationNote'], where + '/curriculum');
    if (!isSeed && subject === 'english') {
      check(curriculum.editionLabel === ENGLISH_EDITION, where, '英语必须使用外研社《新交际英语 3》福建版');
    }
    if (subject === 'science') {
      check(isText(curriculum.editionLabel) && /2024.*审核通过.*江苏凤凰教育出版社.*苏教版.*科学.*二年级上册/u.test(curriculum.editionLabel),
        where, '科学须使用 2024 审定江苏凤凰教育出版社《科学》二年级上册');
      check(SCIENCE_UNITS.has(curriculum.unitLabel) && SCIENCE_UNITS.get(curriculum.unitLabel) === curriculum.lessonLabel,
        where, '科学课题和页码须与教材目录一致');
    }
    if (!isSeed && ['chinese', 'math'].includes(subject)) {
      check(isText(curriculum.editionLabel) && /2024.*(?:审定|审核通过).*人民教育出版社.*二年级上册/u.test(curriculum.editionLabel),
        where, '须标注 2024 审定人民教育出版社二年级上册');
    }
  }

  const cards = list(mission.knowledgeCards);
  check(cards.length >= (subject === 'math' ? 2 : 1), where, '知识卡数量不足');
  for (const [index, card] of cards.entries()) {
    const location = where + '/knowledgeCards[' + index + ']';
    if (!check(isObject(card), location, '无效知识卡')) continue;
    fields(card, ['id', 'title'], location);
    uniqueId(cardIds, card.id, location);
    textList(card.bulletPoints, 1, Infinity, location + '/bulletPoints');
    optionalText(card, ['exampleSpeech'], location);
  }

  validateQuestion(mission.demoQuestion, subject, 1, where + '/demoQuestion');
  const questions = list(mission.questions);
  check(questions.length === segmentCount * 5, where, '闯关题数应为 ' + segmentCount * 5);
  for (const [index, question] of questions.entries()) {
    validateQuestion(question, subject, Math.floor(index / 5) + 1, where + '/questions[' + index + ']');
  }
  for (let segment = 0; segment < segmentCount; segment++) {
    validateSegment(questions.slice(segment * 5, segment * 5 + 5), where + '/第' + (segment + 1) + '段');
  }
  const first = questions.filter((question) => question?.options?.[0]?.isCorrect === true).length;
  check(first <= questions.length * 0.4, where, '静态正确项在首位的比例超过 40%');
  if (subject === 'chinese' || mission.chineseReading !== undefined) {
    check(subject === 'chinese', where, 'chineseReading 仅用于语文关');
    if (subject === 'chinese') validateReading(mission.chineseReading, where + '/chineseReading', isSeed);
  }

  stats[subject].missions++;
  stats[subject].stage += questions.length;
  stats[subject].first += first;
  stats[subject].extra += subject === 'chinese' ? 2 : 1;
}

// 仅解析整数、括号、四则运算和待填方框，不执行题干文本。
function mathText(value) {
  return normalized(value).replace(/[×✕]/gu, '*').replace(/÷/gu, '/').replace(/[−–]/gu, '-')
    .replace(/(?<=\d)\s*[xX]\s*(?=\d)/gu, '*');
}

function parseExpression(source) {
  const tokens = source.replace(/\s/gu, '').match(/\d+|./gu) || [];
  let position = 0;
  const precedence = { '+': 1, '-': 1, '*': 2, '/': 2 };

  function read(minPrecedence) {
    const token = tokens[position++];
    let left;
    if (token === '(') {
      left = read(1);
      if (tokens[position++] !== ')') throw new Error('缺少右括号');
    } else if (token === '□') {
      left = { type: 'blank' };
    } else if (/^\d+$/u.test(token ?? '') && Number.isSafeInteger(Number(token))) {
      left = { type: 'number', value: Number(token) };
    } else {
      throw new Error('无效运算项');
    }
    while ((precedence[tokens[position]] || 0) >= minPrecedence) {
      const operator = tokens[position++];
      const right = read(precedence[operator] + 1);
      left = { type: 'binary', operator, left, right };
    }
    return left;
  }

  const tree = read(1);
  if (position !== tokens.length) throw new Error('含无法解析的字符');
  return tree;
}

function calculate(tree, blank) {
  if (tree.type === 'number') return tree.value;
  if (tree.type === 'blank') {
    if (blank === undefined) throw new Error('缺少方框数值');
    return blank;
  }
  const left = calculate(tree.left, blank);
  const right = calculate(tree.right, blank);
  switch (tree.operator) {
    case '+': return left + right;
    case '-': return left - right;
    case '*': return left * right;
    case '/':
      if (right === 0) throw new Error('除数不能为 0');
      return left / right;
    default: throw new Error('未知运算符');
  }
}

const compute = (source) => calculate(parseExpression(source));

function expressions(text) {
  return (text.match(/[\d□()+*/=\- ]+/gu) || [])
    .map((chunk) => chunk.trim())
    .filter((chunk) => /[+*/=\-]/u.test(chunk));
}

function answerNumber(label, unit = '') {
  const match = /^(\d+)\s*(\p{Script=Han}*)$/u.exec(label);
  return match && (!unit || match[2] === unit) ? Number(match[1]) : NaN;
}

function tryParseExpression(label) {
  try {
    return parseExpression(label);
  } catch {
    return null;
  }
}

function valueOfOption(label) {
  const tree = tryParseExpression(label);
  return tree ? calculate(tree) : answerNumber(label);
}

function matchesOperation(label, operator, left, right) {
  const tree = tryParseExpression(label);
  if (!tree || tree.operator !== operator) return false;
  const a = tree.left.value;
  const b = tree.right.value;
  return (a === left && b === right) ||
    (['*', '+'].includes(operator) && a === right && b === left);
}

const DIGITS_CN = '零一二三四五六七八九';
function parseFact(text) {
  const match = /^([一二三四五六七八九])([一二三四五六七八九])得?([一二三四五六七八九十]+)$/u.exec(text);
  if (!match) return null;
  const [, first, second, product] = match;
  const [tens, ones] = product.split('十');
  return {
    a: DIGITS_CN.indexOf(first),
    b: DIGITS_CN.indexOf(second),
    product: ones === undefined ? DIGITS_CN.indexOf(tens) :
      (tens ? DIGITS_CN.indexOf(tens) : 1) * 10 + (ones ? DIGITS_CN.indexOf(ones) : 0),
  };
}

function multiplicationFact(expression) {
  const tree = parseExpression(expression);
  if (tree.operator !== '*' || tree.left.type !== 'number' || tree.right.type !== 'number') {
    throw new Error('题干应给出表内乘法');
  }
  return { a: tree.left.value, b: tree.right.value, product: calculate(tree) };
}

function divisionUsesFact(label, { a, b, product }) {
  return matchesOperation(label, '/', product, a) || matchesOperation(label, '/', product, b);
}

function mathAnswerRule(prompt, chunks) {
  let match;
  // 列式、选口诀、读答句时，得数相同也可能表示了不同的关系。
  if (prompt.includes('哪句乘法口诀') && chunks.length >= 2) {
    const fact = multiplicationFact(chunks[0]);
    if (!divisionUsesFact(chunks[1], fact)) throw new Error('题干的乘除法未使用同一句口诀');
    return (label) => {
      const choice = parseFact(label);
      return choice?.product === fact.product &&
        ((choice.a === fact.a && choice.b === fact.b) || (choice.a === fact.b && choice.b === fact.a));
    };
  }
  if ((match = /^([一二三四五六七八九]{2}[一二三四五六七八九十]+)能直接算/u.exec(prompt))) {
    const fact = parseFact(match[1]);
    if (!fact || fact.a * fact.b !== fact.product) throw new Error('题干口诀算错了');
    return (label) => {
      const [product, quotient, extra] = label.split(/\s*和\s*/u);
      return !extra && quotient && matchesOperation(product, '*', fact.a, fact.b) && divisionUsesFact(quotient, fact);
    };
  }
  if (prompt.includes('哪一道除法可以用同一句口诀算') && chunks.length === 1) {
    const fact = multiplicationFact(chunks[0].split('=')[0]);
    return (label) => divisionUsesFact(label, fact);
  }
  if (prompt.includes('改写成乘法') && chunks.length === 1) {
    const terms = chunks[0].split('+').map(Number);
    if (terms.length < 2 || !terms.every((term) => Number.isInteger(term) && term === terms[0])) {
      throw new Error('同数相加题须由相同加数组成');
    }
    return (label) => matchesOperation(label, '*', terms.length, terms[0]);
  }
  if ((match = /第一个有\s*(\d+)\s*张,第二个有\s*(\d+)\s*张.*哪道算式/u.exec(prompt))) {
    return (label) => matchesOperation(label, '+', Number(match[1]), Number(match[2]));
  }
  if ((match = /求\s*(\d+)\s*个\s*(\d+).*?哪道算式/u.exec(prompt))) {
    return (label) => valueOfOption(label) === compute(match[1] + '*' + match[2]);
  }
  if ((match = /已知\s*(\d+\s*\*\s*\d+)\s*=\s*\d+,算\s*(\d+\s*\*\s*\d+)\s*时.*加多少/u.exec(prompt))) {
    const difference = compute(match[2]) - compute(match[1]);
    return (label) => answerNumber(label) === difference;
  }
  if ((match = /看作\s*(\d+)\s*组,每组\s*(\d+)\s*个.*哪幅摆法/u.exec(prompt))) {
    const model = new RegExp('^' + match[1] + ' *排, *每排 *' + match[2] + ' *个$', 'u');
    if (chunks.length !== 1 || !matchesOperation(chunks[0], '*', Number(match[1]), Number(match[2]))) {
      throw new Error('摆法和题干乘法不一致');
    }
    return (label) => model.test(label);
  }
  if ((match = /(\d+)\s*块[^,。]*分给两人,哪一种是平均分/u.exec(prompt))) {
    const share = compute(match[1] + '/2');
    return (label) => label.replace(/\s/gu, '') === '两人各' + share + '块';
  }
  if ((match = /用\s*(\d+\s*\/\s*\d+)\s*解决.*算式中的\s*(\d+)\s*表示什么/u.exec(prompt))) {
    if (parseExpression(match[1]).right.value !== Number(match[2])) throw new Error('所问数字和除数不一致');
    const size = /每筐放\s*(\d+)\s*个苹果/u.exec(prompt);
    if (!size || Number(size[1]) !== Number(match[2])) throw new Error('除数和每筐数量不一致');
    return (label) => label === '每筐的苹果数';
  }
  if ((match = /(\d+)\s*块点心。甲平均分成\s*(\d+)\s*份.*乙每\s*(\d+)\s*块装成/u.exec(prompt))) {
    const perGroup = compute(match[1] + '/' + match[2]);
    const groups = compute(match[1] + '/' + match[3]);
    return (label) => label.replace(/\s/gu, '') === '甲每份' + perGroup + '块,乙能装' + groups + '盒';
  }
  if ((match = /(\d+)\s*朵花,每\s*(\d+)\s*朵插\s*1\s*瓶.*答句/u.exec(prompt))) {
    const groups = compute(match[1] + '/' + match[2]);
    return (label) => label.replace(/\s/gu, '') === '能插' + groups + '瓶';
  }

  // 题干的数量关系独立于选项与讲解。新增应用题句式时在这里补充相应规则。
  let expression;
  if ((match = /(\d+)\s*张[^,。]*,平均放进\s*(\d+)\s*本.*取\s*(\d+)\s*本/u.exec(prompt))) {
    expression = match[1] + '/' + match[2] + '*' + match[3];
  } else if ((match = /(\d+)\s*盒[^,。]*,每盒\s*(\d+)\s*支。.*平均分给\s*(\d+)\s*组/u.exec(prompt))) {
    expression = match[1] + '*' + match[2] + '/' + match[3];
  } else if ((match = /(\d+)[^,\d。]*,?\s*平均分(?:给|成)\s*(\d+)/u.exec(prompt))) {
    if (prompt.includes('怎么列式')) {
      return (label) => matchesOperation(label, '/', Number(match[1]), Number(match[2]));
    }
    expression = match[1] + '/' + match[2];
  } else if ((match = /(\d+)[^,\d。]*,(?:每\s*(\d+)[^,。]*(?:装|插)|修好\s*1\s*座[^,。]*需要\s*(\d+))/u.exec(prompt))) {
    expression = match[1] + '/' + (match[2] ?? match[3]);
  } else if ((match = /(\d+)[^,\d。]*,每(?:个|排|辆(?:车)?|箱|堆|艘(?:船)?|张(?:桌子)?|盒)[^\d,。]*?(\d+)(?:[^,。]*,[^,。]*(?:单放(?:了)?|另外)\s*(\d+))?/u.exec(prompt))) {
    expression = match[1] + '*' + match[2] + (match[3] ? '+' + match[3] : '');
  } else if ((match = /每辆[^,。]*装\s*(\d+)\s*块砖,\s*(\d+)\s*辆车|每盒有\s*(\d+)\s*支笔,\s*(\d+)\s*盒/u.exec(prompt))) {
    expression = (match[1] ?? match[3]) + '*' + (match[2] ?? match[4]);
  }
  if (expression) {
    const expected = compute(expression);
    if (chunks.length === 1 && compute(chunks[0].split('=')[0]) !== expected) {
      throw new Error('题干给出的算式与应用题数量不符');
    }
    const unit = /(?:几|多少)\s*([支人张块颗个枚袋名座瓶筐])[^,。?]*[?]/u.exec(prompt)?.[1];
    return (label) => answerNumber(label, unit) === expected;
  }

  if ((match = /篮里有([^。]+)。([^。?]+)有几个\?/u.exec(prompt))) {
    const items = match[1].split('、');
    const count = items.filter((item) => item.trim() === match[2]).length;
    return (label) => answerNumber(label, '个') === count;
  }
  if ((match = /每[^。]+记一个圆点。[^,。]*有\s*(\d+)\s*[^,。]+,哪一条记录/u.exec(prompt))) {
    return (label) => /^●+$/u.test(label) && label.length === Number(match[1]);
  }
  if ((match = /(\d+)\s*张[^。]*同一批[^。]*。现在一共有几张/u.exec(prompt))) {
    return (label) => answerNumber(label, '张') === Number(match[1]);
  }

  if ((match = /左端对着\s*(\d+)\s*厘米刻度,右端对着\s*(\d+)\s*厘米刻度/u.exec(prompt))) {
    return (label) => answerNumber(label, '厘米') === compute(match[2] + '-' + match[1]);
  }
  const intervals = [...prompt.matchAll(/从\s*(\d+)\s*厘米刻度量到\s*(\d+)\s*厘米刻度/gu)]
    .map(([, start, end]) => compute(end + '-' + start));
  if (intervals.length === 1) return (label) => answerNumber(label, '厘米') === intervals[0];
  if (intervals.length === 2) {
    const expected = intervals[0] === intervals[1] ? '两条一样长' : intervals[0] > intervals[1] ? '红纸条' : '蓝纸条';
    return (label) => label === expected;
  }
  if ((match = /从刻度\s*(\d+)\s*开始向右画一条长\s*(\d+)\s*厘米/u.exec(prompt))) {
    return (label) => answerNumber(label, '厘米刻度') === compute(match[1] + '+' + match[2]);
  }
  if ((match = /把\s*(\d+)\s*米换成厘米/u.exec(prompt))) {
    return (label) => answerNumber(label, '厘米') === compute(match[1] + '*100');
  }
  if ((match = /(\d+)\s*厘米的布带和\s*(\d+)\s*米的绳子/u.exec(prompt))) {
    const difference = compute(match[2] + '*100-' + match[1]);
    return (label) => label === (difference === 0 ? '一样长' : difference > 0 ? '绳子' : '布带');
  }

  if (chunks.length !== 1) return null;
  const [left, right] = chunks[0].split('=');
  if (chunks[0].includes('□')) {
    if (!right) throw new Error('方框题须给出等式');
    const leftTree = parseExpression(left);
    const rightTree = parseExpression(right);
    return (label) => {
      const number = answerNumber(label);
      return Number.isFinite(number) && calculate(leftTree, number) === calculate(rightTree, number);
    };
  }
  const expected = compute(left);
  return (label) => valueOfOption(label) === expected;
}

function validateMath(prompt, options, where) {
  const text = mathText(prompt);
  check(!/100\s*以内|进位加|退位减|认识角|认识时间/u.test(text), where, '包含交接文档排除的旧版主题');
  const chunks = expressions(text);
  try {
    for (const chunk of chunks) {
      if (!chunk.includes('=') || chunk.includes('□')) continue;
      const values = chunk.split('=').map(compute);
      if (!values.every((value) => value === values[0])) throw new Error('题干等式不成立：' + chunk);
    }
    const rule = mathAnswerRule(text, chunks);
    if (!rule) {
      // 分类规则、量感等语义题由人工核对。遇到未识别的算式或乘除应用题时应报错。
      const needsRule = chunks.length > 0 || /每[^,。]*\d+[^,。]*(?:装|分)|\d+[^,。]*,平均分/u.test(text);
      check(!needsRule, where, '无法从题干为算式或应用题建立验算规则');
      mathStats.qualitative++;
      return;
    }
    mathStats.checked++;
    for (const option of options) {
      check(Boolean(rule(mathText(option.label))) === option.isCorrect, where, '算式或数量答案与标记不符：' + option.label);
    }
  } catch (error) {
    check(false, where, '验算失败：' + error.message);
  }
}

function validateDrills(drills, fileName, isSeed) {
  check(Array.isArray(drills) && drills.length === 4, fileName, '须包含四组拼音特训');
  const categories = new Set();
  const tones = new Set();
  const jqx = new Set();
  for (const [index, pack] of list(drills).entries()) {
    const where = fileName + '/drills[' + index + ']';
    if (!check(isObject(pack), where, '缺少拼音特训包')) continue;
    fields(pack, ['id', 'title', 'subtitle', 'categoryLabel'], where);
    uniqueId(drillIds, pack.id, where);
    check(CATEGORIES.includes(pack.category) && !categories.has(pack.category), where, '拼音类别无效或重复');
    categories.add(pack.category);
    check(Array.isArray(pack.items) && pack.items.length === 6, where, '每组须有六字');
    pinyinStats.packs++;
    for (const [itemIndex, item] of list(pack.items).entries()) {
      const location = where + '/items[' + itemIndex + ']';
      if (!check(isObject(item), location, '缺少 PinyinDrillItem')) continue;
      fields(item, ['id', 'hanzi', 'wordContext', 'meaningHint', 'categoryLabel', 'audioText',
        'knowledgePointId', 'knowledgePointName'], location);
      uniqueId(drillItemIds, item.id, location);
      uniqueId(drillHanzi, item.hanzi, location + '/hanzi');
      uniqueId(drillWords, item.wordContext, location + '/wordContext');
      check(isText(item.hanzi) && /^\p{Script=Han}$/u.test(item.hanzi), location, 'hanzi 必须是一个汉字');
      check(isText(item.wordContext) && isText(item.hanzi) && item.wordContext.includes(item.hanzi),
        location, '词语语境必须含目标汉字');
      check(item.category === pack.category && item.categoryLabel === pack.categoryLabel, location, '拼音类别与特训包不一致');
      check(INITIALS.has(item.correctInitial), location, 'correctInitial 不在声母表');
      check(FINALS.has(item.correctFinal), location, 'correctFinal 不在韵母表（ü 使用 v）');
      const validTone = check([1, 2, 3, 4].includes(item.correctTone), location, 'correctTone 必须是 1～4 的整数');
      const choices = [
        ['initialChoices', INITIALS, item.correctInitial],
        ['finalChoices', FINALS, item.correctFinal],
      ];
      for (const [field, validValues, correct] of choices) {
        const values = list(item[field]);
        check(values.length === 4 && new Set(values).size === 4 &&
          Array.from(values).every((value) => validValues.has(value)) && values.includes(correct),
        location, field + ' 须含四个不同的合法选项及正确项');
      }
      if (validTone && INITIALS.has(item.correctInitial) && FINALS.has(item.correctFinal) && isText(item.audioText)) {
        const formatted = formatToneSyllable(item.correctInitial, item.correctFinal, item.correctTone);
        check(item.audioText.normalize('NFC').split(/[，,\s]+/u).includes(formatted.normalize('NFC')),
          location, '朗读中的注音与声韵调不一致，应为 ' + formatted);
      }
      if (pack.category === 'tone_jqx') {
        tones.add(item.correctTone);
        if (['v', 've', 'van', 'vn'].includes(item.correctFinal)) jqx.add(item.correctInitial);
      }
      pinyinStats.items++;
    }
  }
  if (!isSeed) {
    check([1, 2, 3, 4].every((tone) => tones.has(tone)), fileName, '声调组须覆盖四声');
    check(['j', 'q', 'x'].every((initial) => jqx.has(initial)), fileName, '去点题须覆盖 j、q、x');
  }
}

function validatePack(file, exported) {
  if (file === 'pinyin.pack.js') {
    validateDrills(exported?.drills, file, false);
    return;
  }
  const subject = file.split('.')[0];
  const missions = list(exported?.missions);
  if (!check(missions.length > 0, file, '必须导出非空 missions 数组')) return;
  for (const [index, mission] of missions.entries()) {
    const where = file + '/' + (mission?.missionId || 'missions[' + index + ']');
    const expectedSubject = SUBJECTS.includes(subject) ? subject : mission?.subject;
    if (check(SUBJECTS.includes(expectedSubject), where, '未知学科')) {
      validateMission(mission, expectedSubject, where, false);
    }
  }
  const requiredUnits = {
    chinese: CHINESE_UNITS, math: MATH_UNITS, english: ENGLISH_UNITS, science: [...SCIENCE_UNITS.keys()],
  }[subject];
  if (requiredUnits) {
    const topics = missions.map((mission) => mission?.curriculum?.unitLabel);
    let previousIndex = -1;
    for (const unit of requiredUnits) {
      const index = topics.indexOf(unit, previousIndex + 1);
      check(index >= 0, file, '缺少目录关卡或单元顺序错误：' + unit);
      if (index >= 0) previousIndex = index;
    }
  }
}

const seed = loadFile('seed.js');
const pinyinSeed = loadFile('pinyin.seed.js');
for (const subject of SEED_SUBJECTS) {
  validateMission(seed?.SEED_MISSIONS?.[subject], subject, 'seed.js/' + subject, true);
}
validateDrills(pinyinSeed?.PINYIN_DRILL_PACKS, 'pinyin.seed.js', true);

const available = fs.readdirSync(CONTENT, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.pack.js'))
  .map((entry) => entry.name)
  .sort();
for (const subject of [...SUBJECTS, 'pinyin']) {
  const file = subject + '.pack.js';
  check(available.includes(file), file, '缺少扩展包');
}
for (const file of available) {
  const pack = loadFile(file);
  if (pack) validatePack(file, pack);
}

for (const warning of warnings) console.warn('注音提醒 ' + warning);
for (const error of errors) console.error('错误 ' + error);
console.table(Object.entries(stats).map(([subject, counts]) => ({
  学科: subject,
  关卡: counts.missions,
  闯关题: counts.stage,
  热身与阅读题: counts.extra,
  正确项在首位: counts.stage ? (100 * counts.first / counts.stage).toFixed(1) + '%' : '—',
})));
console.log('数学：' + mathStats.checked + ' 题通过算式或数量规则核对，' + mathStats.qualitative + ' 题为语义题。');
console.log('拼音：' + pinyinStats.packs + ' 组，' + pinyinStats.items + ' 字（含种子包）。');
console.log('内容校验' + (errors.length ? '未通过' : '通过') + '。' + errors.length + ' 项错误，' + warnings.length + ' 项注音提醒。');
process.exitCode = errors.length ? 1 : 0;
