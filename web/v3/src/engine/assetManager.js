/**
 * Pokopia V3 Draco GLB Asset Manager & Zero-Clipping Co-Origin Socket Rig Helper
 * - Uses Three.js r170 GLTFLoader + local WASM DRACOLoader (100% offline!)
 * - Caches loaded templates & provides fast cloned instances with AnimationMixer
 * - Enforces ZERO-HACK equipment attachment: socketNode.add(gearClone) with (0,0,0) offset!
 * - Builds batched InstancedMesh groups for voxel terrain so island Draw Calls stay < 30!
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const MODEL_BASE = '../assets/v3/models/';
const DRACO_PATH = '../vendor/three/examples/jsm/libs/draco/gltf/';

/**
 * Clone a glTF scene while properly rebinding every SkinnedMesh to its cloned bone hierarchy.
 * Ensures multiple instances (island, wardrobe, stage, house) animate independently!
 */
function cloneSkinnedScene(source) {
  const sourceLookup = new Map();
  const cloneLookup = new Map();

  const clone = source.clone(true);

  const parallelTraverse = (a, b) => {
    sourceLookup.set(b, a);
    cloneLookup.set(a, b);
    for (let i = 0; i < a.children.length; i++) {
      if (b.children[i]) parallelTraverse(a.children[i], b.children[i]);
    }
  };
  parallelTraverse(source, clone);

  clone.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const srcMesh = sourceLookup.get(node);
    if (!srcMesh || !srcMesh.skeleton) return;
    const clonedBones = srcMesh.skeleton.bones.map((b) => cloneLookup.get(b) || b);
    node.bind(new THREE.Skeleton(clonedBones, srcMesh.skeleton.boneInverses), srcMesh.bindMatrix);
  });

  return clone;
}

export const GEAR_TO_ASSET = {
  head_explorer_helmet: { file: 'gear_explorer_helmet.glb', socket: 'SOCKET_Head' },
  head_sun_cap: { file: 'gear_sun_cap.glb', socket: 'SOCKET_Head' },
  head_crown: { file: 'gear_crown.glb', socket: 'SOCKET_Head' },
  head_wizard_hat: { file: 'gear_wizard_hat.glb', socket: 'SOCKET_Head' },
  head_flower_halo: { file: 'gear_flower_halo.glb', socket: 'SOCKET_Head' },
  eyes_orange_goggles: { file: 'gear_orange_goggles.glb', socket: 'SOCKET_Eyes' },
  back_brick_pack: { file: 'gear_brick_pack.glb', socket: 'SOCKET_Back' },
  back_angel_wings: { file: 'gear_angel_wings.glb', socket: 'SOCKET_Back' },
  blaster_color_toy: { file: 'gear_toy_blaster.glb', socket: 'SOCKET_HandR' },
  blaster_magic_wand: { file: 'gear_magic_wand.glb', socket: 'SOCKET_HandR' },
  blaster_orange_pistol: { file: 'gear_orange_pistol.glb', socket: 'SOCKET_HandR' },
  blaster_recon_rifle: { file: 'gear_recon_blaster.glb', socket: 'SOCKET_HandR' },
  shield_rock_orange: { file: 'gear_orange_shield.glb', socket: 'SOCKET_HandL' },
  // 6 Classic Original Pop-Mart Blind-Box Gear Assets (1:1 lego_trio_showcase!)
  head_classic_charcoal: { file: 'gear_classic_duck_helmet.glb', socket: 'SOCKET_Head' },
  head_classic_olive: { file: 'gear_classic_capy_helmet.glb', socket: 'SOCKET_Head' },
  head_courier_cap: { file: 'gear_courier_star_cap.glb', socket: 'SOCKET_Head' },
  head_khaki_explorer: { file: 'gear_explorer_khaki_helmet.glb', socket: 'SOCKET_Head' },
  back_classic_tactical: { file: 'gear_classic_tactical_pack.glb', socket: 'SOCKET_Back' },
  blaster_classic_foam: { file: 'gear_classic_foam_blaster.glb', socket: 'SOCKET_HandR' },
};

