/**
 * 积木特工队 · 小学二年级上册高频易错拼音特训种子包（24 词 · 4 大主题）
 *
 * 严格遵循 miniprogram/types/contracts.d.ts 的 PinyinDrillItem 契约，
 * 针对人教版二年级上册高频生字及福建地区常见拼音痛点设计：
 * 1. drill_flat_retroflex：平翘舌大作战（树、船、森、竹、草、水）
 * 2. drill_nasal：前后鼻音大侦探（蓝、亮、风、粉、青、金）
 * 3. drill_nl_fh：n/l 与 f/h 听音特训（哪、路、暖、绿、枫、红）
 * 4. drill_tone_jqx：声调与 j·q·x 魔法规则（去、雪、菊、球、桥、画）
 *
 * @module content/pinyin.seed
 */

const { shuffleOptionsDeterministic } = require('../core/fsm/combatMachine');

/**
 * @typedef {import('../types/contracts').PinyinDrillItem} PinyinDrillItem
 */

/**
 * @typedef {Object} PinyinDrillPack
 * @property {string} id
 * @property {string} title
 * @property {string} subtitle
 * @property {'flat_retroflex' | 'nasal_front_back' | 'nl_fh' | 'tone_jqx'} category
 * @property {string} categoryLabel
 * @property {PinyinDrillItem[]} items
 */

/**
 * 规范化单个 PinyinDrillItem，并对声母/韵母选项做确定性洗牌（不改变题目含义，消除位置偏置）。
 * @param {PinyinDrillItem} raw
 * @returns {PinyinDrillItem}
 */
function buildDrillItem(raw) {
  return {
    ...raw,
    initialChoices: shuffleOptionsDeterministic(
      raw.initialChoices,
      `pinyin:${raw.id}:initial`
    ),
    finalChoices: shuffleOptionsDeterministic(
      raw.finalChoices,
      `pinyin:${raw.id}:final`
    ),
  };
}

