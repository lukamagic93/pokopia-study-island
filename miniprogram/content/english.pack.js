/** @typedef {import('../types/contracts').DailyMissionPack} DailyMissionPack */

const SUBJECT = 'english';
const EDITION = '外研社《新交际英语 3》（福建版，主编罗少茜）';
const ENCOUNTERS = ['question_block', 'craft_bridge', 'pipe_dash', 'question_block', 'boss_castle'];
const DIFFICULTY = [-0.8, -0.55, -0.3, 0, 0.3];

function exercise(point, prompt, audioText, answer, wrongOptions, correctExplanation, twinDemo) {
  return { point, prompt, audioText, answer, wrongOptions, correctExplanation, twinDemo };
}

function question(missionId, entry, index, answerSlot) {
  const { point, prompt, audioText, answer, wrongOptions, correctExplanation } = entry;
  const [demoPrompt, firstStep, secondStep, answerSummary] = entry.twinDemo;
  const options = wrongOptions.map(([label, misconceptionTag, specificClue]) => ({
    label, audioText: label, isCorrect: false, misconceptionTag: 'ERR_EN_' + misconceptionTag, specificClue,
  }));
  options.splice(answerSlot, 0, { label: answer, audioText: answer, isCorrect: true });

  return {
    id: missionId + (index < 0 ? '_demo' : '_q' + (index + 1)),
    subject: SUBJECT,
    knowledgePointId: missionId + '_' + point[0],
    knowledgePointName: point[1],
    segmentIndex: 1,
    difficultyB: index < 0 ? -1.2 : DIFFICULTY[index],
    targetVisualType: 'signal_tower',
    encounterType: ENCOUNTERS[Math.max(0, index)],
    prompt,
    audioText,
    options: options.map((option, position) => ({ id: 'abc'[position], ...option })),
    correctExplanation,
    twinDemo: { prompt: demoPrompt, steps: [firstStep, secondStep], answerSummary, allyCharacter: 'pigeon' },
  };
}

/** @returns {DailyMissionPack} */
function mission(id, unitLabel, lessonLabel, card, demo, questions, answerSlots) {
  const missionId = 'en_fj3_' + id;
  const [title, exampleSpeech, ...bulletPoints] = card;
  return {
    missionId,
    subject: SUBJECT,
    title: unitLabel,
    subtitle: lessonLabel,
    totalSegments: 1,
    segmentSize: 5,
    curriculum: {
      subject: SUBJECT,
      editionLabel: EDITION,
      unitLabel,
      lessonLabel,
      basisSource: 'docs/HANDOFF_CODEX.md 记录的《新交际英语 3（福建版）》纸质书目录及页码',
      isSampleMission: true,
      pendingVerificationNote: '《新交际英语 3（福建版）》目录已核实。此处为按主题编写的英语口语练习，待对照书末词汇表逐项核对。',
    },
    demoQuestion: question(missionId, demo, -1, 1),
    knowledgeCards: [{ id: missionId + '_card', title, exampleSpeech, bulletPoints }],
    questions: questions.map((entry, index) => question(missionId, entry, index, answerSlots[index])),
  };
}