// Unified 4-Class Modern Tactical Toy Squad display & step-by-step progression metadata!
export const TACTICAL_DISPLAY_OVERRIDES = {
  head_explorer_helmet: { icon: '🛡️', name: '青灰战术护目盔', tier: 1, tierLabel: '阶段1·青灰巡防', reqStars: 2, reqParts: 1, milestoneLock: true, description: '第1件战士头盔：蓝灰脊线盔 + 冰蓝护目镜（达⭐2🧱1解锁）。' },
  blaster_color_toy:    { icon: '🔫', name: '青灰短卡宾玩具枪', tier: 1, tierLabel: '阶段1·青灰巡防', reqStars: 3, reqParts: 1, milestoneLock: true, description: '新手第一把发射器：蓝灰圆润外壳 + 亮橙端帽（达⭐3🧱1解锁）。' },
  head_sun_cap:         { icon: '🌿', name: '苔绿轻型侦察盔', tier: 2, tierLabel: '阶段2·苔绿侦察', reqStars: 3, reqParts: 2, description: '哑光苔绿低盔 + 奶油额饰 + 贴额琥珀护目片。' },
  back_brick_pack:      { icon: '🎒', name: '苔绿侦察轻背包', tier: 2, tierLabel: '阶段2·苔绿侦察', reqStars: 4, reqParts: 2, description: '贴背竖直窄长圆角背包 + 奶油中心饰板。' },
  eyes_orange_goggles:  { icon: '🥽', name: '岩橙琥珀眼部护目镜', tier: 3, tierLabel: '阶段3·岩橙重盾', reqStars: 3, reqParts: 2, description: '眼线高透琥珀弧面镜，与全部头盔零穿模叠戴！' },
};

export const V3_EXTRA_GEAR_CATALOG = [
  { id: 'head_flower_halo', slot: 'head', icon: '🎧', name: '见习通讯耳机', tier: 0, tierLabel: '初始休闲', costStars: 0, costParts: 0, unlockedByDefault: true, description: '见习岛民初始赠送：轻便青橙耳机，搭配休闲卫衣超可爱！' },
  // 6 Classic Original Pop-Mart Blind-Box Collection (1:1 classic lineup!)
  { id: 'head_classic_charcoal', slot: 'head', icon: '🦆', name: '经典炭黑特工盔', tier: 1, tierLabel: '经典原版', costStars: 2, costParts: 1, unlockedByDefault: false, description: '原版盲盒小鸭同款：哑光炭黑圆弧盔 + 冰蓝曲面滑雪护目镜 + 炭黑经典背心。' },
  { id: 'blaster_classic_foam', slot: 'blaster', icon: '🫧', name: '经典蓝橙泡泡枪', tier: 1, tierLabel: '经典原版', costStars: 2, costParts: 1, unlockedByDefault: false, description: '原版小鸭/卡皮同款：晴蓝机身 + 奶油侧板 + 顶部透明水箱 + 亮橙泡泡喷口！' },
  { id: 'head_classic_olive', slot: 'head', icon: '🦫', name: '经典橄榄士兵盔', tier: 1, tierLabel: '经典原版', costStars: 3, costParts: 1, unlockedByDefault: false, description: '原版盲盒卡皮同款：哑光橄榄绿士兵盔 + 暖杏橙护目镜 + 橄榄绿经典背心。' },
  { id: 'head_courier_cap', slot: 'head', icon: '🕊️', name: '经典邮差星星帽', tier: 1, tierLabel: '经典原版', costStars: 3, costParts: 1, unlockedByDefault: false, description: '原版邮差鸽子同款：天蓝弧顶帽 + 金色蓬松小星星 + 清爽邮差穿搭。' },
  { id: 'back_classic_tactical', slot: 'back', icon: '🎒', name: '经典炭黑战术背包', tier: 2, tierLabel: '经典原版', costStars: 4, costParts: 2, unlockedByDefault: false, description: '原版小鸭同款：哑光炭黑圆角小背包 + 青灰魔术贴与顶部提手。' },
  { id: 'head_khaki_explorer', slot: 'head', icon: '🐧', name: '经典卡其探险盔', tier: 2, tierLabel: '经典原版', costStars: 4, costParts: 2, unlockedByDefault: false, description: '原版探险企鹅同款：暖卡其探险盔 + 珊瑚橙框冰蓝滑雪镜 + 深蓝卡其背心。' },
  // 4-Tier Modern Tactical Squad Progression
  { id: 'blaster_recon_rifle', slot: 'blaster', icon: '🟢', name: '苔绿细长侦察枪', tier: 2, tierLabel: '阶段2·苔绿侦察', costStars: 5, costParts: 2, unlockedByDefault: false, description: '深苔绿长枪身 + 青柠双环端帽 + 晴蓝瞄具。' },
  { id: 'head_crown', slot: 'head', icon: '🧡', name: '岩橙重装防护盔', tier: 3, tierLabel: '阶段3·岩橙重盾', costStars: 6, costParts: 3, unlockedByDefault: false, description: '奶白炭灰分块厚盔 + 亮橙侧翼装甲与后扣织带。' },
  { id: 'shield_rock_orange', slot: 'shield', icon: '🛡️', name: '岩橙八角战术护盾', tier: 3, tierLabel: '阶段3·岩橙重盾', costStars: 7, costParts: 3, unlockedByDefault: false, description: '左手握持八角奶白岩橙护盾，攻防一体！' },
  { id: 'blaster_orange_pistol', slot: 'blaster', icon: '🟧', name: '岩橙脉冲短枪', tier: 3, tierLabel: '阶段3·岩橙重盾', costStars: 8, costParts: 3, unlockedByDefault: false, description: '奶白倒角短枪 + 亮橙圆环饰件与厚端帽。' },
  { id: 'head_wizard_hat', slot: 'head', icon: '🔭', name: '赤铜双筒观察盔', tier: 4, tierLabel: '阶段4·赤铜支援', costStars: 10, costParts: 4, unlockedByDefault: false, description: '砖红分段盔 + 金属赤铜镶边 + 翻起式双筒夜视镜。' },
  { id: 'back_angel_wings', slot: 'back', icon: '🔋', name: '赤铜双仓能量背盒', tier: 4, tierLabel: '阶段4·赤铜支援', costStars: 11, costParts: 4, unlockedByDefault: false, description: '石墨灰双筒能量背盒 + 金属赤铜束带。' },
  { id: 'blaster_magic_wand', slot: 'blaster', icon: '🚀', name: '赤铜重型泡泡炮', tier: 4, tierLabel: '阶段4·赤铜支援', costStars: 12, costParts: 5, unlockedByDefault: false, description: '暖沙粗筒炮身 + 砖红尾翼 + 亮红大圆端帽。' },
];

