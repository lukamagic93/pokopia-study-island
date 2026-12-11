/**
 * 小学二年级拼音拼读引擎（Pinyin Spelling Lab Engine）
 *
 * 100% 遵循《汉语拼音方案》与人教版小学语文标调及拼写规则：
 * 1. j / q / x / y 与 ü (v)、üe (ve)、üan (van)、ün (vn) 相拼时省去两点写作 u / ue / uan / un；
 *    n / l 与 ü 相拼时保留两点（nü / lü）。
 * 2. 标调歌优先级：有 a 不放过，没 a 找 o、e，i、u 并列标在后，单个韵母直接标。
 * 3. 针对福建及二年级上册高频易错点（平翘舌、前后鼻音、n/l 鼻边音、f/h 唇齿喉音、声调与 j/q/x 去点规则）
 *    提供精准诊断与“声母+韵母智能锁定”辅助。
 *
 * @module core/learning/pinyinEngine
 */

/**
 * @typedef {import('../../types/contracts').PinyinDrillItem} PinyinDrillItem
 */

/**
 * @typedef {'TONE_ONLY' | 'FLAT_RETROFLEX' | 'NASAL_FRONT_BACK' | 'NL_CONFUSION' | 'FH_CONFUSION' | 'JQX_U_DOTS' | 'NL_U_VS_V' | 'INITIAL_MISMATCH' | 'FINAL_MISMATCH' | 'INITIAL_AND_FINAL_MISMATCH' | null} PinyinMistakeType
 */

/**
 * @typedef {Object} PinyinEvaluationResult
 * @property {boolean} isCorrect
 * @property {string} formattedAttempt
 * @property {string} formattedTarget
 * @property {boolean} lockInitial
 * @property {boolean} lockFinal
 * @property {PinyinMistakeType} mistakeType
 * @property {string} specificClue
 * @property {string} ruleTip
 */

const TONE_VOWEL_TABLE = Object.freeze({
  a: ['a', 'ā', 'á', 'ǎ', 'à'],
  o: ['o', 'ō', 'ó', 'ǒ', 'ò'],
  e: ['e', 'ē', 'é', 'ě', 'è'],
  i: ['i', 'ī', 'í', 'ǐ', 'ì'],
  u: ['u', 'ū', 'ú', 'ǔ', 'ù'],
  'ü': ['ü', 'ǖ', 'ǘ', 'ǚ', 'ǜ'],
});

const JQXY_INITIALS = Object.freeze(['j', 'q', 'x', 'y']);
const FLAT_INITIALS = Object.freeze(['z', 'c', 's']);
const RETROFLEX_INITIALS = Object.freeze(['zh', 'ch', 'sh']);
const FRONT_NASAL_FINALS = Object.freeze([
  'an',
  'en',
  'in',
  'ian',
  'uan',
  'van',
  'vn',
  'un',
]);
const BACK_NASAL_FINALS = Object.freeze([
  'ang',
  'eng',
  'ing',
  'iang',
  'uang',
  'ong',
  'iong',
]);

const TONE_MNEMONIC_SHORT = '有a不放过，没a找o、e，i、u并列标在后';
const TONE_CONTOUR_CHANT = '1声平、2声扬、3声拐弯、4声降';

/**
 * 将韵母字符串统一规范为内部编码（ü -> v），便于比对与规则判定。
 * @param {string} finalStr
 * @returns {string}
 */
function normalizeFinalCode(finalStr) {
  return String(finalStr || '')
    .trim()
    .toLowerCase()
    .replace(/ü/g, 'v');
}

/**
 * 将内部韵母编码转为面向学生的展示形态（v -> ü）。
 * @param {string} finalStr
 * @returns {string}
 */
function formatFinalDisplay(finalStr) {
  return normalizeFinalCode(finalStr).replace(/v/g, 'ü');
}