const feelings = mission('u1', 'Unit 1 · Feelings (p.3)', '说说自己的心情，听懂并关心别人',
  ['问答心情', 'How do you feel? I feel happy.', '问对方现在的感受，可以说 How do you feel?', '回答自己的感受，可以用 I feel 加上 happy、sad 等词。'],
  exercise(['happy', '认读 happy'], '小狗和你久别重逢，你高兴地笑了。哪个词表示“高兴的”？', 'Listen and choose the feeling.', 'happy',
    [['sad', 'HAPPY_SAD', 'sad 是“难过的”，题里的笑脸配 happy。'], ['tired', 'FEELING_VS_ENERGY', 'tired 是“累的”，看这里有没有想休息的意思。']],
    'happy 表示高兴的。',
    ['朋友看见你很高兴，哪个词能写他的心情？', '先看“高兴”这个词。', '把它和 happy 配起来。', 'My friend is happy.']),
  [
    exercise(['listen', '听辨 sad'], '听录音，选出录音里的心情词。', 'I feel sad.', 'sad',
      [['happy', 'HAPPY_SAD', '再听 feel 后面的词，表示开心的 happy 有两个音节。'], ['scared', 'SAD_SCARED', 'scared 表示害怕，听尾音：sad 短，结尾是一个 d。']],
      '录音中 feel 后面是 sad，表示难过。',
      ['听到 I feel tired.，哪个词说的是感觉？', '听到 feel 后继续听。', '把最后的 tired 单独说一遍。', 'tired 表示累。']),
    exercise(['how', '用 How do you feel? 询问感受'], '你想问同桌“你感觉怎么样？”，该怎么说？', 'Ask your friend about a feeling.', 'How do you feel?',
      [['What do you see?', 'SEE_FOR_FEEL', 'see 是看见，问心情要抓住 feel。'], ['Do you feel happy?', 'YES_NO_FOR_OPEN', '这句只问高不高兴。要让同桌自己说感受，就用 How 开头。']],
      '用 How do you feel? 可以请对方自己说出感受。',
      ['朋友跑完步，想问他感觉怎么样。', '用 How 来问“怎么样”。', '接 do you feel 组成问句。', 'How do you feel?']),
    exercise(['feel', '用 I feel 说明自己的感受'], '信鸽问你 How do you feel? 你有点害怕，怎样回答？', 'How do you feel?', 'I feel scared.',
      [['I feel happy.', 'WRONG_FEELING', 'happy 是高兴，害怕要用 scared。'], ['You feel scared.', 'YOU_FOR_I', '对方问你，你回答自己的心情时，用 I 开头。']],
      'I feel scared. 表示“我觉得害怕”。',
      ['别人问你的感受，你感觉很累，该怎么说？', '先说 I feel。', '加上表示累的 tired。', 'I feel tired.']),
    exercise(['am', '用 I am 表达心情'], '把 I、am、tired 排成一句话，告诉别人“我累了”。', 'Put the words in order.', 'I am tired.',
      [['Am I tired?', 'QUESTION_FOR_STATEMENT', 'Am 放在最前面是在问；要告诉别人时先放 I。'], ['I tired am.', 'BE_ORDER', '先说谁 I，再放 am，最后才说感受 tired。']],
      '顺序是 I + am + tired。',
      ['把 sad、am、I 排成“我难过”。', '先把 I 放在句首。', '再放 am 和心情词 sad。', 'I am sad.']),
    exercise(['respond', '根据对方心情作回应'], '朋友说 I feel sad. 你想表示关心，选最合适的回应。', 'I feel sad.', 'Are you OK?',
      [['Happy birthday!', 'BIRTHDAY_FOR_COMFORT', '这是生日祝福。朋友难过时，可以先问他还好吗。'], ['I feel happy.', 'SHIFT_TO_SELF', '这句说的是自己的心情，表示关心时先问朋友。']],
      'Are you OK? 是在问“你还好吗？”。',
      ['同桌说 I feel scared.，怎么问她还好吗？', '先听出 scared 是害怕。', '问对方的情况，用 Are you 开头。', 'Are you OK?']),
  ], [2, 1, 2, 0, 1]);

