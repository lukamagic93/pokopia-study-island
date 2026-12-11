/**
 * 幂等奖励账本与换装装备状态管理
 * 原则：
 * 1. 同一 milestoneId 终生只发一次奖励（防重玩刷奖）。
 * 2. 绝不因答错或切科目倒扣星星或零件。
 * 3. 外观换装只改变视觉，不影响知识判定。
 * @module core/economy/rewardLedger
 */

const { GEAR_CATALOG, CHARACTER_CATALOG } = require('../../types/constants');

/**
 * 保证玩家已解锁角色列表包含所有默认解锁的可出战主角（兼容旧版仅 ['duck'] 存档自动迁移）。
 * @param {string[] | undefined | null} rawList
 * @param {readonly any[]} [catalog]
 * @returns {string[]}
 */
function ensureDefaultPlayableCharacters(rawList, catalog = CHARACTER_CATALOG) {
  const defaultPlayable = catalog
    .filter((c) => c && c.playable && c.unlockedByDefault)
    .map((c) => c.id);
  const base = Array.isArray(rawList) ? rawList.slice() : [];
  defaultPlayable.forEach((id) => {
    if (!base.includes(id)) {
      base.push(id);
    }
  });
  return base.length > 0 ? base : ['duck', 'capybara'];
}

/**
 * @typedef {import('../../types/contracts').PlayerProfileState} PlayerProfileState
 * @typedef {import('../../types/contracts').GearItem} GearItem
 * @typedef {import('../../types/contracts').GearSlot} GearSlot
 */

/**
 * 深拷贝玩家档案。
 * @param {PlayerProfileState} profile
 * @returns {PlayerProfileState}
 */
function cloneProfile(profile) {
  return {
    activeCharacter: profile.activeCharacter || 'duck',
    unlockedCharacters: Array.isArray(profile.unlockedCharacters)
      ? profile.unlockedCharacters.slice()
      : ['duck', 'capybara'],
    stars: typeof profile.stars === 'number' ? profile.stars : 0,
    parts: typeof profile.parts === 'number' ? profile.parts : 0,
    unlockedGearIds: Array.isArray(profile.unlockedGearIds)
      ? profile.unlockedGearIds.slice()
      : [],
    equippedGear: {
      head: profile.equippedGear ? profile.equippedGear.head || null : null,
      eyes: profile.equippedGear ? profile.equippedGear.eyes || null : null,
      back: profile.equippedGear ? profile.equippedGear.back || null : null,
      blaster: profile.equippedGear
        ? profile.equippedGear.blaster || null
        : null,
    },
    claimedMilestoneIds: Array.isArray(profile.claimedMilestoneIds)
      ? profile.claimedMilestoneIds.slice()
      : [],
    soundMuted: Boolean(profile.soundMuted),
  };
}

/**
 * 创建默认初始玩家档案（小鸭主角 + 默认已解锁头盔与彩虹发射器）。
 * @returns {PlayerProfileState}
 */
function createDefaultProfile() {
  const defaultUnlocked = GEAR_CATALOG.filter((g) => g.unlockedByDefault).map(
    (g) => g.id
  );
  /** @type {Record<GearSlot, string | null>} */
  const equippedGear = {
    head: null,
    eyes: null,
    back: null,
    blaster: null,
  };
  GEAR_CATALOG.forEach((item) => {
    if (item.unlockedByDefault && !equippedGear[item.slot]) {
      equippedGear[item.slot] = item.id;
    }
  });

  return {
    activeCharacter: 'duck',
    unlockedCharacters: ['duck', 'capybara'],
    stars: 0,
    parts: 0,
    unlockedGearIds: defaultUnlocked,
    equippedGear,
    claimedMilestoneIds: [],
    soundMuted: false,
  };
}

/**
 * 幂等领取里程碑奖励：每个 milestoneId 严格只发放一次。
 * @param {PlayerProfileState} profile
 * @param {string} milestoneId
 * @param {{ stars?: number, parts?: number }} rewardDef
 * @returns {{ profile: PlayerProfileState, claimed: boolean, starsAdded: number, partsAdded: number }}
 */
