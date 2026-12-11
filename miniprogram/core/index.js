/**
 * 积木特工队核心引擎统一导出入口（WeChat Mini Program / Web / Node 通用）
 * @module core/index
 */

const constants = require('../types/constants');
const storageAdapter = require('./storage/storageAdapter');
const bkt = require('./learning/bkt');
const hlr = require('./learning/hlr');
const diagnostics = require('./learning/diagnostics');
const pinyinEngine = require('./learning/pinyinEngine');
const rewardLedger = require('./economy/rewardLedger');
const growthHub = require('./economy/growthHub');
const combatMachine = require('./fsm/combatMachine');
const workspaceStore = require('./store/workspaceStore');
const contentRegistry = require('../content/index');

module.exports = {
  // 冻结常量
  ...constants,

  // 存储适配器（微信 / Web localStorage / Node 内存）
  ...storageAdapter,

  // 学习科学引擎（BKT / HLR / RT×Accuracy & Wilson/IQR / 拼音拼读）
  ...bkt,
  ...hlr,
  ...diagnostics,
  ...pinyinEngine,

  // 幂等奖励账本与换装系统 / 成长档案与奖励小超市
  ...rewardLedger,
  ...growthHub,

  // 确定性战斗状态机
  ...combatMachine,

  // 多学科持久化工作台 Store
  ...workspaceStore,

  // 内容注册表
  ...contentRegistry,
};