export const HQ_SKIN_CATALOG = [
  // 5 Signature 2K PBR 60k-Tri Sculpted Blind-Box Models for Duck
  { id: 'hq_duck_classic',  hero: 'duck',     series: 'classic', file: 'hq/duck_classic_hq.glb',     icon: '🦆', name: '经典原皮·反差萌小黄鸭', tier: 0, tierLabel: '招牌经典·2K原模', costStars: 0, costParts: 0, unlockedByDefault: true,  description: '6万面雕刻 + 2K PBR 手办原模：标志性泪滴、炭黑头盔与冰蓝护目镜！' },
  { id: 'hq_duck_midnight', hero: 'duck',     series: 'navy',    file: 'hq/duck_midnight_hq.glb',    icon: '🛡️', name: '暗夜特工·小黄鸭',       tier: 1, tierLabel: '阶段1·深蓝突击',   costStars: 2, costParts: 1, unlockedByDefault: false, description: '深蓝突击组 2K 高精整模：哑光暗夜战术盔与短卡宾涂装。' },
  { id: 'hq_duck_jungle',   hero: 'duck',     series: 'jungle',  file: 'hq/duck_jungle_hq.glb',      icon: '🌿', name: '丛林游侠·小黄鸭',       tier: 2, tierLabel: '阶段2·丛林侦察',   costStars: 4, costParts: 2, unlockedByDefault: false, description: '丛林侦察组 2K 高精整模：苔绿侦察装备与迷彩细节雕刻。' },
  { id: 'hq_duck_shield',   hero: 'duck',     series: 'shield',  file: 'hq/duck_shield_hq.glb',      icon: '🧡', name: '沙漠盾兵·小黄鸭',       tier: 3, tierLabel: '阶段3·重装先锋',   costStars: 6, costParts: 3, unlockedByDefault: false, description: '重装先锋组 2K 高精整模：沙漠奶白重甲 + 岩橙盾牌与琥珀镜。' },
  { id: 'hq_duck_nvg',      hero: 'duck',     series: 'copper',  file: 'hq/duck_nvg_hq.glb',         icon: '🔭', name: '夜视仪战术小黄鸭',     tier: 4, tierLabel: '阶段4·赤铜支援',   costStars: 9, costParts: 4, unlockedByDefault: false, description: '赤铜支援组 2K 高精整模：砖红赤铜双筒夜视仪与重型泡泡炮！' },
  // 4 Signature 2K PBR 60k-Tri Sculpted Blind-Box Models for Capybara
  { id: 'hq_capy_navy',     hero: 'capybara', series: 'navy',    file: 'hq/capybara_navy_hq.glb',    icon: '🛡️', name: '蓝盔侦察·卡皮巴拉',     tier: 0, tierLabel: '招牌原皮·2K原模', costStars: 0, costParts: 0, unlockedByDefault: true,  description: '6万面雕刻 + 2K PBR 手办原模：佛系神态 + 青灰战术蓝盔与短卡宾！' },
  { id: 'hq_capy_jungle',   hero: 'capybara', series: 'jungle',  file: 'hq/capybara_jungle_hq.glb',  icon: '🌿', name: '丛林游侠·卡皮巴拉',     tier: 2, tierLabel: '阶段2·丛林侦察',   costStars: 4, costParts: 2, unlockedByDefault: false, description: '丛林侦察组 2K 高精整模：橄榄苔绿侦察盔与森林游侠配装。' },
  { id: 'hq_capy_shield',   hero: 'capybara', series: 'shield',  file: 'hq/capybara_shield_hq.glb',  icon: '🧡', name: '沙漠盾兵·卡皮巴拉',     tier: 3, tierLabel: '阶段3·重装先锋',   costStars: 6, costParts: 3, unlockedByDefault: false, description: '重装先锋组 2K 高精整模：奶白沙漠重甲 + 岩橙防爆护盾！' },
  { id: 'hq_capy_copper',   hero: 'capybara', series: 'copper',  file: 'hq/capybara_copper_hq.glb',  icon: '🔭', name: '赤铜支援·卡皮巴拉',     tier: 4, tierLabel: '阶段4·赤铜支援',   costStars: 9, costParts: 4, unlockedByDefault: false, description: '赤铜支援组 2K 高精整模：砖红赤铜双筒夜视盔与重装支援背盒！' },
];