const food = mission('u2', 'Unit 2 · Yummy, yummy food! (p.9)', '听辨食物，问答喜好',
  ['说喜欢和不喜欢', "Do you like rice? Yes, I do.", '用 I like... 说喜欢，用 I don’t like... 说不喜欢。', '用 Do you like...? 发问。肯定答 Yes, I do.，否定答 No, I don’t.'],
  exercise(['food_word', '认读 bread'], '早餐盘里是一片“面包”，选英文词。', 'Look at the breakfast. Choose the food word.', 'bread',
    [['rice', 'GRAIN_WORDS', 'rice 是米饭，盘里这一片叫 bread。'], ['milk', 'DRINK_FOR_FOOD', 'milk 是喝的牛奶，题目问吃的面包。']],
    'bread 就是面包。',
    ['想用英文点一杯牛奶，用哪个词？', '先找喝的东西。', '牛奶的英文是 milk。', 'Milk, please.']),
  [
    exercise(['listen', '听辨 noodles'], '听录音，选出听到的食物。', 'Noodles, please.', 'noodles',
      [['bread', 'BREAD_NOODLES', 'bread 较短，听听 please 前面是不是两个音节。'], ['rice', 'RICE_NOODLES', 'rice 结尾是轻轻的 s；听听录音里是不是 noodles。']],
      'please 前面是 noodles，意思是面条。',
      ['听到 Rice, please.，客人点了什么？', '不要只听最后的 please。', '听开头的 rice。', '客人点了米饭。']),
    exercise(['like', '用 I like 说喜欢'], '小鸭想说自己爱吃鸡蛋，哪个句子最合适？', 'Tell your friend what you like.', 'I like eggs.',
      [["I don't like eggs.", 'NEGATION', 'don’t 会把意思变成不喜欢，请找没有 don’t 的一句。'], ['I like bread.', 'FOOD_SWAP', '句型对了，但 bread 是面包。鸡蛋用 eggs。']],
      'I like eggs. 表示喜欢吃鸡蛋。',
      ['想说“我喜欢米饭”怎么说？', '开头用 I like。', '加上米饭 rice。', 'I like rice.']),
    exercise(['dont', '用 don’t like 说不喜欢'], '根据句子的意思补一个词。I ___ like fish. 我不喜欢鱼。', 'Complete the sentence about fish.', "don't",
      [['do', 'POSITIVE_FOR_NEGATIVE', '只加 do 还是肯定的意思，不喜欢需要 don’t。'], ['am', 'BE_FOR_DO', 'like 已经是表示喜欢的动作词，前面要用 don’t 表示否定。']],
      '把 don’t 放在 like 前，I don’t like fish.',
      ['说“我不喜欢牛奶”时，like 前要加什么？', '先说主语 I，表示“我”。', '放 don’t，再接 like milk。', "I don't like milk."]),
    exercise(['ask_like', '用 Do you like 发问'], '你要请同桌回答“你喜欢米饭吗？”，有哪句合适？', 'Ask your friend about rice.', 'Do you like rice?',
      [['What do you like?', 'GENERAL_FOR_SPECIFIC', '这句没提米饭，问指定的食物要把 rice 说出来。'], ['Do I like rice?', 'I_FOR_YOU', '对方的喜好要问 you，I 变成问自己了。']],
      'Do you like rice? 问的是对方喜不喜欢米饭。',
      ['想问朋友“你喜欢面包吗？”，怎么说？', '用 Do you like 起头。', '加上 bread，再把语调提起来。', 'Do you like bread?']),
    exercise(['short_no', '听问题，用 No 作简答'], '听小鸭的提问。你不喜欢这种食物，怎样用简短的英语回答？', 'Do you like noodles?', "No, I don't.",
      [['Yes, I do.', 'YES_FOR_NO', '题目说的是不喜欢，开头先用 No。'], ["No, I'm not.", 'BE_FOR_DO', '听问句的第一个词 Do。简答要用 do 的否定形式 don’t。']],
      'Do you like...? 的否定简答是 No, I don’t.',
      ['Do you like eggs? 如果喜欢，怎么简短地答？', '先用 Yes 表示喜欢。', 'Do 开头问，简答用 I do。', 'Yes, I do.']),
  ], [1, 2, 0, 2, 1]);

