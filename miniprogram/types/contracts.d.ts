/**
 * ============================================================================
 * FROZEN GLOBAL CONTRACTS — 积木特工队 · 小学二年级上册学习工作台
 * ============================================================================
 * 唯一接口真相源（Single Source of Truth）：
 * - Antigravity Core Engine (miniprogram/core/**)
 * - Antigravity Canvas 2D Battle Stage (miniprogram/components/battle-stage/**)
 * - Codex Curriculum & Content Packs (miniprogram/content/**)
 * - WorkBuddy Mini Program UI Pages (miniprogram/pages/**)
 *
 * 规则：任何下游 Agent 严禁擅自修改本文件字段名与枚举值。
 */

export type SubjectId = 'chinese' | 'math' | 'english' | 'science' | 'pinyin';

export type GradeId = 'grade2' | 'grade4';

export interface GradeConfig {
  id: GradeId;
  label: string;
  subjects: SubjectId[];
  desc?: string;
}

export interface WorkspaceGradeApi {
  getAvailableGrades(): GradeConfig[];
  getActiveGrade(): GradeId;
  setActiveGrade(gradeId: GradeId): GradeId;
  getSubjectsForGrade(gradeId?: GradeId): SubjectId[];
}

export type EncounterType =
  | 'question_block' // 马里奥黄金问号砖块顶碎爆金币
  | 'craft_bridge'   // 我的世界红石工作台拼装断桥/阶梯
  | 'pipe_dash'      // 绿色积木水管 / 矿车轨道疾驰穿梭
  | 'boss_castle';   // 关底城堡破盾 + 黄金升旗 + 开宝箱

export type CharacterId = 'duck' | 'capybara' | 'pigeon' | 'penguin';

export type GearSlot = 'head' | 'eyes' | 'back' | 'blaster';

export type SubjectCardStatus = 'start' | 'continue' | 'review' | 'completed';

export type CombatPhase =
  | 'IDLE'
  | 'DEMO_GUIDE'         // 首次进入 1 题可跳过、不计分小示范
  | 'AIMING'             // 零时间压迫瞄准选弹阶段
  | 'CHAMBER_LOCK'       // <1200ms 冲动盲猜缓冲提示（不计错）
  | 'FIRING'             // 1.8s~2.2s 发射与粒子演出阶段
  | 'HIT_SUCCESS'        // 命中成功 + 简短原因反馈
  | 'WRONG_1_HINT'       // 一错跳弹 + 针对当前选项错因的专属线索
  | 'WRONG_2_ALLY_DEMO'  // 二错企鹅队友发射示范弹 + 同类题步骤演示
  | 'SEGMENT_CHECKPOINT' // 分段驿站结算（如数学第 5 题独立结算）
  | 'SETTLEMENT';        // 本关完整结算

export type QuadrantTag =
  | 'FAST_CORRECT'   // 熟练自动化 Mastery
  | 'SLOW_CORRECT'   // 沉稳思考 Effortful Success
  | 'FAST_WRONG'     // 冲动盲猜 Rapid Guessing
  | 'SLOW_WRONG';    // 真实认知卡点 Struggle

export interface PinyinToken {
  char: string;
  pinyin?: string; // 仅对二年级上册超纲生字或重点多音字注音
}

export interface MisconceptionOption {
  id: string;
  label: string;
  audioText?: string;          // 用于语音读选项（尤其英语与低龄语文）
  isCorrect: boolean;
  misconceptionTag?: string;   // 错误选项必填，例如 ERR_ADD_FOR_MUL
  specificClue?: string;       // 一错专属线索，严禁泛化废话
}

export interface TwinDemoQuestion {
  prompt: string;
  steps: string[];             // 2~3 步二年级能看懂的拆解步骤
  answerSummary: string;
  allyCharacter: 'penguin' | 'pigeon';
}

export interface QuestionItem {
  id: string;
  subject: SubjectId;
  knowledgePointId: string;    // 绑定 BKT & HLR 微知识点 ID
  knowledgePointName: string;  // 结算页“今天学会了什么”可读名称
  segmentIndex: 1 | 2;         // 数学 1-5 题为 1，6-10 题为 2；语英科学短关为 1
  difficultyB: number;         // Elo-IRT 难度系数 [-1.5, +1.5]
  targetVisualType: 'signpost' | 'bridge_shield' | 'signal_tower' | 'pinyin_forge';
  encounterType?: EncounterType; // 交替触发马里奥/我的世界不同机关，避免单调重复
  targetValue?: number;        // 数学补桥块数或视觉数值
  prompt: string;
  promptPinyin?: PinyinToken[];
  audioText?: string;          // TTS/预置语音播报文案
  sceneContext?: string;       // 场景任务短语（如“补齐 3 车积木的断桥”）
  options: MisconceptionOption[];
  correctExplanation: string;  // 答对后一句简短原因（二年级口语）
  twinDemo: TwinDemoQuestion;  // 二错时队友示范的同类题
}

