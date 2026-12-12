/**
 * Pokopia V3 Extended Textbook Chapters (Aligned Strictly to 2024 Textbooks!)
 * - Grade 2 Chinese Units 5–8 (completes full 8-unit PEP 2024 Grade 2 Vol.1!)
 * - Grade 4 Chinese (Units 2, 4, 5–6), Math (Units 2–4), English (Units 1–3), Science (Units 1 & 4)
 * - 100% compatible with BlockAgentEngine CombatMachine & WorkspaceStore BKT/HLR!
 */

const ENCOUNTERS = ['question_block', 'craft_bridge', 'pipe_dash', 'question_block', 'boss_castle'];
const DIFFS = [-0.6, -0.3, 0.0, 0.25, 0.5];

function makeQ(missionId, subject, suffix, spec, idx, answerSlot = 1) {
  const { pointId, pointName, prompt, audioText, answer, wrongs, explanation, demo, ally = 'pigeon', visual = 'signpost' } = spec;
  const opts = wrongs.map(([label, tag, clue]) => ({
    label,
    audioText: label,
    isCorrect: false,
    misconceptionTag: tag,
    specificClue: clue,
  }));
  opts.splice(answerSlot % 3, 0, { label: answer, audioText: answer, isCorrect: true });
  return {
    id: `${missionId}_${suffix}`,
    subject,
    knowledgePointId: `${missionId}_${pointId}`,
    knowledgePointName: pointName,
    segmentIndex: 1,
    difficultyB: DIFFS[idx % DIFFS.length],
    targetVisualType: visual,
    encounterType: ENCOUNTERS[idx % ENCOUNTERS.length],
    prompt,
    audioText: audioText || prompt.replace(/（\s*）/g, '什么'),
    hint: wrongs[0]?.[2] || '先读清题干里的关键信息再选哦~',
    options: opts.map((o, i) => ({ id: 'abc'[i], ...o })),
    correctExplanation: explanation,
    twinDemo: {
      prompt: demo[0],
      steps: [demo[1], demo[2]],
      answerSummary: demo[3],
      allyCharacter: ally,
    },
  };
}

function buildChapter({
  missionId,
  grade,
  subject,
  unitLabel,
  title,
  lessonLabel,
  editionLabel,
  demoSpec,
  questionSpecs,
  answerSlots = [0, 2, 1, 0, 2],
  ally = 'pigeon',
  visual = 'signpost',
}) {
  return {
    missionId,
    grade,
    subject,
    title,
    subtitle: lessonLabel,
    totalSegments: 1,
    segmentSize: questionSpecs.length,
    curriculum: {
      subject,
      editionLabel,
      unitLabel,
      lessonLabel,
    },
    demoQuestion: makeQ(missionId, subject, 'demo', { ...demoSpec, ally, visual }, 0, 1),
    questions: questionSpecs.map((spec, idx) =>
      makeQ(missionId, subject, `q${idx + 1}`, { ...spec, ally, visual }, idx, answerSlots[idx] ?? (idx % 3))
    ),
  };
}

const G2_CN_EDITION = '2024人教版《语文》二年级上册';
const G4_CN_EDITION = '2024人教版《语文》四年级上册';
const G4_MA_EDITION = '2024人教版《数学》四年级上册';
const G4_EN_EDITION = '四年级上册英语教材同步单元';
const G4_SC_EDITION = '2024苏教版《科学》四年级上册';