const weather = mission('u3', 'Unit 3 · Weather (p.15)', '描述晴、雨、风、云，问今天的天气',
  ['天气问答', "What's the weather like? It's sunny.", 'sunny 有太阳，rainy 在下雨，windy 有风，cloudy 多云。', '问天气可以说 What’s the weather like?，回答可用 It’s 加天气词。'],
  exercise(['word', '认读 sunny'], '阳光照进屋子，天空很晴朗。选合适的天气词。', 'Look outside. Choose the weather word.', 'sunny',
    [['rainy', 'SUN_FOR_RAIN', 'rainy 指在下雨，这里描述的是太阳出来。'], ['windy', 'SUN_FOR_WIND', 'windy 和风有关，题目写的是阳光。']],
    'sunny 表示晴朗、有阳光。',
    ['天上下着雨，用哪个词？', '先找雨，英文是 rain。', '在天气句里用 rainy。', "It's rainy."]),
  [
    exercise(['listen', '听辨 windy'], '听录音，选正在说的天气。', "It's windy today.", 'windy',
      [['rainy', 'WIND_RAIN', 'rainy 开头像 rain。再听 It’s 后面是不是 wind 的声音。'], ['cloudy', 'WIND_CLOUD', 'cloudy 开头是 cloud，录音里开头像 wind。']],
      'windy 是有风的。',
      ['听到 It’s cloudy today.，是哪种天气？', '找到 It’s 后面的词。', 'cloudy 里面能听到 cloud。', '今天多云。']),
    exercise(['ask', '识别询问天气的句子'], '运动会开始前，你想问“今天天气怎么样？”，该找哪一句？', 'Ask about the weather today.', "What's the weather like today?",
      [['What day is it today?', 'DAY_FOR_WEATHER', '这句问星期几。天气问句里要有 weather。'], ['Do you like the weather today?', 'PREFERENCE_FOR_WEATHER', '这句问喜欢不喜欢。题目想知道天气是什么样。']],
      'What’s the weather like today? 问今天的天气。',
      ['想问外地朋友“你那边天气怎么样？”，怎么说？', '先用 What’s the weather like 询问天气。', '加 there 表示在对方那里。', "What's the weather like there?"]),
    exercise(['cloudy', '用 It’s 描述多云'], '你抬头看到天上云很多，想用 It’s 开头，说什么？', 'Look at the clouds. Choose a sentence.', "It's cloudy.",
      [["It's windy.", 'CLOUD_FOR_WIND', 'windy 是有风，题目写的是云很多。'], ["It's rainy.", 'CLOUD_FOR_RAIN', 'rainy 是下雨，题目只说明了云很多。']],
      'cloud 是云，多云可以说 It’s cloudy.',
      ['窗外风把旗子吹得直飘，怎么说有风？', '先用 It’s 说天气。', '加表示有风的 windy。', "It's windy."]),
    exercise(['match', '把天气短句和情境配对'], '“It’s rainy outside.” 该给这句英文配什么画面？', "It's rainy outside.", 'Raindrops on the window.',
      [['Bright sunshine.', 'SUN_FOR_RAIN', 'sunshine 是阳光。句中 rainy 提示画面要有雨。'], ['Leaves blowing in the wind.', 'WIND_FOR_RAIN', '这幅图重点是树叶被风吹动。rainy 的画面要看到雨水。']],
      '雨滴落在窗上，和 rainy 配得上。',
      ['It’s windy. 配什么动作帮助记忆？', '先说 windy 和什么有关。', '用双手比出树叶被风吹动。', '风里的树叶能表示 windy。']),
    exercise(['dialogue', '从天气问句找合适答句'], '听天气站的问话。你看到太阳出来了，选一句完整的回答。', "What's the weather like?", "It's sunny.",
      [["It's summer.", 'SEASON_FOR_WEATHER', 'summer 是夏季。天气问句要用晴、阴、雨这样的词回答。'], ['I like sunny days.', 'PREFERENCE_FOR_WEATHER', '这句说你喜欢晴天。直接说现在是晴天，用 It’s。']],
      '看到太阳，回答 It’s sunny.',
      ['朋友问天气，正在下雨。用一句完整的话回答。', '用 It’s 开头说现在的天气。', '接 rainy。', "It's rainy."]),
  ], [0, 2, 1, 2, 1]);

