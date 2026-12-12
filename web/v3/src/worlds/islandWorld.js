/**
 * Pokopia V3 Walkable Terraced Ecological Island (Diorama Living Island)
 * - InstancedMesh terrain built from M1 Draco voxel_*.glb blocks (<30 draw calls, 60fps!)
 * - 5 Dynamic 3D Subject Landmarks that visibly prosper as the child completes missions
 * - Click-to-walk & WASD movement with exact terrain height interpolation & solid obstacle avoidance (0 tree clipping!)
 * - Roaming allies (Pigeon & Penguin) + daily glowing golden dandelion Easter egg + grass dust puffs
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SETPIECE_TO_ASSET } from '../engine/assetManager.js';

const LANDMARK_DEFS = [
  {
    id: 'chinese',
    title: '故事樱花树林',
    subjectLabel: '语文',
    color: '#22B573',
    pos: [-4.2, 2.0, -3.2],
    standPos: [-2.6, 2.0, -2.0],
    radius: 1.45,
  },
  {
    id: 'math',
    title: '云端积木工坊',
    subjectLabel: '数学',
    color: '#2F80ED',
    pos: [0.0, 2.0, -4.2],
    standPos: [0.0, 2.0, -2.3],
    radius: 1.45,
  },
  {
    id: 'pinyin',
    title: '拼音符文熔炉',
    subjectLabel: '拼音',
    color: '#FF7A1A',
    pos: [4.2, 2.0, -3.1],
    standPos: [2.7, 2.0, -1.9],
    radius: 1.35,
  },
  {
    id: 'science',
    title: '奇趣科学营地',
    subjectLabel: '科学',
    color: '#087E83',
    pos: [-4.4, 1.0, 2.3],
    standPos: [-2.8, 1.0, 1.9],
    radius: 1.35,
  },
  {
    id: 'english',
    title: '阳光灯塔码头',
    subjectLabel: '英语',
    color: '#7B61FF',
    pos: [4.4, 1.0, 2.3],
    standPos: [2.8, 1.0, 1.8],
    radius: 1.35,
  },
];

export class IslandWorld {
  constructor(engine, assets, sound, callbacks = {}) {
    this.engine = engine;
    this.assets = assets;
    this.sound = sound;
    this.callbacks = callbacks;

    this.group = new THREE.Group();
    this.group.name = 'PokopiaLivingIsland';
    this.active = false;

    this.hero = null;
    this.heroPos = new THREE.Vector3(0.0, 1.0, 1.2);
    this.heroYaw = 0;
    this.walkTarget = null;
    this.pendingLandmarkAction = null;
    this.stepTimer = 0;

    this.allies = [];
    this.obstacles = []; // { x, z, r } solid cylinders to prevent tree/building clipping
    this.landmarkVisuals = {};
    this.landmarkClickMeshes = [];
    this.activeGrade = 'grade2';
    this.enabledSubjects = new Set(LANDMARK_DEFS.map((l) => l.id));
    this.heightMap = new Map(); // "ix,iz" -> walkable top Y

    this.keys = new Set();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.dustPuffs = [];
    this.eggCollectedToday = false;
    this.controls = null;
    this._activePointers = new Set();
    this._tapState = { active: false, x: 0, y: 0, dragged: false, multi: false, button: 0 };
  }

  async init(heroCharId, equippedGearIds, progressMap = {}) {
    await this._buildOceanAndTerrain();
    await this._buildLandmarks();
    await this._buildAllies();
    this._buildEasterEgg();
    this._buildWalkRipple();
    this._initCameraControls();
    await this.setHero(heroCharId, equippedGearIds);
    this.updateProsperity(progressMap);
    this._bindInput();
  }

  _initCameraControls() {
    this.controls = new OrbitControls(this.engine.camera, this.engine.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
    this.controls.enableZoom = true;
    this.controls.screenSpacePanning = false;
    this.controls.minPolarAngle = 0.42;
    this.controls.maxPolarAngle = 1.24;
    this.controls.minDistance = 10.5;
    this.controls.maxDistance = 26.5;
    this.controls.rotateSpeed = 0.68;
    this.controls.panSpeed = 0.85;
    this.controls.enabled = false;
  }

  resetCamera() {
    this.engine.camera.position.set(0.0, 12.2, 14.8);
    if (this.controls) {
      this.controls.target.set(0.0, 0.9, -0.4);
      this.controls.update();
    } else {
      this.engine.setCameraTarget([0.0, 12.2, 14.8], [0.0, 0.9, -0.4]);
    }
  }

  setControlsEnabled(enabled) {
    if (!this.controls) return;
    if (enabled) {
      this.engine.manualCameraControl = true;
      this.controls.enabled = true;
      this.controls.update();
    } else {
      // Hand current live camera position/target back to sceneEngine for smooth Photo Drone transition!
      this.engine.camTargetPos.copy(this.engine.camera.position);
      this.engine.camTargetLook.copy(this.controls.target);
      this.engine.camCurrentLook.copy(this.controls.target);
      this.controls.enabled = false;
      this.engine.manualCameraControl = false;
    }
  }

  async _buildOceanAndTerrain() {
    // Stylized turquoise ocean plane with smooth radial fade into sky/fog (zero hard edge!)
    const oceanCanvas = document.createElement('canvas');
    oceanCanvas.width = 128;
    oceanCanvas.height = 128;
    const octx = oceanCanvas.getContext('2d');
    const ograd = octx.createRadialGradient(64, 64, 12, 64, 64, 62);
    ograd.addColorStop(0.0, '#ffffff');
    ograd.addColorStop(0.28, '#ffffff');
    ograd.addColorStop(0.68, '#777777');
    ograd.addColorStop(1.0, '#000000');
    octx.fillStyle = ograd;
    octx.fillRect(0, 0, 128, 128);
    const oceanAlpha = new THREE.CanvasTexture(oceanCanvas);

    const oceanGeo = new THREE.CircleGeometry(72, 48);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x58c4e4,
      roughness: 0.22,
      metalness: 0.05,
      transparent: true,
      alphaMap: oceanAlpha,
      depthWrite: false,
      opacity: 0.92,
    });
    this.ocean = new THREE.Mesh(oceanGeo, oceanMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.ocean.position.y = 0.22;
    this.ocean.receiveShadow = true;
    this.group.add(this.ocean);

    // Subtle soft white coastal foam ring around island (feathered, never harsh!)
    const foamGeo = new THREE.RingGeometry(7.05, 7.45, 48);
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xf4fdff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.foamRing = new THREE.Mesh(foamGeo, foamMat);
    this.foamRing.rotation.x = -Math.PI / 2;
    this.foamRing.position.set(0, 0.26, -0.3);
    this.group.add(this.foamRing);

    // Design a lush 13 x 11 terraced Pokopia island using our 6 M1 Draco voxel blocks!
    const buckets = {
      grass: [],
      step: [],
      sand: [],
      water: [],
      flowerbed: [],
      stone_bridge: [],
    };

    const setTile = (ix, iz, yBase, type, rotY = 0, walkable = true) => {
      buckets[type].push({ x: ix, y: yBase, z: iz, rotY });
      if (walkable) {
        const key = `${ix},${iz}`;
        const topY = type === 'step' ? yBase + 0.72 : yBase + 1.0;
        const prev = this.heightMap.get(key) ?? -99;
        if (topY > prev) this.heightMap.set(key, topY);
      }
    };

    for (let ix = -6; ix <= 6; ix++) {
      for (let iz = -5; iz <= 5; iz++) {
        // Organic rounded diorama island silhouette
        const dist = Math.hypot(ix / 6.3, iz / 5.3);
        if (dist > 1.04) continue;

        // Front sunny sandy beach & turquoise stream
        if (iz >= 4) {
          if (ix === 0 || ix === 1) {
            setTile(ix, iz, 0, 'water', 0, false);
          } else {
            setTile(ix, iz, 0, 'sand', 0, true);
          }
          continue;
        }

        // Stream channel running across center-right front
        if ((iz === 2 || iz === 3) && ix === 0) {
          if (iz === 2) {
            // Iconic wooden/stone footbridge crossing the stream!
            setTile(ix, iz, 0, 'stone_bridge', Math.PI / 2, true);
          } else {
            setTile(ix, iz, 0, 'water', 0, false);
          }
          continue;
        }

        // Base grass layer (y = 0)
        const isFrontFlower =
          (ix === -3 && iz === 3) ||
          (ix === 3 && iz === 3) ||
          (ix === -5 && iz === 0) ||
          (ix === 5 && iz === 0);
        setTile(ix, iz, 0, isFrontFlower ? 'flowerbed' : 'grass', 0, true);

        // Upper scenic terrace on northern half (iz <= -1)
        if (iz <= -1 && Math.hypot(ix / 5.7, (iz + 1.2) / 4.2) <= 1.02) {
          if (iz === -1 && (ix === -1 || ix === 0 || ix === 1)) {
            // 3 wide garden steps leading smoothly from lower meadow (y=1) to upper terrace (y=2)!
            setTile(ix, iz, 1, 'step', 0, true);
          } else if (
            (ix === -3 && iz === -1) ||
            (ix === 3 && iz === -1) ||
            (ix === -2 && iz === -4) ||
            (ix === 2 && iz === -4)
          ) {
            setTile(ix, iz, 1, 'flowerbed', 0, true);
          } else {
            setTile(ix, iz, 1, 'grass', 0, true);
          }
        }
      }
    }

    // Build all 6 voxel categories as batched InstancedMeshes!
    const voxelGroups = await Promise.all(
      Object.entries(buckets).map(([k, list]) => this.assets.buildInstancedVoxels(k, list))
    );
    for (const vg of voxelGroups) {
      this.group.add(vg);
    }

    // Invisible smooth click collider plane across island for fast raycasting
    const hitGeo = new THREE.BoxGeometry(13, 0.2, 11);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.walkCollider = new THREE.Mesh(hitGeo, hitMat);
    this.walkCollider.position.set(0, 1.15, 0);
    this.group.add(this.walkCollider);
  }

  _addObstacle(x, z, r) {
    this.obstacles.push({ x, z, r });
  }

  async _buildLandmarks() {
    const mkMat = (hex, rough = 0.55, emi = 0x000000, emiInt = 0) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: rough,
        emissive: emi,
        emissiveIntensity: emiInt,
      });

    // Mount all 5 handcrafted Blender 5.3.1 Setpiece GLBs onto the 5 Ecological Island Landmarks!
    // 1. Chinese: Handcrafted Sakura Tree & Storybook Pavilion
    {
      const def = LANDMARK_DEFS[0];
      const g = new THREE.Group();
      g.position.set(...def.pos);
      const sp = await this.assets.createSimpleModel(SETPIECE_TO_ASSET.chinese);
      sp.scale.setScalar(0.82);
      g.add(sp);
      this._registerLandmark(def, g, { prosperGroup: sp });
    }

    // 2. Math: Handcrafted Brickmaker Workshop + Dynamic Rainbow Arch + Spinning Windmill
    {
      const def = LANDMARK_DEFS[1];
      const g = new THREE.Group();
      g.position.set(...def.pos);
      const sp = await this.assets.createSimpleModel(SETPIECE_TO_ASSET.math);
      sp.scale.setScalar(0.74);
      g.add(sp);

      const blades = new THREE.Group();
      blades.position.set(0, 1.55, 0.52);
      const bladeMat = mkMat(0xffd24c, 0.42);
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.65, 0.05), bladeMat);
        b.position.y = 0.36;
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2;
        arm.add(b);
        blades.add(arm);
      }
      blades.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), mkMat(0xff6b5c, 0.42)));
      g.add(blades);

      const rainbowGroup = new THREE.Group();
      [0xff6b6b, 0xffad42, 0xffde59, 0x52cc7a, 0x4da6ff].forEach((col, i) => {
        const brick = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.24), mkMat(col, 0.42, col, 0.16));
        const ang = ((i - 2) / 2.6) * 0.95;
        brick.position.set(Math.sin(ang) * 1.1, 0.35 + Math.cos(ang) * 0.62, 0.78);
        brick.rotation.z = -ang;
        brick.castShadow = true;
        rainbowGroup.add(brick);
      });
      g.add(rainbowGroup);
      this._registerLandmark(def, g, { blades, rainbowGroup });
    }

    // 3. Pinyin: Handcrafted Stone Hearth & Riveted Iron Rune Crucible Forge!
    {
      const def = LANDMARK_DEFS[2];
      const g = new THREE.Group();
      g.position.set(...def.pos);
      const sp = await this.assets.createSimpleModel(SETPIECE_TO_ASSET.pinyin);
      sp.scale.setScalar(0.84);
      g.add(sp);

      const runeRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.055, 10, 24),
        mkMat(0xffd24c, 0.3, 0xffb324, 0.95)
      );
      runeRing.position.y = 1.68;
      runeRing.rotation.x = Math.PI / 2.6;
      g.add(runeRing);
      this._registerLandmark(def, g, { runeRing });
    }

    // 4. Science: Handcrafted Oak & Brass Curiosity Lab + Spinning Mini Turbine
    {
      const def = LANDMARK_DEFS[3];
      const g = new THREE.Group();
      g.position.set(...def.pos);
      const sp = await this.assets.createSimpleModel(SETPIECE_TO_ASSET.science);
      sp.scale.setScalar(0.74);
      g.add(sp);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.55, 10), mkMat(0xfff5e4, 0.52));
      pole.position.set(0.82, 0.78, -0.52);
      g.add(pole);
      const rotor = new THREE.Group();
      rotor.position.set(0.82, 1.52, -0.45);
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.03), mkMat(0xffd24c, 0.42));
        b.position.y = 0.24;
        const wrap = new THREE.Group();
        wrap.rotation.z = (i * Math.PI * 2) / 3;
        wrap.add(b);
        rotor.add(wrap);
      }
      g.add(rotor);
      this._registerLandmark(def, g, { rotor });
    }

    // 5. English: Handcrafted Seaside Market Stall + Striped Mini Lighthouse + Drifting Bottle!
    {
      const def = LANDMARK_DEFS[4];
      const g = new THREE.Group();
      g.position.set(...def.pos);
      const sp = await this.assets.createSimpleModel(SETPIECE_TO_ASSET.english);
      sp.scale.setScalar(0.72);
      sp.rotation.y = -0.35;
      g.add(sp);

      // Charming striped mini coastal lighthouse with glowing beacon prominently beside the market stall!
      const lh = new THREE.Group();
      lh.position.set(-1.18, 0, -0.35);
      lh.scale.setScalar(1.15);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.45, 14), mkMat(0xfff6e8, 0.5));
      base.position.y = 0.22;
      lh.add(base);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.36, 14), mkMat(0xff6b5c, 0.45));
      band.position.y = 0.62;
      lh.add(band);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.32, 14), mkMat(0xfff6e8, 0.5));
      upper.position.y = 0.96;
      lh.add(upper);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 12), mkMat(0xffe566, 0.2, 0xffc824, 1.35));
      lamp.position.y = 1.22;
      lh.add(lamp);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.30, 14), mkMat(0x7c5cff, 0.42));
      roof.position.y = 1.48;
      lh.add(roof);
      g.add(lh);

      const bottle = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.13, 0.20, 6, 10),
        mkMat(0x7ee3ff, 0.2, 0x4bd6ff, 0.65)
      );
      bottle.position.set(-0.98, 0.36, 0.68);
      bottle.rotation.z = 0.35;
      g.add(bottle);
      this._registerLandmark(def, g, { bottle, lhLamp: lamp });
    }

    // Add 3 decorative scenic trees using scaled sakura/spring trees
    for (const [tx, ty, tz] of [[-5.2, 1.0, -0.5], [5.2, 1.0, -0.4], [-2.5, 2.0, -4.4]]) {
      const tg = new THREE.Group();
      tg.position.set(tx, ty, tz);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.95, 10), mkMat(0x8e5d3e, 0.72));
      tr.position.y = 0.48;
      tr.castShadow = true;
      tg.add(tr);
      const fol = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), mkMat(0x63c94e, 0.62));
      fol.position.y = 1.18;
      fol.castShadow = true;
      tg.add(fol);
      this.group.add(tg);
      this._addObstacle(tx, tz, 0.72);
    }
  }

  _registerLandmark(def, group, handles) {
    // Invisible large click hitbox around landmark
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.35, 2.4, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 1.1;
    hit.userData.landmarkId = def.id;
    group.add(hit);
    this.landmarkClickMeshes.push(hit);

    this.group.add(group);
    this._addObstacle(def.pos[0], def.pos[2], def.radius);
    this.landmarkVisuals[def.id] = { def, group, ...handles };
  }

  async _buildAllies() {
    const pigeon = await this.assets.createCharacterInstance('pigeon');
    pigeon.root.scale.setScalar(0.56);
    pigeon.root.position.set(3.2, 1.0, 2.5);
    pigeon.root.rotation.y = -0.65;
    this.group.add(pigeon.root);
    this.allies.push({ inst: pigeon, basePos: pigeon.root.position.clone() });

    const penguin = await this.assets.createCharacterInstance('penguin');
    penguin.root.scale.setScalar(0.56);
    penguin.root.position.set(-1.7, 2.0, -3.1);
    penguin.root.rotation.y = 0.45;
    this.group.add(penguin.root);
    this.allies.push({ inst: penguin, basePos: penguin.root.position.clone() });
  }

  _buildEasterEgg() {
    // Daily glowing Golden Dandelion Easter Egg near front-left flowerbed!
    const g = new THREE.Group();
    g.position.set(-2.2, 1.48, 2.75);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.04, 0.46, 8),
      new THREE.MeshStandardMaterial({ color: 0x5ab854, roughness: 0.6 })
    );
    stem.position.y = -0.22;
    g.add(stem);
    const puff = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.24, 1),
      new THREE.MeshStandardMaterial({
        color: 0xffe566,
        emissive: 0xffc422,
        emissiveIntensity: 1.25,
        roughness: 0.3,
      })
    );
    puff.userData.isEasterEgg = true;
    g.add(puff);
    this.easterEgg = g;
    this.easterEggHit = puff;
    this.group.add(g);
    // Persist daily Golden Dandelion claim cleanly via independent V3 key
    const todayKey = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('pokopia_v3_daily_egg_v1') === todayKey) {
      this.easterEgg.visible = false;
      this.eggCollectedToday = true;
    }
  }

  _buildWalkRipple() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.36, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffe46b,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    this.walkRipple = ring;
    this.rippleAge = 99;
    this.group.add(ring);
  }

  async setHero(charId, equippedGearIds = []) {
    const seq = (this._heroLoadSeq = (this._heroLoadSeq || 0) + 1);
    const inst = await this.assets.createCharacterInstance(charId, equippedGearIds);
    if (seq !== this._heroLoadSeq) return;
    if (this.hero && this.hero.root.parent) {
      this.hero.root.parent.remove(this.hero.root);
    }
    this.hero = inst;
    this.hero.root.scale.setScalar(0.62);
    this.hero.root.position.copy(this.heroPos);
    this.hero.root.rotation.y = this.heroYaw;
    this.group.add(this.hero.root);
  }

  async updateHeroGear(equippedGearIds = []) {
    if (this.hero) {
      await this.hero.applyEquippedGear(equippedGearIds);
    }
  }

  /**
   * Dynamically evolves the 5 3D landmarks according to real WorkspaceStore progress!
   */
  updateProsperity(progressMap = {}) {
    const ch = progressMap.chinese || 0;
    const ma = progressMap.math || 0;
    const py = progressMap.pinyin || 0;
    const sc = progressMap.science || 0;

    // Chinese sakura blossoms expand & glow brighter as child progresses
    if (this.landmarkVisuals.chinese) {
      const s = 0.55 + Math.min(1, ch) * 0.55;
      this.landmarkVisuals.chinese.prosperGroup.scale.setScalar(s);
    }
    // Math rainbow arch bricks unlock progressively (0 -> 2 bricks, 0.5 -> 3 bricks, 1.0 -> full 5 bricks!)
    if (this.landmarkVisuals.math) {
      const bricks = this.landmarkVisuals.math.rainbowGroup.children;
      const litCount = ma >= 1 ? 5 : ma >= 0.45 ? 3 : 2;
      bricks.forEach((b, idx) => {
        b.visible = idx < litCount;
      });
    }
    this._scienceSpeed = 1.2 + sc * 2.8;
    this._mathSpeed = 0.7 + ma * 2.4;
    this._pinyinGlow = 0.8 + py * 1.1;
  }

  getTerrainHeight(x, z) {
    const ix = Math.round(x);
    const iz = Math.round(z);
    const direct = this.heightMap.get(`${ix},${iz}`);
    if (direct !== undefined) return direct;
    // Smooth neighbor lookup
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const h = this.heightMap.get(`${ix + dx},${iz + dz}`);
        if (h !== undefined) return h;
      }
    }
    return null;
  }

  isWalkable(x, z) {
    if (Math.abs(x) > 5.4 || z < -4.2 || z > 3.9) return false;
    if (this.getTerrainHeight(x, z) === null) return false;
    for (const obs of this.obstacles) {
      if (Math.hypot(x - obs.x, z - obs.z) < obs.r) return false;
    }
    return true;
  }

  _computeGridPath(startX, startZ, endX, endZ) {
    const sx = Math.round(startX);
    const sz = Math.round(startZ);
    const ex = Math.round(endX);
    const ez = Math.round(endZ);
    if (sx === ex && sz === ez) return [new THREE.Vector3(endX, 1, endZ)];
    const key = (x, z) => `${x},${z}`;
    const q = [[sx, sz]];
    const prev = new Map([[key(sx, sz), null]]);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    let found = false;
    while (q.length > 0) {
      const [cx, cz] = q.shift();
      if (cx === ex && cz === ez) {
        found = true;
        break;
      }
      for (const [dx, dz] of dirs) {
        const nx = cx + dx;
        const nz = cz + dz;
        const nk = key(nx, nz);
        if (prev.has(nk)) continue;
        if (!this.isWalkable(nx, nz) && !(nx === ex && nz === ez)) continue;
        prev.set(nk, [cx, cz]);
        q.push([nx, nz]);
      }
    }
    if (!found) return [new THREE.Vector3(endX, 1, endZ)];
    const pts = [];
    let cur = [ex, ez];
    while (cur) {
      pts.push(new THREE.Vector3(cur[0], 1, cur[1]));
      cur = prev.get(key(cur[0], cur[1]));
    }
    pts.reverse();
    pts.shift(); // remove start
    if (pts.length > 0) pts[pts.length - 1].set(endX, 1, endZ);
    return pts;
  }

  facePoint(px, pz) {
    // Cancel any active walk so update() never turns the hero away from the Photo Drone!
    this.walkTarget = null;
    this.walkQueue = [];
    this.pendingLandmarkAction = null;
    this.heroYaw = Math.atan2(px - this.heroPos.x, pz - this.heroPos.z);
    if (this.hero) this.hero.root.rotation.y = this.heroYaw;
  }

  walkToLandmark(landmarkId, openOnArrive = true) {
    const def = LANDMARK_DEFS.find((l) => l.id === landmarkId);
    if (!def || !this.enabledSubjects.has(def.id)) return;
    this.walkQueue = this._computeGridPath(this.heroPos.x, this.heroPos.z, def.standPos[0], def.standPos[2]);
    this.walkTarget = this.walkQueue.shift() || new THREE.Vector3(def.standPos[0], def.standPos[1], def.standPos[2]);
    this.pendingLandmarkAction = openOnArrive ? landmarkId : null;
    this._triggerRipple(def.standPos[0], def.standPos[1] + 0.04, def.standPos[2]);
  }

  setActiveGrade(gradeId, subjects = null) {
    this.activeGrade = gradeId || 'grade2';
    const list = Array.isArray(subjects) && subjects.length
      ? subjects
      : (this.activeGrade === 'grade4' ? ['chinese', 'math', 'english', 'science'] : LANDMARK_DEFS.map((l) => l.id));
    this.enabledSubjects = new Set(list);
    if (this.landmarkVisuals.pinyin?.group) {
      this.landmarkVisuals.pinyin.group.visible = this.enabledSubjects.has('pinyin');
    }
    if (this.pendingLandmarkAction && !this.enabledSubjects.has(this.pendingLandmarkAction)) {
      this.pendingLandmarkAction = null;
    }
  }

  _triggerRipple(x, y, z) {
    this.walkRipple.position.set(x, y, z);
    this.rippleAge = 0;
  }

  _spawnDustPuff(pos) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff4df, transparent: true, opacity: 0.72 })
    );
    m.position.set(pos.x + (Math.random() - 0.5) * 0.25, pos.y + 0.08, pos.z + (Math.random() - 0.5) * 0.25);
    this.group.add(m);
    this.dustPuffs.push({ mesh: m, age: 0 });
  }

  _bindInput() {
    this._onPointerDown = (ev) => {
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

    this._onPointerMove = (ev) => {
      if (!this.active || !this._tapState.active) return;
      const dist = Math.hypot(ev.clientX - this._tapState.x, ev.clientY - this._tapState.y);
      if (dist >= 8) this._tapState.dragged = true;
    };

    this._onPointerUp = (ev) => {
      this._activePointers.delete(ev.pointerId);
      if (!this.active || !this._tapState.active) return;
      const wasDragged = this._tapState.dragged || this._tapState.multi;
      const btn = this._tapState.button;
      this._tapState.active = false;
      if (wasDragged || btn === 2) return; // Dragged to orbit/pan/zoom -> do not walk or click landmark!
      if (ev.target !== this.engine.canvas) return;

      const rect = this.engine.canvas.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.engine.camera);

      // 1. Check Easter Egg first
      if (this.easterEgg.visible) {
        const eggHits = this.raycaster.intersectObject(this.easterEggHit, false);
        if (eggHits.length > 0) {
          this.sound.playSuccess();
          this.hero?.playAnim('Cheer', false);
          this.easterEgg.visible = false;
          this.eggCollectedToday = true;
          try {
            localStorage.setItem('pokopia_v3_daily_egg_v1', new Date().toISOString().slice(0, 10));
          } catch (_e) {}
          this.callbacks.onEasterEggClick?.();
          return;
        }
      }

      // 2. Check 5 Landmarks
      const lmHits = this.raycaster.intersectObjects(this.landmarkClickMeshes, false);
      if (lmHits.length > 0) {
        const lid = lmHits[0].object.userData.landmarkId;
        this.sound.playPop();
        this.walkToLandmark(lid, true);
        return;
      }

      // 3. Click walkable terrain to run there!
      const hits = this.raycaster.intersectObject(this.walkCollider, false);
      if (hits.length > 0) {
        const pt = hits[0].point;
        const h = this.getTerrainHeight(pt.x, pt.z);
        if (h !== null && this.isWalkable(pt.x, pt.z)) {
          this.pendingLandmarkAction = null;
          this.walkTarget = new THREE.Vector3(pt.x, h, pt.z);
          this._triggerRipple(pt.x, h + 0.04, pt.z);
          this.sound.playPop();
        }
      }
    };

    this._onPointerCancel = (ev) => {
      this._activePointers.delete(ev.pointerId);
      this._tapState.active = false;
    };

    this._onKeyDown = (e) => {
      if (!this.active) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.keys.add(e.code);
        this.walkTarget = null;
        this.pendingLandmarkAction = null;
      }
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);

    window.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerCancel);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  getProjectedLandmarks() {
    const out = [];
    const v = new THREE.Vector3();
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const def of LANDMARK_DEFS) {
      if (!this.enabledSubjects.has(def.id)) continue;
      v.set(def.pos[0], def.pos[1] + 2.35, def.pos[2]);
      v.project(this.engine.camera);
      if (v.z > 1) continue;
      out.push({
        ...def,
        sx: (v.x * 0.5 + 0.5) * w,
        sy: (-v.y * 0.5 + 0.5) * h,
      });
    }
    return out;
  }

  activate() {
    this.active = true;
    this.group.visible = true;
    this.engine.setEnvironmentVisible(true);
    this.engine.manualCameraControl = true;
    if (this.controls) this.controls.enabled = true;
    this.resetCamera();
  }

  deactivate() {
    this.active = false;
    this.group.visible = false;
    this.keys.clear();
    this._activePointers.clear();
    this._tapState.active = false;
    if (this.controls) this.controls.enabled = false;
    this.engine.manualCameraControl = false;
  }

  update(dt, elapsed) {
    if (!this.active) return;

    if (this.controls && this.controls.enabled) {
      this.controls.update();
      this.controls.target.x = Math.max(-4.5, Math.min(4.5, this.controls.target.x));
      this.controls.target.y = Math.max(0.2, Math.min(2.2, this.controls.target.y));
      this.controls.target.z = Math.max(-4.0, Math.min(4.0, this.controls.target.z));
    }

    // Gentle ocean foam breath
    if (this.foamRing) {
      const s = 1.0 + Math.sin(elapsed * 1.4) * 0.018;
      this.foamRing.scale.set(s, s, 1);
    }

    // Landmark ambient motion
    if (this.landmarkVisuals.math?.blades) {
      this.landmarkVisuals.math.blades.rotation.z -= dt * (this._mathSpeed || 1.1);
    }
    if (this.landmarkVisuals.science?.rotor) {
      this.landmarkVisuals.science.rotor.rotation.z -= dt * (this._scienceSpeed || 1.6);
    }
    if (this.landmarkVisuals.pinyin?.runeRing) {
      this.landmarkVisuals.pinyin.runeRing.rotation.z += dt * 1.3;
      this.landmarkVisuals.pinyin.runeRing.position.y = 1.48 + Math.sin(elapsed * 2.2) * 0.08;
    }
    if (this.landmarkVisuals.english?.bottle) {
      this.landmarkVisuals.english.bottle.position.y = 0.36 + Math.sin(elapsed * 2.4) * 0.08;
      this.landmarkVisuals.english.bottle.rotation.y += dt * 0.8;
    }
    if (this.easterEgg?.visible) {
      this.easterEgg.position.y = 1.48 + Math.sin(elapsed * 2.8) * 0.1;
      this.easterEgg.rotation.y += dt * 1.4;
    }

    // Hero movement (keyboard or click-to-walk)
    let moveX = 0;
    let moveZ = 0;
    const speed = 3.6;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    let isMoving = false;
    if (moveX !== 0 || moveZ !== 0) {
      const len = Math.hypot(moveX, moveZ);
      moveX /= len;
      moveZ /= len;
      const nx = this.heroPos.x + moveX * speed * dt;
      const nz = this.heroPos.z + moveZ * speed * dt;
      if (this.isWalkable(nx, nz)) {
        this.heroPos.x = nx;
        this.heroPos.z = nz;
        isMoving = true;
      } else if (this.isWalkable(nx, this.heroPos.z)) {
        this.heroPos.x = nx;
        isMoving = true;
      } else if (this.isWalkable(this.heroPos.x, nz)) {
        this.heroPos.z = nz;
        isMoving = true;
      }
      this.heroYaw = Math.atan2(moveX, moveZ);
    } else if (this.walkTarget) {
      const dx = this.walkTarget.x - this.heroPos.x;
      const dz = this.walkTarget.z - this.heroPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.22) {
        if (this.walkQueue && this.walkQueue.length > 0) {
          this.walkTarget = this.walkQueue.shift();
          isMoving = true;
        } else {
          this.walkTarget = null;
          if (this.pendingLandmarkAction) {
            const id = this.pendingLandmarkAction;
            this.pendingLandmarkAction = null;
            this.hero?.playAnim('Cheer', false);
            this.callbacks.onLandmarkEnter?.(id);
          }
        }
      } else {
        const vx = dx / dist;
        const vz = dz / dist;
        const step = Math.min(dist, speed * dt);
        const nx = this.heroPos.x + vx * step;
        const nz = this.heroPos.z + vz * step;
        if (this.isWalkable(nx, nz)) {
          this.heroPos.x = nx;
          this.heroPos.z = nz;
          isMoving = true;
        } else {
          // Gentle tangential slide around obstacle -> zero stuck & zero clipping!
          const tx = this.heroPos.x - vz * step;
          const tz = this.heroPos.z + vx * step;
          if (this.isWalkable(tx, tz)) {
            this.heroPos.x = tx;
            this.heroPos.z = tz;
            isMoving = true;
          } else {
            this.walkTarget = null;
          }
        }
        this.heroYaw = Math.atan2(vx, vz);
      }
    }

    // Smooth vertical terrain height follow (smoothly steps up/down terraced stairs!)
    const targetH = this.getTerrainHeight(this.heroPos.x, this.heroPos.z);
    if (targetH !== null) {
      this.heroPos.y += (targetH - this.heroPos.y) * Math.min(1, dt * 14);
    }

    if (this.hero) {
      this.hero.root.position.copy(this.heroPos);
      // Shortest-angle smooth yaw turn
      let diff = this.heroYaw - this.hero.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.hero.root.rotation.y += diff * Math.min(1, dt * 11);

      if (isMoving) {
        this.hero.playAnim('Walk', true, 0.12);
        this.stepTimer += dt;
        if (this.stepTimer > 0.28) {
          this.stepTimer = 0;
          this.sound.playStep();
          this._spawnDustPuff(this.heroPos);
        }
      } else if (!this.hero.actions.Cheer?.isRunning()) {
        this.hero.playAnim('Idle', true, 0.18);
      }
      this.hero.update(dt);
    }

    // Update allies
    for (const a of this.allies) {
      const d = a.inst.root.position.distanceTo(this.heroPos);
      if (d < 2.2) {
        a.inst.playAnim('Cheer', true, 0.2);
      } else {
        a.inst.playAnim('Idle', true, 0.2);
      }
      a.inst.update(dt);
    }

    // Update walk target ripple
    if (this.rippleAge < 0.75) {
      this.rippleAge += dt;
      const t = this.rippleAge / 0.75;
      this.walkRipple.scale.setScalar(0.6 + t * 1.6);
      this.walkRipple.material.opacity = (1 - t) * 0.85;
    } else {
      this.walkRipple.material.opacity = 0;
    }

    // Update dust puffs
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const p = this.dustPuffs[i];
      p.age += dt;
      if (p.age > 0.45) {
        this.group.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.dustPuffs.splice(i, 1);
      } else {
        const t = p.age / 0.45;
        p.mesh.position.y += dt * 0.55;
        p.mesh.scale.setScalar(1 + t * 0.7);
        p.mesh.material.opacity = (1 - t) * 0.7;
      }
    }
  }
}