/**
 * 找出韵母中应当加声调符号的元音索引（遵循《汉语拼音方案》标调优先级）。
 * 优先级：a -> o -> e -> (iu 标 u，ui 标 i) -> i / u / ü。
 * @param {string} surfaceFinal 已应用 j/q/x/y 去点规则且使用 'ü' 表示撮口呼的韵母
 * @returns {number}
 */
function findToneVowelIndex(surfaceFinal) {
  const idxA = surfaceFinal.indexOf('a');
  if (idxA >= 0) return idxA;

  const idxO = surfaceFinal.indexOf('o');
  if (idxO >= 0) return idxO;

  const idxE = surfaceFinal.indexOf('e');
  if (idxE >= 0) return idxE;

  const idxIU = surfaceFinal.indexOf('iu');
  if (idxIU >= 0) return idxIU + 1;

  const idxUI = surfaceFinal.indexOf('ui');
  if (idxUI >= 0) return idxUI + 1;

  // 单个元音 i / u / ü（若罕见并列仍标在后）
  for (let i = surfaceFinal.length - 1; i >= 0; i -= 1) {
    const ch = surfaceFinal[i];
    if (ch === 'i' || ch === 'u' || ch === 'ü') {
      return i;
    }
  }
  return -1;
}

/**
 * 按《汉语拼音方案》拼合声母、韵母与声调，输出标准 Unicode 带调拼音。
 *
 * 规则：
 * - j / q / x / y 后接 v(ü) / ve(üe) / van(üan) / vn(ün) 时去掉两点（u / ue / uan / un）
 * - n / l 后接 v(ü) / ve(üe) 时保留两点（nü / lü）
 * - 标调顺序：a -> o -> e -> (iu 标 u，ui 标 i) -> i -> u -> ü
 *
 * @param {string} initial 声母（零声母传 ''）
 * @param {string} finalStr 韵母（ü 可写作 'v' 或 'ü'）
 * @param {number} tone 声调 1~4（0 或 5 表示轻声不标调）
 * @returns {string}
 */
function formatToneSyllable(initial, finalStr, tone) {
  const init = String(initial || '').trim().toLowerCase();
  const normalizedFinal = normalizeFinalCode(finalStr);
  if (!normalizedFinal) {
    return init;
  }

  const dropDots = JQXY_INITIALS.includes(init);
  const surfaceFinal = dropDots
    ? normalizedFinal.replace(/v/g, 'u')
    : normalizedFinal.replace(/v/g, 'ü');

  const toneNum = Number(tone);
  if (!Number.isInteger(toneNum) || toneNum < 1 || toneNum > 4) {
    return `${init}${surfaceFinal}`;
  }

  const targetIdx = findToneVowelIndex(surfaceFinal);
  if (targetIdx < 0) {
    return `${init}${surfaceFinal}`;
  }

  const vowel = surfaceFinal[targetIdx];
  const variants = TONE_VOWEL_TABLE[vowel];
  if (!variants) {
    return `${init}${surfaceFinal}`;
  }

  const markedFinal =
    surfaceFinal.slice(0, targetIdx) +
    variants[toneNum] +
    surfaceFinal.slice(targetIdx + 1);

  return `${init}${markedFinal}`;
}

/**
 * 返回适合二年级孩子的朗朗上口标调顺口溜与当前韵母标调提示。
 * @param {string} [finalStr]
 * @returns {string}
 */