const seasons = mission('u4', 'Unit 4 · Seasons (p.21)', '四季名称、季节特点和自己的喜好',
  ['四季小日历', 'Spring, summer, autumn and winter.', 'spring 是春季，summer 是夏季，autumn 是秋季，winter 是冬季。', '说喜欢哪个季节，可以用 I like 加上季节名称。'],
  exercise(['season_word', '认读 spring'], '春天到了，你想给花开的照片写上季节名。选哪个词？', 'Choose the season for the picture.', 'spring',
    [['summer', 'SPRING_SUMMER', 'summer 是夏季，照片标题要写春季。'], ['winter', 'SPRING_WINTER', 'winter 是冬季。春天新芽冒出来，词是 spring。']],
    'spring 表示春天。',
    ['给“夏天”选英文词。', '记住 summer 听起来有两个音节。', '把它和夏天的图配上。', 'summer 是夏天。']),
  [
    exercise(['listen', '听辨 autumn'], '听一听，录音里说花园到了哪个季节？', "It's autumn in the garden.", 'autumn',
      [['summer', 'AUTUMN_SUMMER', 'summer 以 s 的音开头，再听 It’s 后面有没有这个音。'], ['winter', 'AUTUMN_WINTER', 'winter 开头是 w 的音，autumn 开头听起来像“奥”。']],
      'autumn 表示秋天。',
      ['录音说 It’s spring.，听到哪一个季节？', '听 It’s 后一整词。', 'spring 开头连着 s 和 p 的音。', '听到的是春天。']),
    exercise(['order', '用英文说季节的先后'], '日历已经翻过 summer。紧接着到哪个季节？', 'Which season comes after summer?', 'autumn',
      [['spring', 'BEFORE_FOR_AFTER', 'spring 在夏季前，沿着季节顺序往后念。'], ['winter', 'SKIP_SEASON', '冬季在秋季后面，夏季之后先到秋季。']],
      '四季按 spring、summer、autumn、winter 循环。',
      ['冬季过后，哪一个季节又回来了？', 'winter 是这一圈的最后一个季节。', '从四季表开头重新念。', '接着是 spring。']),
    exercise(['weather_link', '把季节和温度短句配对'], '在冬季很冷的地方，给穿厚外套的小朋友配一句说明。', 'Choose a sentence for a cold winter day.', "It's cold in winter.",
      [["It's hot in winter.", 'HOT_FOR_COLD', 'hot 是热。题目说天冷，应该用 cold。'], ["It's cold in summer.", 'SEASON_SWAP', '温度词对了，但夏季是 summer，题目说冬季。']],
      'cold 表示冷，winter 表示冬天。',
      ['要说夏天天气热，怎么把季节和温度放进一句话？', '用 It’s hot 说天气热。', '加 in summer 说明季节。', "It's hot in summer."]),
    exercise(['preposition', '用 in 加季节'], '补全表示“在春天”的词组。___ spring。', 'Complete the phrase. Think about spring.', 'in',
      [['at', 'AT_FOR_SEASON', 'at 常放在一个时刻前。说在某个季节，用 in。'], ['on', 'ON_FOR_SEASON', 'on 常用在某一天前，春天是一个季节，用 in。']],
      'in spring 表示“在春天”。',
      ['“在冬天”要怎样说？', '先选表示整个季节的 in。', '接上“冬天” winter。', 'in winter']),
    exercise(['preference', '听季节问题并表达喜好'], '听到同桌发问。你最喜欢秋天，选一句回答。', 'Which season do you like?', 'I like autumn.',
      [['I like summer.', 'SEASON_SWAP', 'summer 是夏天，秋天用 autumn。'], ["It's autumn.", 'CURRENT_SEASON_FOR_PREFERENCE', '这句在说现在是秋天。要说喜欢，要有 I like。']],
      'I like autumn. 说出了自己喜欢的季节。',
      ['别人问你喜欢的季节，你喜欢春天，怎么答？', '用 I like 说“我喜欢”。', '放上 spring 作季节名称。', 'I like spring.']),
  ], [2, 0, 1, 2, 1]);