export interface KnowledgeCard {
  id: string;
  title: string;
  bulletPoints: string[];
  exampleSpeech?: string;
}

export interface ChineseReadingPack {
  essay: {
    id: string;
    title: string;
    paragraphs: string[];
    imitablePoint: {
      highlightText: string;
      tip: string; // 明确指出 1 个可模仿的表达点
    };
  };
  story: {
    id: string;
    title: string;
    paragraphs: string[];
    comprehensionQuestion: QuestionItem; // 故事配套 1 道理解题
  };
}

export interface MissionCurriculumMeta {
  gradeId?: GradeId;
  subject: SubjectId;
  editionLabel: string;            // 例如：人教版 2025秋/2026学年 2022新课标审定二年级上册
  unitLabel: string;               // 例如：第二单元 · 1~6的表内乘法
  lessonLabel: string;
  basisSource: string;             // 教材依据来源
  isSampleMission: boolean;        // 未核对封面目录前显式标为 true
  pendingVerificationNote?: string;// 待核缺项说明
}

export interface DailyMissionPack {
  missionId: string;
  subject: SubjectId;
  title: string;                   // 首页卡片展示的今日主题
  subtitle: string;
  totalSegments: 1 | 2;            // 数学为 2（5+5），语文、英语和科学为 1
  segmentSize: number;             // 每段题数（数学为 5）
  curriculum: MissionCurriculumMeta;
  demoQuestion: QuestionItem;      // 首次进入可跳过、不计分的小示范题
  knowledgeCards: KnowledgeCard[];
  questions: QuestionItem[];
  chineseReading?: ChineseReadingPack; // 仅语文必填，支持从语文区独立打开
}

export interface AnswerAttemptRecord {
  questionId: string;
  knowledgePointId: string;
  timestamp: number;
  selectedOptionId: string;
  isCorrect: boolean;
  attemptCountOnQuestion: number; // 第几次尝试该题（1=首答, 2=看线索后重试, >=3=看示范后完成）
  responseTimeMs: number;
  quadrant: QuadrantTag;
  misconceptionTag?: string;
}

export interface CombatSessionSnapshot {
  sessionId: string;
  subject: SubjectId;
  missionId: string;
  taskDate: string;                // 任务所属日期 YYYY-MM-DD
  currentQuestionIndex: number;    // 0-based 精确断点游标（数学第6题即 index=5）
  currentSegment: 1 | 2;
  completedSegments: number[];     // 已独立结算的段号 [1] 或 [1, 2]
  answeredQuestionIds: string[];
  wrongCountByQuestion: Record<string, number>;
  attempts: AnswerAttemptRecord[];
  demoCompleted: boolean;
  isFinished: boolean;
  isLegacyUnfinished?: boolean;    // 跨天未完结旧关标识
  updatedAt: number;
}

export interface KnowledgeMasteryState {
  knowledgePointId: string;
  knowledgePointName: string;
  subject: SubjectId;
  pMastery: number;                // BKT 掌握概率 [0, 1]
  halfLifeDays: number;            // HLR 记忆半衰期（天）
  lastPracticedAt: number;         // ms timestamp
  totalCorrect: number;
  totalWrong: number;
}

export interface MistakeEntry {
  questionId: string;
  subject: SubjectId;
  missionId: string;
  knowledgePointId: string;
  lastWrongAt: number;
  wrongCount: number;
  lastMisconceptionTag?: string;
  resolved: boolean;
}

export interface GearItem {
  id: string;
  slot: GearSlot;
  name: string;
  description: string;
  costStars: number;
  costParts: number;
  visualKey: string;               // 传给 <battle-stage> 渲染层的部件标识
  unlockedByDefault?: boolean;
}

export interface PlayerProfileState {
  activeCharacter: CharacterId;
  unlockedCharacters: CharacterId[];
  stars: number;
  parts: number;
  unlockedGearIds: string[];
  equippedGear: Record<GearSlot, string | null>;
  claimedMilestoneIds: string[];   // 幂等奖励锁：防止重玩刷奖
  soundMuted: boolean;
}