function getToneRuleHint(finalStr) {
  const norm = normalizeFinalCode(finalStr);
  if (!norm) {
    return `标调歌：${TONE_MNEMONIC_SHORT}！`;
  }
  if (norm.includes('a')) {
    return `韵母里有 a，声调帽子一定戴在 a 头上！（${TONE_MNEMONIC_SHORT}）`;
  }
  if (norm.includes('o')) {
    return `没有 a 就找 o，声调帽子戴在 o 头上！（${TONE_MNEMONIC_SHORT}）`;
  }
  if (norm.includes('e')) {
    return `没有 a 和 o 就找 e，声调帽子戴在 e 头上！（${TONE_MNEMONIC_SHORT}）`;
  }
  if (norm.includes('iu')) {
    return `i 和 u 并列时，声调标在后面的 u 头上！（${TONE_MNEMONIC_SHORT}）`;
  }
  if (norm.includes('ui')) {
    return `u 和 i 并列时，声调标在后面的 i 头上！（${TONE_MNEMONIC_SHORT}）`;
  }
  if (norm.includes('v')) {
    return `小 ü 标调看声母：遇到 j、q、x、y 去掉两点再标调，遇到 n、l 保留两点！（${TONE_MNEMONIC_SHORT}）`;
  }
  return `只有一个单韵母，声调直接戴在它头上！（${TONE_MNEMONIC_SHORT}）`;
}

/**
 * 判断两个声母是否构成平翘舌混淆（z/c/s <-> zh/ch/sh）。
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function isFlatRetroflexMix(a, b) {
  return (
    (FLAT_INITIALS.includes(a) && RETROFLEX_INITIALS.includes(b)) ||
    (RETROFLEX_INITIALS.includes(a) && FLAT_INITIALS.includes(b))
  );
}

/**
 * 判断两个韵母是否构成前后鼻音混淆（an/en/in... <-> ang/eng/ing...）。
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function isFrontBackNasalMix(a, b) {
  return (
    (FRONT_NASAL_FINALS.includes(a) && BACK_NASAL_FINALS.includes(b)) ||
    (BACK_NASAL_FINALS.includes(a) && FRONT_NASAL_FINALS.includes(b))
  );
}

/**
 * 评估孩子的一次拼音拼装尝试，输出精准错因诊断、智能锁定状态与顺口溜指导。
 *
 * @param {PinyinDrillItem} item
 * @param {{ initial: string, finalStr: string, tone: number }} attempt
 * @returns {PinyinEvaluationResult}
 */