const clothes = mission('u5', 'Unit 5 · Clothes (p.27)', '看懂衣物词，从颜色和数量读懂穿着',
  ['衣柜小词卡', "This is my coat. These are my shoes.", 'coat 是外套，hat 是帽子，shoes 是鞋。', '指一件，可以说 This is...；指两件或更多，可以说 These are...。'],
  exercise(['clothes_word', '认读 hat'], '衣柜失物卡上画的是一顶帽子，选英文词。', 'Choose the word for the picture.', 'hat',
    [['coat', 'HAT_COAT', 'coat 是穿在身上的外套，帽子戴在头上。'], ['shoes', 'HAT_SHOES', 'shoes 穿在脚上。题目画的是戴在头上的帽子。']],
    'hat 表示帽子。',
    ['画的是一件外套，下面应该写哪个词？', '先看是穿在身上的衣服。', '找表示外套的 coat。', 'coat']),
  [
    exercise(['listen', '听辨 socks'], '听录音，找出同桌说到的衣物。', 'These are my socks.', 'socks',
      [['shoes', 'SOCKS_SHOES', 'shoes 开头像 sh，录音末尾那个词开头是 s。'], ['shorts', 'SOCKS_SHORTS', 'shorts 中间能听到较长的音。再听最后一词是 socks。']],
      '录音最后说的是 socks，意思是袜子。',
      ['听到 This is my coat.，说的是哪样衣物？', '听清最后一个词。', '把 coat 和外套的样子对上。', '说的是外套。']),
    exercise(['one', '用 This is 指一件衣服'], '你拿起一件蓝外套，想说“这是我的蓝外套”。应该怎么说？', 'Choose a sentence about one coat.', 'This is my blue coat.',
      [['These are my blue coats.', 'PLURAL_FOR_ONE', 'These are 说几件，手里只有一件，用 This is。'], ['This is your blue coat.', 'YOUR_FOR_MY', 'your 是你的，要说我的，用 my。']],
      'This is 指这一件，my blue coat 是我的蓝外套。',
      ['举起自己的一顶红帽子，怎么介绍？', '一顶帽子，用 This is。', '接上 my red hat。', 'This is my red hat.']),
    exercise(['color_position', '把颜色词放在衣物词前面'], '把两个词放进 my ___ ___。要说“我的绿色鞋子”，green 和 shoes 谁在前？', 'Put the colour and the clothes word in order.', 'green shoes',
      [['shoes green', 'COLOUR_ORDER', '说什么颜色的鞋时，把颜色 green 紧挨着放在 shoes 前。'], ['green shoe', 'SINGULAR_FOR_PAIR', '颜色位置对了，不过一双有两只，衣物词写 shoes。']],
      '颜色 green 放在 shoes 前，组成 my green shoes。',
      ['“我的红帽子”怎样排 red 和 hat？', '把颜色 red 放前面。', '再放帽子 hat。', 'my red hat']),
    exercise(['many', '用 These are 指多件衣物'], '你指着自己的两只袜子。哪句话的开头和衣物数量搭配正确？', 'Point to the two socks and choose a sentence.', 'These are my socks.',
      [['This is my socks.', 'SINGULAR_BE_FOR_PLURAL', 'socks 是两只或更多，开头换成 These are。'], ['These is my socks.', 'IS_FOR_ARE', 'These 和 are 结伴，is 要跟 This 一起用。']],
      '多只袜子用 These are 来指。',
      ['指着两只自己的鞋，应该怎么介绍？', '鞋有两只，开头用 These are。', '加上 my shoes。', 'These are my shoes.']),
    exercise(['choose_for_weather', '听懂穿什么的提问'], '录音问你觉得很冷时穿什么。哪件衣物最适合用来保暖？', 'What do you wear on a cold day?', 'A warm coat.',
      [['A thin T-shirt.', 'THIN_FOR_COLD', 'thin 是薄的，听见 cold，要挑厚一点的衣服。'], ['A swimsuit.', 'SWIMWEAR_FOR_COLD', 'swimsuit 是游泳衣。冷天出门要找能包住上身保暖的衣服。']],
      'warm coat 是暖和的外套，适合在冷天穿。',
      ['出门下雨，雨衣和游泳衣该穿哪一种？', '先找是挡雨的情境。', '挡雨穿 raincoat。', 'A raincoat.']),
  ], [1, 2, 1, 0, 2]);