/** @type {PinyinDrillPack[]} */
const PINYIN_DRILL_PACKS = [
  // =========================================================================
  // 1. 平翘舌大作战（树 shù, 船 chuán, 森 sēn, 竹 zhú, 草 cǎo, 水 shuǐ）
  // =========================================================================
  {
    id: 'drill_flat_retroflex',
    title: '平翘舌大作战',
    subtitle: '分清 z/c/s 平舌音与 zh/ch/sh 翘舌音',
    category: 'flat_retroflex',
    categoryLabel: '平翘舌辨析',
    items: [
      buildDrillItem({
        id: 'py_fr_shu',
        hanzi: '树',
        wordContext: '大树',
        meaningHint: '绿绿的枝叶高高长在土里',
        category: 'flat_retroflex',
        categoryLabel: '平翘舌辨析',
        correctInitial: 'sh',
        correctFinal: 'u',
        correctTone: 4,
        initialChoices: ['sh', 's', 'zh', 'ch'],
        finalChoices: ['u', 'v', 'ou', 'ui'],
        audioText: '大树的树，shù',
        knowledgePointId: 'py_kp_fr_sh',
        knowledgePointName: '翘舌音 sh 拼读（树）',
      }),
      buildDrillItem({
        id: 'py_fr_chuan',
        hanzi: '船',
        wordContext: '帆船',
        meaningHint: '在水面上乘风航行的小船',
        category: 'flat_retroflex',
        categoryLabel: '平翘舌辨析',
        correctInitial: 'ch',
        correctFinal: 'uan',
        correctTone: 2,
        initialChoices: ['ch', 'c', 'sh', 'zh'],
        finalChoices: ['uan', 'uang', 'an', 'ang'],
        audioText: '帆船的船，chuán',
        knowledgePointId: 'py_kp_fr_ch',
        knowledgePointName: '翘舌音 ch 与三拼音节（船）',
      }),
      buildDrillItem({
        id: 'py_fr_sen',
        hanzi: '森',
        wordContext: '森林',
        meaningHint: '三个木叠在一起，好多好多树',
        category: 'flat_retroflex',
        categoryLabel: '平翘舌辨析',
        correctInitial: 's',
        correctFinal: 'en',
        correctTone: 1,
        initialChoices: ['s', 'sh', 'z', 'c'],
        finalChoices: ['en', 'eng', 'an', 'ang'],
        audioText: '森林的森，sēn',
        knowledgePointId: 'py_kp_fr_s',
        knowledgePointName: '平舌音 s 与前鼻音（森）',
      }),
      buildDrillItem({
        id: 'py_fr_zhu',
        hanzi: '竹',
        wordContext: '翠竹',
        meaningHint: '一节一节绿油油的竹子',
        category: 'flat_retroflex',
        categoryLabel: '平翘舌辨析',
        correctInitial: 'zh',
        correctFinal: 'u',
        correctTone: 2,
        initialChoices: ['zh', 'z', 'ch', 'sh'],
        finalChoices: ['u', 'v', 'ou', 'uo'],
        audioText: '翠竹的竹，zhú',
        knowledgePointId: 'py_kp_fr_zh',
        knowledgePointName: '翘舌音 zh 拼读（竹）',
      }),
      buildDrillItem({
        id: 'py_fr_cao',
        hanzi: '草',
        wordContext: '小草',
        meaningHint: '春天从泥土里探出头的绿芽',
        category: 'flat_retroflex',
        categoryLabel: '平翘舌辨析',
        correctInitial: 'c',
        correctFinal: 'ao',
        correctTone: 3,
        initialChoices: ['c', 'ch', 's', 'z'],
        finalChoices: ['ao', 'ou', 'an', 'ang'],
        audioText: '小草的草，cǎo',
        knowledgePointId: 'py_kp_fr_c',
        knowledgePointName: '平舌音 c 拼读（草）',
      }),
      buildDrillItem({
        id: 'py_fr_shui',
        hanzi: '水',
        wordContext: '溪水',
        meaningHint: '哗啦啦流淌的清凉河水',
        category: 'flat_retroflex',
        categoryLabel: '平翘舌辨析',
        correctInitial: 'sh',
        correctFinal: 'ui',
        correctTone: 3,
        initialChoices: ['sh', 's', 'zh', 'ch'],
        finalChoices: ['ui', 'iu', 'ei', 'u'],
        audioText: '溪水的水，shuǐ',
        knowledgePointId: 'py_kp_fr_shui',
        knowledgePointName: '翘舌音 sh 与 ui 标调（水）',
      }),
    ],
  },

  // =========================================================================
  // 2. 前后鼻音大侦探（蓝 lán, 亮 liàng, 风 fēng, 粉 fěn, 青 qīng, 金 jīn）
  // =========================================================================
  {
    id: 'drill_nasal',
    title: '前后鼻音大侦探',
    subtitle: '精准听辨 an/en/in 与 ang/eng/ing',
    category: 'nasal_front_back',
    categoryLabel: '前后鼻音辨析',
    items: [
      buildDrillItem({
        id: 'py_ns_lan',
        hanzi: '蓝',
        wordContext: '蓝天',
        meaningHint: '晴朗天空清澈的颜色',
        category: 'nasal_front_back',
        categoryLabel: '前后鼻音辨析',
        correctInitial: 'l',
        correctFinal: 'an',
        correctTone: 2,
        initialChoices: ['l', 'n', 'r', 'd'],
        finalChoices: ['an', 'ang', 'en', 'eng'],
        audioText: '蓝天的蓝，lán',
        knowledgePointId: 'py_kp_ns_an',
        knowledgePointName: '前鼻音 an 拼读（蓝）',
      }),
      buildDrillItem({
        id: 'py_ns_liang',
        hanzi: '亮',
        wordContext: '明亮',
        meaningHint: '像小太阳一样闪闪发光',
        category: 'nasal_front_back',
        categoryLabel: '前后鼻音辨析',
        correctInitial: 'l',
        correctFinal: 'iang',
        correctTone: 4,
        initialChoices: ['l', 'n', 'j', 'q'],
        finalChoices: ['iang', 'ian', 'ang', 'an'],
        audioText: '明亮的亮，liàng',
        knowledgePointId: 'py_kp_ns_iang',
        knowledgePointName: '后鼻音 iang 拼读（亮）',
      }),
      buildDrillItem({
        id: 'py_ns_feng',
        hanzi: '风',
        wordContext: '秋风',
        meaningHint: '呼呼吹动树叶的微风',
        category: 'nasal_front_back',
        categoryLabel: '前后鼻音辨析',
        correctInitial: 'f',
        correctFinal: 'eng',
        correctTone: 1,
        initialChoices: ['f', 'h', 'b', 'p'],
        finalChoices: ['eng', 'en', 'ong', 'ang'],
        audioText: '秋风的风，fēng',
        knowledgePointId: 'py_kp_ns_eng',
        knowledgePointName: '后鼻音 eng 拼读（风）',
      }),
      buildDrillItem({
        id: 'py_ns_fen',
        hanzi: '粉',
        wordContext: '粉红',
        meaningHint: '桃花瓣轻轻柔柔的颜色',
        category: 'nasal_front_back',
        categoryLabel: '前后鼻音辨析',
        correctInitial: 'f',
        correctFinal: 'en',
        correctTone: 3,
        initialChoices: ['f', 'h', 'p', 'b'],
        finalChoices: ['en', 'eng', 'an', 'in'],
        audioText: '粉红的粉，fěn',
        knowledgePointId: 'py_kp_ns_en',
        knowledgePointName: '前鼻音 en 拼读（粉）',
      }),
      buildDrillItem({
        id: 'py_ns_qing',
        hanzi: '青',
        wordContext: '青蛙',
        meaningHint: '披着碧绿衣裳的田间小卫士',
        category: 'nasal_front_back',
        categoryLabel: '前后鼻音辨析',
        correctInitial: 'q',
        correctFinal: 'ing',
        correctTone: 1,
        initialChoices: ['q', 'j', 'x', 'ch'],
        finalChoices: ['ing', 'in', 'eng', 'en'],
        audioText: '青蛙的青，qīng',
        knowledgePointId: 'py_kp_ns_ing',
        knowledgePointName: '后鼻音 ing 拼读（青）',
      }),
      buildDrillItem({
        id: 'py_ns_jin',
        hanzi: '金',
        wordContext: '金黄',
        meaningHint: '秋天稻谷成熟闪耀的颜色',
        category: 'nasal_front_back',
        categoryLabel: '前后鼻音辨析',
        correctInitial: 'j',
        correctFinal: 'in',
        correctTone: 1,
        initialChoices: ['j', 'q', 'x', 'zh'],
        finalChoices: ['in', 'ing', 'en', 'eng'],
        audioText: '金黄的金，jīn',
        knowledgePointId: 'py_kp_ns_in',
        knowledgePointName: '前鼻音 in 拼读（金）',
      }),
    ],
  },

  // =========================================================================
  // 3. n/l 与 f/h 听音特训（哪 nǎ, 路 lù, 暖 nuǎn, 绿 lǜ, 枫 fēng, 红 hóng）
  // =========================================================================
  {
    id: 'drill_nl_fh',
    title: 'n/l 与 f/h 听音特训',
    subtitle: '攻克鼻边音 n/l 与唇齿喉音 f/h',
    category: 'nl_fh',
    categoryLabel: 'n/l 与 f/h 辨析',
    items: [
      buildDrillItem({
        id: 'py_nf_na',
        hanzi: '哪',
        wordContext: '哪里',
        meaningHint: '张开嘴巴发问：妈妈在哪里？',
        category: 'nl_fh',
        categoryLabel: 'n/l 与 f/h 辨析',
        correctInitial: 'n',
        correctFinal: 'a',
        correctTone: 3,
        initialChoices: ['n', 'l', 'm', 'd'],
        finalChoices: ['a', 'an', 'ang', 'ai'],
        audioText: '哪里的哪，nǎ',
        knowledgePointId: 'py_kp_nl_n',
        knowledgePointName: '鼻音 n 拼读（哪）',
      }),
      buildDrillItem({
        id: 'py_nf_lu',
        hanzi: '路',
        wordContext: '道路',
        meaningHint: '小特工一步步往前走的小路',
        category: 'nl_fh',
        categoryLabel: 'n/l 与 f/h 辨析',
        correctInitial: 'l',
        correctFinal: 'u',
        correctTone: 4,
        initialChoices: ['l', 'n', 'r', 't'],
        finalChoices: ['u', 'v', 'ou', 'uo'],
        audioText: '道路的路，lù',
        knowledgePointId: 'py_kp_nl_l',
        knowledgePointName: '边音 l 拼读（路）',
      }),
      buildDrillItem({
        id: 'py_nf_nuan',
        hanzi: '暖',
        wordContext: '温暖',
        meaningHint: '冬日晒在身上的太阳好暖和',
        category: 'nl_fh',
        categoryLabel: 'n/l 与 f/h 辨析',
        correctInitial: 'n',
        correctFinal: 'uan',
        correctTone: 3,
        initialChoices: ['n', 'l', 'r', 'd'],
        finalChoices: ['uan', 'an', 'uang', 'un'],
        audioText: '温暖的暖，nuǎn',
        knowledgePointId: 'py_kp_nl_nuan',
        knowledgePointName: '鼻音 n 三拼音节（暖）',
      }),
      buildDrillItem({
        id: 'py_nf_lv',
        hanzi: '绿',
        wordContext: '碧绿',
        meaningHint: '青蛙衣裳与小草清新的颜色（保留 ü 两点）',
        category: 'nl_fh',
        categoryLabel: 'n/l 与 f/h 辨析',
        correctInitial: 'l',
        correctFinal: 'v',
        correctTone: 4,
        initialChoices: ['l', 'n', 'j', 'q'],
        finalChoices: ['v', 'u', 've', 'ui'],
        audioText: '碧绿的绿，lǜ',
        knowledgePointId: 'py_kp_nl_lv',
        knowledgePointName: '边音 l 与 ü 保留两点（绿）',
      }),
      buildDrillItem({
        id: 'py_nf_feng',
        hanzi: '枫',
        wordContext: '枫叶',
        meaningHint: '秋天红得像小手掌一样的树叶',
        category: 'nl_fh',
        categoryLabel: 'n/l 与 f/h 辨析',
        correctInitial: 'f',
        correctFinal: 'eng',
        correctTone: 1,
        initialChoices: ['f', 'h', 'p', 'm'],
        finalChoices: ['eng', 'en', 'ong', 'ang'],
        audioText: '枫叶的枫，fēng',
        knowledgePointId: 'py_kp_fh_f',
        knowledgePointName: '唇齿音 f 辨析（枫）',
      }),
      buildDrillItem({
        id: 'py_nf_hong',
        hanzi: '红',
        wordContext: '红领巾',
        meaningHint: '胸前鲜艳飘扬的颜色',
        category: 'nl_fh',
        categoryLabel: 'n/l 与 f/h 辨析',
        correctInitial: 'h',
        correctFinal: 'ong',
        correctTone: 2,
        initialChoices: ['h', 'f', 'k', 'g'],
        finalChoices: ['ong', 'eng', 'en', 'un'],
        audioText: '红领巾的红，hóng',
        knowledgePointId: 'py_kp_fh_h',
        knowledgePointName: '喉音 h 辨析（红）',
      }),
    ],
  },

  // =========================================================================
  // 4. 声调与 j·q·x 魔法规则（去 qù, 雪 xuě, 菊 jú, 球 qiú, 桥 qiáo, 画 huà）
  // =========================================================================
  {
    id: 'drill_tone_jqx',
    title: '声调与 j·q·x 魔法规则',
    subtitle: '掌握小 ü 去点规则与复韵母标调歌',
    category: 'tone_jqx',
    categoryLabel: '声调与 j·q·x 规则',
    items: [
      buildDrillItem({
        id: 'py_tj_qu',
        hanzi: '去',
        wordContext: '回去',
        meaningHint: '背上小书包一步步走过去',
        category: 'tone_jqx',
        categoryLabel: '声调与 j·q·x 规则',
        correctInitial: 'q',
        correctFinal: 'v',
        correctTone: 4,
        initialChoices: ['q', 'j', 'x', 'ch'],
        finalChoices: ['v', 'u', 've', 'i'],
        audioText: '回去的去，qù',
        knowledgePointId: 'py_kp_jqx_qu',
        knowledgePointName: 'q 与 ü 去点规则（去）',
      }),
      buildDrillItem({
        id: 'py_tj_xue',
        hanzi: '雪',
        wordContext: '白雪',
        meaningHint: '冬天从天上飘落的洁白雪花',
        category: 'tone_jqx',
        categoryLabel: '声调与 j·q·x 规则',
        correctInitial: 'x',
        correctFinal: 've',
        correctTone: 3,
        initialChoices: ['x', 'j', 'q', 'sh'],
        finalChoices: ['ve', 'ie', 'ei', 'v'],
        audioText: '白雪的雪，xuě',
        knowledgePointId: 'py_kp_jqx_xue',
        knowledgePointName: 'x 与 üe 去点规则（雪）',
      }),
      buildDrillItem({
        id: 'py_tj_ju',
        hanzi: '菊',
        wordContext: '菊花',
        meaningHint: '秋天迎着凉风盛开的金色花朵',
        category: 'tone_jqx',
        categoryLabel: '声调与 j·q·x 规则',
        correctInitial: 'j',
        correctFinal: 'v',
        correctTone: 2,
        initialChoices: ['j', 'q', 'x', 'zh'],
        finalChoices: ['v', 'u', 'iu', 'i'],
        audioText: '菊花的菊，jú',
        knowledgePointId: 'py_kp_jqx_ju',
        knowledgePointName: 'j 与 ü 去点规则（菊）',
      }),
      buildDrillItem({
        id: 'py_tj_qiu',
        hanzi: '球',
        wordContext: '足球',
        meaningHint: '圆滚滚在草地上飞奔的皮球',
        category: 'tone_jqx',
        categoryLabel: '声调与 j·q·x 规则',
        correctInitial: 'q',
        correctFinal: 'iu',
        correctTone: 2,
        initialChoices: ['q', 'j', 'x', 'ch'],
        finalChoices: ['iu', 'ui', 'ou', 'iao'],
        audioText: '足球的球，qiú',
        knowledgePointId: 'py_kp_tone_iu',
        knowledgePointName: 'iu 并列标在后（球）',
      }),
      buildDrillItem({
        id: 'py_tj_qiao',
        hanzi: '桥',
        wordContext: '石桥',
        meaningHint: '弯弯跨在小溪上面的过河桥',
        category: 'tone_jqx',
        categoryLabel: '声调与 j·q·x 规则',
        correctInitial: 'q',
        correctFinal: 'iao',
        correctTone: 2,
        initialChoices: ['q', 'j', 'x', 'ch'],
        finalChoices: ['iao', 'ao', 'iu', 'ian'],
        audioText: '石桥的桥，qiáo',
        knowledgePointId: 'py_kp_tone_iao',
        knowledgePointName: '有 a 不放过标调（桥）',
      }),
      buildDrillItem({
        id: 'py_tj_hua',
        hanzi: '画',
        wordContext: '画画',
        meaningHint: '拿起五彩画笔涂出美丽图画',
        category: 'tone_jqx',
        categoryLabel: '声调与 j·q·x 规则',
        correctInitial: 'h',
        correctFinal: 'ua',
        correctTone: 4,
        initialChoices: ['h', 'f', 'k', 'g'],
        finalChoices: ['ua', 'a', 'uo', 'ia'],
        audioText: '画画的画，huà',
        knowledgePointId: 'py_kp_tone_ua',
        knowledgePointName: '三拼音节与四声标调（画）',
      }),
    ],
  },
];

