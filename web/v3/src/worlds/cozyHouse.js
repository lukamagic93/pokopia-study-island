/**
 * Pokopia V3 3D Cozy House & Picnic Lounge (M4)
 * - Warm sunlit indoor room (honey-wood floor, cream wainscot walls, sunny arched window)
 * - Grid-snapped ZERO-CLIPPING furniture placement persisted to localStorage (all 12 M1 furniture GLBs!)
 * - Free-roaming allies (Duck, Capybara, Pigeon, Penguin) hanging out & picnicking; clicking an ally makes them hop,
 *   emit 3D pink hearts, and share a fun Grade-2 mini fact!
 * - Wall wooden shelf automatically displays unlocked blind-box badges/trophies!
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FURNITURE_CATALOG } from '../engine/assetManager.js';

const HOUSE_STORAGE_KEY = 'pokopia_v3_house_layout_v1';
const HOUSE_UNLOCKS_KEY = 'pokopia_v3_house_unlocks_v1';

const STARTER_FREE_IDS = new Set([
  'capy_rug',
  'picnic_mat',
  'wood_shelf',
  'round_table',
  'wood_chair',
  'potted_plant',
  'cozy_sofa',
  'study_desk',
  'star_lamp',
  'macaron_stand',
]);

const DEFAULT_LAYOUT = [
  { id: 'wood_shelf', gx: -3, gz: -3, rot: 0 },
  { id: 'cozy_sofa', gx: 0, gz: -3, rot: 0 },
  { id: 'study_desk', gx: 3, gz: -3, rot: 0 },
  { id: 'star_lamp', gx: 4, gz: -1, rot: 0 },
  { id: 'capy_rug', gx: 0, gz: 0, rot: 0 },
  { id: 'round_table', gx: 0, gz: 0, rot: 0 },
  { id: 'picnic_mat', gx: -2, gz: 1, rot: 0 },
  { id: 'macaron_stand', gx: 2, gz: 0, rot: 0 },
  { id: 'potted_plant', gx: 4, gz: 1, rot: 0 },
];

const GRADE2_FUN_FACTS = [
  '小黄鸭冷知识：乘法其实就是“相同加数的简便运算”，3×4 就是 3 个 4 相加！',
  '卡皮巴拉冷知识：j、q、x 见到小 ü 会礼貌地摘掉两点，但依然读 ü 哦！',
  '企鹅领航员：把平纸折成波浪瓦楞形，承重能力能提升好几倍呢！',
  '信鸽邮差：英语里问“你感觉怎么样？”可以说 How are you? 哦！',
  '小秘密：磁铁只吸引铁、镍等磁性材料，不会吸木块和铝箔纸！',
  '写话小锦囊：描写小动物时，写一写它的样子和动作，句子马上活起来！',
];

const GRADE4_FUN_FACTS = [
  '小黄鸭冷知识：大数读法要从高位起，每四位分一级，万级读完加“万”字！',
  '卡皮巴拉冷知识：三位数乘两位数，先用个位去乘，再用十位去乘，最后把积相加！',
  '企鹅领航员：声音是由物体振动产生的，振动越快音调越高，振幅越大声音越响！',
  '信鸽邮差：英语里介绍房间布局常用 There is / There are 句型哦！',
  '小秘密：多音字看词义定读音，“薄雾”读 bó，“薄饼”读 báo！',
  '古诗小锦囊：读古诗先抓画面和关键词，就能读懂诗人的心情啦！',
];

function createPinkHeart() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0, 0.14, -0.22, 0.22, -0.22, 0.06);
  s.bezierCurveTo(-0.22, -0.08, 0, -0.18, 0, -0.26);
  s.bezierCurveTo(0, -0.18, 0.22, -0.08, 0.22, 0.06);
  s.bezierCurveTo(0.22, 0.22, 0, 0.14, 0, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  geo.center();
  return new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0xff7da8, emissive: 0xff4b85, emissiveIntensity: 0.45, roughness: 0.35 })
  );
}

export class CozyHouseWorld {
  constructor(engine, assets, sound, callbacks = {}) {
    this.engine = engine;
    this.assets = assets;
    this.sound = sound;
    this.callbacks = callbacks;

    this.group = new THREE.Group();
    this.group.name = 'PokopiaCozyHouse';
    this.group.visible = false;
    this.active = false;

    this.furnitureGroup = new THREE.Group();
    this.trophyGroup = new THREE.Group();
    this.group.add(this.furnitureGroup, this.trophyGroup);

    this.placedItems = this._loadLayout();
    this.historyStack = [];
    this.unlockedIds = this._loadUnlocks();
    this.selectedFurnId = null;
    this.selectedPlacedItem = null; // Currently selected existing 3D furniture in the room (for move/rotate/remove!)
    this.movingOrigin = null; // Original snapshot when relocating an existing item (restored on cancel!)
    this.editMode = 'browse'; // 'browse' | 'place' | 'move' | 'remove'
    this.placeRot = 0;

    this.allies = [];
    this.hearts = [];
    this.trophyMeshes = new Map(); // boxId -> { group, baseY, bounceTimer, box }
    this._collectedBoxes = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.factIdx = 0;
    this.controls = null;
    this._activePointers = new Set();
    this._tapState = { active: false, x: 0, y: 0, dragged: false, multi: false, button: 0 };
  }

  _loadUnlocks() {
    const base = new Set(STARTER_FREE_IDS);
    try {
      const raw = localStorage.getItem(HOUSE_UNLOCKS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) arr.forEach((id) => base.add(id));
      }
    } catch (_e) {}
    return base;
  }

  _saveUnlocks() {
    try {
      localStorage.setItem(HOUSE_UNLOCKS_KEY, JSON.stringify([...this.unlockedIds]));
    } catch (_e) {}
  }

  isFurnitureUnlocked(id) {
    return this.unlockedIds.has(id);
  }

  unlockFurniture(id) {
    this.unlockedIds.add(id);
    this._saveUnlocks();
    this.sound.playSuccess();
  }

  setEditMode(mode) {
    if (mode === 'remove') {
      this.editMode = 'remove';
      this.selectedFurnId = null;
    } else if (mode === 'place' && this.selectedFurnId) {
      this.editMode = 'place';
    } else {
      this.editMode = 'browse';
      this.selectedFurnId = null;
    }
    if (this.cursorTile) {
      this.cursorTile.visible = this.editMode !== 'browse';
      this.cursorTile.material.color.setHex(this.editMode === 'remove' ? 0xff5a52 : 0xffb324);
    }
    this.sound.playPop();
  }

  async cancelSelection() {
    // If cancelling an in-progress relocation, restore the item cleanly back to its original tile!
    if (this.editMode === 'move' && this.movingOrigin) {
      this.placedItems.push({ ...this.movingOrigin });
      this.movingOrigin = null;
      this._saveLayout();
      await this._rebuildFurnitureMeshes();
    }
    this.editMode = 'browse';
    this.selectedFurnId = null;
    this.selectedPlacedItem = null;
    if (this.cursorTile) this.cursorTile.visible = false;
    if (this.selectionRing) this.selectionRing.visible = false;
    this.sound.playPop();
  }

  selectPlacedItem(itemRef) {
    this.selectedPlacedItem = itemRef;
    this.selectedFurnId = null;
    this.editMode = 'browse';
    if (this.cursorTile) this.cursorTile.visible = false;
    if (this.selectionRing && itemRef) {
      this.selectionRing.position.set(itemRef.gx * 1.0, 0.04, itemRef.gz * 1.0);
      this.selectionRing.visible = true;
    }
    this.sound.playPop();
  }

  async startMovingSelectedPlaced() {
    if (!this.selectedPlacedItem) return false;
    const idx = this.placedItems.indexOf(this.selectedPlacedItem);
    if (idx < 0) return false;
    this._pushHistory();
    this.movingOrigin = { ...this.selectedPlacedItem };
    this.selectedFurnId = this.selectedPlacedItem.id;
    this.placeRot = this.selectedPlacedItem.rot || 0;
    this.placedItems.splice(idx, 1);
    this.selectedPlacedItem = null;
    this.editMode = 'move';
    if (this.selectionRing) this.selectionRing.visible = false;
    if (this.cursorTile) {
      this.cursorTile.visible = true;
      this.cursorTile.material.color.setHex(0x22c55e);
    }
    await this._rebuildFurnitureMeshes();
    this.sound.playPop();
    return true;
  }

  async rotateSelectedPlacedInPlace() {
    if (!this.selectedPlacedItem) return false;
    const item = this.selectedPlacedItem;
    const nextRot = ((item.rot || 0) + 1) % 4;
    const cells = this._getFootprintCells(item.id, item.gx, item.gz, nextRot);
    if (cells.some(([cx, cz]) => cx < -4 || cx > 4 || cz < -3 || cz > 3)) {
      this.sound.playSoftHint();
      return false;
    }
    this._pushHistory();
    item.rot = nextRot;
    this._saveLayout();
    await this._rebuildFurnitureMeshes();
    this.sound.playBrickSnap();
    return true;
  }

  async removeSelectedPlaced() {
    if (!this.selectedPlacedItem) return false;
    const ok = await this.removePlacedItemRef(this.selectedPlacedItem);
    this.selectedPlacedItem = null;
    if (this.selectionRing) this.selectionRing.visible = false;
    return ok;
  }

  _pushHistory() {
    this.historyStack.push(this.placedItems.map((x) => ({ ...x })));
    if (this.historyStack.length > 20) this.historyStack.shift();
  }

  canUndo() {
    return this.historyStack.length > 0;
  }

  async undo() {
    if (this.historyStack.length === 0) return false;
    this.placedItems = this.historyStack.pop();
    this._saveLayout();
    await this._rebuildFurnitureMeshes();
    this.sound.playPop();
    return true;
  }

  _loadLayout() {
    try {
      const raw = localStorage.getItem(HOUSE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_e) {}
    return DEFAULT_LAYOUT.map((x) => ({ ...x }));
  }

  _saveLayout() {
    try {
      localStorage.setItem(HOUSE_STORAGE_KEY, JSON.stringify(this.placedItems));
    } catch (_e) {}
  }

  async init() {
    this._buildRoomShell();
    this._initCameraControls();
    await this._rebuildFurnitureMeshes();
    await this._spawnHouseAllies();
    this._bindInput();
  }

  _initCameraControls() {
    this.controls = new OrbitControls(this.engine.camera, this.engine.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
    this.controls.enableZoom = true;
    this.controls.screenSpacePanning = true;
    // Keep camera in front/right open cutaway arc so back (-Z) and left (-X) walls NEVER block view!
    this.controls.minAzimuthAngle = 0.05;
    this.controls.maxAzimuthAngle = 1.50;
    this.controls.minPolarAngle = 0.36;
    this.controls.maxPolarAngle = 1.24;
    this.controls.minDistance = 6.5;
    this.controls.maxDistance = 20.0;
    this.controls.rotateSpeed = 0.72;
    this.controls.panSpeed = 0.85;
    this.controls.enabled = false;
  }

  resetCamera() {
    // Frame entire room in the upper ~68% of the screen so the bottom dock NEVER hides room furniture on tablets!
    this.engine.camera.position.set(8.6, 9.5, 11.4);
    if (this.controls) {
      this.controls.target.set(0.3, -0.35, 0.75);
      this.controls.update();
    } else {
      this.engine.setCameraTarget([8.6, 9.5, 11.4], [0.3, -0.35, 0.75]);
    }
  }

  _buildRoomShell() {
    // Warm honey-oak parquet floor with subtle crisp grid tiles so kids clearly see placement squares!
    const fc = document.createElement('canvas');
    fc.width = 512;
    fc.height = 512;
    const fctx = fc.getContext('2d');
    fctx.fillStyle = '#E8C592';
    fctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) {
      fctx.fillStyle = i % 2 === 0 ? '#E4BE87' : '#ECCB9A';
      fctx.fillRect(0, i * 64, 512, 64);
      fctx.strokeStyle = 'rgba(165, 118, 66, 0.25)';
      fctx.lineWidth = 2;
      fctx.strokeRect(0, i * 64, 512, 64);
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(5, 4);

    this.floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 0.35, 8.6),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.70 })
    );
    this.floorMesh.position.set(0, -0.175, 0);
    this.floorMesh.receiveShadow = true;
    this.group.add(this.floorMesh);

    // Subtle soft grid lines on floor so kids see exact zero-clipping snap tiles!
    const gridHelper = new THREE.GridHelper(10, 10, 0xb88952, 0xcba16e);
    gridHelper.position.y = 0.008;
    gridHelper.material.opacity = 0.42;
    gridHelper.material.transparent = true;
    this.group.add(gridHelper);

    // Cream warm back & left walls (Nintendo diorama cutaway! Materials stored for live Wallpaper Theme swap!)
    this.wallMat = new THREE.MeshStandardMaterial({ color: 0xfff5e4, roughness: 0.85 });
    this.wainscotMat = new THREE.MeshStandardMaterial({ color: 0xdca974, roughness: 0.68 });
    this._wallTexLoader = new THREE.TextureLoader();
    this._wallTexCache = new Map();

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 4.2, 0.3), this.wallMat);
    backWall.position.set(0, 2.0, -4.15);
    backWall.receiveShadow = true;
    this.group.add(backWall);

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.05, 0.34), this.wainscotMat);
    backTrim.position.set(0, 0.52, -4.13);
    this.group.add(backTrim);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.2, 8.6), this.wallMat);
    leftWall.position.set(-5.15, 2.0, 0);
    leftWall.receiveShadow = true;
    this.group.add(leftWall);

    const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.05, 8.6), this.wainscotMat);
    leftTrim.position.set(-5.13, 0.52, 0);
    this.group.add(leftTrim);

    // Sunny Pokopia sky window with clouds, wooden mullions & cozy sill on back wall!
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.72, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xc28a53, roughness: 0.58 })
    );
    winFrame.position.set(0.0, 2.55, -3.98);
    this.group.add(winFrame);

    const wc = document.createElement('canvas');
    wc.width = 256;
    wc.height = 176;
    const wctx = wc.getContext('2d');
    const skyG = wctx.createLinearGradient(0, 0, 0, 176);
    skyG.addColorStop(0, '#58BFFF');
    skyG.addColorStop(1, '#DFF5FF');
    wctx.fillStyle = skyG;
    wctx.fillRect(0, 0, 256, 176);
    wctx.fillStyle = '#FFFFFF';
    wctx.beginPath();
    wctx.arc(68, 72, 24, 0, Math.PI * 2);
    wctx.arc(92, 66, 30, 0, Math.PI * 2);
    wctx.arc(118, 74, 22, 0, Math.PI * 2);
    wctx.arc(192, 108, 20, 0, Math.PI * 2);
    wctx.arc(212, 104, 24, 0, Math.PI * 2);
    wctx.fill();
    wctx.fillStyle = '#FFE45E';
    wctx.beginPath();
    wctx.arc(208, 42, 22, 0, Math.PI * 2);
    wctx.fill();
    const winTex = new THREE.CanvasTexture(wc);
    winTex.colorSpace = THREE.SRGBColorSpace;

    const winGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.04, 1.38),
      new THREE.MeshBasicMaterial({ map: winTex })
    );
    winGlass.position.set(0.0, 2.55, -3.89);
    this.group.add(winGlass);

    // Wooden window cross mullions + cozy window sill
    const mulMat = new THREE.MeshStandardMaterial({ color: 0xfff5e4, roughness: 0.55 });
    const mulV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.42, 0.08), mulMat);
    mulV.position.set(0, 2.55, -3.87);
    const mulH = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.08, 0.08), mulMat);
    mulH.position.set(0, 2.55, -3.87);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.12, 0.32), new THREE.MeshStandardMaterial({ color: 0xd19860, roughness: 0.58 }));
    sill.position.set(0, 1.66, -3.86);
    this.group.add(mulV, mulH, sill);

    // Cute framed Pokopia pastel island painting on left wall
    const pc = document.createElement('canvas');
    pc.width = 192;
    pc.height = 144;
    const pctx = pc.getContext('2d');
    const pg = pctx.createLinearGradient(0, 0, 0, 144);
    pg.addColorStop(0, '#BCE8FF');
    pg.addColorStop(0.65, '#FFF3D1');
    pg.addColorStop(1, '#98DA72');
    pctx.fillStyle = pg;
    pctx.fillRect(0, 0, 192, 144);
    // Pastel rainbow arc
    for (const [r, col] of [[68, '#FF8BA7'], [60, '#FFD166'], [52, '#7CD992'], [44, '#70C1FF']]) {
      pctx.strokeStyle = col;
      pctx.lineWidth = 7;
      pctx.beginPath();
      pctx.arc(96, 108, r, Math.PI, 0);
      pctx.stroke();
    }
    // Cute rolling green hill & golden star
    pctx.fillStyle = '#7FD15E';
    pctx.beginPath();
    pctx.ellipse(96, 132, 90, 34, 0, 0, Math.PI * 2);
    pctx.fill();
    pctx.fillStyle = '#FFE052';
    pctx.beginPath();
    pctx.arc(154, 34, 14, 0, Math.PI * 2);
    pctx.fill();
    const picTex = new THREE.CanvasTexture(pc);
    picTex.colorSpace = THREE.SRGBColorSpace;

    const picFrame = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.15, 1.45), new THREE.MeshStandardMaterial({ color: 0xc98f55, roughness: 0.55 }));
    picFrame.position.set(-4.97, 2.52, -0.4);
    const picBg = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.92), new THREE.MeshBasicMaterial({ map: picTex }));
    picBg.rotation.y = Math.PI / 2;
    picBg.position.set(-4.91, 2.52, -0.4);
    this.group.add(picFrame, picBg);

    // Permanent Sunlit 3D Blind-Box Collector Showcase mounted prominently on right-back wall (impossible to miss!)
    this._buildBlindBoxShowcase();

    // Invisible click plane for zero-clipping grid furniture placement
    this.floorCollider = new THREE.Mesh(
      new THREE.PlaneGeometry(9.6, 7.6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.floorCollider.rotation.x = -Math.PI / 2;
    this.floorCollider.position.y = 0.02;
    this.group.add(this.floorCollider);

    // Snap highlight cursor tile
    this.cursorTile = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.48, 4),
      new THREE.MeshBasicMaterial({ color: 0xffb324, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    this.cursorTile.rotation.x = -Math.PI / 2;
    this.cursorTile.rotation.z = Math.PI / 4;
    this.cursorTile.position.set(0, 0.03, 0);
    this.cursorTile.visible = false; // Only visible while actively placing, moving, or removing!
    this.group.add(this.cursorTile);

    // Glowing emerald-gold selection ring highlighting a clicked existing furniture piece in the room!
    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.68, 28),
      new THREE.MeshBasicMaterial({ color: 0x16a35e, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.set(0, 0.04, 0);
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);
  }

  async _rebuildFurnitureMeshes() {
    while (this.furnitureGroup.children.length > 0) {
      this.furnitureGroup.remove(this.furnitureGroup.children[0]);
    }
    for (const item of this.placedItems) {
      const meta = FURNITURE_CATALOG.find((f) => f.id === item.id);
      if (!meta) continue;
      const model = await this.assets.createSimpleModel(meta.file);
      const yOff = item.id === 'round_table' ? 0.05 : 0.0;
      model.position.set(item.gx * 1.0, yOff, item.gz * 1.0);
      model.rotation.y = (item.rot || 0) * (Math.PI / 2);
      model.userData.furnItem = item;
      this.furnitureGroup.add(model);
    }
  }

  async _spawnHouseAllies() {
    const configs = [
      { id: 'duck', pos: [-2.1, 0.05, 0.65], yaw: 0.45 },
      { id: 'capybara', pos: [-1.1, 0.05, 0.95], yaw: -0.45 },
      { id: 'pigeon', pos: [1.3, 0.0, 0.15], yaw: -0.65 },
      { id: 'penguin', pos: [2.4, 0.0, -0.85], yaw: -0.55 },
    ];
    for (const c of configs) {
      const inst = await this.assets.createCharacterInstance(c.id);
      inst.root.scale.setScalar(0.54);
      inst.root.position.set(...c.pos);
      inst.root.rotation.y = c.yaw;
      inst.root.userData.houseAllyId = c.id;
      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 1.9, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.95;
      hit.userData.allyIdx = this.allies.length;
      inst.root.add(hit);
      this.group.add(inst.root);
      this.allies.push({
        id: c.id,
        inst,
        hit,
        home: new THREE.Vector3(...c.pos),
        wanderTarget: new THREE.Vector3(...c.pos),
        timer: Math.random() * 3,
      });
    }
  }

  /**
   * Live-swap Cozy House wallpaper, wainscot trim, and parquet floor colors!
   */
  applyTheme(themeMeta) {
    if (!themeMeta || !this.wallMat || !this.wainscotMat || !this.floorMesh) return;
    this.wainscotMat.color.setHex(themeMeta.wainscotColor ?? 0xdca974);
    this.wallMat.color.setHex(themeMeta.wallTint ?? 0xfff5e4);

    // Rebuild parquet floor texture with matching warm palette
    const fc = document.createElement('canvas');
    fc.width = 512;
    fc.height = 512;
    const fctx = fc.getContext('2d');
    const cA = themeMeta.floorBase || '#E8C592';
    const cB = themeMeta.floorAlt || '#ECCB9A';
    fctx.fillStyle = cA;
    fctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) {
      fctx.fillStyle = i % 2 === 0 ? cA : cB;
      fctx.fillRect(0, i * 64, 512, 64);
      fctx.strokeStyle = 'rgba(130, 96, 60, 0.22)';
      fctx.lineWidth = 2;
      fctx.strokeRect(0, i * 64, 512, 64);
    }
    const nextFloorTex = new THREE.CanvasTexture(fc);
    nextFloorTex.colorSpace = THREE.SRGBColorSpace;
    nextFloorTex.wrapS = THREE.RepeatWrapping;
    nextFloorTex.wrapT = THREE.RepeatWrapping;
    nextFloorTex.repeat.set(5, 4);
    if (this.floorMesh.material.map) this.floorMesh.material.map.dispose();
    this.floorMesh.material.map = nextFloorTex;
    this.floorMesh.material.needsUpdate = true;

    if (!themeMeta.wallTex) {
      this.wallMat.map = null;
      this.wallMat.needsUpdate = true;
      return;
    }

    const cached = this._wallTexCache.get(themeMeta.wallTex);
    if (cached) {
      this.wallMat.map = cached;
      this.wallMat.needsUpdate = true;
      return;
    }
    this._wallTexLoader.load(themeMeta.wallTex, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3.2, 1.5);
      this._wallTexCache.set(themeMeta.wallTex, tex);
      this.wallMat.map = tex;
      this.wallMat.needsUpdate = true;
    });
  }

  /**
   * Sync active hero's equipped gear so Duck/Capybara wear their exact outfit inside the Cozy House!
   */
  async syncHeroGear(activeHeroId, equippedGearIds = []) {
    const target = this.allies.find((a) => a.id === activeHeroId);
    if (target?.inst) {
      await target.inst.applyEquippedGear(equippedGearIds);
    }
  }

  _buildBlindBoxShowcase() {
    const sx = 3.15;
    const sy = 2.56;
    const sz = -3.92;
    const showcase = new THREE.Group();
    showcase.position.set(sx, sy, sz);

    // Outer honey-oak museum frame
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xd49653, roughness: 0.52 });
    const backMat = new THREE.MeshStandardMaterial({ color: 0xfff8e8, roughness: 0.8 });
    const backBoard = new THREE.Mesh(new THREE.BoxGeometry(2.96, 1.88, 0.08), backMat);
    showcase.add(backBoard);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.12, 0.16), frameMat);
    topBar.position.set(0, 0.96, 0.04);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.12, 0.24), frameMat);
    botBar.position.set(0, -0.94, 0.08);
    const midLedge = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.08, 0.24), frameMat);
    midLedge.position.set(0, -0.10, 0.08);
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.98, 0.16), frameMat);
    leftBar.position.set(-1.49, 0.01, 0.04);
    const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.98, 0.16), frameMat);
    rightBar.position.set(1.49, 0.01, 0.04);
    showcase.add(topBar, botBar, midLedge, leftBar, rightBar);

    // Cute header plaque ("✨ 盲盒手办展示柜")
    const hc = document.createElement('canvas');
    hc.width = 512;
    hc.height = 84;
    const hctx = hc.getContext('2d');
    const hg = hctx.createLinearGradient(0, 0, 512, 0);
    hg.addColorStop(0, '#FFE169');
    hg.addColorStop(1, '#FFB32C');
    hctx.fillStyle = hg;
    hctx.beginPath();
    hctx.roundRect(6, 6, 500, 72, 24);
    hctx.fill();
    hctx.lineWidth = 4;
    hctx.strokeStyle = '#C67408';
    hctx.stroke();
    hctx.fillStyle = '#4F2400';
    hctx.font = 'bold 34px "PingFang SC", "Microsoft YaHei", sans-serif';
    hctx.textAlign = 'center';
    hctx.textBaseline = 'middle';
    hctx.fillText('✨ 盲盒手办展示柜 ✨', 256, 44);
    const hTex = new THREE.CanvasTexture(hc);
    hTex.colorSpace = THREE.SRGBColorSpace;
    const headerPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.78, 0.30),
      new THREE.MeshBasicMaterial({ map: hTex, transparent: true })
    );
    headerPlaque.position.set(0, 0.78, 0.06);
    showcase.add(headerPlaque);

    this._showcaseOrigin = new THREE.Vector3(sx, sy, sz);
    this.group.add(showcase);
  }

  _makeBlindBoxCardTexture(box, onReady) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 304;
    const ctx = cv.getContext('2d');

    const drawCard = (imgEl) => {
      const rarityColors = {
        SSR: { bg: '#FFF4C2', border: '#F59E0B', pill: '#E8580E' },
        SR:  { bg: '#F4ECFF', border: '#9333EA', pill: '#7E22CE' },
        R:   { bg: '#E8F6FF', border: '#0EA5E9', pill: '#0284C7' },
      };
      const pal = rarityColors[box.rarity] || rarityColors.SSR;

      ctx.clearRect(0, 0, 256, 304);
      ctx.fillStyle = pal.bg;
      ctx.beginPath();
      ctx.roundRect(6, 6, 244, 292, 22);
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = pal.border;
      ctx.stroke();

      // Artwork frame
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(18, 18, 220, 214, 16);
      ctx.clip();
      if (imgEl) {
        ctx.drawImage(imgEl, 18, 18, 220, 214);
      } else {
        ctx.fillStyle = '#FFECC2';
        ctx.fillRect(18, 18, 220, 214);
        ctx.font = '96px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(box.icon || '🎁', 128, 126);
      }
      ctx.restore();

      // Rarity badge pill top-right
      ctx.fillStyle = pal.pill;
      ctx.beginPath();
      ctx.roundRect(166, 24, 66, 30, 14);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(box.rarity || 'SSR', 199, 40);

      // Figurine Chinese alias at bottom
      ctx.fillStyle = '#4A2600';
      ctx.font = 'bold 23px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = (box.alias || box.name || '神秘手办').slice(0, 8);
      ctx.fillText(label, 128, 266);

      tex.needsUpdate = true;
      onReady?.();
    };

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    drawCard(null);

    if (box.img) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => drawCard(img);
      img.src = box.img;
    }
    return tex;
  }

  _makeMysterySlotTexture() {
    if (this._mysteryTex) return this._mysteryTex;
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 152;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#F5E8D0';
    ctx.beginPath();
    ctx.roundRect(6, 6, 116, 140, 16);
    ctx.fill();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#D1B38A';
    ctx.stroke();
    ctx.fillStyle = '#B8956A';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 64, 72);
    ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('待解锁', 64, 124);
    this._mysteryTex = new THREE.CanvasTexture(cv);
    this._mysteryTex.colorSpace = THREE.SRGBColorSpace;
    return this._mysteryTex;
  }

  /**
   * Automatically display authentic, clickable 3D Pop-Mart blind-box figurine cards on the Cozy House Showcase!
   */
  syncBlindBoxTrophies(collectedBoxes = []) {
    while (this.trophyGroup.children.length > 0) {
      this.trophyGroup.remove(this.trophyGroup.children[0]);
    }
    this.trophyMeshes.clear();

    const list = Array.isArray(collectedBoxes) ? collectedBoxes : [];
    this._collectedBoxes = list;
    const origin = this._showcaseOrigin || new THREE.Vector3(3.15, 2.56, -3.92);

    // 8 display slots: 2 rows × 4 columns on the sunlit wall showcase!
    const colXs = [-1.02, -0.34, 0.34, 1.02];
    const rowYs = [0.27, -0.54]; // upper shelf, lower shelf

    for (let i = 0; i < 8; i++) {
      const row = Math.floor(i / 4);
      const col = i % 4;
      const px = origin.x + colXs[col];
      const py = origin.y + rowYs[row];
      const pz = origin.z + 0.14;

      const box = list[i];
      if (!box) {
        // Subtle empty mystery collector slot so kids see where future blind boxes go!
        const slotMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.50, 0.60),
          new THREE.MeshBasicMaterial({ map: this._makeMysterySlotTexture(), transparent: true, opacity: 0.72 })
        );
        slotMesh.position.set(px, py, pz - 0.05);
        this.trophyGroup.add(slotMesh);
        continue;
      }

      const cardGroup = new THREE.Group();
      cardGroup.position.set(px, py, pz);

      const rarityHex = box.rarity === 'SR' ? 0x9333ea : box.rarity === 'R' ? 0x0ea5e9 : 0xf59e0b;
      // Glowing miniature trophy pedestal
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16),
        new THREE.MeshStandardMaterial({
          color: rarityHex,
          emissive: rarityHex,
          emissiveIntensity: 0.28,
          roughness: 0.3,
        })
      );
      pedestal.position.set(0, -0.31, 0.02);
      cardGroup.add(pedestal);

      // Thick acrylic standee body + Pop-Mart artwork front face!
      const acrylicBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.66, 0.05),
        new THREE.MeshStandardMaterial({ color: 0xfff8e6, roughness: 0.35 })
      );
      cardGroup.add(acrylicBox);

      const cardTex = this._makeBlindBoxCardTexture(box);
      const frontFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.55, 0.65),
        new THREE.MeshBasicMaterial({ map: cardTex, transparent: true })
      );
      frontFace.position.z = 0.03;
      cardGroup.add(frontFace);

      // Raycast metadata for interactive tapping!
      cardGroup.traverse((child) => {
        if (child.isMesh) child.userData.blindBoxItem = box;
      });
      this.trophyGroup.add(cardGroup);
      this.trophyMeshes.set(box.id, { group: cardGroup, baseY: py, bounceTimer: 0, box });
    }
  }

  /**
   * Focus Cozy House camera directly onto the 3D Blind-Box Showcase & bounce the requested figurine!
   */
  focusOnBlindBoxShowcase(highlightBoxId = null) {
    this.engine.camera.position.set(4.4, 4.8, 3.5);
    if (this.controls) {
      this.controls.target.set(2.8, 2.2, -3.0);
      this.controls.update();
    } else {
      this.engine.setCameraTarget([4.4, 4.8, 3.5], [2.8, 2.2, -3.0]);
    }
    const targetEntry = (highlightBoxId && this.trophyMeshes.get(highlightBoxId))
      || [...this.trophyMeshes.values()][0]
      || null;
    if (targetEntry) {
      targetEntry.bounceTimer = 1.6;
      const wp = new THREE.Vector3();
      targetEntry.group.getWorldPosition(wp);
      this._spawnHearts(wp.clone().add(new THREE.Vector3(0, -0.8, 0.3)));
      this.sound.playHeart();
    }
  }

  _getFootprintCells(furnId, gx, gz, rot) {
    const meta = FURNITURE_CATALOG.find((f) => f.id === furnId);
    const [fw, fd] = meta?.footprint || [1, 1];
    const w = rot % 2 === 1 ? fd : fw;
    const d = rot % 2 === 1 ? fw : fd;
    const cells = [];
    for (let dx = 0; dx < w; dx++) {
      for (let dz = 0; dz < d; dz++) {
        cells.push([gx + dx - Math.floor((w - 1) / 2), gz + dz - Math.floor((d - 1) / 2)]);
      }
    }
    return cells;
  }

  selectFurniture(furnId) {
    if (this.editMode === 'place' && this.selectedFurnId === furnId) {
      this.cancelSelection();
      return;
    }
    this.selectedFurnId = furnId;
    this.selectedPlacedItem = null;
    this.movingOrigin = null;
    this.editMode = 'place';
    if (this.selectionRing) this.selectionRing.visible = false;
    if (this.cursorTile) {
      this.cursorTile.visible = true;
      this.cursorTile.material.color.setHex(0xffb324);
    }
    this.sound.playPop();
  }

  rotateSelected() {
    this.placeRot = (this.placeRot + 1) % 4;
    this.sound.playPop();
    return this.placeRot * 90;
  }

  async resetDefaultLayout() {
    this._pushHistory();
    this.placedItems = DEFAULT_LAYOUT.map((x) => ({ ...x }));
    this._saveLayout();
    await this._rebuildFurnitureMeshes();
    this.cancelSelection();
  }

  async removePlacedItemRef(itemRef) {
    const idx = this.placedItems.indexOf(itemRef);
    if (idx < 0) return false;
    this._pushHistory();
    this.placedItems.splice(idx, 1);
    this._saveLayout();
    await this._rebuildFurnitureMeshes();
    this.sound.playPop();
    return true;
  }

  async placeOrToggleAt(gx, gz) {
    if (this.editMode === 'browse') return { action: 'none' };
    gx = Math.max(-4, Math.min(4, Math.round(gx)));
    gz = Math.max(-3, Math.min(3, Math.round(gz)));
    const isRugOrMat = (id) => id === 'capy_rug' || id === 'picnic_mat';

    // Explicit Remove (🧹收纳) mode: click any tile occupied by a furniture piece to neatly put it away!
    if (this.editMode === 'remove') {
      const hitIdx = this.placedItems.findIndex((p) =>
        this._getFootprintCells(p.id, p.gx, p.gz, p.rot || 0).some(([cx, cz]) => cx === gx && cz === gz)
      );
      if (hitIdx >= 0) {
        this._pushHistory();
        this.placedItems.splice(hitIdx, 1);
        this._saveLayout();
        await this._rebuildFurnitureMeshes();
        this.sound.playPop();
        return { action: 'removed' };
      }
      return { action: 'none' };
    }

    if (!this.selectedFurnId) return { action: 'none' };

    // Clamp multi-tile footprint strictly inside room walls (-4..4, -3..3) -> ZERO wall clipping!
    const wantCells = this._getFootprintCells(this.selectedFurnId, gx, gz, this.placeRot);
    const outOfBounds = wantCells.some(([cx, cz]) => cx < -4 || cx > 4 || cz < -3 || cz > 3);
    if (outOfBounds) {
      this.sound.playSoftHint();
      return { action: 'oob' };
    }

    // Prevent placing solid furniture directly on top of standing characters (ZERO clipping through Pigeon/Duck/Capybara/Penguin!)
    const wantLayer = isRugOrMat(this.selectedFurnId);
    if (!wantLayer) {
      const hitsAlly = this.allies.some((a) =>
        wantCells.some(([cx, cz]) => Math.hypot(a.inst.root.position.x - cx, a.inst.root.position.z - cz) < 0.72)
      );
      if (hitsAlly) {
        this.sound.playSoftHint();
        return { action: 'ally_blocked' };
      }
    }

    // Check multi-tile overlap on the same layer (rugs share under tables; solids never overlap!)
    const overlapIdx = this.placedItems.findIndex((p) => {
      if (isRugOrMat(p.id) !== wantLayer) return false;
      const pCells = this._getFootprintCells(p.id, p.gx, p.gz, p.rot || 0);
      return pCells.some(([px, pz]) => wantCells.some(([wx, wz]) => px === wx && pz === wz));
    });

    const wasMoving = this.editMode === 'move';
    if (!wasMoving) this._pushHistory();
    const newItem = { id: this.selectedFurnId, gx, gz, rot: this.placeRot };
    if (overlapIdx >= 0) {
      if (this.placedItems[overlapIdx].id === this.selectedFurnId && this.placedItems[overlapIdx].gx === gx && this.placedItems[overlapIdx].gz === gz) {
        this.placedItems.splice(overlapIdx, 1);
      } else {
        this.placedItems[overlapIdx] = newItem;
      }
    } else {
      this.placedItems.push(newItem);
    }

    this._saveLayout();
    await this._rebuildFurnitureMeshes();
    this.sound.playBrickSnap();
    if (wasMoving) {
      // Finish moving cleanly back to Browse mode so it never spawns unwanted copies!
      this.movingOrigin = null;
      this.selectedFurnId = null;
      this.editMode = 'browse';
      this.selectedPlacedItem = newItem;
      if (this.cursorTile) this.cursorTile.visible = false;
      if (this.selectionRing) {
        this.selectionRing.position.set(newItem.gx * 1.0, 0.04, newItem.gz * 1.0);
        this.selectionRing.visible = true;
      }
      return { action: 'moved' };
    }
    return { action: 'placed' };
  }

  _spawnHearts(pos) {
    for (let i = 0; i < 4; i++) {
      const h = createPinkHeart();
      h.position.set(pos.x + (Math.random() - 0.5) * 0.5, pos.y + 1.25, pos.z + (Math.random() - 0.5) * 0.4);
      this.group.add(h);
      this.hearts.push({ mesh: h, age: 0, vy: 0.75 + Math.random() * 0.35 });
    }
  }

  _bindInput() {
    this._onPointerMove = (ev) => {
      if (!this.active) return;
      if (this._tapState.active) {
        const dist = Math.hypot(ev.clientX - this._tapState.x, ev.clientY - this._tapState.y);
        if (dist >= 8) this._tapState.dragged = true;
      }
      if (ev.target !== this.engine.canvas) return;
      const rect = this.engine.canvas.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.engine.camera);
      const hits = this.raycaster.intersectObject(this.floorCollider, false);
      if (hits.length > 0) {
        const pt = hits[0].point;
        this.cursorTile.position.set(
          Math.max(-4, Math.min(4, Math.round(pt.x))),
          0.03,
          Math.max(-3, Math.min(3, Math.round(pt.z)))
        );
      }
    };

    this._onPointerDown = async (ev) => {
      if (!this.active || ev.target !== this.engine.canvas) return;
      this._activePointers.add(ev.pointerId);
      if (this._activePointers.size > 1) {
        this._tapState.multi = true;
        this._tapState.dragged = true;
        return;
      }
      this._tapState = {
        active: true,
        x: ev.clientX,
        y: ev.clientY,
        dragged: false,
        multi: false,
        button: ev.button,
      };
    };

    this._onPointerUp = async (ev) => {
      this._activePointers.delete(ev.pointerId);
      if (!this.active || !this._tapState.active) return;
      const wasDragged = this._tapState.dragged || this._tapState.multi;
      const btn = this._tapState.button;
      this._tapState.active = false;

      if (wasDragged) return; // User dragged/pinched to orbit/pan/zoom — never mis-trigger tap!
      if (ev.target !== this.engine.canvas) return;

      // Right-click tap cleanly cancels placement/move/remove/selection!
      if (btn === 2) {
        if (this.editMode !== 'browse' || this.selectedPlacedItem) {
          await this.cancelSelection();
          this.callbacks.onModeChanged?.();
        }
        return;
      }

      const rect = this.engine.canvas.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.engine.camera);

      // 1. In Remove (🧹 收纳) mode: raycast directly against 3D furniture meshes FIRST so clicking ANY desk removes it cleanly!
      if (this.editMode === 'remove') {
        const furnHits = this.raycaster.intersectObjects(this.furnitureGroup.children, true);
        if (furnHits.length > 0) {
          let node = furnHits[0].object;
          while (node && !node.userData?.furnItem) node = node.parent;
          if (node?.userData?.furnItem) {
            const ok = await this.removePlacedItemRef(node.userData.furnItem);
            if (ok) this.callbacks.onLayoutChanged?.(this.placedItems.length, 'removed');
            return;
          }
        }
      }

      // 2. Tap a 3D Blind-Box Figurine on the wall showcase -> bounce, emit hearts & share its collectible quote!
      const trophyHits = this.raycaster.intersectObjects(this.trophyGroup.children, true);
      if (trophyHits.length > 0) {
        const box = trophyHits[0].object.userData?.blindBoxItem;
        if (box) {
          const entry = this.trophyMeshes.get(box.id);
          if (entry) entry.bounceTimer = 1.4;
          const wp = new THREE.Vector3();
          trophyHits[0].object.getWorldPosition(wp);
          this.sound.playHeart();
          this._spawnHearts(wp.clone().add(new THREE.Vector3(0, -0.8, 0.25)));
          this.callbacks.onBlindBoxTap?.(box);
          return;
        }
      }

      // 3. Tap an ally -> hop, emit 3D pink hearts & share a grade-appropriate fun fact!
      const allyHits = this.raycaster.intersectObjects(this.allies.map((a) => a.hit), false);
      if (allyHits.length > 0) {
        const idx = allyHits[0].object.userData.allyIdx;
        const a = this.allies[idx];
        a.inst.playAnim('Cheer', false);
        this.sound.playHeart();
        this._spawnHearts(a.inst.root.position);
        const facts = this.callbacks.getActiveGrade?.() === 'grade4' ? GRADE4_FUN_FACTS : GRADE2_FUN_FACTS;
        const fact = facts[this.factIdx % facts.length];
        this.factIdx += 1;
        this.callbacks.onAllyFact?.(fact);
        return;
      }

      // 3. In Browse mode: clicking ANY already-placed furniture selects it (re-clicking same item deselects it!)
      if (this.editMode === 'browse') {
        const furnHits = this.raycaster.intersectObjects(this.furnitureGroup.children, true);
        if (furnHits.length > 0) {
          let node = furnHits[0].object;
          while (node && !node.userData?.furnItem) node = node.parent;
          if (node?.userData?.furnItem) {
            if (this.selectedPlacedItem === node.userData.furnItem) {
              await this.cancelSelection();
            } else {
              this.selectPlacedItem(node.userData.furnItem);
            }
            this.callbacks.onModeChanged?.();
            return;
          }
        }
        if (this.selectedPlacedItem) {
          await this.cancelSelection();
          this.callbacks.onModeChanged?.();
        }
        return;
      }

      // 4. Tap floor grid -> snap-place, move, or grid-remove with 0 wall/ally clipping!
      const hits = this.raycaster.intersectObject(this.floorCollider, false);
      if (hits.length > 0) {
        const pt = hits[0].point;
        const res = await this.placeOrToggleAt(pt.x, pt.z);
        this.callbacks.onLayoutChanged?.(this.placedItems.length, res?.action);
      }
    };

    this._onPointerCancel = (ev) => {
      this._activePointers.delete(ev.pointerId);
      this._tapState.active = false;
    };

    this._onKeyDown = async (ev) => {
      if (!this.active) return;
      if (ev.key === 'Escape' && (this.editMode !== 'browse' || this.selectedPlacedItem)) {
        await this.cancelSelection();
        this.callbacks.onModeChanged?.();
      }
    };
    this._onContextMenu = (ev) => {
      if (this.active && ev.target === this.engine.canvas) ev.preventDefault();
    };

    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerCancel);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('contextmenu', this._onContextMenu);
  }

  activate() {
    this.active = true;
    this.group.visible = true;
    this.engine.setEnvironmentVisible(false);
    this.engine.manualCameraControl = true;
    if (this.controls) this.controls.enabled = true;
    this.resetCamera();
  }

  deactivate() {
    this.active = false;
    this.group.visible = false;
    this._activePointers.clear();
    this._tapState.active = false;
    if (this.controls) this.controls.enabled = false;
    this.engine.manualCameraControl = false;
  }

  update(dt) {
    if (!this.active) return;

    if (this.controls) {
      this.controls.update();
      this.controls.target.x = Math.max(-3.5, Math.min(3.5, this.controls.target.x));
      this.controls.target.y = Math.max(-0.8, Math.min(2.2, this.controls.target.y));
      this.controls.target.z = Math.max(-3.0, Math.min(3.0, this.controls.target.z));
    }

    // Gentle wandering / breathing of indoor companions
    for (const a of this.allies) {
      a.timer -= dt;
      if (a.timer <= 0) {
        a.timer = 2.8 + Math.random() * 3.0;
        a.wanderTarget.set(
          Math.max(-3.6, Math.min(3.6, a.home.x + (Math.random() - 0.5) * 1.4)),
          a.home.y,
          Math.max(-1.6, Math.min(2.6, a.home.z + (Math.random() - 0.5) * 1.2))
        );
      }
      const dx = a.wanderTarget.x - a.inst.root.position.x;
      const dz = a.wanderTarget.z - a.inst.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.12 && !a.inst.actions.Cheer?.isRunning()) {
        a.inst.root.position.x += (dx / d) * dt * 0.75;
        a.inst.root.position.z += (dz / d) * dt * 0.75;
        a.inst.root.rotation.y = Math.atan2(dx, dz);
        a.inst.playAnim('Walk', true, 0.2);
      } else if (!a.inst.actions.Cheer?.isRunning()) {
        a.inst.playAnim('Idle', true, 0.2);
      }
      a.inst.update(dt);
    }

    // Gentle bounce/shimmer animation on showcased 3D Blind-Box figurines!
    for (const entry of this.trophyMeshes.values()) {
      if (entry.bounceTimer > 0) {
        entry.bounceTimer = Math.max(0, entry.bounceTimer - dt);
        const hop = Math.abs(Math.sin(entry.bounceTimer * 9.5)) * 0.16;
        entry.group.position.y = entry.baseY + hop;
        const sc = 1 + Math.sin(entry.bounceTimer * 9.5) * 0.08;
        entry.group.scale.setScalar(Math.max(1, sc));
      } else {
        entry.group.position.y = entry.baseY;
        entry.group.scale.setScalar(1);
      }
    }

    // Floating 3D pink hearts
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.age += dt;
      if (h.age > 1.2) {
        this.group.remove(h.mesh);
        this.hearts.splice(i, 1);
      } else {
        h.mesh.position.y += h.vy * dt;
        h.mesh.rotation.y += dt * 2.5;
        h.mesh.scale.setScalar(1 - (h.age / 1.2) * 0.4);
      }
    }
  }
}