export interface SubjectHomeCardSummary {
  subject: SubjectId;
  displayName: string;
  worldName: string;
  todayMissionId: string;
  todayTitle: string;
  status: SubjectCardStatus;       // start | continue | review | completed
  primaryActionLabel: string;      // "开始闯关" | "继续第6题" | "复习巩固" | "再玩复习"
  progressCurrent: number;
  progressTotal: number;
  dueReviewCount: number;
  mistakeCount: number;
  hasLegacySession: boolean;       // 跨天旧关断点独立入口开关
  legacySessionSummary?: {
    taskDate: string;
    missionId: string;
    resumeQuestionNumber: number;  // 1-based，如 6
    totalQuestions: number;
  };
  hasIndependentReading?: boolean; // 语文独立阅读区入口标记
}

export interface SettlementReport {
  gradeId?: GradeId;
  subject: SubjectId;
  missionId: string;
  taskDate: string;
  isSegmentOnly: boolean;          // true 表示第 5 题半程结算，false 表示全关结算
  segmentNumber: 1 | 2;
  hasNextSegment: boolean;
  nextQuestionNumber?: number;     // 如 6
  answeredInBlock: number;
  firstTryCorrectInBlock: number;
  learnedPoints: Array<{
    knowledgePointId: string;
    name: string;
    pMastery: number;
    badge: 'mastered' | 'practicing';
  }>;
  reviewableQuestionIds: string[]; // 本段错过或犹豫过、可回看的题目
  newlyEarnedStars: number;        // 首次达成里程碑才 > 0，重玩为 0
  newlyEarnedParts: number;
  isReplayWithoutNewReward: boolean;
}

/**
 * 父页面 / 状态机 -> <battle-stage> Canvas 2D 剧场组件指令总线
 */
export type BattleCanvasCommandType =
  | 'RESET_STAGE'
  | 'AIM_LOCK'           // 选中选项时激光瞄准线锁定目标
  | 'CHAMBER_LOCK_WARN'  // <1.2s 防盲猜轻度卡壳震动
  | 'FIRE_HIT'           // 答对发射：彩弹/积木炮/声波环命中 -> 爆破补桥/亮路牌/亮塔 -> 推进
  | 'FIRE_RICOCHET'      // 一错跳弹：护盾弹开 + 护目镜蓝色线索扫描光束
  | 'ALLY_DEMO_STRIKE'   // 二错伙伴支援：企鹅队友侧翼滑入发射示范弹
  | 'STAGE_VICTORY';     // 段末/通关礼花欢呼

export interface BattleCanvasCommand {
  seq: number;           // 递增序号，确保相同 type 连续触发也能被 observer 捕获
  type: BattleCanvasCommandType;
  subject: SubjectId;
  activeCharacter?: CharacterId; // 当前上场主角（支持 duck / capybara 实时切换）
  encounterType?: EncounterType; // 指定本回合机关形态（问号砖/拼桥/水管矿车/城堡宝箱）
  streak?: number;               // 连击数（>=2 触发后空翻/彩虹弹，>=3 触发超级星无敌光环）
  stepIndex: number;     // 当前第几座浮岛/节点 (0-based)
  totalSteps: number;    // 本段总节点数 (如 5)
  targetLabel?: string;  // 靶心/路牌文字或数字
  optionLabel?: string;  // 发射出的弹药文字
  bridgeBlocks?: number; // 数学命中后飞入断桥的积木数量
  allyCharacter?: 'penguin' | 'pigeon';
}

export interface PinyinDrillItem {
  id: string;
  hanzi: string;                 // 目标汉字（如“船”）
  wordContext: string;           // 词语语境（如“帆船”）
  meaningHint: string;           // 简短词义或画面提示
  category: 'flat_retroflex' | 'nasal_front_back' | 'nl_fh' | 'tone_jqx';
  categoryLabel: string;
  correctInitial: string;        // 声母（零声母为空字符串 ''）
  correctFinal: string;          // 韵母（如 'uan', 'ing', 'v' 代表 ü）
  correctTone: 1 | 2 | 3 | 4;    // 声调 1-4
  initialChoices: string[];      // 含易混声母干扰项（如 ['ch', 'c', 'sh', 'zh']）
  finalChoices: string[];        // 含易混韵母干扰项（如 ['uan', 'uang', 'an', 'ang']）
  audioText: string;             // 用于语音播报
  knowledgePointId: string;
  knowledgePointName: string;
}