/**
 * 深拷贝工具。
 * @template T
 * @param {T} val
 * @returns {T}
 */
function clonePinyinData(val) {
  return JSON.parse(JSON.stringify(val));
}

/**
 * 获取全部 4 套拼音特训包副本。
 * @returns {PinyinDrillPack[]}
 */
function getPinyinDrillPacks() {
  return clonePinyinData(PINYIN_DRILL_PACKS);
}

/**
 * 按 drillId 查找单套拼音特训包。
 * @param {string} drillId
 * @returns {PinyinDrillPack | null}
 */
function getPinyinDrillById(drillId) {
  if (!drillId) return null;
  const found = PINYIN_DRILL_PACKS.find((p) => p.id === drillId);
  return found ? clonePinyinData(found) : null;
}

/**
 * 获取全部 24 个高频易错拼音词条目。
 * @returns {PinyinDrillItem[]}
 */
function getAllPinyinItems() {
  /** @type {PinyinDrillItem[]} */
  const all = [];
  PINYIN_DRILL_PACKS.forEach((pack) => {
    pack.items.forEach((item) => {
      all.push(clonePinyinData(item));
    });
  });
  return all;
}

module.exports = {
  PINYIN_DRILL_PACKS,
  getPinyinDrillPacks,
  getPinyinDrillById,
  getAllPinyinItems,
};