const holiday = mission('u6', 'Unit 6 · Happy holiday! (p.33)', '说假日活动，回应祝福，听懂简单计划',
  ['假日会话', "Happy holiday! Thank you. Let's fly a kite.", '别人祝你假日快乐，可以回答 Thank you.。', '想邀请同伴一起做事，可以说 Let’s 加上活动。'],
  exercise(['greet', '识别假日祝福'], '放假前，你想祝朋友假日愉快。哪句话合适？', 'Choose a holiday greeting.', 'Happy holiday!',
    [['Good morning!', 'DAILY_GREETING', '这句是早上问好。假日祝福里找 holiday。'], ['Good night!', 'BEDTIME_FOR_HOLIDAY', '这句是睡前说晚安，放假要找节日或假日的祝福。']],
    'Happy holiday! 是祝人假日愉快。',
    ['假期前和同桌道别，想送上一句假日祝福。', '先说 Happy，表示快乐。', '再加 holiday，指出是假日。', 'Happy holiday!']),
  [
    exercise(['listen', '听辨 fly a kite'], '听录音，找出对方提到的活动。', "Let's fly a kite.", 'Fly a kite.',
      [['Ride a bike.', 'KITE_BIKE', 'bike 和 kite 都有长音，但开头不同；听 a 后面是不是 k 的音。'], ['Play a game.', 'ACTIVITY_SWAP', '录音在 Let’s 后面说的是 fly，再听飞的是什么。']],
      'fly a kite 表示放风筝。',
      ['听到 Let’s ride a bike.，对方想做什么？', '听 Let’s 后面的动词 ride。', '听它后面是 bike。', '对方想骑车。']),
    exercise(['respond', '用 Thank you 回应祝福'], '放假前朋友对你说 Happy holiday!，你想礼貌地道谢，哪句合适？', 'Happy holiday!', 'Thank you!',
      [['See you!', 'GOODBYE_FOR_THANKS', 'See you 是再见。想谢谢对方，找有 Thank 的一句。'], ['I am on holiday.', 'REPORT_FOR_THANKS', '这句说明自己在放假。题目要向朋友表达感谢。']],
      'Thank you! 可以用来感谢别人的祝福。',
      ['同桌祝你生日快乐，怎样道谢？', '听出同桌正在说祝福。', '用 Thank you 向同桌表示感谢。', 'Thank you!']),
    exercise(['invite', '用 Let’s 发出邀请'], '你想请朋友一起去公园。选一句能提出这个邀请的话。', 'Invite your friend to the park.', "Let's go to the park.",
      [['I like the park.', 'PREFERENCE_FOR_INVITATION', 'I like 只是说喜欢。要邀请一起去，用 Let’s。'], ["Let's go to the library.", 'PLACE_SWAP', '邀请句型对了，但 library 是图书馆。题目说公园。']],
      'Let’s go to the park. 表示“一起去公园吧”。',
      ['你想请朋友一起去图书馆，怎样开口？', '先用 Let’s go to 发出邀请。', '加地方 the library。', "Let's go to the library."]),
    exercise(['visit', '把短语和假日行动配对'], '假日安排上写 visit Grandma。哪句英文说的是同一件事？', 'Visit Grandma.', 'Go and see Grandma.',
      [['Write to a friend.', 'VISIT_FOR_WRITE', 'visit 是去见一见。Grandma 指奶奶或外婆。'], ['Walk in the park.', 'VISIT_PERSON_AS_PLACE', 'visit 后面跟的是人 Grandma，并没有说公园。']],
      'visit Grandma，说的是去看望奶奶或外婆。',
      ['visit my friend 说的是做什么？', 'visit 是去看望。', 'my friend 是我的朋友。', '去看望我的朋友。']),
    exercise(['plan', '听懂并接受假日活动邀请'], '朋友录音邀请你一起做事。你愿意参加，哪句回应贴切？', "Let's have a picnic.", 'Good idea!',
      [['Happy birthday!', 'BIRTHDAY_FOR_INVITATION', '这句是祝生日快乐。你要回应对方提出的活动。'], ["Sorry, I can't.", 'REFUSAL_FOR_ACCEPTANCE', 'can’t 表示不能参加。题目里你愿意去。']],
      'Good idea! 表示你觉得这个提议很好。',
      ['朋友说 Let’s play a game.，你愿意一起玩，怎么答？', '听出 Let’s 在邀请你。', '用 Good idea 表示赞同。', 'Good idea!']),
  ], [2, 1, 0, 1, 2]);

