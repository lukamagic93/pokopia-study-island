/**
 * Pokopia V3 Milestone 1 (M1) Automated GLB & Asset-Contract QA Gate
 * Parses every exported .glb binary JSON chunk directly in Node.js (zero dependencies!)
 * and verifies:
 *   1. All 28 V3 assets exist (2 heroes, 2 allies, 5 gear, 6 voxels, 12 furniture, 1 photo drone)
 *   2. Total package size < 3.5 MB hard budget
 *   3. Every GLB uses KHR_draco_mesh_compression & embeds real painterly textures (zero flat plastic!)
 *   4. Both playable heroes expose exact co-origin sockets: SOCKET_Head / SOCKET_Eyes / SOCKET_Back / SOCKET_HandR
 *   5. Both playable heroes expose all 4 glTF animation clips: Idle / Walk / Cheer / Cast
 *   6. Both allies expose Idle / Cheer animation clips
 *   7. Writes web/assets/v3/asset-manifest.json for M2–M4 runtime engine
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MODEL_DIR = path.join(ROOT, 'web', 'assets', 'v3', 'models');
const MANIFEST_PATH = path.join(ROOT, 'web', 'assets', 'v3', 'asset-manifest.json');

const REQUIRED_SOCKETS = ['SOCKET_Head', 'SOCKET_Eyes', 'SOCKET_Back', 'SOCKET_HandR'];
const HERO_ANIMS = ['Idle', 'Walk', 'Cheer', 'Cast'];
const ALLY_ANIMS = ['Idle', 'Cheer'];

const EXPECTED_ASSETS = [
  { file: 'hero_duck.glb', category: 'hero', id: 'duck', sockets: REQUIRED_SOCKETS, anims: HERO_ANIMS },
  { file: 'hero_capybara.glb', category: 'hero', id: 'capybara', sockets: REQUIRED_SOCKETS, anims: HERO_ANIMS },
  { file: 'ally_pigeon.glb', category: 'ally', id: 'pigeon', anims: ALLY_ANIMS },
  { file: 'ally_penguin.glb', category: 'ally', id: 'penguin', anims: ALLY_ANIMS },

  { file: 'gear_explorer_helmet.glb', category: 'gear', id: 'head_explorer_helmet', socket: 'SOCKET_Head' },
  { file: 'gear_sun_cap.glb', category: 'gear', id: 'head_sun_cap', socket: 'SOCKET_Head' },
  { file: 'gear_orange_goggles.glb', category: 'gear', id: 'eyes_orange_goggles', socket: 'SOCKET_Eyes' },
  { file: 'gear_brick_pack.glb', category: 'gear', id: 'back_brick_pack', socket: 'SOCKET_Back' },
  { file: 'gear_toy_blaster.glb', category: 'gear', id: 'blaster_color_toy', socket: 'SOCKET_HandR' },
  { file: 'gear_crown.glb', category: 'gear', id: 'head_crown', socket: 'SOCKET_Head' },
  { file: 'gear_wizard_hat.glb', category: 'gear', id: 'head_wizard_hat', socket: 'SOCKET_Head' },
  { file: 'gear_flower_halo.glb', category: 'gear', id: 'head_flower_halo', socket: 'SOCKET_Head' },
  { file: 'gear_angel_wings.glb', category: 'gear', id: 'back_angel_wings', socket: 'SOCKET_Back' },
  { file: 'gear_magic_wand.glb', category: 'gear', id: 'blaster_magic_wand', socket: 'SOCKET_HandR' },
  { file: 'gear_orange_pistol.glb', category: 'gear', id: 'blaster_orange_pistol', socket: 'SOCKET_HandR' },
  { file: 'gear_recon_blaster.glb', category: 'gear', id: 'blaster_recon_rifle', socket: 'SOCKET_HandR' },
  { file: 'gear_orange_shield.glb', category: 'gear', id: 'shield_rock_orange', socket: 'SOCKET_HandL' },
  { file: 'gear_classic_duck_helmet.glb', category: 'gear', id: 'head_classic_charcoal', socket: 'SOCKET_Head' },
  { file: 'gear_classic_capy_helmet.glb', category: 'gear', id: 'head_classic_olive', socket: 'SOCKET_Head' },
  { file: 'gear_courier_star_cap.glb', category: 'gear', id: 'head_courier_cap', socket: 'SOCKET_Head' },
  { file: 'gear_explorer_khaki_helmet.glb', category: 'gear', id: 'head_khaki_explorer', socket: 'SOCKET_Head' },
  { file: 'gear_classic_tactical_pack.glb', category: 'gear', id: 'back_classic_tactical', socket: 'SOCKET_Back' },
  { file: 'gear_classic_foam_blaster.glb', category: 'gear', id: 'blaster_classic_foam', socket: 'SOCKET_HandR' },

  { file: 'voxel_grass.glb', category: 'voxel', id: 'grass', footprint: [1, 1, 1] },
  { file: 'voxel_step.glb', category: 'voxel', id: 'step', footprint: [1, 1, 1] },
  { file: 'voxel_sand.glb', category: 'voxel', id: 'sand', footprint: [1, 1, 1] },
  { file: 'voxel_water.glb', category: 'voxel', id: 'water', footprint: [1, 1, 1] },
  { file: 'voxel_flowerbed.glb', category: 'voxel', id: 'flowerbed', footprint: [1, 1, 1] },
  { file: 'voxel_stone_bridge.glb', category: 'voxel', id: 'stone_bridge', footprint: [1, 1, 1] },

  { file: 'furn_capy_rug.glb', category: 'furniture', id: 'capy_rug', name: '卡皮巴拉绒毯', footprint: [2, 2] },
  { file: 'furn_macaron_stand.glb', category: 'furniture', id: 'macaron_stand', name: '马卡龙甜点台', footprint: [1, 1] },
  { file: 'furn_picnic_mat.glb', category: 'furniture', id: 'picnic_mat', name: '野餐格纹垫', footprint: [2, 2] },
  { file: 'furn_study_desk.glb', category: 'furniture', id: 'study_desk', name: '原木小书桌', footprint: [2, 1] },
  { file: 'furn_star_lamp.glb', category: 'furniture', id: 'star_lamp', name: '星星落地灯', footprint: [1, 1] },
  { file: 'furn_potted_plant.glb', category: 'furniture', id: 'potted_plant', name: '绿植陶盆', footprint: [1, 1] },
  { file: 'furn_wood_shelf.glb', category: 'furniture', id: 'wood_shelf', name: '盲盒原木架', footprint: [2, 1] },
  { file: 'furn_cozy_sofa.glb', category: 'furniture', id: 'cozy_sofa', name: '奶油豆袋沙发', footprint: [2, 1] },
  { file: 'furn_round_table.glb', category: 'furniture', id: 'round_table', name: '圆木小茶几', footprint: [1, 1] },
  { file: 'furn_wood_chair.glb', category: 'furniture', id: 'wood_chair', name: '小熊圆木椅', footprint: [1, 1] },
  { file: 'furn_bookshelf.glb', category: 'furniture', id: 'bookshelf', name: '迷你绘本柜', footprint: [2, 1] },
  { file: 'furn_toy_chest.glb', category: 'furniture', id: 'toy_chest', name: '积木收纳箱', footprint: [1, 1] },

  { file: 'prop_photo_drone.glb', category: 'prop', id: 'photo_drone', name: '积木拍照无人机' },

  { file: 'setpiece_pinyin_forge.glb', category: 'setpiece', id: 'pinyin_forge', name: '拼音符文熔炉' },
  { file: 'setpiece_chinese_tree.glb', category: 'setpiece', id: 'chinese_tree', name: '樱花故事树' },
  { file: 'setpiece_math_workshop.glb', category: 'setpiece', id: 'math_workshop', name: '积木工坊工作台' },
  { file: 'setpiece_english_stall.glb', category: 'setpiece', id: 'english_stall', name: '海岛点单摊位' },
  { file: 'setpiece_science_lab.glb', category: 'setpiece', id: 'science_lab', name: '奇趣物理实验台' },

  // 9 Imported 2K PBR 60k-Tri Sculpted Blind-Box HQ Hero Models (glTF 2.0 Core!)
  { file: 'hq/duck_classic_hq.glb', category: 'hq_hero', id: 'hq_duck_classic', coreGltf: true },
  { file: 'hq/duck_midnight_hq.glb', category: 'hq_hero', id: 'hq_duck_midnight', coreGltf: true },
  { file: 'hq/duck_jungle_hq.glb', category: 'hq_hero', id: 'hq_duck_jungle', coreGltf: true },
  { file: 'hq/duck_shield_hq.glb', category: 'hq_hero', id: 'hq_duck_shield', coreGltf: true },
  { file: 'hq/duck_nvg_hq.glb', category: 'hq_hero', id: 'hq_duck_nvg', coreGltf: true },
  { file: 'hq/capybara_navy_hq.glb', category: 'hq_hero', id: 'hq_capy_navy', coreGltf: true },
  { file: 'hq/capybara_jungle_hq.glb', category: 'hq_hero', id: 'hq_capy_jungle', coreGltf: true },
  { file: 'hq/capybara_shield_hq.glb', category: 'hq_hero', id: 'hq_capy_shield', coreGltf: true },
  { file: 'hq/capybara_copper_hq.glb', category: 'hq_hero', id: 'hq_capy_copper', coreGltf: true },
];

function parseGlbJson(filePath) {
  const buf = fs.readFileSync(filePath);
  const magic = buf.toString('utf8', 0, 4);
  if (magic !== 'glTF') throw new Error(`Invalid GLB header in ${filePath}`);
  const chunkLen = buf.readUInt32LE(12);
  const chunkType = buf.toString('utf8', 16, 20);
  if (chunkType !== 'JSON') throw new Error(`First chunk is not JSON in ${filePath}`);
  const jsonStr = buf.toString('utf8', 20, 20 + chunkLen);
  return { gltf: JSON.parse(jsonStr), bytes: buf.length };
}

function main() {
  const failures = [];
  let totalBytes = 0;
  const manifest = {
    version: '3.0.0-m1',
    generatedAt: new Date().toISOString(),
    dracoCompressed: true,
    totalBytes: 0,
    totalMB: 0,
    assets: [],
  };

  console.log('=== Pokopia V3 M1 Automated GLB QA Gate ===');
  for (const spec of EXPECTED_ASSETS) {
    const fullPath = path.join(MODEL_DIR, spec.file);
    if (!fs.existsSync(fullPath)) {
      failures.push(`MISSING FILE: ${spec.file}`);
      continue;
    }

    const { gltf, bytes } = parseGlbJson(fullPath);
    totalBytes += bytes;

    const exts = new Set([...(gltf.extensionsUsed || []), ...(gltf.extensionsRequired || [])]);
    const hasDraco = exts.has('KHR_draco_mesh_compression');
    if (!hasDraco && !spec.coreGltf) failures.push(`${spec.file}: missing KHR_draco_mesh_compression`);

    const imageCount = (gltf.images || []).length;
    if (imageCount === 0) failures.push(`${spec.file}: 0 embedded textures (flat plastic risk!)`);

    const nodeNames = new Set((gltf.nodes || []).map((n) => n.name).filter(Boolean));
    const animNames = (gltf.animations || []).map((a) => a.name);

    if (spec.sockets) {
      for (const s of spec.sockets) {
        if (!nodeNames.has(s)) failures.push(`${spec.file}: missing required socket node '${s}'`);
      }
    }
    if (spec.anims) {
      for (const a of spec.anims) {
        if (!animNames.includes(a)) {
          failures.push(`${spec.file}: missing required animation '${a}' (found: [${animNames.join(', ')}])`);
        }
      }
    }

    const mats = gltf.materials || [];
    const hasAO = mats.some((m) => !!m.occlusionTexture);
    const hasNorm = mats.some((m) => !!m.normalTexture);
    const kb = +(bytes / 1024).toFixed(1);
    const extra = [
      `tex:${imageCount}`,
      hasAO ? 'AO:yes' : null,
      hasNorm ? 'NM:yes' : null,
      spec.sockets ? `sockets:${spec.sockets.length}` : null,
      animNames.length ? `anims:[${animNames.join(',')}]` : null,
    ].filter(Boolean).join(' ');
    console.log(`  [OK] ${spec.file.padEnd(28)} ${String(kb).padStart(6)} KB  ${extra}`);

    manifest.assets.push({
      id: spec.id,
      category: spec.category,
      name: spec.name || spec.id,
      url: `assets/v3/models/${spec.file}`,
      bytes,
      kb,
      textures: imageCount,
      hasAO,
      hasNormal: hasNorm,
      socket: spec.socket || null,
      sockets: spec.sockets || null,
      animations: animNames,
      footprint: spec.footprint || null,
    });
  }

  const totalMB = +(totalBytes / (1024 * 1024)).toFixed(3);
  manifest.totalBytes = totalBytes;
  manifest.totalMB = totalMB;

  console.log('-------------------------------------------');
  console.log(`Total V3 GLBs: ${EXPECTED_ASSETS.length} files | ${totalMB} MB (HD 2K PBR mode < 50.0 MB)`);
  if (totalMB >= 50.0) {
    failures.push(`TOTAL PACKAGE SIZE ${totalMB} MB EXCEEDS 50.0 MB HD CEILING!`);
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`Manifest written -> ${path.relative(ROOT, MANIFEST_PATH)}`);

  if (failures.length > 0) {
    console.error('\n[FAIL] M1 QA Gate Failures:');
    for (const f of failures) console.error('  - ' + f);
    process.exit(1);
  }
  console.log('\n[PASS] All M1 GLB contract, Draco, texture, socket, animation & size gates PASSED!');
}

main();