function evaluatePinyinAttempt(item, attempt) {
  if (!item || !attempt) {
    throw new Error('evaluatePinyinAttempt requires item and attempt');
  }

  const attemptInit = String(attempt.initial || '').trim().toLowerCase();
  const attemptFinal = normalizeFinalCode(attempt.finalStr);
  const attemptTone = Number(attempt.tone);

  const targetInit = String(item.correctInitial || '').trim().toLowerCase();
  const targetFinal = normalizeFinalCode(item.correctFinal);
  const targetTone = Number(item.correctTone);

  const formattedAttempt = formatToneSyllable(
    attemptInit,
    attemptFinal,
    attemptTone
  );
  const formattedTarget = formatToneSyllable(
    targetInit,
    targetFinal,
    targetTone
  );

  const initialOk = attemptInit === targetInit;
  const finalOk = attemptFinal === targetFinal;
  const toneOk = attemptTone === targetTone;
  const isCorrect = initialOk && finalOk && toneOk;

  // 1. 全部正确
  if (isCorrect) {
    const isJqxDotDrop =
      JQXY_INITIALS.includes(targetInit) && targetFinal.includes('v');
    const isNlKeepDots =
      (targetInit === 'n' || targetInit === 'l') && targetFinal.includes('v');

    let ruleTip = getToneRuleHint(targetFinal);
    if (isJqxDotDrop) {
      ruleTip = `魔法规则通关！j、q、x 见到小 ü 去掉两点还读 ü，所以拼成 ${formattedTarget}！`;
    } else if (isNlKeepDots) {
      ruleTip = `太细心啦！n、l 和小 ü 相拼要保留两点，拼成 ${formattedTarget}！`;
    }

    return {
      isCorrect: true,
      formattedAttempt,
      formattedTarget,
      lockInitial: true,
      lockFinal: true,
      mistakeType: null,
      specificClue: '',
      ruleTip,
    };
  }

  // 2. 智能声韵母锁定：声母和韵母都对，仅声调不对 -> 锁住声母与韵母，只需调声调！
  if (initialOk && finalOk && !toneOk) {
    return {
      isCorrect: false,
      formattedAttempt,
      formattedTarget,
      lockInitial: true,
      lockFinal: true,
      mistakeType: 'TONE_ONLY',
      specificClue: `声母和韵母都拼对啦，已经帮你锁好！只差声调：念一念口诀“${TONE_CONTOUR_CHANT}”，大声读“${item.wordContext}”里的“${item.hanzi}”，听听声调往哪儿走？`,
      ruleTip: `${TONE_CONTOUR_CHANT}；${getToneRuleHint(targetFinal)}`,
    };
  }

  // 3. 声母诊断（优先捕获福建/二年级核心易混音）
  if (!initialOk) {
    // 3a. 平翘舌混淆（z/c/s vs zh/ch/sh）
    if (isFlatRetroflexMix(attemptInit, targetInit)) {
      const targetIsRetroflex = RETROFLEX_INITIALS.includes(targetInit);
      return {
        isCorrect: false,
        formattedAttempt,
        formattedTarget,
        lockInitial: false,
        lockFinal: finalOk,
        mistakeType: 'FLAT_RETROFLEX',
        specificClue: targetIsRetroflex
          ? `“${item.hanzi}”（${item.wordContext}）是翘舌音！翘舌音要卷起小舌头轻轻抵住上腭，试试带 h 的声母吧。`
          : `“${item.hanzi}”（${item.wordContext}）是平舌音！小舌头放平顶住门牙后面，不要卷舌哦。`,
        ruleTip: '平舌音 z、c、s 舌尖放平；翘舌音 zh、ch、sh 要卷起小舌头！',
      };
    }

    // 3b. n / l 鼻边音混淆（福建高频难点）
    if (
      (attemptInit === 'n' && targetInit === 'l') ||
      (attemptInit === 'l' && targetInit === 'n')
    ) {
      return {
        isCorrect: false,
        formattedAttempt,
        formattedTarget,
        lockInitial: false,
        lockFinal: finalOk,
        mistakeType: 'NL_CONFUSION',
        specificClue: `分清鼻音 n 和边音 l：n 从鼻子出气，l 舌尖轻弹！轻轻捏住鼻子读“${item.wordContext}”的“${item.hanzi}”，听听气流从哪儿出来？`,
        ruleTip: 'n 从鼻子出气，l 舌尖轻弹让气流从舌头两边溜出来！',
      };
    }

    // 3c. f / h 唇齿音与喉音混淆（福建高频难点）
    if (
      (attemptInit === 'f' && targetInit === 'h') ||
      (attemptInit === 'h' && targetInit === 'f')
    ) {
      return {
        isCorrect: false,
        formattedAttempt,
        formattedTarget,
        lockInitial: false,
        lockFinal: finalOk,
        mistakeType: 'FH_CONFUSION',
        specificClue: `注意 f 和 h 的口型区别：发 f 时上门牙轻咬下嘴唇，发 h 时张开喉咙轻轻呼气！读读“${item.wordContext}”的“${item.hanzi}”感受一下。`,
        ruleTip: '发 f 上牙轻咬下唇吹气；发 h 不咬嘴唇，喉咙打开直接哈气！',
      };
    }
  }

  // 4. 韵母诊断
  if (!finalOk) {
    // 4a. j/q/x/y + ü 去点规则误选 u
    if (
      JQXY_INITIALS.includes(targetInit) &&
      targetFinal.includes('v') &&
      !attemptFinal.includes('v') &&
      attemptFinal.includes('u')
    ) {
      return {
        isCorrect: false,
        formattedAttempt,
        formattedTarget,
        lockInitial: initialOk,
        lockFinal: false,
        mistakeType: 'JQX_U_DOTS',
        specificClue: `差点掉进魔法陷阱！j、q、x 从不和 u 做朋友，它们见到小 ü 会去掉两点写作 u 的样子，选韵母时要选真正的小 ü（${formatFinalDisplay(targetFinal)}）哦！`,
        ruleTip: 'j、q、x 真淘气，从不和 u 在一起，见到小 ü 去两点，去掉两点还读 ü！',
      };
    }

    // 4b. n/l + ü 保留两点，误选 u（如“绿 lǜ”误拼“路 lù”）
    if (
      (targetInit === 'n' || targetInit === 'l') &&
      targetFinal.includes('v') &&
      !attemptFinal.includes('v') &&
      attemptFinal.includes('u')
    ) {
      return {
        isCorrect: false,
        formattedAttempt,
        formattedTarget,
        lockInitial: initialOk,
        lockFinal: false,
        mistakeType: 'NL_U_VS_V',
        specificClue: `听听“${item.wordContext}”的“${item.hanzi}”，嘴唇要撮圆发 ü 的音！而且 n、l 见到小 ü 时两点不能去掉哦。`,
        ruleTip: 'n、l 见到小 ü 很讲礼貌，一定要保留两点（nü、lü）！',
      };
    }

    // 4c. 前后鼻音混淆（an/en/in vs ang/eng/ing）
    if (isFrontBackNasalMix(attemptFinal, targetFinal)) {
      const targetIsBack = BACK_NASAL_FINALS.includes(targetFinal);
      return {
        isCorrect: false,
        formattedAttempt,
        formattedTarget,
        lockInitial: initialOk,
        lockFinal: false,
        mistakeType: 'NASAL_FRONT_BACK',
        specificClue: targetIsBack
          ? `“${item.hanzi}”（${item.wordContext}）是后鼻音！后鼻音嘴巴张大往后送气，韵母尾巴带着 g 哦。`
          : `“${item.hanzi}”（${item.wordContext}）是前鼻音！舌尖轻轻顶住上牙龈收音，尾巴没有 g 哦。`,
        ruleTip: '前鼻音 an/en/in 舌尖轻顶向前收；后鼻音 ang/eng/ing 嘴巴张大往后送气！',
      };
    }
  }

  // 5. 通用声母/韵母纠错兜底
  if (!initialOk && finalOk) {
    return {
      isCorrect: false,
      formattedAttempt,
      formattedTarget,
      lockInitial: false,
      lockFinal: true,
      mistakeType: 'INITIAL_MISMATCH',
      specificClue: `韵母“${formatFinalDisplay(targetFinal)}”已经选对啦！再慢读一遍“${item.wordContext}”的“${item.hanzi}”，换一个开头的声母试试。`,
      ruleTip: `先读准开头声母，再快速连上韵母 ${formatFinalDisplay(targetFinal)}！`,
    };
  }

  if (initialOk && !finalOk) {
    return {
      isCorrect: false,
      formattedAttempt,
      formattedTarget,
      lockInitial: true,
      lockFinal: false,
      mistakeType: 'FINAL_MISMATCH',
      specificClue: `开头声母“${targetInit}”选对啦！再拉长尾音读读“${item.wordContext}”的“${item.hanzi}”，听听后面的韵母是哪一个？`,
      ruleTip: getToneRuleHint(targetFinal),
    };
  }

  return {
    isCorrect: false,
    formattedAttempt,
    formattedTarget,
    lockInitial: false,
    lockFinal: false,
    mistakeType: 'INITIAL_AND_FINAL_MISMATCH',
    specificClue: `慢动作拆一拆“${item.wordContext}”里的“${item.hanzi}”：先听清开头的声母，再拉长尾音找韵母，最后定声调！`,
    ruleTip: `${TONE_CONTOUR_CHANT}；${TONE_MNEMONIC_SHORT}！`,
  };
}

module.exports = {
  TONE_MNEMONIC_SHORT,
  TONE_CONTOUR_CHANT,
  normalizeFinalCode,
  formatFinalDisplay,
  formatToneSyllable,
  getToneRuleHint,
  evaluatePinyinAttempt,
};