function claimMilestoneReward(profile, milestoneId, rewardDef) {
  const next = cloneProfile(profile);
  if (
    !milestoneId ||
    typeof milestoneId !== 'string' ||
    next.claimedMilestoneIds.includes(milestoneId)
  ) {
    return {
      profile: next,
      claimed: false,
      starsAdded: 0,
      partsAdded: 0,
    };
  }

  const starsAdded = Math.max(
    0,
    Math.floor(Number(rewardDef && rewardDef.stars ? rewardDef.stars : 0))
  );
  const partsAdded = Math.max(
    0,
    Math.floor(Number(rewardDef && rewardDef.parts ? rewardDef.parts : 0))
  );

  next.stars += starsAdded;
  next.parts += partsAdded;
  next.claimedMilestoneIds.push(milestoneId);

  return {
    profile: next,
    claimed: true,
    starsAdded,
    partsAdded,
  };
}

/**
 * 解锁一件换装外观（校验余额并扣除星星/零件）。
 * @param {PlayerProfileState} profile
 * @param {string} gearId
 * @param {readonly GearItem[]} [catalog]
 * @returns {{ profile: PlayerProfileState, ok: boolean, alreadyUnlocked?: boolean, reason?: string, gear?: GearItem }}
 */
function unlockGear(profile, gearId, catalog = GEAR_CATALOG) {
  const next = cloneProfile(profile);
  const gear = catalog.find((item) => item.id === gearId);
  if (!gear) {
    return { profile: next, ok: false, reason: 'GEAR_NOT_FOUND' };
  }

  if (next.unlockedGearIds.includes(gearId)) {
    return { profile: next, ok: true, alreadyUnlocked: true, gear };
  }

  if (next.stars < gear.costStars || next.parts < gear.costParts) {
    return { profile: next, ok: false, reason: 'INSUFFICIENT_FUNDS', gear };
  }

  next.stars -= gear.costStars;
  next.parts -= gear.costParts;
  next.unlockedGearIds.push(gearId);

  return { profile: next, ok: true, alreadyUnlocked: false, gear };
}

/**
 * 装备一件已解锁的换装外观到对应槽位。
 * @param {PlayerProfileState} profile
 * @param {string} gearId
 * @param {readonly GearItem[]} [catalog]
 * @returns {{ profile: PlayerProfileState, ok: boolean, reason?: string, gear?: GearItem }}
 */
function equipGear(profile, gearId, catalog = GEAR_CATALOG) {
  const next = cloneProfile(profile);
  const gear = catalog.find((item) => item.id === gearId);
  if (!gear) {
    return { profile: next, ok: false, reason: 'GEAR_NOT_FOUND' };
  }

  if (!next.unlockedGearIds.includes(gearId)) {
    return { profile: next, ok: false, reason: 'GEAR_LOCKED', gear };
  }

  next.equippedGear[gear.slot] = gearId;
  return { profile: next, ok: true, gear };
}

/**
 * 切换当前出战主角（仅允许已解锁的可操控主角：duck / capybara，自动兼容旧存档迁移）。
 * @param {PlayerProfileState} profile
 * @param {string} characterId
 * @param {readonly any[]} [catalog]
 * @returns {{ ok: boolean, profile: PlayerProfileState, reason?: string, character?: any }}
 */
function setActiveCharacter(profile, characterId, catalog = CHARACTER_CATALOG) {
  const next = cloneProfile(profile);
  next.unlockedCharacters = ensureDefaultPlayableCharacters(
    next.unlockedCharacters,
    catalog
  );

  const character = catalog.find((c) => c && c.id === characterId);
  if (!character) {
    return { ok: false, reason: 'CHARACTER_NOT_FOUND', profile: next };
  }
  if (!character.playable) {
    return { ok: false, reason: 'CHARACTER_NOT_PLAYABLE', profile: next, character };
  }
  if (!next.unlockedCharacters.includes(characterId)) {
    return { ok: false, reason: 'CHARACTER_LOCKED', profile: next, character };
  }

  next.activeCharacter = characterId;
  return { ok: true, profile: next, character };
}

/**
 * 设置静音开关状态。
 * @param {PlayerProfileState} profile
 * @param {boolean} muted
 * @returns {PlayerProfileState}
 */
function setSoundMuted(profile, muted) {
  const next = cloneProfile(profile);
  next.soundMuted = Boolean(muted);
  return next;
}

module.exports = {
  cloneProfile,
  ensureDefaultPlayableCharacters,
  createDefaultProfile,
  claimMilestoneReward,
  unlockGear,
  equipGear,
  setActiveCharacter,
  setSoundMuted,
};