export const EXTRA_TEXTBOOK_CHAPTERS = {
  grade2: {
    chinese: [
      buildChapter({
        missionId: 'cn_pep2024_u5',
        grade: 'grade2',
        subject: 'chinese',
        unitLabel: '第五单元 · 思维方法',
        title: '井底和寒号鸟',
        lessonLabel: '《坐井观天》《寒号鸟》《我要的是葫芦》：联系前后想道理',
        editionLabel: G2_CN_EDITION,
        demoSpec: {
          pointId: 'view', pointName: '理解看问题的角度',
          prompt: '青蛙天天坐在井底，所以它觉得天只有（  ）那么大。',
          answer: '井口',
          wrongs: [
            ['屋顶', 'ERR_CN_WELL', '青蛙抬头最先挡住视线的，是圆圆的井口哦。'],
            ['操场', 'ERR_CN_WELL_SIZE', '井口小小的，不是大操场。'],
          ],
          explanation: '井壁挡住了视线，青蛙只看见井口那么大的天。',
          demo: ['透过小纸筒看教室，为什么只看到一小块？', '纸筒四周挡住了视线。', '只能看到洞口大小的范围。', '站得高、看得广，视野才会大。'],
        },
        questionSpecs: [
          {
            pointId: 'frog', pointName: '读懂《坐井观天》的道理',
            prompt: '小鸟说天“无边无际”，大得很哪！“无边无际”的意思是？',
            answer: '非常大，一眼望不到边',
            wrongs: [
              ['天上飘着很多白云', 'ERR_CN_IDIOM_CLOUD', '“边”和“际”都是边沿的意思，“无”就是没有。'],
              ['天空像井口一样圆', 'ERR_CN_IDIOM_ROUND', '说天像井口大的是青蛙，不是“无边无际”。'],
            ],
            explanation: '“无边无际”形容范围极广，看不到边际。',
            demo: ['“一望无际的大草原”说明草原怎么样？', '“望”是看，“无际”是看不到边。', '说明草原非常辽阔。', '一眼望不到边。'],
          },
          {
            pointId: 'bird', pointName: '对比喜鹊和寒号鸟',
            prompt: '天快冷了，喜鹊忙着衔枯草做窝，寒号鸟却天天玩睡。这告诉我们什么道理？',
            answer: '美好生活要靠提前勤劳准备，不能得过且过',
            wrongs: [
              ['冬天一定会一直出太阳', 'ERR_CN_LAZY', '冬天来了北风呼呼吹，不能靠侥幸。'],
              ['只要睡觉就不会觉得冷', 'ERR_CN_SLEEP', '寒号鸟光睡觉不做窝，最后冻得直打哆嗦。'],
            ],
            explanation: '做事情要像喜鹊一样未雨绸缪、勤劳准备。',
            demo: ['明天要下雨，小兔提前修好屋顶，小猴却去玩了，谁更聪明？', '提前做好准备才不怕下雨。', '这就是勤劳、有计划。', '小兔更聪明。'],
          },
          {
            pointId: 'gourd', pointName: '理解事物之间的联系',
            prompt: '《我要的是葫芦》里，那个人不管叶子上的蚜虫，结果小葫芦都落了。为什么？',
            answer: '叶子是给葫芦送养分的，叶子长虫坏了，葫芦就长不好',
            wrongs: [
              ['葫芦不想长在藤上了', 'ERR_CN_GOURD', '植物生长需要叶子制造养分哦。'],
              ['风把葫芦全都吹走了', 'ERR_CN_WIND', '课文里是因为蚜虫把叶子咬坏了。'],
            ],
            explanation: '叶子和果实紧密相连，不能只看果实不管叶子。',
            demo: ['如果树根干枯了，树上的苹果还能长大吗？', '树根负责给整棵树吸水。', '树根出问题，果子也会受影响。', '不能，因为它们互相联系。'],
          },
          {
            pointId: 'tone', pointName: '体会反问句与感叹句',
            prompt: '“叶子上的虫还用治？”那个人说这句话时的真正意思是？',
            answer: '叶子上的虫不用治',
            wrongs: [
              ['叶子上的虫一定要快治', 'ERR_CN_RHETORICAL', '他觉得“我要的是葫芦，不是叶子”，语气很不在乎。'],
              ['他在向邻居请教怎么治虫', 'ERR_CN_ASK', '反问句其实是表达肯定的相反意思哦。'],
            ],
            explanation: '“还用治？”是反问句，意思就是“不用治”。',
            demo: ['“这么近的路，还用坐车吗？”是什么意思？', '说话人觉得路很近。', '所以意思是不用坐车。', '不用坐车。'],
          },
          {
            pointId: 'phrase', pointName: '积累形容寒冷的词语',
            prompt: '寒冬腊月，大雪纷飞，寒号鸟冻得直打哆嗦。下面哪个词最适合形容那时的冷？',
            answer: '冰天雪地',
            wrongs: [
              ['春暖花开', 'ERR_CN_SEASON_SPRING', '“春暖花开”描写的是温暖的春天。'],
              ['秋高气爽', 'ERR_CN_SEASON_AUTUMN', '“秋高气爽”描写的是凉爽的秋天。'],
            ],
            explanation: '“冰天雪地”形容冬天冰雪漫天、非常寒冷。',
            demo: ['描写夏天很热，应该选哪个词？', '找和“热、夏”有关的字。', '“烈日炎炎”写出太阳火辣。', '烈日炎炎。'],
          },
        ],
        answerSlots: [1, 0, 2, 1, 0],
      }),

      buildChapter({
        missionId: 'cn_pep2024_u6',
        grade: 'grade2',
        subject: 'chinese',
        unitLabel: '第六单元 · 伟人故事',
        title: '治水与扁担',
        lessonLabel: '《大禹治水》《朱德的扁担》《难忘的泼水节》：读懂人物品质',
        editionLabel: G2_CN_EDITION,
        demoSpec: {
          pointId: 'dayu', pointName: '认识大禹治水的方法',
          prompt: '大禹吸取父亲治水失败的教训，改用（  ）的办法把洪水引向大海。',
          answer: '疏导',
          wrongs: [
            ['筑坝硬堵', 'ERR_CN_DAM', '光用土堵，洪水越积越高还是会冲垮堤坝。'],
            ['等水自己干', 'ERR_CN_WAIT', '大禹带着大家挖通河道，主动治水。'],
          ],
          explanation: '大禹采用“疏导”的办法，开通河道让洪水流进大海。',
          demo: ['院子积水排不出去，怎么解决最快？', '堵住水只会越积越多。', '挖一条小水沟把水引走就是疏导。', '疏通排水沟。'],
        },
        questionSpecs: [
          {
            pointId: 'three_pass', pointName: '理解“三过家门而不入”',
            prompt: '大禹治水十三年，“三次路过家门都没有进去看一眼”，这最能体现他怎样的精神？',
            answer: '一心为老百姓着想、舍小家为大家',
            wrongs: [
              ['他不认识回家的路了', 'ERR_CN_HOME', '他听见家里孩子的声音，却为了早日治好水没进去。'],
              ['他不喜欢待在家里', 'ERR_CN_DISLIKE', '不是不喜欢，而是把百姓安危放在第一位。'],
            ],
            explanation: '为了早日帮百姓制服洪水，大禹顾不上回家，非常无私。',
            demo: ['消防员过年时坚守岗位没回家吃团圆饭，体现了什么？', '心里装着大家的安全。', '把责任放在前面。', '无私奉献、坚守岗位。'],
          },
          {
            pointId: 'pole', pointName: '读懂《朱德的扁担》',
            prompt: '战士们藏起朱德的扁担是怕他太累，可朱德又找了一根并写上“朱德的扁担”。这说明他？',
            answer: '以身作则，和战士们同甘共苦一起挑粮',
            wrongs: [
              ['怕别人拿错自己的木棍', 'ERR_CN_POLE_OWNER', '他写上名字是不想战士们再把扁担藏起来。'],
              ['想让战士们替他挑粮', 'ERR_CN_POLE_OTHER', '相反，他坚持要和大家一起下山挑粮。'],
            ],
            explanation: '朱德坚持和战士们同甘共苦、以身作则，令大家更加敬爱。',
            demo: ['班长扫除时带头搬最重的垃圾桶，这叫什么品质？', '自己先做榜样。', '和大家一起干活。', '以身作则。'],
          },
          {
            pointId: 'water_fest', pointName: '感受《难忘的泼水节》的喜庆',
            prompt: '1961 年傣族人民敲起象脚鼓、铺满凤凰花瓣迎接周总理，大家为什么格外开心？',
            answer: '因为敬爱的周总理和傣族人民心连心，一起欢度泼水节',
            wrongs: [
              ['因为那天突然下了一场大雨', 'ERR_CN_RAIN', '泼水节是互相泼洒清水送祝福，不是下大雨。'],
              ['因为当天学校放暑假了', 'ERR_CN_HOLIDAY', '傣族泼水节在春天，文中写的是总理来共度佳节。'],
            ],
            explanation: '周总理身穿傣族服装与百姓互相泼水祝福，温暖难忘。',
            demo: ['傣族泼水节时，人们互相泼洒清水代表什么？', '这是传统的美好习俗。', '水花代表着吉祥和祝福。', '送出美好的祝福。'],
          },
          {
            pointId: 'polyphone', pointName: '辨别多音字读音',
            prompt: '句子“战士们在陡峭的山路上挑粮，肩膀都磨红了”中，“挑”应该读？',
            answer: 'tiāo（用肩担）',
            wrongs: [
              ['tiǎo（挑动、挑战）', 'ERR_CN_TIAO', '“挑”表示用扁担扛东西时读第一声 tiāo。'],
              ['táo（逃跑的逃）', 'ERR_CN_TAO', '“挑”没有 táo 这个读音哦。'],
            ],
            explanation: '用扁担挑水、挑粮时，“挑”读第一声 tiāo。',
            demo: ['“挑水”和“挑战”里，“挑”读音一样吗？', '挑水是用肩担，读 tiāo。', '挑战是激发竞争，读 tiǎo。', '不一样，分别是 tiāo 和 tiǎo。'],
          },
          {
            pointId: 'verb_match', pointName: '精准搭配动词短语',
            prompt: '下面哪一组动词搭配最符合课文里的表达？',
            answer: '穿着草鞋 · 戴着斗笠 · 挑着粮食',
            wrongs: [
              ['戴着草鞋 · 穿着斗笠 · 穿着粮食', 'ERR_CN_MATCH_1', '鞋子用“穿”，帽子斗笠用“戴”，粮食要用“挑”。'],
              ['提着草鞋 · 背着斗笠 · 戴着粮食', 'ERR_CN_MATCH_2', '想想每样物品平时怎么穿戴或搬运。'],
            ],
            explanation: '穿草鞋、戴斗笠、挑粮食，动词和身体部位完全对应。',
            demo: ['手套、围巾、书包分别配什么动词？', '手套戴在手上，围巾围在脖子上。', '书包背在肩背上。', '戴手套、围围巾、背书包。'],
          },
        ],
        answerSlots: [0, 2, 1, 0, 2],
      }),

      buildChapter({
        missionId: 'cn_pep2024_u7',
        grade: 'grade2',
        subject: 'chinese',
        unitLabel: '第七单元 · 想象天地',
        title: '雾和雪孩子',
        lessonLabel: '《夜宿山寺》《雾在哪里》《雪孩子》：感受童趣与想象',
        editionLabel: G2_CN_EDITION,
        demoSpec: {
          pointId: 'high', pointName: '体会古诗夸张写法',
          prompt: '《夜宿山寺》里“危楼高百尺，手可摘星辰”写出山寺的楼非常（  ）。',
          answer: '高',
          wrongs: [
            ['危险破旧', 'ERR_CN_WEILOU', '古诗里的“危楼”指很高的楼，不是快塌的楼哦。'],
            ['宽大', 'ERR_CN_WIDE', '“高百尺”“摘星辰”都在突出高度。'],
          ],
          explanation: '“危楼”指高楼，一伸手好像就能摘到星星，写出楼极高。',
          demo: ['“不敢高声语，恐惊天上人”为什么不敢大声说话？', '诗人觉得自己离天宫太近了。', '怕惊动天上的仙人，衬托楼很高。', '为了表现山寺的楼极高。'],
        },
        questionSpecs: [
          {
            pointId: 'grassland', pointName: '读懂《敕勒歌》画面',
            prompt: '“风吹草低见牛羊”一句中，“见”在这里的读音和意思是？',
            answer: '读 xiàn，意思是“显现、露出来”',
            wrongs: [
              ['读 jiàn，意思是“看见牛羊走了”', 'ERR_CN_XIAN', '风把高高的牧草吹弯，草丛里的牛羊就露出来了。'],
              ['读 jīn，意思是“今天”', 'ERR_CN_JIN', '这里是古诗里常见的通假读音 xiàn（现）。'],
            ],
            explanation: '风把茂盛的草吹弯，藏在草里的牛羊显露出来，“见”读 xiàn。',
            demo: ['为什么风没吹时看不见牛羊？', '因为草原上的草长得又高又密。', '风吹低牧草，牛羊就显露出来了。', '说明水草丰美、牛羊成群。'],
          },
          {
            pointId: 'fog', pointName: '感受《雾在哪里》的拟人童趣',
            prompt: '课文把雾写成一个“淘气的孩子”，它把大海、天空、城市都“藏”起来了。其实雾消失后世界怎么样了？',
            answer: '一切景物又清晰地露出来了',
            wrongs: [
              ['大海和房子真的被拿走了', 'ERR_CN_FOG_GONE', '雾只是白茫茫遮住了视线，并不是真的拿走东西。'],
              ['太阳永远不会再出来了', 'ERR_CN_FOG_SUN', '太阳一出来，雾散了，世界就重新明亮清晰。'],
            ],
            explanation: '作者用“藏起来”把起雾和散雾的自然现象写得活泼可爱。',
            demo: ['大雾弥漫时，远处的桥看不清了，童话里可以怎么说？', '把雾当成调皮的小伙伴。', '说雾把大桥藏进了白被子里。', '淘气的雾把大桥藏起来了。'],
          },
          {
            pointId: 'snowkid', pointName: '体会《雪孩子》的勇敢善良',
            prompt: '小白兔家着火了，雪孩子明知自己怕火却冲进屋里救出小白兔，最后自己化成了水、变成了白云。这赞美了雪孩子？',
            answer: '勇敢善良、舍己救人的美好心灵',
            wrongs: [
              ['雪孩子特别喜欢玩火', 'ERR_CN_FIRE', '雪最怕火，它冲进火里完全是为了救好朋友。'],
              ['雪孩子想早点飞上天玩', 'ERR_CN_FLY', '变成白云是太阳照在水上蒸发后的动人结局。'],
            ],
            explanation: '雪孩子冒着融化的危险救下小白兔，勇敢又温暖。',
            demo: ['雪孩子化成了水，又变成水汽飞上天空，最后变成了什么？', '水受热蒸发成水汽升空。', '在空中凝结成洁白的云朵。', '变成了一朵美丽的白云。'],
          },
          {
            pointId: 'onomatopoeia', pointName: '分辨拟声词的使用',
            prompt: '火越烧越旺，柴火发出（  ）的声响；小溪欢快地（  ）流淌。填入最合适的一组是？',
            answer: '噼里啪啦 · 哗啦哗啦',
            wrongs: [
              ['喵喵 · 汪汪', 'ERR_CN_ANIMAL_SND', '喵喵、汪汪是小猫和小狗的叫声。'],
              ['嘻嘻哈哈 · 叽叽喳喳', 'ERR_CN_TALK_SND', '嘻嘻哈哈是笑声，叽叽喳喳是小鸟叫声。'],
            ],
            explanation: '“噼里啪啦”像干柴燃烧声，“哗啦哗啦”像流水声。',
            demo: ['北风刮过窗户，通常用什么拟声词？', '听一听风吹过的声音。', '常用“呼呼”或“呜呜”。', '北风呼呼地吹。'],
          },
          {
            pointId: 'radicals', pointName: '根据偏旁猜字义',
            prompt: '“雾、霜、雪、霞”这几个字都有“雨字头”，它们大多和什么有关？',
            answer: '天气或自然界的水汽现象',
            wrongs: [
              ['树木和花草', 'ERR_CN_WOOD', '和树木有关的字大多带“木字旁”或“草字头”。'],
              ['金属和工具', 'ERR_CN_METAL', '和金属有关的字大多带“金字旁”。'],
            ],
            explanation: '雨字头（⻗）的字大多与降雨、云雾、霜雪等天气现象有关。',
            demo: ['“江、河、湖、海”都有三点水，说明什么？', '观察共同偏旁“氵”。', '三点水表示和水有关。', '它们都和水域有关。'],
          },
        ],
        answerSlots: [2, 0, 1, 2, 0],
      }),

      buildChapter({
        missionId: 'cn_pep2024_u8',
        grade: 'grade2',
        subject: 'chinese',
        unitLabel: '第八单元 · 相处之道',
        title: '风娃娃与小动物',
        lessonLabel: '《狐假虎威》《纸船和风筝》《风娃娃》：学会真诚相处',
        editionLabel: G2_CN_EDITION,
        demoSpec: {
          pointId: 'fox', pointName: '理解“狐假虎威”的意思',
          prompt: '森林里的小动物看见狐狸撒腿就跑，其实是害怕跟在狐狸身后的（  ）。',
          answer: '大老虎',
          wrongs: [
            ['小松鼠', 'ERR_CN_SQUIRREL', '小动物怕的是百兽之王大老虎哦。'],
            ['小白兔', 'ERR_CN_RABBIT', '想想谁走在狐狸后面东张西望？'],
          ],
          explanation: '狐狸借着老虎的威风吓跑百兽，这就是“狐假虎威”。',
          demo: ['“狐假虎威”里的“假”是什么意思？', '不是真假的假。', '在这里是“借用”的意思。', '狐狸借用老虎的威风。'],
        },
        questionSpecs: [
          {
            pointId: 'fox_idiom', pointName: '正确理解成语寓意',
            prompt: '下面哪一种行为，最像成语“狐假虎威”说的现象？',
            answer: '自己没本事，却仗着厉害的人的势头欺负别人',
            wrongs: [
              ['好朋友之间互相借铅笔用', 'ERR_CN_BORROW', '互相帮忙借文具是友好的行为，不是吓唬人。'],
              ['狐狸和老虎一起合作种树', 'ERR_CN_COOP', '“狐假虎威”是贬义词，指倚仗别人威势吓人。'],
            ],
            explanation: '“狐假虎威”比喻倚仗别人的势力欺压、吓唬他人。',
            demo: ['读故事时发现狐狸神气活现、摇头摆尾，而老虎半信半疑，谁上当了？', '百兽怕的是老虎。', '老虎却以为百兽怕狐狸。', '大老虎上当了。'],
          },
          {
            pointId: 'boat_kite', pointName: '体会《纸船和风筝》的友谊',
            prompt: '松鼠和小熊吵架后都不好意思先说话，最后松鼠在纸船上写“如果你愿意和好，就放一只风筝吧”。这教我们？',
            answer: '和朋友闹矛盾时，要主动伸出友善的手去化解误会',
            wrongs: [
              ['吵架以后就再也不要联系了', 'ERR_CN_NO_TALK', '松鼠和小熊都很难过，其实非常珍惜彼此的友谊。'],
              ['一定要等对方先哭着道歉', 'ERR_CN_WAIT_SORRY', '主动迈出一步，才能早点找回快乐的友谊。'],
            ],
            explanation: '珍惜友谊、主动沟通和解，才能让好朋友重新开心起来。',
            demo: ['小熊看到和好纸船后，立刻做了什么？', '小熊也一直盼着和好。', '他在山脚放起了一只美丽的风筝。', '放风筝回应了松鼠。'],
          },
          {
            pointId: 'wind_kid', pointName: '读懂《风娃娃》的启示',
            prompt: '风娃娃吹转风车、吹动帆船帮了大忙，可后来吹跑风筝和衣服却被责怪。风妈妈告诉他？',
            answer: '做事情光有好的愿望还不够，还要看是不是真的对别人有用',
            wrongs: [
              ['以后再也不要出门吹风了', 'ERR_CN_STOP_WIND', '吹风车、吹帆船都是好事，只是要用对地方和力气。'],
              ['只要力气够大，做什么都是好事', 'ERR_CN_ONLY_FORCE', '乱使劲反而会帮倒忙哦。'],
            ],
            explanation: '帮助别人既要有好心，也要讲方法、看场合，才不会帮倒忙。',
            demo: ['想帮妈妈浇花，却把整桶水一下子倒进小花盆里把花冲倒了，为什么？', '出发点是好心帮忙。', '但没注意方法和水量。', '好心也要用对方法。'],
          },
          {
            pointId: 'animal_idiom', pointName: '积累含动物名的成语',
            prompt: '“（  ）吞（  ）咽 · 惊弓之（  ） · 漏网之（  ）”按顺序填入最合适的是？',
            answer: '狼 · 虎 · 鸟 · 鱼',
            wrongs: [
              ['猫 · 狗 · 虫 · 虾', 'ERR_CN_IDIOM_1', '想想形容吃东西又快又猛的成语：狼吞虎咽。'],
              ['龙 · 凤 · 鸡 · 鸭', 'ERR_CN_IDIOM_2', '被弓弦声吓到的通常是天上的鸟，漏网的是水里的鱼。'],
            ],
            explanation: '狼吞虎咽、惊弓之鸟、漏网之鱼都是课本第八单元重点成语。',
            demo: ['“如鱼得水”和“胆小如鼠”分别形容什么？', '鱼到水里很自在，比喻得到合适的环境。', '老鼠胆子小，比喻非常胆小。', '形容自在得志与胆子很小。'],
          },
          {
            pointId: 'polite_help', pointName: '学会礼貌与朋友商量',
            prompt: '你想借同桌的彩色水笔用一下，下面哪句话最礼貌、最容易让同桌开心借给你？',
            answer: '“请问我可以借你的绿色水笔用一会儿吗？用完马上还你！”',
            wrongs: [
              ['“快把绿色水笔拿给我！”', 'ERR_CN_RUDE', '命令的语气会让同桌觉得不被尊重哦。'],
              ['什么也不说，直接伸手拿过来用', 'ERR_CN_NO_ASK', '不经同意直接拿别人的东西是不礼貌的。'],
            ],
            explanation: '使用“请问”“谢谢”并说明归还，是最棒的友好沟通方式。',
            demo: ['不小心碰倒了同学的文具盒，第一步该说什么？', '先真诚道歉。', '然后一起帮忙把文具捡起来。', '“对不起，我帮你一起捡起来！”'],
          },
        ],
        answerSlots: [1, 2, 0, 1, 2],
      }),
    ],
  },

  grade4: {
    chinese: [
      buildChapter({
        missionId: 'g4_cn_u2_questions',
        grade: 'grade4',
        subject: 'chinese',
        unitLabel: '第二单元 · 提问策略',
        title: '边读边问小侦探',
        lessonLabel: '《一个豆荚里的五粒豆》《夜间飞行的秘密》：多角度提出好问题',
        editionLabel: G4_CN_EDITION,
        demoSpec: {
          pointId: 'q_angle', pointName: '区分提问角度',
          prompt: '读完《夜间飞行的秘密》，提问“蝙蝠的超声波和雷达有什么相同点？”这是从哪个角度提问？',
          answer: '联系课文内容与科学原理',
          wrongs: [
            ['只问生字怎么写', 'ERR_G4_CN_CHAR', '这个问题探讨的是蝙蝠和雷达的工作关系，不是字形。'],
            ['与课文毫无关系的问题', 'ERR_G4_CN_OFF', '课文重点就是写科学家模仿蝙蝠发明雷达。'],
          ],
          explanation: '从内容、写法、联系生活经验三个角度提问，能帮我们读得更深。',
          demo: ['“课文为什么先写飞机夜航，再写蝙蝠实验？”属于什么角度？', '它在追问文章的先后安排。', '关注段落布局和表达方式。', '从文章的写法角度提问。'],
        },
        questionSpecs: [
          {
            pointId: 'pea', pointName: '理解《五粒豆》核心情节',
            prompt: '五粒豌豆里，落在窗台青苔裂缝里的第五粒豆发芽开花了，它给生病的小女孩带来了什么？',
            answer: '生机、快乐和战胜疾病的希望',
            wrongs: [
              ['一大碗好吃的豌豆汤', 'ERR_G4_CN_SOUP', '小女孩天天看着小豌豆苗一天天长大，心情越来越好。'],
              ['让小女孩可以飞上天空', 'ERR_G4_CN_FLY', '豌豆苗带给她的是心灵的鼓舞和康复的力量。'],
            ],
            explanation: '小豌豆顽强生长的生命力，给了病床上的小女孩满满的希望。',
            demo: ['为什么说第五粒豌豆“最了不起”？', '它虽然没飞向远方，却给别人带去快乐和健康。', '平凡的生命也能照亮他人。', '因为它给小女孩带来了生机与希望。'],
          },
          {
            pointId: 'bat', pointName: '梳理蝙蝠三次实验结论',
            prompt: '科学家蒙住蝙蝠眼睛、塞上耳朵、封住嘴做对比实验，最终证明蝙蝠夜里探路靠的是？',
            answer: '嘴和耳朵配合发出并接收超声波',
            wrongs: [
              ['一双在黑夜里发光的敏锐眼睛', 'ERR_G4_CN_EYES', '蒙上眼睛时，蝙蝠依然一根绳子也没碰着。'],
              ['翅膀扇动时吹出的风', 'ERR_G4_CN_WIND', '塞上耳朵或封住嘴后，蝙蝠才到处乱撞。'],
            ],
            explanation: '蝙蝠用嘴发出超声波，遇到障碍物反射回来，由耳朵接收判断位置。',
            demo: ['雷达的天线和荧光屏，分别相当于蝙蝠的什么部位？', '天线发射和接收无线电波。', '相当于蝙蝠的嘴和耳朵。', '天线相当于嘴和耳朵，荧光屏相当于大脑判断。'],
          },
          {
            pointId: 'good_q', pointName: '筛选更有价值的阅读问题',
            prompt: '读《呼风唤雨的世纪》时，下面哪一个问题最有助于理解整篇课文的中心意思？',
            answer: '为什么说 20 世纪是一个“呼风唤雨”的世纪？',
            wrongs: [
              ['课文一共有多少个逗号？', 'ERR_G4_CN_COMMA', '数标点数量不能帮我们理解课文讲的科技变化。'],
              ['作者写这篇课文时穿什么衣服？', 'ERR_G4_CN_CLOTHES', '这个问题和课文内容没有关联。'],
            ],
            explanation: '紧扣标题和中心词提问，最能抓住文章的核心脉络。',
            demo: ['读童话时，怎样筛选最值得讨论的问题？', '排除只问枝节或无关的问题。', '留下紧扣人物变化和主题的问题。', '选择能推动理解全文主题的问题。'],
          },
          {
            pointId: 'rhetoric', pointName: '识别设问句的作用',
            prompt: '“是谁来呼风唤雨呢？当然是人类。”这句话运用的修辞手法是？',
            answer: '设问（自问自答，引起读者注意和思考）',
            wrongs: [
              ['比喻（把人类比作风雨）', 'ERR_G4_CN_METAPHOR', '这里是一问一答的形式，不是打比方。'],
              ['拟人（把风当成人来写）', 'ERR_G4_CN_PERSON', '注意前面一个问号，后面紧跟着自己回答。'],
            ],
            explanation: '先提问题再自己回答叫“设问”，能突出重点、吸引读者。',
            demo: ['“靠什么呼风唤雨呢？靠的是现代科学技术。”这也是什么句？', '前面提问，后面自己作答。', '突出“现代科学技术”的重要性。', '设问句。'],
          },
          {
            pointId: 'word_diff', pointName: '辨析“发明”与“发现”',
            prompt: '科学家（  ）了蝙蝠夜间飞行的秘密，并据此（  ）了雷达。依次填入？',
            answer: '发现 · 发明',
            wrongs: [
              ['发明 · 发现', 'ERR_G4_CN_INVENT', '原本就存在于自然界的秘密用“发现”，人新造出来的机器用“发明”。'],
              ['发觉 · 发生', 'ERR_G4_CN_HAPPEN', '“发生”不能搭配“雷达”。'],
            ],
            explanation: '“发现”指找到原本存在的事物规律，“发明”指创造出前所未有的新事物。',
            demo: ['“爱迪生___了电灯”“哥伦布___了新大陆”怎么填？', '电灯是新创造出来的，用发明。', '大陆原本就在那里，用发现。', '发明电灯、发现新大陆。'],
          },
        ],
        answerSlots: [0, 1, 2, 0, 1],
      }),

      buildChapter({
        missionId: 'g4_cn_u4_myths',
        grade: 'grade4',
        subject: 'chinese',
        unitLabel: '第四单元 · 神话故事',
        title: '天地与神话英雄',
        lessonLabel: '《盘古开天地》《精卫填海》《普罗米修斯》：把握起因经过结果',
        editionLabel: G4_CN_EDITION,
        demoSpec: {
          pointId: 'myth_order', pointName: '梳理故事起因经过结果',
          prompt: '概括神话故事主要内容时，最清晰的方法是抓住故事的（  ）。',
          answer: '起因、经过、结果',
          wrongs: [
            ['只背下第一句话', 'ERR_G4_MYTH_FIRST', '光说开头不能交代故事后来发生了什么。'],
            ['只说出主角的名字', 'ERR_G4_MYTH_NAME', '还需要讲清主角为什么做、怎么做的、最后怎样了。'],
          ],
          explanation: '把起因、经过、结果串起来，就能清楚概括任何叙事或神话故事。',
          demo: ['《女娲补天》的起因是什么？', '天塌下一大块，大地裂开、洪水大火肆虐。', '所以女娲才决定炼石补天。', '天塌地裂，人类陷入灾难。'],
        },
        questionSpecs: [
          {
            pointId: 'pangu', pointName: '感受《盘古开天地》的神奇想象',
            prompt: '盘古倒下后，他的气息变成了四季的风和飘动的云，声音化作雷声，双眼变成了太阳和月亮。这赞美了盘古？',
            answer: '勇于开创、献身造福人类的伟大精神',
            wrongs: [
              ['盘古特别喜欢睡觉', 'ERR_G4_PANGU_SLEEP', '他醒来后顶天立地一万八千年，累倒后还把身体化作万物。'],
              ['盘古力气很小', 'ERR_G4_PANGU_WEAK', '他一斧劈开混沌，撑住天地，力量无比伟大。'],
            ],
            explanation: '盘古用自己的整个身体创造了美丽世界，体现伟大的奉献精神。',
            demo: ['“轻而清的东西缓缓上升，重而浊的东西慢慢下降”中藏着哪几对反义词？', '找意思相反的字：轻—重、清—浊、上升—下降。', '用对比写出天地分开的壮观。', '轻对重，清对浊，上升对下降。'],
          },
          {
            pointId: 'jingwei', pointName: '读懂文言文《精卫填海》',
            prompt: '文言文“女娃游于东海，溺而不返，故为精卫”中，“溺”和“故”的意思分别是？',
            answer: '溺水、淹没；因此',
            wrongs: [
              ['玩耍；故事', 'ERR_G4_JW_1', '后面说“而不返”（再也没回来），所以“溺”是溺水。'],
              ['藏起来；故意', 'ERR_G4_JW_2', '“故”在文言文里常表示因果关系“因此、所以”。'],
            ],
            explanation: '女娃在东海游玩时不幸溺水身亡，因此化作精卫鸟。',
            demo: ['“常衔西山之木石，以堙于东海”里的“堙”是什么意思？', '精卫衔来树枝和石子丢进大海。', '就是想要填塞东海。', '“堙”是填塞的意思。'],
          },
          {
            pointId: 'prometheus', pointName: '分析《普罗米修斯》人物形象',
            prompt: '普罗米修斯明知会遭到宙斯严厉惩罚，仍坚持为人类“盗”取火种，绝不屈服。他是一个怎样的英雄？',
            answer: '不畏强暴、为民造福、坚强不屈的英雄',
            wrongs: [
              ['爱占小便宜的小偷', 'ERR_G4_PRO_THIEF', '他冒死取火不是为了自己，而是不忍心人类在黑暗寒冷中受苦。'],
              ['害怕吃苦、立刻认错的神', 'ERR_G4_PRO_WEAK', '被锁在悬崖上遭受日晒雨淋，他依然坚决不肯低头。'],
            ],
            explanation: '普罗米修斯宁可自己忍受巨大痛苦也要给人类带来光明和温暖。',
            demo: ['是谁最后射死鹫鹰、砸碎锁链救出了普罗米修斯？', '回想希腊神话里著名的大力士。', '他叫赫拉克勒斯。', '大力士赫拉克勒斯。'],
          },
          {
            pointId: 'myth_feature', pointName: '体会神话的共同特点',
            prompt: '盘古开天、精卫填海、女娲补天这些中外神话故事，共同的艺术魅力在于？',
            answer: '充满神奇的想象，寄托了古人对自然和英雄精神的美好向往',
            wrongs: [
              ['全都是新闻记者现场拍下的真实记录', 'ERR_G4_MYTH_REAL', '神话是远古人民发挥丰富想象创作出来的故事。'],
              ['每个故事都只有三句话', 'ERR_G4_MYTH_SHORT', '神话有长有短，核心魅力在于奇特想象和英雄情怀。'],
            ],
            explanation: '神奇的想象与鲜明的人物精神是神话最迷人的地方。',
            demo: ['你读过的神话里，哪处情节最神奇？', '比如女娲炼五彩石补天、孙悟空七十二变。', '都是现实中做不到的奇思妙想。', '充满超凡神奇的想象力。'],
          },
          {
            pointId: 'myth_idiom', pointName: '积累神话相关四字词语',
            prompt: '形容人意志坚定、不怕困难坚持到底，下面哪个词语最贴合“精卫填海”的精神？',
            answer: '坚持不懈',
            wrongs: [
              ['半途而废', 'ERR_G4_IDIOM_QUIT', '“半途而废”是做到一半放弃，正好和精卫相反。'],
              ['三心二意', 'ERR_G4_IDIOM_DISTRACT', '精卫日复一日衔木石填海，非常专一执着。'],
            ],
            explanation: '精卫日复一日不停衔石填海，正是“坚持不懈、锲而不舍”。',
            demo: ['形容神通广大、本领高强，课本第四单元学了哪几个词？', '比如“腾云驾雾”“神机妙算”“各显神通”。', '都很适合描写神话英雄。', '神通广大、腾云驾雾、各显神通。'],
          },
        ],
        answerSlots: [2, 0, 1, 2, 0],
      }),

      buildChapter({
        missionId: 'g4_cn_u5_u6_growth',
        grade: 'grade4',
        subject: 'chinese',
        unitLabel: '第五、六单元 · 叙事与成长',
        title: '把一件事写清楚',
        lessonLabel: '《麻雀》《爬天都峰》《牛和鹅》：写清过程与心情变化',
        editionLabel: G4_CN_EDITION,
        demoSpec: {
          pointId: 'six_el', pointName: '写清一件事的要素',
          prompt: '要把一件事写清楚，除了交代时间、地点、人物，更要按顺序写清事情的（  ）。',
          answer: '起因、经过和结果',
          wrongs: [
            ['只写一长串风景描写', 'ERR_G4_NAR_VIEW', '叙事文重点是事情一步步怎么发生的。'],
            ['把结局藏起来不写', 'ERR_G4_NAR_END', '把经过和结果交代完整，读者才能看明白。'],
          ],
          explanation: '按顺序交代起因、经过、结果，再加上看到的、听到的、想到的，文章就生动了。',
          demo: ['《爬天都峰》按什么顺序写的？', '先写爬山前觉得山高害怕。', '再写爬山中互相鼓劲，最后写爬上峰顶后互相道谢。', '爬山前 → 爬山中 → 爬上峰顶后。'],
        },
        questionSpecs: [
          {
            pointId: 'sparrow', pointName: '体会《麻雀》中的细节描写',
            prompt: '老麻雀“像一块石头似的落在猎狗面前”，“扎煞起全身的羽毛，绝望地尖叫着”。作者同时写出了看到的和听到的，突出老麻雀？',
            answer: '虽然弱小害怕，却为了保护幼儿爆发出伟大的母爱力量',
            wrongs: [
              ['老麻雀比猎狗体型更大', 'ERR_G4_SPARROW_BIG', '老麻雀很小，正因力量悬殊，才更显母爱伟大。'],
              ['老麻雀不小心从树上滑了下来', 'ERR_G4_SPARROW_SLIP', '“像一块石头似的落下来”写出它毫不犹豫、飞扑救子的果断。'],
            ],
            explanation: '动作、神态与声音结合，把老麻雀的勇敢母爱写得震撼人心。',
            demo: ['为什么作者说老麻雀“像一块石头似的落下来”？', '石头下落速度快、有分量。', '说明老麻雀救孩子时毫不犹豫、非常坚定。', '表现老麻雀果断勇敢。'],
          },
          {
            pointId: 'climb', pointName: '读懂《爬天都峰》的成长感悟',
            prompt: '我和白发老爷爷在天都峰顶互相说“谢谢”，这是因为我们？',
            answer: '从对方身上汲取了勇气和力量，互相鼓励才爬上峰顶',
            wrongs: [
              ['老爷爷把登山杖送给了我', 'ERR_G4_CLIMB_STICK', '他们是看到对方这么小/这么大年纪还敢爬，心里受到鼓舞。'],
              ['我们一起坐缆车上去的', 'ERR_G4_CLIMB_CABLE', '两人都是手脚并用、奋力爬上峰顶的。'],
            ],
            explanation: '善于从别人身上汲取力量，就能战胜眼前的困难。',
            demo: ['爬山前看着“笔陡的石级，铁链似乎是从天上挂下来的”，这样写有什么作用？', '写出天都峰又高又陡。', '衬托出爬山需要很大勇气。', '突出山高陡峭，为后文鼓起勇气做铺垫。'],
          },
          {
            pointId: 'goose', pointName: '理解《牛和鹅》的态度转变',
            prompt: '以前“我”怕鹅不怕牛，被金奎叔一席话点醒后不再怕鹅、也不欺负牛了。核心道理是？',
            answer: '看问题的角度不同，结果就不同；既不能盲目害怕，也不能仗势欺弱',
            wrongs: [
              ['因为鹅其实不会叫', 'ERR_G4_GOOSE_MUTE', '鹅会嘎嘎叫也会拧人，只是我们不必把自己看得太弱小。'],
              ['因为牛跑得比鹅还快', 'ERR_G4_COW_FAST', '金奎叔说“它虽然把我们看得比它小，可我们实在比它强啊”。'],
            ],
            explanation: '换个角度看问题，既不自卑胆怯，也不欺负温顺的动物。',
            demo: ['用动作描写表现“我很害怕”，下面哪句更好？', '不要只说“我很害怕”。', '可以写“我吓得脚也软了，书包掉了，鞋子也弄脱了”。', '通过具体动作表现恐惧。'],
          },
          {
            pointId: 'annotate', pointName: '掌握阅读作批注的方法',
            prompt: '读课文做批注时，下面哪一种做法最规范、最有用？',
            answer: '在写得好、有疑问或有启发的地方画线，并在空白处写下简短想法',
            wrongs: [
              ['把整页课文从头到尾全涂满荧光笔', 'ERR_G4_ANN_FULL', '全涂满就分不清重点在哪儿啦。'],
              ['只写“哈哈哈”三个字', 'ERR_G4_ANN_HAHA', '批注要写出自己为什么觉得好、想到了什么问题或体会。'],
            ],
            explanation: '好批注可以是对写法的赏析、心中的疑问，或读后的真实感悟。',
            demo: ['批注通常可以从哪几个方面写？', '写得好在哪儿、有什么不懂、读完有什么体会。', '简明扼要写在旁边空白处。', '赏析写法、提出疑问、记录体会。'],
          },
          {
            pointId: 'idiom_act', pointName: '运用三字惯用语',
            prompt: '运动会接力赛上，小强总是跑第一棒带头冲刺，大家夸他是（  ）。',
            answer: '打头阵',
            wrongs: [
              ['敲边鼓', 'ERR_G4_ACT_DRUM', '“敲边鼓”指在旁边帮腔助势。'],
              ['栽跟头', 'ERR_G4_ACT_FALL', '“栽跟头”比喻遇到挫折失败。'],
            ],
            explanation: '“打头阵”比喻冲在最前面带头干；“敲边鼓”是旁侧帮腔，“占上风”是处优势。',
            demo: ['“挑大梁”和“开绿灯”各是什么意思？', '挑大梁指承担最重要、最难的任务。', '开绿灯指准许通过、提供方便。', '承担重任、准许放行。'],
          },
        ],
        answerSlots: [1, 0, 2, 1, 0],
      }),
    ],

    math: [
      buildChapter({
        missionId: 'g4_math_u2_angles',
        grade: 'grade4',
        subject: 'math',
        unitLabel: '第二、三单元 · 公顷与角的度量',
        title: '土地面积与量角器',
        lessonLabel: '公顷与平方千米换算、直线射线线段、锐角直角钝角平角周角',
        editionLabel: G4_MA_EDITION,
        ally: 'penguin',
        visual: 'scale',
        demoSpec: {
          pointId: 'hectare', pointName: '认识公顷与平方米进率',
          prompt: '边长是 100 米的正方形广场，面积正好是 1（  ）。',
          answer: '公顷',
          wrongs: [
            ['平方米', 'ERR_G4_MA_SQM', '100 × 100 = 10000 平方米，正好等于 1 公顷！'],
            ['平方千米', 'ERR_G4_MA_SQKM', '边长 1000 米的正方形才是 1 平方千米哦。'],
          ],
          explanation: '1 公顷 = 10000 平方米，1 平方千米 = 100 公顷。',
          demo: ['3 公顷等于多少平方米？', '1 公顷 = 10000 平方米。', '3 × 10000 = 30000。', '30000 平方米。'],
        },
        questionSpecs: [
          {
            pointId: 'area_conv', pointName: '公顷与平方千米换算',
            prompt: '一座自然生态岛占地 5 平方千米，合（  ）公顷。',
            answer: '500',
            wrongs: [
              ['50', 'ERR_G4_MA_10', '1 平方千米 = 100 公顷，不是 10 公顷哦。'],
              ['5000', 'ERR_G4_MA_1000', '平方千米到公顷进率是 100，末尾添两个 0。'],
            ],
            explanation: '1 平方千米 = 100 公顷，所以 5 平方千米 = 500 公顷。',
            demo: ['800 公顷等于多少平方千米？', '100 公顷 = 1 平方千米。', '800 ÷ 100 = 8。', '8 平方千米。'],
          },
          {
            pointId: 'ray', pointName: '分辨线段、射线和直线',
            prompt: '手电筒射向夜空的一束光线，可以看成一条（  ）。',
            answer: '射线（有 1 个端点，向一端无限延伸）',
            wrongs: [
              ['线段（有 2 个端点，可以量出长度）', 'ERR_G4_MA_SEG', '光线从手电筒出发向远处无限延伸，只有 1 个端点。'],
              ['直线（没有端点，向两端延伸）', 'ERR_G4_MA_LINE', '光线有手电筒这个起点，不是两端都无限延伸。'],
            ],
            explanation: '手电筒灯泡是起点，光线向一侧无限延伸，正好是射线。',
            demo: ['拉紧的一段跳绳可以看成什么？', '跳绳两头都有端点。', '长度有限、可以测量。', '线段。'],
          },
          {
            pointId: 'angle_type', pointName: '分辨五种角的大小关系',
            prompt: '钟面上 3 时整，时针和分针形成直角（90°）；那么 6 时整，时针和分针形成的是？',
            answer: '平角（180°）',
            wrongs: [
              ['钝角（大于 90° 小于 180°）', 'ERR_G4_MA_OBTUSE', '6 时整时针指 6、分针指 12，刚好成一条直线，是 180°。'],
              ['周角（360°）', 'ERR_G4_MA_FULL', '12 时整两针重合转一圈才是 360° 周角。'],
            ],
            explanation: '1 周角 = 2 平角 = 4 直角；6 时整正好是 180° 平角。',
            demo: ['135° 是什么角？', '拿它和 90°、180° 比较。', '大于 90° 且小于 180°。', '钝角。'],
          },
          {
            pointId: 'angle_calc', pointName: '利用平角计算未知角度',
            prompt: '已知 ∠1 和 ∠2 拼成一个平角，如果 ∠1 = 65°，那么 ∠2 是多少度？',
            answer: '115°',
            wrongs: [
              ['25°', 'ERR_G4_MA_90', '你用 90° 去减啦，平角是 180° 哦！'],
              ['125°', 'ERR_G4_MA_BORROW', '再算一下退位减法：180 - 65 = 115。'],
            ],
            explanation: '平角等于 180°，180° - 65° = 115°。',
            demo: ['∠1 和 ∠2 拼成直角，∠1 = 35°，∠2 是多少？', '直角是 90°。', '90° - 35° = 55°。', '55°。'],
          },
          {
            pointId: 'angle_size', pointName: '理解角的大小决定因素',
            prompt: '用 10 倍放大镜看一个 25° 的角，放大镜里看到的这个角是（  ）。',
            answer: '25°（角的大小只看两边张开程度，与边长无关）',
            wrongs: [
              ['250°', 'ERR_G4_MA_MAG', '放大镜只把边拉长变粗，两条边张开的叉口角度并没有变大！'],
              ['35°', 'ERR_G4_MA_ADD', '放大镜不会改变角度的度数。'],
            ],
            explanation: '角的大小只取决于两条边张开的程度，用放大镜看度数不变。',
            demo: ['把一个 40° 角的两条边画长一倍，角度变吗？', '两边张开的角度没有变化。', '所以依然是 40°。', '不变，还是 40°。'],
          },
        ],
        answerSlots: [1, 0, 2, 1, 0],
      }),

      buildChapter({
        missionId: 'g4_math_u4_mul',
        grade: 'grade4',
        subject: 'math',
        unitLabel: '第四单元 · 三位数乘两位数',
        title: '行程与单价大挑战',
        lessonLabel: '三位数乘两位数、积的变化规律、单价×数量=总价、速度×时间=路程',
        editionLabel: G4_MA_EDITION,
        ally: 'penguin',
        visual: 'grid',
        demoSpec: {
          pointId: 'price', pointName: '掌握单价数量总价关系',
          prompt: '每本故事书 18 元，买 5 本一共要花多少元？用到的数量关系是？',
          answer: '单价 × 数量 = 总价（90 元）',
          wrongs: [
            ['单价 + 数量 = 总价', 'ERR_G4_MA_ADD_PRICE', '5 个 18 元相加要用乘法哦。'],
            ['总价 × 数量 = 单价', 'ERR_G4_MA_REV_PRICE', '单价是每本的价钱，乘以本数才是总价。'],
          ],
          explanation: '单价 × 数量 = 总价，18 × 5 = 90 元。',
          demo: ['每盒积木 30 元，买 12 盒多少钱？', '单价 30 × 数量 12。', '3 × 12 = 36，再添一个 0。', '360 元。'],
        },
        questionSpecs: [
          {
            pointId: 'mul_3x2', pointName: '计算三位数乘两位数',
            prompt: '生态岛修建步道，每天铺 125 块砖，铺了 12 天，一共铺了多少块砖？',
            answer: '1500 块',
            wrongs: [
              ['1400 块', 'ERR_G4_MA_CARRY', '把 12 拆成 10 + 2：125×10 = 1250，125×2 = 250，合起来是 1500。'],
              ['375 块', 'ERR_G4_MA_PLACE', '十位上的 1 表示 10，125 × 10 = 1250，别忘了对齐十位！'],
            ],
            explanation: '125 × 12 = 125 × 10 + 125 × 2 = 1250 + 250 = 1500。',
            demo: ['计算 140 × 20 怎么口算最快？', '先算 14 × 2 = 28。', '两个因数末尾一共有 2 个 0，补上。', '2800。'],
          },
          {
            pointId: 'zero_end', pointName: '因数末尾有 0 的积',
            prompt: '算式 250 × 40 的积的末尾一共有几个 0？',
            answer: '4 个 0（结果是 10000）',
            wrongs: [
              ['2 个 0', 'ERR_G4_MA_Z2', '25 × 4 = 100 自己又多产生了 2 个 0 哦！'],
              ['3 个 0', 'ERR_G4_MA_Z3', '25 × 4 = 100，再加上原来末尾的两个 0，一共 4 个 0。'],
            ],
            explanation: '25 × 4 = 100，再补上因数末尾的 2 个 0，得 10000（4 个 0）。',
            demo: ['150 × 20 的积末尾有几个 0？', '先算 15 × 2 = 30（自带 1 个 0）。', '再补上因数末尾的 2 个 0，得 3000。', '3 个 0。'],
          },
          {
            pointId: 'speed', pointName: '运用速度×时间=路程',
            prompt: '小火车每小时行驶 120 千米（写作 120 千米/时），行驶 4 小时一共走了多少千米？',
            answer: '480 千米',
            wrongs: [
              ['30 千米', 'ERR_G4_MA_DIV', '求路程要用“速度 × 时间”，不是除法哦。'],
              ['124 千米', 'ERR_G4_MA_ADD', '每小时 120 千米，4 小时是 4 个 120。'],
            ],
            explanation: '路程 = 速度 × 时间 = 120 × 4 = 480 千米。',
            demo: ['骑自行车 3 小时行了 45 千米，速度是多少？', '速度 = 路程 ÷ 时间。', '45 ÷ 3 = 15。', '15 千米/时。'],
          },
          {
            pointId: 'prod_rule', pointName: '掌握积的变化规律',
            prompt: '已知 16 × 15 = 240，如果 16 不变，15 乘 3 变成 45，那么 16 × 45 等于？',
            answer: '720',
            wrongs: [
              ['243', 'ERR_G4_MA_PLUS3', '一个因数不变，另一个因数乘 3，积也要乘 3，不是加 3。'],
              ['480', 'ERR_G4_MA_X2', '240 × 3 = 720，480 只是乘了 2 哦。'],
            ],
            explanation: '一个因数不变，另一个因数乘几，积也乘相同的数：240 × 3 = 720。',
            demo: ['已知 12 × 5 = 60，那么 12 × 25 等于多少？', '25 是 5 乘 5 得到的。', '积也乘 5：60 × 5 = 300。', '300。'],
          },
          {
            pointId: 'unit_price', pointName: '反求单价或数量',
            prompt: '科学社团花 240 元买了 6 套实验盒，平均每套实验盒多少元？',
            answer: '40 元',
            wrongs: [
              ['1440 元', 'ERR_G4_MA_MUL_WRONG', '已知总价和数量求单价，要用总价 ÷ 数量。'],
              ['4 元', 'ERR_G4_MA_ZERO_LOSS', '24 ÷ 6 = 4，别丢掉 240 末尾的 0！'],
            ],
            explanation: '单价 = 总价 ÷ 数量 = 240 ÷ 6 = 40 元。',
            demo: ['花 180 元买了每本 30 元的绘本，买了多少本？', '数量 = 总价 ÷ 单价。', '180 ÷ 30 = 6。', '6 本。'],
          },
        ],
        answerSlots: [2, 0, 1, 2, 0],
      }),

      buildChapter({
        missionId: 'g4_math_u5_u6_div',
        grade: 'grade4',
        subject: 'math',
        unitLabel: '第五、六单元 · 图形与两位除法',
        title: '平行四边形与商的规律',
        lessonLabel: '平行与垂直、平行四边形和梯形、除数是两位数的除法与商不变规律',
        editionLabel: G4_MA_EDITION,
        ally: 'penguin',
        visual: 'grid',
        demoSpec: {
          pointId: 'parallel', pointName: '认识平行与垂直',
          prompt: '在同一平面内，两条永不相交的直线叫做互相（  ）。',
          answer: '平行',
          wrongs: [
            ['垂直', 'ERR_G4_MA_PERP', '两条直线相交成直角才叫互相垂直哦。'],
            ['重合', 'ERR_G4_MA_OVERLAP', '永不相交的两条直线就像铁轨一样互相平行。'],
          ],
          explanation: '同一平面内不相交的两条直线互相平行，相交成直角则互相垂直。',
          demo: ['黑板的上下两条边是什么位置关系？', '它们在同一平面且永远不会相交。', '所以它们互相平行。', '互相平行。'],
        },
        questionSpecs: [
          {
            pointId: 'trap', pointName: '区分平行四边形和梯形',
            prompt: '只有一组对边平行的四边形叫做（  ）。',
            answer: '梯形',
            wrongs: [
              ['平行四边形', 'ERR_G4_MA_PARAGRAM', '平行四边形有两组对边分别平行哦。'],
              ['长方形', 'ERR_G4_MA_RECT', '长方形也有两组对边分别平行。'],
            ],
            explanation: '两组对边都平行是平行四边形；只有一组对边平行的是梯形。',
            demo: ['伸缩电动门利用了平行四边形的什么特性？', '一拉就变形，说明它容易变形。', '这就是平行四边形的不稳定性。', '容易变形（不稳定性）。'],
          },
          {
            pointId: 'div_est', pointName: '口算整十数除法',
            prompt: '图书馆把 360 本新书平均分给 40 个学习小组，每个小组分到几本？',
            answer: '9 本',
            wrongs: [
              ['90 本', 'ERR_G4_MA_90B', '被除数和除数同时去掉一个 0，36 ÷ 4 = 9。'],
              ['8 本', 'ERR_G4_MA_8B', '想想乘法口诀：四九三十六！'],
            ],
            explanation: '利用商不变规律，360 ÷ 40 = 36 ÷ 4 = 9。',
            demo: ['420 ÷ 70 等于多少？', '同时除以 10，变成 42 ÷ 7。', '六七四十二。', '6。'],
          },
          {
            pointId: 'quot_digits', pointName: '判断商是几位数',
            prompt: '不计算直接判断：算式 548 ÷ 46 的商是几位数？',
            answer: '两位数（因为前两位 54 ≥ 46）',
            wrongs: [
              ['一位数', 'ERR_G4_MA_1D', '被除数前两位 54 大于除数 46，商的最高位在十位上！'],
              ['三位数', 'ERR_G4_MA_3D', '百位上的 5 小于 46，所以百位不够商 1。'],
            ],
            explanation: '三位数除以两位数，前两位够除（54 ≥ 46），商就是两位数。',
            demo: ['324 ÷ 52 的商是几位数？', '看前两位 32 和除数 52 比。', '32 < 52，十位不够商 1。', '一位数。'],
          },
          {
            pointId: 'quot_rule', pointName: '掌握商不变的规律',
            prompt: '已知 72 ÷ 12 = 6，那么 (72 × 5) ÷ (12 × 5) 等于（  ）。',
            answer: '6（被除数和除数同时乘相同的非零数，商不变）',
            wrongs: [
              ['30', 'ERR_G4_MA_X5', '被除数和除数同时乘 5，效果互相抵消，商不变！'],
              ['1', 'ERR_G4_MA_1', '商依然是原来的 6 哦。'],
            ],
            explanation: '被除数和除数同时乘或除以同一个不为 0 的数，商不变。',
            demo: ['800 ÷ 25 怎样巧算？', '把 800 和 25 同时乘 4，变成 3200 ÷ 100。', '立刻得出 32。', '32。'],
          },
          {
            pointId: 'rem_rule', pointName: '牢记余数必须小于除数',
            prompt: '在有余数的除法 □ ÷ 28 = 15……△ 中，余数 △ 最大只能是（  ）。',
            answer: '27',
            wrongs: [
              ['28', 'ERR_G4_MA_EQ', '余数必须比除数小，如果是 28 就还能再商 1 啦！'],
              ['14', 'ERR_G4_MA_QUOT', '余数是和“除数 28”比大小，不是和商 15 比。'],
            ],
            explanation: '在除法中，余数一定严格小于除数，所以最大是 28 - 1 = 27。',
            demo: ['除数是 35，余数最大可能是多少？', '余数必须小于 35。', '35 - 1 = 34。', '34。'],
          },
        ],
        answerSlots: [0, 1, 2, 0, 1],
      }),
    ],

    english: [
      buildChapter({
        missionId: 'g4_en_u1_sports',
        grade: 'grade4',
        subject: 'english',
        unitLabel: 'Unit 1 · I love sports',
        title: 'Unit 1 · I love sports',
        lessonLabel: '谈论喜欢的运动与能力（Can you play...? / I like swimming.）',
        editionLabel: G4_EN_EDITION,
        demoSpec: {
          pointId: 'can_play', pointName: '用 Can you...? 询问能力',
          prompt: 'Listen & answer: "Can you play basketball?" — 肯定回答应该说？',
          audioText: 'Can you play basketball?',
          answer: 'Yes, I can!',
          wrongs: [
            ['Yes, I am.', 'ERR_G4_EN_BE', '问句开头是 Can you，回答也要用 can 呼应哦！'],
            ['No, I do.', 'ERR_G4_EN_DO', 'Can 问句要用 Yes, I can. 或 No, I can’t.'],
          ],
          explanation: '用 Can you...? 提问，肯定回答就是 Yes, I can!',
          demo: ['"Can she swim?" 怎么否定回答？', '问句是 Can she...', '否定回答把 can 变成 can’t。', 'No, she can’t.'],
        },
        questionSpecs: [
          {
            pointId: 'like_sport', pointName: '表达喜欢的运动项目',
            prompt: '想说“我非常喜欢踢足球”，最地道的一句是？',
            audioText: 'I love playing football!',
            answer: 'I love playing football!',
            wrongs: [
              ['I love eating football!', 'ERR_G4_EN_EAT', 'eat 是吃，踢球要用 play 哦！'],
              ['I am a football.', 'ERR_G4_EN_AM', 'I am a football 意思是“我是一个足球”啦！'],
            ],
            explanation: 'play football 表示踢足球，love/like + doing 表示喜欢做某事。',
            demo: ['“我喜欢打乒乓球”怎么说？', '打乒乓球是 play ping-pong。', '前面加上 I like playing。', 'I like playing ping-pong.'],
          },
          {
            pointId: 'jump', pointName: '识别常见运动动词',
            prompt: '体育课上老师喊 "Jump high! Run fast!"，老师让同学们做什么？',
            audioText: 'Jump high! Run fast!',
            answer: '跳得高！跑得快！',
            wrongs: [
              ['坐下来看书！', 'ERR_G4_EN_SIT', 'jump 是跳，run 是跑哦。'],
              ['画一幅画！', 'ERR_G4_EN_DRAW', 'high 是高，fast 是快，都是运动动作。'],
            ],
            explanation: 'jump high = 跳得高，run fast = 跑得快。',
            demo: ['"Swim fast!" 是什么意思？', 'swim 是游泳，fast 是快。', '合起来就是游得快。', '游得快！'],
          },
          {
            pointId: 'fav_sport', pointName: '回答最喜欢的运动',
            prompt: '朋友问你："What is your favourite sport?" 你应该怎么回答？',
            audioText: 'What is your favourite sport?',
            answer: 'My favourite sport is swimming.',
            wrongs: [
              ['My favourite sport is apple.', 'ERR_G4_EN_FOOD', 'apple 是水果，sport 是体育运动哦。'],
              ['It is sunny today.', 'ERR_G4_EN_WEATHER', 'sunny 是在说天气，不是运动。'],
            ],
            explanation: '问 favourite sport，回答一项运动（swimming / running / football）。',
            demo: ['问 "What is your favourite colour?" 怎么答？', 'colour 是颜色。', '用 My favourite colour is blue.。', 'My favourite colour is blue.'],
          },
          {
            pointId: 'cant_try', pointName: '鼓励他人尝试运动',
            prompt: '小伙伴说 "I can’t skate well."（我滑冰滑不好），怎么暖心鼓励他？',
            audioText: 'I cannot skate well.',
            answer: 'Don’t worry! Let’s practise together!',
            wrongs: [
              ['Goodbye! Go home!', 'ERR_G4_EN_BYE', '好朋友遇到困难应该安慰并一起练习哦。'],
              ['You are late!', 'ERR_G4_EN_LATE', 'late 是迟到了，和滑冰没关系。'],
            ],
            explanation: 'Don’t worry（别担心）+ Let’s practise together（我们一起练习）温暖又地道！',
            demo: ['"Let’s play together!" 是什么意思？', 'Let’s 表示“让我们一起”。', 'play together 是“一起玩”。', '让我们一起玩吧！'],
          },
          {
            pointId: 'team', pointName: '听懂运动邀请并回应',
            prompt: 'Tom 邀请你："Would you like to play ping-pong with me?" 答应他应该说？',
            audioText: 'Would you like to play ping-pong with me?',
            answer: 'Yes, I’d love to!',
            wrongs: [
              ['I’m ten years old.', 'ERR_G4_EN_AGE', '他在邀请你打乒乓球，不是问年龄。'],
              ['It is on the desk.', 'ERR_G4_EN_DESK', '这句话是回答物品位置的。'],
            ],
            explanation: '回应 Would you like to...? 邀请，最礼貌的答应是 Yes, I’d love to!',
            demo: ['"Let’s go swimming!" 怎么愉快答应？', '可以说 Great! 或 Good idea!。', '表示非常赞同这个提议。', 'Great! Let’s go!'],
          },
        ],
        answerSlots: [1, 2, 0, 1, 2],
      }),

      buildChapter({
        missionId: 'g4_en_u2_home',
        grade: 'grade4',
        subject: 'english',
        unitLabel: 'Unit 2 · Helping at home',
        title: 'Unit 2 · Helping at home',
        lessonLabel: '家务劳动短语与主动帮忙（Can I help you? / sweep the floor）',
        editionLabel: G4_EN_EDITION,
        demoSpec: {
          pointId: 'chore_clean', pointName: '认识家务劳动短语',
          prompt: '"I can clean my room." 这句话的意思是？',
          audioText: 'I can clean my room.',
          answer: '我会打扫我的房间。',
          wrongs: [
            ['我在房间里睡觉。', 'ERR_G4_EN_SLEEP', 'clean 是打扫、清理，room 是房间。'],
            ['我找不到我的房间。', 'ERR_G4_EN_FIND', 'I can clean 表示“我能够打扫”。'],
          ],
          explanation: 'clean my room = 打扫我的房间。',
          demo: ['"wash the dishes" 是做什么家务？', 'wash 是洗，dishes 是碗盘。', '合起来就是洗碗。', '洗碗。'],
        },
        questionSpecs: [
          {
            pointId: 'sweep', pointName: '辨别 sweep the floor',
            prompt: '地板上有很多碎纸屑，妈妈说 "Please sweep the floor." 她请你做什么？',
            audioText: 'Please sweep the floor.',
            answer: '扫地',
            wrongs: [
              ['关窗户', 'ERR_G4_EN_WIN', 'floor 是地板，sweep 是用扫把扫。'],
              ['倒一杯水', 'ERR_G4_EN_WATER', '扫地板才是 sweep the floor。'],
            ],
            explanation: 'sweep the floor 就是“扫地”。',
            demo: ['"make the bed" 是做什么？', '早上起床后把被子叠整齐。', '就是整理床铺。', '整理床铺。'],
          },
          {
            pointId: 'offer_help', pointName: '主动提出帮父母干活',
            prompt: '看见爸爸在厨房忙着做饭，你想主动问“我能帮你吗？”，应该说？',
            audioText: 'May I help you, Dad?',
            answer: 'Can I help you, Dad?',
            wrongs: [
              ['What is your name, Dad?', 'ERR_G4_EN_NAME', '帮忙要用 help 这个核心动词哦。'],
              ['Where is my schoolbag?', 'ERR_G4_EN_BAG', '这是在找书包，不是提出帮忙。'],
            ],
            explanation: 'Can I help you? / May I help you? 是主动帮忙的礼貌句型。',
            demo: ['帮妈妈浇花，英语怎么说？', '浇水是 water，花是 flowers。', 'water the flowers。', 'I can water the flowers.'],
          },
          {
            pointId: 'feed_dog', pointName: '照顾宠物的表达',
            prompt: '每天放学后我都帮家里喂小狗，对应哪一句英文？',
            audioText: 'I feed the dog after school.',
            answer: 'I feed the dog after school.',
            wrongs: [
              ['I read the dog after school.', 'ERR_G4_EN_READ', 'read 是读书，feed 才是喂食哦！'],
              ['I ride the dog after school.', 'ERR_G4_EN_RIDE', 'ride 是骑车/骑马，不能骑小狗哦。'],
            ],
            explanation: 'feed the dog = 喂狗，after school = 放学后。',
            demo: ['"take out the rubbish" 是什么家务？', 'rubbish 是垃圾，take out 是拿出去。', '合起来是倒垃圾。', '倒垃圾。'],
          },
          {
            pointId: 'helpful', pointName: '听懂对勤劳孩子的夸奖',
            prompt: '你帮奶奶擦了桌子，奶奶笑着夸你："You are so helpful! Thank you!" 意思是？',
            audioText: 'You are so helpful! Thank you!',
            answer: '你真爱帮忙（真得力）！谢谢你！',
            wrongs: [
              ['你太吵啦！', 'ERR_G4_EN_LOUD', 'helpful 来自 help（帮助），是夸你乐于助人！'],
              ['桌子还没擦干净。', 'ERR_G4_EN_DIRTY', '奶奶还说了 Thank you，是在开心地表扬你。'],
            ],
            explanation: 'helpful 表示“乐于助人的、很有帮助的”。',
            demo: ['当别人对你说 "Thank you!" 时，怎么礼貌回应？', '可以说 You’re welcome!。', '意思是“不客气”。', 'You’re welcome!'],
          },
          {
            pointId: 'weekend_chore', pointName: '描述周末家务计划',
            prompt: '回答 "What chores do you do on Sundays?" 最合适的一句是？',
            audioText: 'What chores do you do on Sundays?',
            answer: 'I wash the dishes and water the plants.',
            wrongs: [
              ['It is a blue pencil.', 'ERR_G4_EN_PENCIL', 'chores 指家务活，要说出你做的家务。'],
              ['I have two eyes.', 'ERR_G4_EN_EYES', '这没有回答周末做什么家务。'],
            ],
            explanation: 'wash the dishes（洗碗）和 water the plants（给植物浇水）都是常见家务。',
            demo: ['"clean the table" 是什么意思？', 'clean 是清理/擦干净，table 是桌子。', '擦桌子。', '擦桌子。'],
          },
        ],
        answerSlots: [0, 1, 2, 0, 1],
      }),

      buildChapter({
        missionId: 'g4_en_u3_u6_way',
        grade: 'grade4',
        subject: 'english',
        unitLabel: 'Unit 3 & Unit 6 · Weather & Way',
        title: '天气播报与问路指南',
        lessonLabel: '天气问答（What’s the weather like?）与指路（Go straight / Turn left）',
        editionLabel: G4_EN_EDITION,
        demoSpec: {
          pointId: 'weather_ask', pointName: '询问天气句型',
          prompt: '想问伦敦今天天气怎么样，应该用哪一句？',
          audioText: 'What is the weather like in London?',
          answer: 'What’s the weather like in London?',
          wrongs: [
            ['How old is London?', 'ERR_G4_EN_OLD', 'weather 才是“天气”哦。'],
            ['Who is London?', 'ERR_G4_EN_WHO', '问天气固定用 What’s the weather like?'],
          ],
          explanation: 'What’s the weather like...? 是询问天气的核心句型。',
          demo: ['"It’s windy and cool." 应该穿什么？', 'windy 有风，cool 凉爽。', '穿一件外套（jacket）正合适。', 'Wear a jacket.'],
        },
        questionSpecs: [
          {
            pointId: 'rainy', pointName: '根据天气提建议',
            prompt: '外面正在下雨 "It’s rainy today." 出门前应该提醒自己带什么？',
            audioText: 'It is rainy today. Take your umbrella.',
            answer: 'Take an umbrella!（带一把雨伞）',
            wrongs: [
              ['Make a snowman!（堆雪人）', 'ERR_G4_EN_SNOW', 'snowy 下雪天才能堆雪人，rainy 是下雨天。'],
              ['Put on your sunglasses!（戴太阳镜）', 'ERR_G4_EN_SUNGLASS', 'sunny 大晴天才需要太阳镜。'],
            ],
            explanation: 'rainy 下雨天出门要记得带 umbrella（雨伞）。',
            demo: ['"It’s snowy and cold." 是什么天气？', 'snowy 是下雪的，cold 是冷的。', '下雪又寒冷。', '下雪且寒冷。'],
          },
          {
            pointId: 'turn_left', pointName: '听懂直行与左右转指令',
            prompt: '路标写着 "Go straight, then turn left." 意思是？',
            audioText: 'Go straight, then turn left.',
            answer: '一直往前走，然后向左转',
            wrongs: [
              ['往后退，然后向右转', 'ERR_G4_EN_RIGHT', 'straight 是笔直往前，left 是左边。'],
              ['停在原地不要动', 'ERR_G4_EN_STOP', 'go straight 是直行向前哦。'],
            ],
            explanation: 'go straight = 直走，turn left = 左转，turn right = 右转。',
            demo: ['"Turn right at the library." 是什么意思？', 'library 是图书馆，turn right 是右转。', '在图书馆处向右转。', '在图书馆右转。'],
          },
          {
            pointId: 'excuse_me', pointName: '礼貌问路开头语',
            prompt: '向陌生人问路找公园，开头最有礼貌的说法是？',
            audioText: 'Excuse me, where is the park?',
            answer: 'Excuse me, how can I get to the park?',
            wrongs: [
              ['Hey! Give me the park!', 'ERR_G4_EN_HEY', '向别人打听事情，开头先说 Excuse me（打扰一下）最礼貌。'],
              ['I don’t like the park.', 'ERR_G4_EN_NO_LIKE', '这没有问去公园的路怎么走。'],
            ],
            explanation: 'Excuse me, how can I get to...? / where is...? 是标准礼貌问路。',
            demo: ['问“图书馆在哪儿？”最简单怎么说？', 'Excuse me + where is the library?', '简洁又有礼貌。', 'Excuse me, where is the library?'],
          },
          {
            pointId: 'next_to', pointName: '辨别方位介词',
            prompt: '"The cinema is next to the supermarket." 说明电影院在超市的？',
            audioText: 'The cinema is next to the supermarket.',
            answer: '紧挨着（旁边）',
            wrongs: [
              ['正上方', 'ERR_G4_EN_ON', 'next to 表示“紧挨着、在旁边”。'],
              ['很远的山上', 'ERR_G4_EN_FAR', 'next to 说明两栋建筑挨得很近。'],
            ],
            explanation: 'next to = 紧邻、在……旁边；behind = 在后面；in front of = 在前面。',
            demo: ['"The park is between the school and the zoo." 公园在哪？', 'between... and... 表示“在两者之间”。', '在学校和动物园中间。', '在学校和动物园之间。'],
          },
          {
            pointId: 'season_act', pointName: '天气与活动搭配',
            prompt: '"It’s warm and sunny in spring. We can..." 后面最适合接？',
            audioText: 'It is warm and sunny in spring.',
            answer: 'fly a kite in the park.',
            wrongs: [
              ['go skating on the ice.', 'ERR_G4_EN_ICE', 'warm 是温暖的春天，没有厚冰可以滑冰。'],
              ['wear a heavy winter coat.', 'ERR_G4_EN_COAT', '温暖晴朗的春天不需要穿厚冬衣。'],
            ],
            explanation: '温暖晴朗的春天最适合去公园放风筝（fly a kite）！',
            demo: ['"It’s hot in summer." 夏天最适合做什么？', 'go swimming（去游泳）或 eat ice cream。', '和 hot 炎热最搭。', 'We can go swimming!'],
          },
        ],
        answerSlots: [2, 0, 1, 2, 0],
      }),
    ],

    science: [
      buildChapter({
        missionId: 'g4_sci_u1_animals',
        grade: 'grade4',
        subject: 'science',
        unitLabel: '第一单元 · 动物大家族',
        title: '脊椎动物观察室',
        lessonLabel: '脊椎动物与无脊椎动物、鱼类、鸟类、哺乳动物的共同特征',
        editionLabel: G4_SC_EDITION,
        ally: 'penguin',
        visual: 'magnifier',
        demoSpec: {
          pointId: 'spine', pointName: '区分脊椎动物与无脊椎动物',
          prompt: '科学家根据动物体内有没有（  ），把动物分成脊椎动物和无脊椎动物两大类。',
          answer: '脊椎（背部的骨头柱）',
          wrongs: [
            ['翅膀', 'ERR_G4_SC_WING', '鱼和猫没有翅膀，但它们都有脊椎哦。'],
            ['尾巴', 'ERR_G4_SC_TAIL', '分类标准是体内有没有一节节相连的脊椎。'],
          ],
          explanation: '鱼、鸟、青蛙、猫、人类都有脊椎，属于脊椎动物；蚯蚓、蜗牛、昆虫是无脊椎动物。',
          demo: ['蝴蝶和金鱼，哪一个是脊椎动物？', '金鱼体内有鱼刺（脊椎骨）。', '蝴蝶属于昆虫，体内没有脊椎。', '金鱼是脊椎动物。'],
        },
        questionSpecs: [
          {
            pointId: 'fish', pointName: '掌握鱼类的主要特征',
            prompt: '金鱼在水中生活时，用来呼吸和保持平衡游动的主要器官分别是？',
            answer: '用鳃呼吸，用鳍游泳',
            wrongs: [
              ['用肺呼吸，用翅膀飞', 'ERR_G4_SC_LUNG', '鳃丝能从水里吸收氧气，鱼鳍能帮鱼游动和拐弯。'],
              ['用皮肤喝水，用脚走路', 'ERR_G4_SC_FEET', '金鱼没有脚，靠各处鱼鳍协调游泳。'],
            ],
            explanation: '鱼类生活在水中，体表多有鳞片，用鳃呼吸、用鳍游泳。',
            demo: ['海豚生活在水里，它是鱼类吗？', '海豚用肺呼吸、胎生哺乳。', '所以海豚是哺乳动物，不是鱼类。', '不是，海豚是哺乳动物。'],
          },
          {
            pointId: 'bird_feat', pointName: '辨别鸟类的独有特征',
            prompt: '下面哪一项是鸟类动物（如鸽子、企鹅）共同且独有的身体特征？',
            answer: '身体表面覆盖着羽毛，有喙（硬嘴）且卵生',
            wrongs: [
              ['一定都会在天上飞', 'ERR_G4_SC_ALL_FLY', '企鹅和鸵鸟也是鸟类，但它们不会飞哦！'],
              ['身上长着光滑的鱼鳞', 'ERR_G4_SC_SCALE', '羽毛才是鸟类最鲜明的标志。'],
            ],
            explanation: '鸟类体表覆羽、有喙无齿、卵生，并不是所有鸟都会飞（如企鹅、鸵鸟）。',
            demo: ['蝙蝠会飞，它是鸟类吗？', '蝙蝠身上长毛不是羽毛，而且胎生哺乳。', '所以蝙蝠属于哺乳动物。', '不是，蝙蝠是哺乳动物。'],
          },
          {
            pointId: 'mammal', pointName: '掌握哺乳动物的共同特征',
            prompt: '小猫、卡皮巴拉、鲸鱼虽然外形差别很大，但都属于哺乳动物，因为它们都？',
            answer: '胎生，且幼崽靠母乳喂养长大，体温恒定',
            wrongs: [
              ['全都在陆地上用四条腿跑', 'ERR_G4_SC_LEGS', '鲸鱼生活在海里，蝙蝠在天上飞，但它们都胎生哺乳。'],
              ['全都是从蛋壳里孵出来的', 'ERR_G4_SC_EGG', '从蛋里孵出来的是卵生（如鸟、鱼、乌龟）。'],
            ],
            explanation: '体表有毛（鲸退化）、恒温、胎生、哺乳是哺乳动物的核心特征。',
            demo: ['脂肪层在北极熊、海豹体内起什么作用？', '北极海水非常冰冷。', '厚厚的脂肪就像保暖棉衣，能减少热量散失。', '保温防寒。'],
          },
          {
            pointId: 'beak', pointName: '理解鸟喙形状与食物适应',
            prompt: '老鹰的喙弯钩般锋利，鸭子的喙扁扁宽宽像铲子，这说明？',
            answer: '不同鸟类的喙的形状与它们的食物和捕食方式相适应',
            wrongs: [
              ['只是为了拍照更好看', 'ERR_G4_SC_LOOK', '大自然里生物结构往往和生存需要紧密相关。'],
              ['鸭子的嘴长大后会变成老鹰的嘴', 'ERR_G4_SC_CHANGE', '不同鸟类有各自固定的喙型。'],
            ],
            explanation: '鹰钩喙便于撕咬猎物，鸭扁喙便于在水中滤食水草和小鱼虾。',
            demo: ['啄木鸟的嘴又长又尖硬，适合吃什么？', '像凿子一样敲开树皮。', '捉树干里面的害虫。', '适合捉藏在树干里的虫子。'],
          },
          {
            pointId: 'invertebrate', pointName: '辨别无脊椎动物',
            prompt: '下面哪一组动物全都是“无脊椎动物”？',
            answer: '蜗牛、蚯蚓、蚂蚁',
            wrongs: [
              ['小狗、青蛙、鸽子', 'ERR_G4_SC_VERT', '小狗、青蛙、鸽子体内都有明显的脊椎骨。'],
              ['鲤鱼、乌龟、松鼠', 'ERR_G4_SC_VERT2', '鱼类、爬行类和哺乳类都属于脊椎动物。'],
            ],
            explanation: '蜗牛（软体）、蚯蚓（环节）、蚂蚁（昆虫）体内都没有脊椎。',
            demo: ['摸一摸自己后背正中央一节一节硬硬的是什么？', '那是支撑身体、保护脊髓的脊椎。', '人类也是脊椎动物。', '脊椎骨。'],
          },
        ],
        answerSlots: [1, 0, 2, 1, 0],
      }),

      buildChapter({
        missionId: 'g4_sci_u4_rocks',
        grade: 'grade4',
        subject: 'science',
        unitLabel: '第四单元 · 岩石与矿物',
        title: '岩石与矿物实验室',
        lessonLabel: '常见岩石特征、矿物透明度与硬度测试、珍惜矿产资源',
        editionLabel: G4_SC_EDITION,
        ally: 'penguin',
        visual: 'magnifier',
        demoSpec: {
          pointId: 'granite', pointName: '认识花岗岩的矿物组成',
          prompt: '用放大镜观察花岗岩，能看见它由红、白、黑三种颜色的颗粒组成，它是由多种（  ）聚集形成的。',
          answer: '矿物',
          wrongs: [
            ['塑料粒', 'ERR_G4_RK_PLASTIC', '岩石是天然形成的，由石英、长石、云母等矿物组成。'],
            ['树叶碎屑', 'ERR_G4_RK_LEAF', '花岗岩非常坚硬，由天然矿物晶体构成。'],
          ],
          explanation: '岩石是由一种或多种矿物组成的，花岗岩主要由石英、长石、云母组成。',
          demo: ['岩石和矿物是什么关系？', '矿物像积木块，岩石像用积木拼成的整体。', '一种或多种矿物聚在一起构成岩石。', '岩石由矿物组成。'],
        },
        questionSpecs: [
          {
            pointId: 'hardness', pointName: '用工具比较矿物硬度',
            prompt: '测试矿物硬度时，如果一块矿物用指甲划不动、用铜钥匙能划出痕迹，说明它的硬度属于？',
            answer: '较软（比指甲硬，比铜钥匙软）',
            wrongs: [
              ['极硬（连小刀都划不动）', 'ERR_G4_RK_HARD', '铜钥匙都能划出印子，说明没有小刀硬哦。'],
              ['最软（指甲轻轻一划就掉粉）', 'ERR_G4_RK_SOFT', '题目说“用指甲划不动”，所以比指甲更硬。'],
            ],
            explanation: '科学课常用指甲 → 铜钥匙 → 铁钉/小刀由软到硬依次划刻测硬度。',
            demo: ['如果石英用铁钉也划不出痕迹，说明石英硬度怎样？', '铁钉比指甲和铜钥匙都硬。', '连铁钉都划不动，说明非常坚硬。', '硬度很高（很硬）。'],
          },
          {
            pointId: 'streak', pointName: '认识矿物的条痕颜色',
            prompt: '把矿物放在白色无釉瓷板上摩擦留下的粉末颜色叫做“条痕”。科学家为什么常用条痕来鉴别矿物？',
            answer: '因为同一种矿物的条痕颜色比外表颜色更稳定可靠',
            wrongs: [
              ['因为想把瓷板涂成彩色', 'ERR_G4_RK_PAINT', '观察条痕是为了科学准确鉴别矿物种类。'],
              ['因为所有矿物的条痕都是白色的', 'ERR_G4_RK_WHITE', '比如赤铁矿外表黑灰，但条痕却是樱红色哦！'],
            ],
            explanation: '矿物外表易受杂质或风化影响，而粉末条痕颜色很固定。',
            demo: ['赤铁矿看起来乌黑发亮，在白瓷板上一划却呈樱红色，鉴别它以哪个颜色为准？', '以更稳定的条痕颜色为准。', '所以看樱红色条痕。', '以条痕颜色为准。'],
          },
          {
            pointId: 'mineral_use', pointName: '联系生活中的矿物用途',
            prompt: '我们写字用的铅笔芯，主要原料是质地很软、灰黑色能留下划痕的哪一种矿物？',
            answer: '石墨',
            wrongs: [
              ['金刚石（钻石）', 'ERR_G4_RK_DIAMOND', '金刚石是自然界最硬的矿物，常用来做钻头或玻璃刀。'],
              ['石膏', 'ERR_G4_RK_GYPSUM', '石膏常用来做粉笔、雕塑或医疗固定。'],
            ],
            explanation: '石墨质软滑腻、灰黑留痕，是制作铅笔芯的主要矿物（不含金属铅）。',
            demo: ['爽身粉和粉笔常常用到什么较软的矿物？', '滑石柔软细腻做爽身粉，石膏做粉笔。', '都是生活中常见的矿物。', '滑石和石膏。'],
          },
          {
            pointId: 'trans', pointName: '观察矿物的透明度',
            prompt: '隔着一块薄云母片，能模糊看见书上的字但不太清晰，这说明它是（  ）。',
            answer: '半透明的',
            wrongs: [
              ['完全不透明的', 'ERR_G4_RK_OPAQUE', '完全不透明就一点字也看不见啦。'],
              ['全透明像清澈玻璃一样', 'ERR_G4_RK_CLEAR', '看字很清晰才是透明，模糊可见是半透明。'],
            ],
            explanation: '透过矿物薄片看字：清晰=透明，模糊=半透明，看不见=不透明。',
            demo: ['怎么快速判断一块薄矿物透不透明？', '把它平放在印有字的纸上观察。', '看能不能透过它看清纸上的字。', '隔着矿物看字的方法。'],
          },
          {
            pointId: 'resource', pointName: '树立保护矿产资源意识',
            prompt: '铁矿、煤矿、石油等矿产资源形成需要几百万甚至上亿年，属于不可再生资源。我们应该？',
            answer: '合理开采、节约使用，并做好废旧金属和电池的回收利用',
            wrongs: [
              ['反正地下还有很多，想怎么浪费都行', 'ERR_G4_RK_WASTE', '不可再生资源用完就很难再生成，必须珍惜！'],
              ['把所有废旧铁罐都埋进土里扔掉', 'ERR_G4_RK_BURY', '金属可以熔炼循环再利用，回收能大大节约矿产。'],
            ],
            explanation: '矿产资源十分宝贵，节约与循环回收能保护地球家园。',
            demo: ['废旧易拉罐（铝制）投入可回收物垃圾桶有什么好处？', '回收再生铝比开采新铝矿省电省资源。', '保护环境又减少矿产消耗。', '节约矿产资源、保护环境。'],
          },
        ],
        answerSlots: [2, 0, 1, 2, 0],
      }),
    ],
  },
};