const fujian = mission('fujian', 'This is Fujian! (p.43)', '用短句介绍福建、家乡和福建土楼',
  ['三句家乡介绍', "I'm from Fujian. This is my hometown. Look at this tulou!", '用 I’m from... 说自己来自哪里。', '给朋友看一个地方或事物，可以用 This is... 或 Look at this...。'],
  exercise(['fujian', '认读 Fujian'], '给福建的旅行图写一个英文地名，选正确的词。', 'Choose the place name.', 'Fujian',
    [['Fuzhou', 'CITY_FOR_PROVINCE', 'Fuzhou 是福州这个城市，题目要写福建这个省的名字。'], ['Xiamen', 'CITY_FOR_PROVINCE', 'Xiamen 是厦门，也是福建的一座城市，找省的名字。']],
    'Fujian 是福建的英文写法。',
    ['给福州的旅行图写地名，Fuzhou 对应哪个地方？', '听清后面音节是 zhou。', '把 Fuzhou 和福州配起来。', 'Fuzhou 是福州。']),
  [
    exercise(['listen', '听懂城市地名'], '同学在录音里说自己来自哪个地方？', "I'm from Xiamen.", 'Xiamen',
      [['Fuzhou', 'CITY_SWAP', '听 from 后面的音节，录音开头是 Xia。'], ['Fujian', 'CITY_PROVINCE', '福建是省。听末尾是 men 还是 jian。']],
      'from 后面是 Xiamen，表示来自厦门。',
      ['有人说 I’m from Fuzhou.，从哪里来？', '先听到 I’m from。', '再找后面的地名 Fuzhou。', '来自福州。']),
    exercise(['introduce', '用 This is 介绍福建'], '你指着福建地图对朋友说“这是福建”。选哪句？', 'Point to Fujian on the map.', 'This is Fujian.',
      [["I'm from Fujian.", 'ORIGIN_FOR_MAP', '这句说你来自哪里。指着地图给人看，用 This is。'], ['Is this Fujian?', 'QUESTION_FOR_INTRODUCTION', '这句是在问是不是。你在介绍，顺序是 This is。']],
      'This is Fujian. 可以用来指着地图介绍福建。',
      ['指着家乡的照片介绍“这是我的家乡”，怎么说？', '用 This is 指照片上的地方。', '接上 my hometown。', 'This is my hometown.']),
    exercise(['tulou', '把 round 和建筑形状配对'], '照片里的土楼像大圆圈。用一个英文词描述它的形状。', 'Look at the shape of this tulou.', 'round',
      [['square', 'ROUND_FOR_SQUARE', 'square 是方形。沿着图里的屋顶用手画一圈，看有没有角。'], ['tall', 'HEIGHT_FOR_SHAPE', 'tall 说的是高。大圆圈说的是形状，用 round。']],
      'round 表示圆的。这张照片的土楼是圆形的。',
      ['同样是圆形的物体，盘子可以用哪个词形容？', '看盘子的边缘能不能绕成一个圆。', '找表示圆的 round。', 'The plate is round.']),
    exercise(['from', '用 from 表示来自哪里'], '补全 “I’m ___ Fujian.”，让它表示“我来自福建”。', 'Complete the sentence about where you are from.', 'from',
      [['in', 'LOCATION_FOR_ORIGIN', 'in Fujian 表示人在福建。说从哪里来，要用 from。'], ['to', 'DESTINATION_FOR_ORIGIN', 'to 表示去某地的方向。题目问来自哪里，用 from。']],
      'from Fujian 指来自福建。',
      ['介绍自己来自厦门，哪个小词要放在 Xiamen 前面？', '用 I’m 开头说自己。', '表示来源用 from。', "I'm from Xiamen."]),
    exercise(['show', '在对话中介绍福建景物'], '朋友看到家乡照片，问这是哪里。哪一个回答既说了是福建，也能接着请他看照片里的土楼？', 'Where is this? Show your friend the tulou in the photo.', 'This is Fujian. Look at this tulou!',
      [['This is Fujian. Look at my shoes!', 'SCENE_WORD_SWAP', '第一句说出了地方，第二句要把鞋子换成照片里的土楼。'], ['This is my school. Look at this tulou!', 'PLACE_SWAP', '第二句说到了土楼，第一句要先介绍省名 Fujian。']],
      '先介绍福建，再请对方看土楼，两句话都和照片有关。',
      ['展示自己家乡的一张桥的照片，怎么先介绍地点再请人看桥？', '先用 This is... 说出地方。', '再用 Look at... 请对方看桥。', 'This is my hometown. Look at this bridge!']),
  ], [1, 2, 0, 2, 1]);

module.exports = { missions: [feelings, food, weather, seasons, clothes, holiday, fujian] };
