/**
 * 二年级上册易错音扩展，每组 6 字。小 ü 在选项里沿用 v 编码。
 * @typedef {import('./pinyin.seed').PinyinDrillPack} PinyinDrillPack
 */
const { shuffleOptionsDeterministic } = require('../core/fsm/combatMachine');

function makeDrill(id, title, subtitle, category, categoryLabel, words) {
  return {
    id: 'drill_extra_' + id,
    title,
    subtitle,
    category,
    categoryLabel,
    items: words.map((word) => {
      const {
        key, hanzi, wordContext, meaningHint, pinyin, correctTone,
        initials, finals, knowledgePointName,
      } = word;
      const itemId = 'py_extra_' + key;
      return {
        id: itemId,
        hanzi,
        wordContext,
        meaningHint,
        category,
        categoryLabel,
        correctInitial: initials[0],
        correctFinal: finals[0],
        correctTone,
        initialChoices: shuffleOptionsDeterministic(initials, 'pinyin:' + itemId + ':initial'),
        finalChoices: shuffleOptionsDeterministic(finals, 'pinyin:' + itemId + ':final'),
        audioText: wordContext + '的' + hanzi + '，' + pinyin,
        knowledgePointId: 'py_kp_' + itemId,
        knowledgePointName,
      };
    }),
  };
}

