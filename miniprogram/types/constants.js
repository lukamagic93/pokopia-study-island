/**
 * 运行时不可变常量、默认配置、学科主题与可换装外观目录
 * 供 core / battle-stage / pages 共同引用，零外部依赖。
 */

const SUBJECTS = Object.freeze({
  CHINESE: 'chinese',
  MATH: 'math',
  ENGLISH: 'english',
  SCIENCE: 'science',
  PINYIN: 'pinyin',
});

const MISSION_SUBJECTS = Object.freeze([SUBJECTS.CHINESE, SUBJECTS.MATH, SUBJECTS.ENGLISH, SUBJECTS.SCIENCE]);

const DEFAULT_GRADE = 'grade2';
const GRADES = Object.freeze({
  grade2: Object.freeze({
    id: 'grade2',
    label: '二年级上册',
    subjects: Object.freeze([...MISSION_SUBJECTS, SUBJECTS.PINYIN]),
  }),
  grade4: Object.freeze({
    id: 'grade4',
    label: '四年级上册',
    desc: '古诗与阅读 · 大数乘法与图形 · 情境英语 · 运动与电路',
    subjects: MISSION_SUBJECTS,
  }),
});

const SUBJECT_META = Object.freeze({
  chinese: {
    subject: 'chinese',
    displayName: '语文',
    worldName: '故事树林',
    blasterName: '字词彩弹枪',
    accentColor: '#22B573',
    secondaryColor: '#DDF8EB',
    hasIndependentReading: true,
  },
  math: {
    subject: 'math',
    displayName: '数学',
    worldName: '积木工坊',
    blasterName: '能量积木炮',
    accentColor: '#2F80ED',
    secondaryColor: '#E3F0FF',
    hasIndependentReading: false,
  },
  english: {
    subject: 'english',
    displayName: '英语',
    worldName: '鸟岛驿站',
    blasterName: '声波信标枪',
    accentColor: '#7B61FF',
    secondaryColor: '#EFEAFF',
    hasIndependentReading: false,
  },
  science: {
    subject: 'science',
    displayName: '科学',
    worldName: '探索实验站',
    blasterName: '探究彩弹枪',
    accentColor: '#087E83',
    secondaryColor: '#DDF5F3',
    hasIndependentReading: false,
  },
  pinyin: {
    subject: 'pinyin',
    displayName: '拼音特训',
    worldName: '积木熔炉',
    blasterName: '拼音合成炮',
    accentColor: '#FF7A1A',
    secondaryColor: '#FFF1E2',
    hasIndependentReading: false,
  },
});

/** BKT 与 HLR 心理测量默认参数 */
const LEARNING_PARAMS = Object.freeze({
  BKT_P_L0: 0.35,
  BKT_P_T: 0.20,
  BKT_P_S: 0.10,
  BKT_P_G: 0.25,
  BKT_MASTERY_THRESHOLD: 0.85,
  HLR_INIT_HALF_LIFE_DAYS: 1.0,
  HLR_SUCCESS_MULTIPLIER: 2.2,
  HLR_FAIL_MULTIPLIER: 0.55,
  HLR_MIN_HALF_LIFE_DAYS: 0.5,
  HLR_MAX_HALF_LIFE_DAYS: 30.0,
  HLR_REVIEW_DUE_THRESHOLD: 0.70,
  CHAMBER_LOCK_MS: 1200, // 1.2s 防盲猜枪膛锁定阈值
  FAST_RT_MS: 5500,      // 快/慢反应时分界线（二年级基线）
});

/** 里程碑首通奖励（幂等：同一 milestoneId 终生只发一次） */
const MILESTONE_REWARDS = Object.freeze({
  SEGMENT_CLEAR: { stars: 3, parts: 2 },
  MISSION_CLEAR: { stars: 5, parts: 4 },
  CHINESE_STORY_CLEAR: { stars: 2, parts: 1 },
  PINYIN_DRILL_CLEAR: { stars: 2, parts: 2 },
});

/**
 * 换装装备目录（满足大纲“至少 2 件换装外观，探险帽/护目镜/背包，保留看清表情空间”）
 * 所有外观均只改变视觉，不改变知识判定难度或得分规则。
 */
const GEAR_CATALOG = Object.freeze([
  {
    id: 'head_explorer_helmet',
    slot: 'head',
    name: '积木探险盔',
    description: '轻巧圆角探险头盔，高额檐口不挡眼睛表情。',
    costStars: 0,
    costParts: 0,
    visualKey: 'explorer_helmet',
    unlockedByDefault: true,
  },
  {
    id: 'head_sun_cap',
    slot: 'head',
    name: '星光探险帽',
    description: '亮黄探险鸭舌帽，附带积木小徽章。',
    costStars: 3,
    costParts: 2,
    visualKey: 'sun_cap',
    unlockedByDefault: false,
  },
  {
    id: 'eyes_orange_goggles',
    slot: 'eyes',
    name: '晴空护目镜',
    description: '架在额头的亮橙战术护目镜，随时投射破甲线索。',
    costStars: 3,
    costParts: 2,
    visualKey: 'orange_goggles',
    unlockedByDefault: false,
  },
  {
    id: 'back_brick_pack',
    slot: 'back',
    name: '积木能量背包',
    description: '双肩圆角探险小背包，装满能量积木块。',
    costStars: 4,
    costParts: 2,
    visualKey: 'brick_pack',
    unlockedByDefault: false,
  },
  {
    id: 'blaster_color_toy',
    slot: 'blaster',
    name: '彩虹积木发射器',
    description: '亮橙蓝拼插积木彩弹发射器，玩具感十足。',
    costStars: 0,
    costParts: 0,
    visualKey: 'color_toy_blaster',
    unlockedByDefault: true,
  },
]);

const CHARACTER_CATALOG = Object.freeze([
  {
    id: 'duck',
    name: '战术小黄鸭',
    badge: '反差萌头号主角',
    description: '戴炭灰探险盔与冰蓝护目镜、眼角挂着反差萌小泪滴的勇敢小黄鸭。',
    playable: true,
    unlockedByDefault: true,
  },
  {
    id: 'capybara',
    name: '佛系卡皮巴拉',
    badge: '淡定神兽可切换主角',
    description: '暖焦糖哑光软胶团子身材、情绪超稳一字眼、头顶三根小呆毛的卡皮巴拉特工！',
    playable: true,
    unlockedByDefault: true,
  },
  {
    id: 'pigeon',
    name: '信鸽邮差',
    badge: '语英支援伙伴',
    description: '歪头呆萌、斜挎小邮包的信鸽通讯官。',
    playable: false,
    unlockedByDefault: true,
  },
  {
    id: 'penguin',
    name: '企鹅领航员',
    badge: '数学支援伙伴',
    description: '黑白圆团子身材、带小对讲机的卡其盔企鹅队友。',
    playable: false,
    unlockedByDefault: true,
  },
]);

module.exports = {
  SUBJECTS,
  MISSION_SUBJECTS,
  DEFAULT_GRADE,
  GRADES,
  SUBJECT_META,
  LEARNING_PARAMS,
  MILESTONE_REWARDS,
  GEAR_CATALOG,
  CHARACTER_CATALOG,
};