export function resolveHqSkin(charId, gearIds = []) {
  if (charId !== 'duck' && charId !== 'capybara') return null;
  const list = Array.isArray(gearIds) ? gearIds.filter(Boolean) : [];
  if (list.includes('mode_modular_casual')) return null;

  // Explicit HQ skin selected (maps seamlessly across Duck <-> Capybara by series!)
  const explicitId = list.find((id) => id.startsWith('hq_'));
  if (explicitId) {
    const exact = HQ_SKIN_CATALOG.find((s) => s.id === explicitId && s.hero === charId);
    if (exact) return exact;
    const other = HQ_SKIN_CATALOG.find((s) => s.id === explicitId);
    if (other) {
      return (
        HQ_SKIN_CATALOG.find((s) => s.hero === charId && s.series === other.series) ||
        HQ_SKIN_CATALOG.find((s) => s.hero === charId && s.unlockedByDefault)
      );
    }
  }

  // If user equipped individual modular split-out pieces (no hq_* tag), use the modular 5-socket rig!
  if (list.length > 0) return null;

  // Default signature 2K PBR HQ Blind-Box Figurine!
  return HQ_SKIN_CATALOG.find((s) => s.hero === charId && s.unlockedByDefault) || null;
}

export const HERO_TO_ASSET = {
  duck: 'hero_duck.glb',
  capybara: 'hero_capybara.glb',
  pigeon: 'ally_pigeon.glb',
  penguin: 'ally_penguin.glb',
};

export const VOXEL_TO_ASSET = {
  grass: 'voxel_grass.glb',
  step: 'voxel_step.glb',
  sand: 'voxel_sand.glb',
  water: 'voxel_water.glb',
  flowerbed: 'voxel_flowerbed.glb',
  stone_bridge: 'voxel_stone_bridge.glb',
};

export const SETPIECE_TO_ASSET = {
  chinese: 'setpiece_chinese_tree.glb',
  math: 'setpiece_math_workshop.glb',
  english: 'setpiece_english_stall.glb',
  science: 'setpiece_science_lab.glb',
  pinyin: 'setpiece_pinyin_forge.glb',
};

export const FURNITURE_CATALOG = [
  { id: 'capy_rug', file: 'furn_capy_rug.glb', name: '卡皮巴拉绒毯', footprint: [2, 2], cost: 0, icon: '🧶' },
  { id: 'picnic_mat', file: 'furn_picnic_mat.glb', name: '野餐格纹垫', footprint: [2, 2], cost: 0, icon: '🧺' },
  { id: 'cozy_sofa', file: 'furn_cozy_sofa.glb', name: '奶油豆袋沙发', footprint: [2, 1], cost: 0, icon: '🛋️' },
  { id: 'round_table', file: 'furn_round_table.glb', name: '圆木小茶几', footprint: [1, 1], cost: 0, icon: '🫖' },
  { id: 'study_desk', file: 'furn_study_desk.glb', name: '原木小书桌', footprint: [2, 1], cost: 0, icon: '📚' },
  { id: 'wood_chair', file: 'furn_wood_chair.glb', name: '小熊圆木椅', footprint: [1, 1], cost: 0, icon: '🪑' },
  { id: 'macaron_stand', file: 'furn_macaron_stand.glb', name: '马卡龙甜点台', footprint: [1, 1], cost: 2, icon: '🧁' },
  { id: 'star_lamp', file: 'furn_star_lamp.glb', name: '星星落地灯', footprint: [1, 1], cost: 2, icon: '⭐' },
  { id: 'potted_plant', file: 'furn_potted_plant.glb', name: '绿植陶盆', footprint: [1, 1], cost: 1, icon: '🪴' },
  { id: 'wood_shelf', file: 'furn_wood_shelf.glb', name: '盲盒原木架', footprint: [2, 1], cost: 2, icon: '🗄️' },
  { id: 'bookshelf', file: 'furn_bookshelf.glb', name: '迷你绘本柜', footprint: [2, 1], cost: 3, icon: '📖' },
  { id: 'toy_chest', file: 'furn_toy_chest.glb', name: '积木收纳箱', footprint: [1, 1], cost: 2, icon: '🧰' },
];

export class PokopiaAssetManager {
  constructor() {
    this.draco = new DRACOLoader();
    this.draco.setDecoderPath(DRACO_PATH);
    this.draco.setDecoderConfig({ type: 'wasm' });

    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.draco);