/** @type {PinyinDrillPack[]} */
const drills = [
  makeDrill('flat_retroflex', '平舌和翘舌听音站', '对比 z/zh、c/ch、s/sh', 'flat_retroflex', '平翘舌辨析', [
    { key: 'zuo', hanzi: '坐', wordContext: '坐下', meaningHint: '把身子放到椅子上休息。', pinyin: 'zuò', correctTone: 4,
      initials: ['z', 'zh', 'c', 's'], finals: ['uo', 'ou', 'o', 'u'], knowledgePointName: '坐的平舌音 z' },
    { key: 'zhao', hanzi: '找', wordContext: '找到', meaningHint: '看见了刚才在寻的东西。', pinyin: 'zhǎo', correctTone: 3,
      initials: ['zh', 'z', 'ch', 'sh'], finals: ['ao', 'ou', 'iao', 'an'], knowledgePointName: '找的翘舌音 zh' },
    { key: 'cai', hanzi: '彩', wordContext: '彩虹', meaningHint: '雨后天空出现的彩色弯弯桥。', pinyin: 'cǎi', correctTone: 3,
      initials: ['c', 'ch', 's', 'z'], finals: ['ai', 'ei', 'ao', 'an'], knowledgePointName: '彩的平舌音 c' },
    { key: 'chui', hanzi: '吹', wordContext: '吹气', meaningHint: '嘴里轻轻地送出一口气。', pinyin: 'chuī', correctTone: 1,
      initials: ['ch', 'c', 'zh', 'sh'], finals: ['ui', 'iu', 'ei', 'u'], knowledgePointName: '吹的翘舌音 ch' },
    { key: 'san', hanzi: '伞', wordContext: '雨伞', meaningHint: '撑在头顶可以挡雨。', pinyin: 'sǎn', correctTone: 3,
      initials: ['s', 'sh', 'z', 'c'], finals: ['an', 'ang', 'en', 'ai'], knowledgePointName: '伞的平舌音 s' },
    { key: 'shan', hanzi: '闪', wordContext: '闪电', meaningHint: '雷雨天，天空忽然亮了一下。', pinyin: 'shǎn', correctTone: 3,
      initials: ['sh', 's', 'zh', 'ch'], finals: ['an', 'ang', 'en', 'ai'], knowledgePointName: '闪的翘舌音 sh' },
  ]),
  makeDrill('nasal', '鼻音结尾听音站', '对比 an/ang、en/eng、in/ing', 'nasal_front_back', '前后鼻音辨析', [
    { key: 'nan', hanzi: '南', wordContext: '南方', meaningHint: '和北方相对的那个方向。', pinyin: 'nán', correctTone: 2,
      initials: ['n', 'l', 'm', 'd'], finals: ['an', 'ang', 'en', 'eng'], knowledgePointName: '南的前鼻音 an' },
    { key: 'fang', hanzi: '房', wordContext: '房屋', meaningHint: '有屋顶和墙，可以住人。', pinyin: 'fáng', correctTone: 2,
      initials: ['f', 'h', 'b', 'p'], finals: ['ang', 'an', 'eng', 'ong'], knowledgePointName: '房的后鼻音 ang' },
    { key: 'gen', hanzi: '根', wordContext: '树根', meaningHint: '树在泥土里吸水的部分。', pinyin: 'gēn', correctTone: 1,
      initials: ['g', 'k', 'h', 'd'], finals: ['en', 'eng', 'an', 'ang'], knowledgePointName: '根的前鼻音 en' },
    { key: 'deng', hanzi: '灯', wordContext: '台灯', meaningHint: '晚上照亮书桌的小灯。', pinyin: 'dēng', correctTone: 1,
      initials: ['d', 't', 'n', 'g'], finals: ['eng', 'en', 'ong', 'ang'], knowledgePointName: '灯的后鼻音 eng' },
    { key: 'xin', hanzi: '信', wordContext: '写信', meaningHint: '把想说的话写下来寄给别人。', pinyin: 'xìn', correctTone: 4,
      initials: ['x', 'j', 'q', 's'], finals: ['in', 'ing', 'ian', 'iang'], knowledgePointName: '信的前鼻音 in' },
    { key: 'xing', hanzi: '星', wordContext: '星光', meaningHint: '夜空中一闪一闪的亮光。', pinyin: 'xīng', correctTone: 1,
      initials: ['x', 'j', 'q', 's'], finals: ['ing', 'in', 'iang', 'ian'], knowledgePointName: '星的后鼻音 ing' },
  ]),
  makeDrill('nl_fh', '声母口形听音站', '练习 n/l、f/h 与小 ü 保留两点', 'nl_fh', 'n/l 与 f/h 辨析', [
    { key: 'nu', hanzi: '女', wordContext: '女孩', meaningHint: '小姑娘。', pinyin: 'nǚ', correctTone: 3,
      initials: ['n', 'l', 'm', 'd'], finals: ['v', 'u', 've', 'i'], knowledgePointName: '女的声母 n 和 ü' },
    { key: 'li', hanzi: '里', wordContext: '里面', meaningHint: '盒子打开，就能看到它的内部。', pinyin: 'lǐ', correctTone: 3,
      initials: ['l', 'n', 'r', 'd'], finals: ['i', 'u', 'ei', 'in'], knowledgePointName: '里的声母 l' },
    { key: 'ni', hanzi: '泥', wordContext: '泥土', meaningHint: '种子可以在土里发芽。', pinyin: 'ní', correctTone: 2,
      initials: ['n', 'l', 'm', 'd'], finals: ['i', 'u', 'ei', 'in'], knowledgePointName: '泥的声母 n' },
    { key: 'fei', hanzi: '飞', wordContext: '飞鸟', meaningHint: '张开翅膀在空中向前。', pinyin: 'fēi', correctTone: 1,
      initials: ['f', 'h', 'p', 'b'], finals: ['ei', 'ie', 'ai', 'ui'], knowledgePointName: '飞的唇齿音 f' },
    { key: 'hua', hanzi: '花', wordContext: '花朵', meaningHint: '植物开出的彩色小朵。', pinyin: 'huā', correctTone: 1,
      initials: ['h', 'f', 'k', 'g'], finals: ['ua', 'uo', 'a', 'uai'], knowledgePointName: '花的声母 h' },
    { key: 'hu', hanzi: '湖', wordContext: '湖水', meaningHint: '一大片被陆地围住的水。', pinyin: 'hú', correctTone: 2,
      initials: ['h', 'f', 'k', 'g'], finals: ['u', 'v', 'ou', 'uo'], knowledgePointName: '湖的声母 h' },
  ]),
  makeDrill('tone_jqx', '去点和标调听音站', '练习四声和 j/q/x 拼小 ü 的写法', 'tone_jqx', '声调与 j·q·x 规则', [
    { key: 'xu', hanzi: '须', wordContext: '必须', meaningHint: '这件事一定要做。', pinyin: 'xū', correctTone: 1,
      initials: ['x', 'j', 'q', 'sh'], finals: ['v', 'u', 've', 'iu'], knowledgePointName: '须的 x 与 ü 去点、一声' },
    { key: 'qi', hanzi: '旗', wordContext: '国旗', meaningHint: '升旗时在旗杆上飘扬。', pinyin: 'qí', correctTone: 2,
      initials: ['q', 'j', 'x', 'ch'], finals: ['i', 'in', 'v', 'iu'], knowledgePointName: '旗的二声' },
    { key: 'ju', hanzi: '举', wordContext: '举手', meaningHint: '上课想发言，先把手抬起来。', pinyin: 'jǔ', correctTone: 3,
      initials: ['j', 'q', 'x', 'zh'], finals: ['v', 'u', 've', 'iu'], knowledgePointName: '举的 j 与 ü 去点、三声' },
    { key: 'qiao', hanzi: '翘', wordContext: '翘尾巴', meaningHint: '小狗把尾巴往上抬。', pinyin: 'qiào', correctTone: 4,
      initials: ['q', 'j', 'x', 'ch'], finals: ['iao', 'ao', 'ian', 'iu'], knowledgePointName: '翘的 iao 标调、四声' },
    { key: 'qu', hanzi: '区', wordContext: '山区', meaningHint: '有许多山的地方。', pinyin: 'qū', correctTone: 1,
      initials: ['q', 'j', 'x', 'ch'], finals: ['v', 'u', 've', 'iu'], knowledgePointName: '区的 q 与 ü 去点' },
    { key: 'xue', hanzi: '学', wordContext: '学习', meaningHint: '读一读、做一做，把新本领练会。', pinyin: 'xué', correctTone: 2,
      initials: ['x', 'j', 'q', 'sh'], finals: ['ve', 'ie', 'ei', 'v'], knowledgePointName: '学的 x 与 üe 去点、e 上标调' },
  ]),
];

module.exports = { drills };