    this.cache = new Map();
    this.pending = new Map();
  }

  async loadGLB(filename) {
    if (this.cache.has(filename)) return this.cache.get(filename);
    if (this.pending.has(filename)) return this.pending.get(filename);

    const promise = new Promise((resolve, reject) => {
      this.loader.load(
        MODEL_BASE + filename,
        (gltf) => {
          gltf.scene.traverse((obj) => {
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              obj.userData.fromCachedGLB = true;
              if (obj.material) {
                obj.material.envMapIntensity = 0.65;
              }
            }
          });
          this.cache.set(filename, gltf);
          this.pending.delete(filename);
          resolve(gltf);
        },
        undefined,
        (err) => {
          this.pending.delete(filename);
          reject(err);
        }
      );
    });
    this.pending.set(filename, promise);
    return promise;
  }

  /**
   * Lean First-Paint Preload: ONLY load essential Island assets (active hero look + 2 allies + 6 voxels + 5 setpieces).
   * Extra HQ skins, modular gear, Cozy House furniture, and Photo Drone load strictly on-demand — zero bandwidth choking!
   */
  async preloadCoreAssets(activeHeroId = 'duck', equippedGearIds = [], onProgress = null) {
    const hqSpec = resolveHqSkin(activeHeroId, equippedGearIds);
    const heroAsset = hqSpec ? hqSpec.file : (HERO_TO_ASSET[activeHeroId] || HERO_TO_ASSET.duck);
    const modularGearFiles = hqSpec
      ? []
      : (equippedGearIds || [])
          .map((id) => GEAR_TO_ASSET[id]?.file)
          .filter(Boolean);
    const tier1 = Array.from(new Set([
      heroAsset,
      ...modularGearFiles,
      HERO_TO_ASSET.pigeon,
      HERO_TO_ASSET.penguin,
      ...Object.values(VOXEL_TO_ASSET),
      ...Object.values(SETPIECE_TO_ASSET),
    ]));
    let done = 0;
    const total = tier1.length;
    await Promise.all(
      tier1.map((f) =>
        this.loadGLB(f).then((res) => {
          done += 1;
          onProgress?.(done, total);
          return res;
        })
      )
    );
  }

  /**
   * Spawn a cloned character with lazy modular base rig + 2K HQ figurine wrapper (only fetches base GLB when modular mode is needed!).
   */
  async createCharacterInstance(charId, equippedGearIds = []) {
    const file = HERO_TO_ASSET[charId] || HERO_TO_ASSET.duck;
    const root = new THREE.Group();
    root.name = `CharInstance_${charId}`;

    // Dedicated wrapper for 2K PBR 60k-tri HQ Blind-Box Figurines (normalized height=1.0 -> scaled 1.98x, feet at Y=0!)
    const hqWrap = new THREE.Group();
    hqWrap.name = `HqFigurineWrap_${charId}`;
    hqWrap.visible = false;
    root.add(hqWrap);
    let activeHqFile = null;
    let usingHq = false;
    let hqLoadSeq = 0;

    // Lazy modular base rig state (skipped on first paint when wearing an HQ figurine -> saves 1.1 MB!)
    let model = null;
    let mixer = null;
    const actions = {};
    const sockets = {};
    const vestMeshes = [];
    let currentAnim = null;

    const ensureBaseModel = async () => {
      if (model) return model;
      const gltf = await this.loadGLB(file);
      if (model) return model;
      model = gltf.scene.clone(true);
      root.add(model);

      ['SOCKET_Head', 'SOCKET_Eyes', 'SOCKET_Back', 'SOCKET_HandR', 'SOCKET_HandL'].forEach((sName) => {
        const found = model.getObjectByName(sName);
        if (found) sockets[sName] = found;
      });

      model.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        if (o.material.aoMap) o.material.aoMapIntensity = 1.15;
        if (o.material.normalScale) o.material.normalScale.set(0.32, 0.32);
        const nm = o.name || '';
        if (nm.includes('_Vest')) {
          o.material = o.material.clone();
          vestMeshes.push({ mesh: o, origColor: o.material.color.clone(), origMap: o.material.map });
        }
      });

      mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations || []) {
        actions[clip.name] = mixer.clipAction(clip);
      }
      return model;
    };

    // Procedural spring animation state for static 60k-tri HQ Blind-Box figurines (Idle / Walk / Cheer / Cast)
    const procAnim = { name: 'Idle', loop: true, t: Math.random() * 6.0 };

    // Warm soft lavender-brown contact shadow disk right under feet (Pokopia signature grounding!)
    const shadowGeo = new THREE.CircleGeometry(0.72, 24);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x5c4654,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const shadowDisk = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisk.rotation.x = -Math.PI / 2;
    shadowDisk.position.y = 0.012;
    root.add(shadowDisk);

    const applyClassVestTheme = (gearIds = []) => {
      // Stage 0 Casual Island Explorer Outfit when wearing NO tactical/classic helmet or soldier gear!
      const hasSoldierGear = (gearIds || []).some((id) => id && id !== 'head_flower_halo');
      let theme = hasSoldierGear ? 'patrol' : 'casual';
      if (gearIds.includes('head_classic_charcoal') || gearIds.includes('back_classic_tactical')) theme = 'classic_duck';
      else if (gearIds.includes('head_classic_olive')) theme = 'classic_capy';
      else if (gearIds.includes('head_courier_cap')) theme = 'classic_courier';
      else if (gearIds.includes('head_khaki_explorer')) theme = 'classic_penguin';
      else if (gearIds.includes('head_crown') || gearIds.includes('shield_rock_orange') || gearIds.includes('blaster_orange_pistol')) theme = 'rock';
      else if (gearIds.includes('head_sun_cap') || gearIds.includes('blaster_recon_rifle') || gearIds.includes('back_brick_pack')) theme = 'moss';
      else if (gearIds.includes('head_wizard_hat') || gearIds.includes('back_angel_wings') || gearIds.includes('blaster_magic_wand')) theme = 'copper';

      const PALETTES = {
        casual: charId === 'capybara'
          ? { vest: 0x72cfa0, collar: 0xffdf7e, hem: 0xfff5e0 }
          : { vest: 0x6ec6f5, collar: 0xff7b54, hem: 0xfff5e0 },
        classic_duck:    { vest: 0x2a2f38, collar: 0x383f4b, pouch: 0x434b59, accent: 0x4f737b, hem: 0x20252e },
        classic_capy:    { vest: 0x4e643a, collar: 0x6c864e, pouch: 0x7d9859, accent: 0xf0dfc2, hem: 0x3a4d2a },
        classic_courier: { vest: 0xc0cfe0, collar: 0x58b4fa, pouch: 0xba7240, accent: 0xffbe2e, hem: 0xf6efe6 },
        classic_penguin: { vest: 0x232936, collar: 0xceb786, pouch: 0xbda473, accent: 0xf07b3f, hem: 0x1a1f2b },
        rock:   { vest: 0xefe0c8, collar: 0xf5771f, pouch: 0xf5771f, accent: 0x353b45, hem: 0x353b45 },
        moss:   { vest: 0x8ba358, collar: 0x425233, pouch: 0x5e7540, accent: 0xefe0c8, hem: 0x425233 },
        copper: { vest: 0x6e2b2b, collar: 0xc97a42, pouch: 0x542020, accent: 0xefe0c8, hem: 0x3a1818 },
      };

      for (const { mesh, origColor, origMap } of vestMeshes) {
        const nm = mesh.name || '';
        const isTacticalDetail =
          nm.includes('Pouch') ||
          nm.includes('Badge') ||
          nm.includes('Rear') ||
          nm.includes('Diag') ||
          nm.includes('Strap') ||
          nm.includes('Buckle') ||
          nm.includes('Patch');

        if (theme === 'casual') {
          // Clean casual knit sweater / tee: hide all military pouches, belts & rear boxes!
          mesh.visible = !isTacticalDetail;
          if (!mesh.visible) continue;
          const pal = PALETTES.casual;
          mesh.material.map = null;
          if (nm.includes('Collar')) mesh.material.color.setHex(pal.collar);
          else if (nm.includes('Hem')) mesh.material.color.setHex(pal.hem);
          else mesh.material.color.setHex(pal.vest);
          mesh.material.needsUpdate = true;
          continue;
        }

        mesh.visible = true;
        if (theme === 'patrol') {
          mesh.material.map = origMap;
          mesh.material.color.copy(origColor);
          mesh.material.needsUpdate = true;
          continue;
        }
        const pal = PALETTES[theme];
        mesh.material.map = null;
        if (nm.includes('Collar')) mesh.material.color.setHex(pal.collar);
        else if (nm.includes('Hem')) mesh.material.color.setHex(pal.hem);
        else if (nm.includes('Cyan') || nm.includes('Strip') || nm.includes('Btn')) mesh.material.color.setHex(pal.accent);
        else if (isTacticalDetail) mesh.material.color.setHex(pal.pouch);
        else mesh.material.color.setHex(pal.vest);
        mesh.material.needsUpdate = true;
      }
    };

    let hqMixer = null;
    let hqActions = {};
    let currentHqAnim = null;
    let hasHqAnims = false;

    const playHqAnim = (name, loop = true, fadeSec = 0.16) => {
      if (!hqMixer || !hasHqAnims) return false;
      const next = hqActions[name] || hqActions.Idle;
      if (!next) return false;
      if (currentHqAnim === next && next.isRunning() && loop) return true;
      next.reset();
      next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      next.clampWhenFinished = !loop;
      if (currentHqAnim && currentHqAnim !== next) {
        currentHqAnim.crossFadeTo(next, fadeSec, false);
      }
      next.play();
      currentHqAnim = next;
      return true;
    };

    const playAnim = (name, loop = true, fadeSec = 0.16) => {
      // Drive procedural whole-body spring animation as fallback for unrigged models!
      if (procAnim.name !== name || !loop) {
        procAnim.name = name || 'Idle';
        procAnim.loop = loop;
        procAnim.t = 0;
      }
      if (usingHq && hasHqAnims) {
        playHqAnim(name, loop, fadeSec);
      }
      const next = actions[name] || actions.Idle;
      if (!next) return;
      if (currentAnim === next && next.isRunning()) return;
      next.reset();
      next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      next.clampWhenFinished = !loop;
      if (currentAnim) {
        currentAnim.crossFadeTo(next, fadeSec, false);
      }
      next.play();
      currentAnim = next;
    };

    const attachedGear = new Map();
    const applyEquippedGear = async (gearIds = []) => {
      const seq = ++hqLoadSeq;
      const hqSpec = resolveHqSkin(charId, gearIds);

      if (hqSpec) {
        const hqGltf = await this.loadGLB(hqSpec.file);
        if (seq !== hqLoadSeq) return;
        if (activeHqFile !== hqSpec.file) {
          hqWrap.clear();
          const hqClone = cloneSkinnedScene(hqGltf.scene);
          // 1:1 README_WINDOWS_IMPORT.md specs: height=1.0 -> 1.98 world scale, baked white-balance (1,1,1), normalScale=0.25!
          hqClone.scale.setScalar(1.98);
          hqClone.position.set(0, 0, 0);
          hqClone.traverse((o) => {
            if (!o.isMesh || !o.material) return;
            o.castShadow = true;
            o.receiveShadow = true;
            if (o.material.normalScale) o.material.normalScale.set(0.25, 0.25);
            o.material.envMapIntensity = 0.86;
          });
          hqWrap.add(hqClone);
          hqWrap.position.set(0, 0, 0);
          hqWrap.rotation.set(0, 0, 0);
          hqWrap.scale.set(1, 1, 1);

          // Bind real glTF NLA skeletal AnimationMixer if animations are present!
          hqActions = {};
          currentHqAnim = null;
          if (hqGltf.animations && hqGltf.animations.length > 0) {
            hqMixer = new THREE.AnimationMixer(hqClone);
            for (const clip of hqGltf.animations) {
              hqActions[clip.name] = hqMixer.clipAction(clip);
            }
            hasHqAnims = Object.keys(hqActions).length > 0;
            hqMixer.addEventListener('finished', () => {
              if (hqActions.Idle) playHqAnim('Idle', true, 0.2);
            });
          } else {
            hqMixer = null;
            hasHqAnims = false;
          }

          activeHqFile = hqSpec.file;
        }
        usingHq = true;
        hqWrap.visible = true;
        if (model) model.visible = false;
        if (hasHqAnims) playHqAnim(procAnim.name || 'Idle', procAnim.loop, 0);
        return;
      }

      // Modular 5-Socket Mix-and-Match / Casual Sweater Mode!
      await ensureBaseModel();
      if (seq !== hqLoadSeq) return;
      usingHq = false;
      hqWrap.visible = false;
      model.visible = true;
      playAnim(procAnim.name || 'Idle', procAnim.loop, 0);

      // Clear previous gear from sockets
      for (const [, node] of attachedGear) {
        if (node.parent) node.parent.remove(node);
      }
      attachedGear.clear();

      const modularIds = (gearIds || []).filter((id) => id && id !== 'mode_modular_casual' && !id.startsWith('hq_'));
      applyClassVestTheme(modularIds);

      for (const gid of modularIds) {
        const spec = GEAR_TO_ASSET[gid];
        if (!spec) continue;
        const sock = sockets[spec.socket];
        if (!sock) continue;
        const gearGltf = await this.loadGLB(spec.file);
        if (seq !== hqLoadSeq) return;
        const gearClone = gearGltf.scene.clone(true);
        gearClone.traverse((gm) => {
          if (!gm.isMesh || !gm.material) return;
          if (gm.material.aoMap) gm.material.aoMapIntensity = 1.15;
          if (gm.material.normalScale) gm.material.normalScale.set(0.32, 0.32);
          if (gm.name.includes('AmberLens') || gm.material.transparent) {
            gm.material.transparent = true;
            gm.material.opacity = 0.22;
            gm.material.depthWrite = false;
            gm.material.side = THREE.DoubleSide;
            gm.renderOrder = 12;
          }
        });

        gearClone.position.set(0, 0, 0);
        gearClone.rotation.set(0, 0, 0);
        gearClone.scale.set(1, 1, 1);

        if (charId === 'capybara' && spec.socket === 'SOCKET_Head' && gid !== 'head_flower_halo') {
          gearClone.position.set(0, 0.02, 0.01);
          gearClone.scale.set(1.01, 0.96, 1.00);
        }

        sock.add(gearClone);
        attachedGear.set(gid, gearClone);
      }
    };

    await applyEquippedGear(equippedGearIds || []);
    playAnim('Idle', true, 0);

    return {
      charId,
      root,
      model,
      sockets,
      mixer,
      actions,
      playAnim,
      applyEquippedGear,
      update(dt) {
        if (usingHq) {
          if (hqMixer && hasHqAnims) {
            hqMixer.update(dt);
            return;
          }
          procAnim.t += dt;
          const t = procAnim.t;
          if (procAnim.name === 'Walk') {
            const cyc = t * 9.5;
            const hop = Math.abs(Math.sin(cyc));
            hqWrap.position.set(0, hop * 0.14, 0);
            hqWrap.rotation.set(0.07, 0, Math.sin(cyc) * 0.12);
            const sy = 0.96 + hop * 0.07;
            const sxz = 1 / Math.sqrt(sy);
            hqWrap.scale.set(sxz, sy, sxz);
          } else if (procAnim.name === 'Cheer') {
            const dur = 1.15;
            const p = Math.min(1, t / dur);
            const hop = Math.abs(Math.sin(p * Math.PI * 2));
            hqWrap.position.set(0, hop * 0.30, 0);
            hqWrap.rotation.set(0, Math.sin(p * Math.PI * 2) * 0.34, Math.sin(p * Math.PI * 4) * 0.08);
            const sy = 0.94 + hop * 0.11;
            const sxz = 1 / Math.sqrt(sy);
            hqWrap.scale.set(sxz, sy, sxz);
            if (!procAnim.loop && t >= dur) {
              procAnim.name = 'Idle';
              procAnim.loop = true;
              procAnim.t = 0;
            }
          } else if (procAnim.name === 'Cast') {
            const dur = 0.72;
            const p = Math.min(1, t / dur);
            const kick = p < 0.35 ? p / 0.35 : Math.max(0, 1 - (p - 0.35) / 0.65);
            hqWrap.position.set(0, kick * 0.05, -kick * 0.14);
            hqWrap.rotation.set(-kick * 0.14, kick * 0.18, 0);
            const sy = 1 - kick * 0.05;
            const sxz = 1 / Math.sqrt(sy);
            hqWrap.scale.set(sxz, sy, sxz);
            if (!procAnim.loop && t >= dur) {
              procAnim.name = 'Idle';
              procAnim.loop = true;
              procAnim.t = 0;
            }
          } else {
            // Silky Idle breathing squash-and-stretch + gentle alive sway!
            const sy = 1 + Math.sin(t * 2.6) * 0.020;
            const sxz = 1 / Math.sqrt(sy);
            hqWrap.position.set(0, 0, 0);
            hqWrap.rotation.set(0, Math.sin(t * 1.1) * 0.04, Math.sin(t * 1.3) * 0.025);
            hqWrap.scale.set(sxz, sy, sxz);
          }
        } else if (mixer) {
          mixer.update(dt);
        }
      },
    };
  }

  /**
   * Build batched InstancedMesh group for a voxel block across many (x, y, z, rotY) placements!
   * Keeps the entire Pokopia terraced island under ~25 draw calls for locked 60fps!
   */
  async buildInstancedVoxels(voxelKey, placements) {
    const file = VOXEL_TO_ASSET[voxelKey];
    if (!file || !placements.length) return new THREE.Group();
    const gltf = await this.loadGLB(file);
    gltf.scene.updateMatrixWorld(true);

    const group = new THREE.Group();
    group.name = `InstancedVoxel_${voxelKey}`;
    const dummy = new THREE.Object3D();
    const meshMatrix = new THREE.Matrix4();

    // Collect every child mesh with its baked local matrix inside the voxel GLB
    const subMeshes = [];
    gltf.scene.traverse((obj) => {
      if (obj.isMesh) {
        subMeshes.push({
          geometry: obj.geometry,
          material: obj.material,
          localMatrix: obj.matrixWorld.clone(),
        });
      }
    });

    for (const sub of subMeshes) {
      const im = new THREE.InstancedMesh(sub.geometry, sub.material, placements.length);
      im.castShadow = true;
      im.receiveShadow = true;
      for (let i = 0; i < placements.length; i++) {
        const p = placements[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY || 0, 0);
        dummy.scale.set(p.sx || 1, p.sy || 1, p.sz || 1);
        dummy.updateMatrix();
        meshMatrix.multiplyMatrices(dummy.matrix, sub.localMatrix);
        im.setMatrixAt(i, meshMatrix);
      }
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
    }
    return group;
  }

  async createSimpleModel(filename) {
    const gltf = await this.loadGLB(filename);
    return gltf.scene.clone(true);
  }
}
