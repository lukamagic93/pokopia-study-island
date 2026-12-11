/**
 * Pokopia V3 Five Distinct Full-Biome 3D Interactive Subject Stages & Juicy Multi-Beat VFX Engine
 * Every subject gets its OWN custom 3D Pokopia biome + handcrafted Blender setpiece GLB + distinct hit celebration:
 *   1. Chinese: Terraced Sakura Blossom Valley + setpiece_chinese_tree.glb (sakura petal storm + blooming flowers + glowing lanterns!)
 *   2. Math:    Floating Cloud Brick Workshop + setpiece_math_workshop.glb (cascading 3D blueprint brick slams + rainbow weld beam!)
 *   3. English: Golden Beach & Lighthouse Harbor + setpiece_english_stall.glb (gift toss + spinning Pigeon + 3D pink heart fountain!)
 *   4. Science: Riverside Curiosity Lab Camp + setpiece_science_lab.glb (live 3D magnet snap / paper bridge car / flashlight beam + lab bubbles!)
 *   5. Pinyin:  Warm Terracotta Rune Forge Plaza + setpiece_pinyin_forge.glb (physical falling 3D rune tablets + fiery rainbow eruption + rising golden Hanzi crystal!)
 */
import * as THREE from 'three';
import { SETPIECE_TO_ASSET } from '../engine/assetManager.js';

function mkMat(hex, rough = 0.48, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: rough,
    metalness: opts.metalness || 0,
    emissive: opts.emissive || 0x000000,
    emissiveIntensity: opts.emissiveIntensity || 0,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity !== undefined ? opts.opacity : 1,
  });
}

function createHeartMesh(colorHex = 0xff6b9e) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0, 0.14, -0.22, 0.22, -0.22, 0.06);
  s.bezierCurveTo(-0.22, -0.08, 0, -0.18, 0, -0.26);
  s.bezierCurveTo(0, -0.18, 0.22, -0.08, 0.22, 0.06);
  s.bezierCurveTo(0.22, 0.22, 0, 0.14, 0, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 });
  geo.center();
  return new THREE.Mesh(geo, mkMat(colorHex, 0.32, { emissive: colorHex, emissiveIntensity: 0.45 }));
}

function createRuneTabletMesh(colorHex, labelText = '') {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.16), mkMat(colorHex, 0.36, { emissive: colorHex, emissiveIntensity: 0.28 }));
  base.castShadow = true;
  g.add(base);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.50, 0.10), mkMat(0xffd24c, 0.32, { emissive: 0xffb322, emissiveIntensity: 0.35 }));
  g.add(rim);

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.isDynamic = true;

  const redraw = (txt, locked = false) => {
    ctx.fillStyle = locked ? '#D8F8E6' : '#FFF9EC';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = locked ? '#1FA365' : '#E5C691';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.fillStyle = locked ? '#0F5C37' : '#3B2314';
    const fontSize = String(txt || '').length > 2 ? 40 : 54;
    ctx.font = `900 ${fontSize}px "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt || '?', 64, 68);
    tex.needsUpdate = true;
  };
  redraw(labelText || '?');

  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), new THREE.MeshBasicMaterial({ map: tex }));
  face.position.z = 0.085;
  g.add(face);
  g.userData.redraw = redraw;
  return g;
}

export class SubjectStageWorld {
  constructor(engine, assets, sound) {
    this.engine = engine;
    this.assets = assets;
    this.sound = sound;

    this.group = new THREE.Group();
    this.group.name = 'PokopiaSubjectStage';
    this.group.visible = false;
    this.active = false;
    this.subject = 'chinese';

    this.biomeGroup = new THREE.Group();
    this.setpieceGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.group.add(this.biomeGroup, this.setpieceGroup, this.fxGroup);

    this.hero = null;
    this.heroBasePos = new THREE.Vector3(-2.05, 1.0, 0.35);
    this.heroJumpTimer = 0;
    this.heroWobbleTimer = 0;

    this.ally = null;
    this.allySwoopTimer = 0;
    this.allySpinTimer = 0;

    this.particles = [];
    this.projectiles = [];
    this.shockwaves = [];
    this.fallingObjects = [];
    this.bloomCount = 0;
    this.setpieceShake = 0;

    this.mathBlueprint = { rows: 3, cols: 4, placed: 0, slots: [], solidBricks: [] };
    this.scienceState = { mode: 'magnet', active: false, t: 0, refs: {} };
    this.pinyinRefs = { slots: [], hanziCrystal: null };
  }

  async init(heroCharId, equippedGearIds) {
    await this.setHero(heroCharId, equippedGearIds);
  }

  async setHero(charId, equippedGearIds = []) {
    const seq = (this._heroLoadSeq = (this._heroLoadSeq || 0) + 1);
    const inst = await this.assets.createCharacterInstance(charId, equippedGearIds);
    if (seq !== this._heroLoadSeq) return;
    if (this.hero && this.hero.root.parent) this.hero.root.parent.remove(this.hero.root);
    this.hero = inst;
    this.hero.root.scale.setScalar(0.76);
    this.hero.root.position.copy(this.heroBasePos);
    this.hero.root.rotation.y = Math.PI * 0.32;
    this.group.add(this.hero.root);
  }

  async updateHeroGear(equippedGearIds = []) {
    if (this.hero) await this.hero.applyEquippedGear(equippedGearIds);
  }

  _clearGroup(g) {
    // Properly dispose dynamically generated procedural geometries, materials & CanvasTextures (zero VRAM leak!)
    g.traverse((obj) => {
      if (obj.isMesh && !obj.userData?.fromCachedGLB) {
        if (obj.geometry && !obj.isInstancedMesh) obj.geometry.dispose?.();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.map && m.map.userData?.isDynamic) m.map.dispose?.();
          if (!m.map || m.map.userData?.isDynamic) m.dispose?.();
        }
      }
    });
    while (g.children.length > 0) g.remove(g.children[0]);
  }

  async prepareSubject(subject, question = null) {
    this.subject = subject;
    this._clearGroup(this.biomeGroup);
    this._clearGroup(this.setpieceGroup);
    this._clearGroup(this.fxGroup);
    this.particles = [];
    this.projectiles = [];
    this.shockwaves = [];
    this.fallingObjects = [];
    this.bloomCount = 0;
    this.setpieceShake = 0;

    this.engine.applySubjectSky(subject);

    // Build subject-unique 3D Pokopia biome floor & scenic backdrop!
    await this._buildSubjectBiome(subject);

    if (this.ally && this.ally.root.parent) {
      this.ally.root.parent.remove(this.ally.root);
      this.ally = null;
    }
    const allyId = subject === 'math' || subject === 'science' ? 'penguin' : 'pigeon';
    this.ally = await this.assets.createCharacterInstance(allyId);
    this.ally.root.scale.setScalar(0.62);
    this.ally.root.position.set(-3.2, 1.0, -1.2);
    this.ally.root.rotation.y = Math.PI * 0.28;
    this.ally.root.visible = subject === 'english';
    this.group.add(this.ally.root);

    // Load the handcrafted Blender 5.3.1 hero setpiece GLB!
    const setpieceFile = SETPIECE_TO_ASSET[subject];
    this.mainSetpiece = setpieceFile ? await this.assets.createSimpleModel(setpieceFile) : new THREE.Group();
    this.mainSetpiece.position.set(1.55, 1.0, -0.05);
    this.setpieceGroup.add(this.mainSetpiece);

    if (subject === 'chinese') this._decorateChineseStage();
    else if (subject === 'math') this._decorateMathBlueprint(question);
    else if (subject === 'english') this._decorateEnglishStage();
    else if (subject === 'science') this._decorateScienceLab(question);
    else if (subject === 'pinyin') this._decoratePinyinForge();
  }

  /**
   * 5 Completely Distinct 3D Pokopia Subject Biomes!
   */
  async _buildSubjectBiome(subject) {
    const buckets = { grass: [], step: [], sand: [], water: [], flowerbed: [], stone_bridge: [] };

    if (subject === 'chinese') {
      // 1. Terraced Sakura Valley (grass + flowerbeds + rear garden terrace + gentle hills!)
      for (let x = -5; x <= 5; x++) {
        for (let z = -3; z <= 3; z++) {
          if (z === -3) {
            buckets[Math.abs(x) % 2 === 0 ? 'flowerbed' : 'grass'].push({ x, y: 1, z });
          } else if (z === -2 && (x === -1 || x === 0 || x === 1)) {
            buckets.step.push({ x, y: 0, z, rotY: 0 });
          } else if (Math.abs(x) === 5 && z >= 0) {
            buckets.flowerbed.push({ x, y: 0, z });
          } else {
            buckets.grass.push({ x, y: 0, z });
          }
        }
      }
      // Pastel rolling hills in background
      for (const [hx, hz, r, col] of [[-7, -9, 4.2, 0x8ad96c], [6, -10, 4.8, 0x79cf5f], [0, -12, 5.2, 0xffbdd4]]) {
        const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mkMat(col, 0.72));
        hill.position.set(hx, -0.8, hz);
        hill.scale.set(1.35, 0.72, 0.9);
        this.biomeGroup.add(hill);
      }
    } else if (subject === 'math') {
      // 2. Floating Sky-Island Brick Workshop (stone steps + wooden bridges + clouds drifting BELOW!)
      for (let x = -5; x <= 5; x++) {
        for (let z = -3; z <= 3; z++) {
          if (x === 0 && z === 1) buckets.stone_bridge.push({ x, y: 0, z, rotY: Math.PI / 2 });
          else if (z === -3) buckets.step.push({ x, y: 0, z, rotY: 0 });
          else if (Math.abs(x) === 5) buckets.flowerbed.push({ x, y: 0, z });
          else buckets.grass.push({ x, y: 0, z });
        }
      }
      // Fluffy clouds floating around & beneath the sky workshop!
      const cMat = mkMat(0xffffff, 0.85);
      for (const [cx, cy, cz, sc] of [[-6, 0.6, -5, 1.3], [6.5, 1.2, -5.5, 1.4], [-3, -0.8, -6.5, 1.6], [3, -0.5, -7, 1.5]]) {
        const cl = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 10), cMat);
        cl.position.set(cx, cy, cz);
        cl.scale.set(1.6 * sc, 0.75 * sc, 0.95 * sc);
        this.biomeGroup.add(cl);
      }
    } else if (subject === 'english') {
      // 3. Sunny Golden Beach & Turquoise Lighthouse Harbor!
      for (let x = -5; x <= 5; x++) {
        for (let z = -3; z <= 3; z++) {
          if (z <= -2) buckets.water.push({ x, y: 0, z });
          else if (z === -1 && x >= 0 && x <= 2) buckets.stone_bridge.push({ x, y: 0, z, rotY: 0 });
          else if (Math.abs(x) === 5 && z >= 2) buckets.flowerbed.push({ x, y: 0, z });
          else buckets.sand.push({ x, y: 0, z });
        }
      }
      // Sparkling ocean horizon with smooth radial fade into any climate sky (no hard horizon seam!)
      const alphaCanvas = document.createElement('canvas');
      alphaCanvas.width = 128;
      alphaCanvas.height = 128;
      const actx = alphaCanvas.getContext('2d');
      const grad = actx.createRadialGradient(64, 64, 14, 64, 64, 62);
      grad.addColorStop(0.0, '#ffffff');
      grad.addColorStop(0.32, '#ffffff');
      grad.addColorStop(0.70, '#888888');
      grad.addColorStop(1.0, '#000000');
      actx.fillStyle = grad;
      actx.fillRect(0, 0, 128, 128);
      const seaAlpha = new THREE.CanvasTexture(alphaCanvas);
      const sea = new THREE.Mesh(
        new THREE.CircleGeometry(68, 48),
        mkMat(0x4ac8ed, 0.22, { transparent: true, alphaMap: seaAlpha, depthWrite: false })
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, 0.25, -8);
      this.biomeGroup.add(sea);
      const lh = new THREE.Group();
      lh.position.set(-5.2, 0.6, -6.8);
      lh.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.2, 16), mkMat(0xfff7ea, 0.55)));
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.57, 0.55, 16), mkMat(0xff5e57, 0.5));
      st.position.y = 0.25;
      lh.add(st);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.65, 14), mkMat(0x7b61ff, 0.48));
      top.position.y = 1.42;
      lh.add(top);
      this.biomeGroup.add(lh);
    } else if (subject === 'science') {
      // 4. Riverside Curiosity Camp (grass + sparkling water brook + wooden footbridge + pine trees!)
      for (let x = -5; x <= 5; x++) {
        for (let z = -3; z <= 3; z++) {
          if (x === -1 && z <= 2) {
            buckets[z === 0 ? 'stone_bridge' : 'water'].push({ x, y: 0, z, rotY: Math.PI / 2 });
          } else if (z === -3) {
            buckets.grass.push({ x, y: 1, z });
          } else if (Math.abs(x) === 5 && z >= 2) {
            buckets.flowerbed.push({ x, y: 0, z });
          } else {
            buckets.grass.push({ x, y: 0, z });
          }
        }
      }
      // Stylized mint-green pine trees framing background
      for (const [px, pz, sc] of [[-5.6, -5.2, 1.15], [5.8, -5.0, 1.25], [0.5, -6.4, 1.05]]) {
        const tree = new THREE.Group();
        tree.position.set(px, 1.0, pz);
        tree.scale.setScalar(sc);
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.0, 10), mkMat(0x8d5b3c, 0.72));
        tr.position.y = 0.5;
        tree.add(tr);
        for (let k = 0; k < 2; k++) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95 - k * 0.22, 1.15, 10), mkMat(0x3ab582, 0.62));
          cone.position.y = 1.35 + k * 0.68;
          tree.add(cone);
        }
        this.biomeGroup.add(tree);
      }
    } else {
      // 5. Pinyin Warm Amber-Brick Rune Forge Plaza (stone steps + brick flowerbeds + glowing ember braziers!)
      for (let x = -5; x <= 5; x++) {
        for (let z = -3; z <= 3; z++) {
          if (z === -3) {
            buckets.flowerbed.push({ x, y: 1, z });
          } else if (Math.abs(x) >= 4 && Math.abs(z) >= 2) {
            buckets.flowerbed.push({ x, y: 0, z });
          } else if (z === -2) {
            buckets.step.push({ x, y: 0, z, rotY: 0 });
          } else if ((x + z) % 2 === 0) {
            buckets.sand.push({ x, y: 0, z });
          } else {
            buckets.grass.push({ x, y: 0, z });
          }
        }
      }
      // Twin glowing warm stone ember braziers in back corners!
      for (const sx of [-3.6, 3.6]) {
        const br = new THREE.Group();
        br.position.set(sx, 1.0, -2.1);
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.40, 0.65, 10), mkMat(0x7c6e78, 0.65));
        ped.position.y = 0.32;
        br.add(ped);
        const fire = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), mkMat(0xff9a2e, 0.2, { emissive: 0xff6b12, emissiveIntensity: 1.4 }));
        fire.position.y = 0.78;
        br.add(fire);
        this.biomeGroup.add(br);
      }
    }

    const groups = await Promise.all(
      Object.entries(buckets)
        .filter(([, list]) => list.length > 0)
        .map(([k, list]) => this.assets.buildInstancedVoxels(k, list))
    );
    for (const g of groups) this.biomeGroup.add(g);
  }

  _decorateChineseStage() {
    this.mainSetpiece.scale.setScalar(1.06);
    // Floating magic blossom buds around tree that pop open on every correct hit!
    this.chineseBuds = [];
    [[-0.85, 2.2, 0.55], [0.85, 2.25, 0.55], [0.0, 2.95, 0.35], [-0.45, 1.65, 0.8], [0.55, 1.65, 0.78]].forEach(([x, y, z], i) => {
      const fl = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        mkMat([0xff8bb5, 0xffd24c, 0xff6e99, 0xc39bff, 0xffe46b][i], 0.3, { emissive: 0xff9ec4, emissiveIntensity: 0.65 })
      );
      fl.position.set(1.55 + x, 1.0 + y, -0.05 + z);
      fl.scale.setScalar(0.3);
      this.setpieceGroup.add(fl);
      this.chineseBuds.push(fl);
    });
  }

  _decorateMathBlueprint(question) {
    this.mainSetpiece.position.set(1.55, 1.0, 0.0);
    const prompt = question?.prompt || '';
    const isUnitScale = /(厘米|米|千克|克|高约|长约|重约|小时|分钟)/.test(prompt);
    const multMatch = prompt.match(/([1-9])\s*[×xX*]\s*([1-9])/);

    if (isUnitScale && !multMatch) {
      // Build a cute 3D Measurement & Flagpole Scale Diorama right on top of the carpenter bench!
      const g = new THREE.Group();
      g.position.set(1.55, 1.66, 0.0);
      // Tall mini flagpole (representing meters!) with fluttering pennant
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.45, 10), mkMat(0xe8eff5, 0.35, { metalness: 0.4 }));
      pole.position.set(-0.36, 0.72, 0);
      g.add(pole);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.03), mkMat(0xff6b5c, 0.45));
      flag.position.set(-0.12, 1.24, 0);
      g.add(flag);
      // Striped ruler bar beside it (representing centimeters vs meters!)
      const ruler = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.06), mkMat(0xffd24c, 0.4));
      ruler.position.set(0.32, 0.58, 0.06);
      g.add(ruler);
      for (let i = 0; i < 5; i++) {
        const tick = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.08), mkMat(0x523318, 0.5));
        tick.position.set(0.32, 0.14 + i * 0.22, 0.06);
        g.add(tick);
      }
      this.mathBlueprint = { mode: 'scale', group: g, flag, ruler, placed: 0, slots: [], solidBricks: [], pulseT: 0 };
      this.setpieceGroup.add(g);
      return;
    }

    let rows = 3;
    let cols = 4;
    if (multMatch) {
      rows = Math.min(4, Math.max(2, Number(multMatch[1])));
      cols = Math.min(5, Math.max(2, Number(multMatch[2])));
    }
    const g = new THREE.Group();
    g.position.set(1.55, 1.64, 0.0); // Rests cleanly right ON TOP of handcrafted oak workbench!
    const bpMat = mkMat(0x52c4ff, 0.22, { emissive: 0x2f80ed, emissiveIntensity: 0.65, transparent: true, opacity: 0.42 });
    const slots = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = (c - (cols - 1) / 2) * 0.42;
        const by = 0.20 + r * 0.38;
        const ghost = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.36), bpMat);
        ghost.position.set(bx, by, 0);
        g.add(ghost);
        slots.push({ x: bx, y: by, z: 0, ghost });
      }
    }
    this.mathBlueprint = { mode: 'array', group: g, rows, cols, placed: 0, slots, solidBricks: [] };
    this.setpieceGroup.add(g);
  }

  pulseMathScaleDemo() {
    const bp = this.mathBlueprint;
    if (!bp || bp.mode !== 'scale') return;
    bp.pulseT = 1.0;
    this.sound.playPop();
    this._spawnShockwave(new THREE.Vector3(1.55, 2.2, 0.0), 0xffd24c, 1.2);
  }

  stackOneMathBrick() {
    const bp = this.mathBlueprint;
    if (!bp || !bp.group) return 0;
    if (bp.placed >= bp.slots.length) {
      bp.solidBricks.forEach((b) => bp.group.remove(b));
      bp.solidBricks = [];
      bp.slots.forEach((s) => (s.ghost.visible = true));
      bp.placed = 0;
      this.sound.playPop();
      return 0;
    }
    const slot = bp.slots[bp.placed];
    const colors = [0xff6b5c, 0xffcf40, 0x45cc7a, 0x42a8ff, 0xb282ff];
    const col = colors[Math.floor(bp.placed / bp.cols) % colors.length];
    const brick = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.35, 0.37), mkMat(col, 0.4));
    brick.position.set(slot.x, slot.y + 1.4, slot.z); // Drops physically from above with elastic snap!
    brick.castShadow = true;
    brick.userData = { targetY: slot.y, velY: 0, landed: false };
    bp.group.add(brick);
    bp.solidBricks.push(brick);
    slot.ghost.visible = false;
    bp.placed += 1;
    this.sound.playBrickSnap();
    this._spawnShockwave(new THREE.Vector3(1.55 + slot.x, 1.66 + slot.y, 0.0), col, 0.55);
    return bp.placed;
  }

  weldAllMathBricks() {
    const bp = this.mathBlueprint;
    if (!bp || !bp.group) return;
    while (bp.placed < bp.slots.length) this.stackOneMathBrick();
  }

  _decorateEnglishStage() {
    this.mainSetpiece.position.set(1.55, 1.0, 0.05);
    if (this.ally) {
      this.ally.root.visible = true;
      // Stand Pigeon on a cozy raised step behind the counter so its cute face & courier star cap peek clearly over the stall!
      this.ally.root.position.set(1.55, 1.28, -0.72);
      this.ally.root.rotation.y = -0.12;
    }
  }

  _decorateScienceLab(question) {
    this.mainSetpiece.position.set(1.55, 1.0, 0.0);
    const text = `${question?.prompt || ''} ${question?.knowledgePoint || ''}`;
    // Strict pedagogical matching: never drop a magnet on a wrench/tool question!
    let mode = 'inspect';
    if (/(磁|铁|吸)/.test(text)) mode = 'magnet';
    else if (/(桥|承重|瓦楞|纸)/.test(text)) mode = 'bridge';
    else if (/(光|透明|玻璃|影|手电)/.test(text)) mode = 'light';

    const g = new THREE.Group();
    g.position.set(1.55, 1.74, +0.18); // Positioned cleanly in open center-front bench area (ZERO overlap with rear test tubes or right microscope!)
    const refs = {};

    if (mode === 'magnet') {
      const mag = new THREE.Group();
      mag.position.set(0, 0.88, 0);
      mag.add(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 12, 20, Math.PI), mkMat(0xff4f45, 0.35)));
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 12), mkMat(0xedf4fa, 0.25, { metalness: 0.45 }));
      pL.position.set(-0.28, -0.14, 0);
      mag.add(pL);
      const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 12), mkMat(0x3b9eff, 0.25, { metalness: 0.45 }));
      pR.position.set(+0.28, -0.14, 0);
      mag.add(pR);
      g.add(mag);

      const ironRing = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 10, 18), mkMat(0xc4d4e3, 0.2, { metalness: 0.78 }));
      ironRing.position.set(-0.26, 0.06, 0.08);
      ironRing.rotation.x = Math.PI / 2;
      g.add(ironRing);

      const woodBlock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.24), mkMat(0xdfa76c, 0.65));
      woodBlock.position.set(0.34, 0.10, 0.08);
      g.add(woodBlock);
      refs.magnet = mag;
      refs.ironRing = ironRing;
    } else if (mode === 'bridge') {
      for (const sx of [-0.62, 0.62]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.56), mkMat(0xc7884f, 0.62));
        p.position.set(sx, 0.17, 0);
        g.add(p);
      }
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 0.48), mkMat(0xfff7e2, 0.6));
      deck.position.set(0, 0.36, 0);
      g.add(deck);
      const car = new THREE.Group();
      car.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.26), mkMat(0xff5a52, 0.38)));
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.22), mkMat(0xffd24c, 0.38));
      roof.position.y = 0.15;
      car.add(roof);
      car.position.set(-0.62, 0.48, 0);
      g.add(car);
      refs.car = car;
    } else if (mode === 'light') {
      const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.44, 14), mkMat(0xffcf40, 0.38));
      torch.position.set(-0.64, 0.24, 0);
      torch.rotation.z = Math.PI / 2;
      g.add(torch);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 1.5, 16, 1, true),
        mkMat(0xfff282, 0.15, { emissive: 0xffd738, emissiveIntensity: 1.3, transparent: true, opacity: 0.0 })
      );
      beam.position.set(0.22, 0.24, 0);
      beam.rotation.z = Math.PI / 2;
      g.add(beam);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.38, 16), mkMat(0x98ecff, 0.12, { transparent: true, opacity: 0.52 }));
      glass.position.set(0.08, 0.19, 0.04);
      g.add(glass);
      refs.beam = beam;
    } else {
      // Universal Curiosity Magnifying Glass & Hex-Nut/Tool Inspection Diorama (ZERO clipping with right-side microscope!)
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.10, 18), mkMat(0xffe7a8, 0.45));
      pedestal.position.set(-0.04, 0.05, 0.02);
      g.add(pedestal);
      const hexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.15, 6), mkMat(0xb8cad9, 0.28, { metalness: 0.65 }));
      hexNut.position.set(-0.04, 0.175, 0.02);
      g.add(hexNut);
      const loupe = new THREE.Group();
      loupe.position.set(-0.08, 0.66, 0.08);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.042, 12, 24), mkMat(0xff8e2b, 0.38));
      loupe.add(ring);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.20, 22), mkMat(0x99f0ff, 0.1, { transparent: true, opacity: 0.48 }));
      loupe.add(lens);
      // Handle angles cleanly down-left-forward into open bench space -> 100% clear of BOTH test tubes & microscope!
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.34, 12), mkMat(0x8e5630, 0.55));
      handle.position.set(-0.22, -0.22, 0.04);
      handle.rotation.z = -Math.PI / 4;
      loupe.add(handle);
      g.add(loupe);
      refs.loupe = loupe;
      refs.hexNut = hexNut;
    }

    this.scienceState = { mode, active: false, t: 0, refs };
    this.setpieceGroup.add(g);
  }

  triggerScienceExperiment() {
    this.scienceState.active = true;
    this.scienceState.t = 0;
    this.sound.playBrickSnap();
    this.hero?.playAnim('Cast', false);
    this._spawnShockwave(new THREE.Vector3(1.55, 2.0, 0), 0x45e3c8, 0.9);
  }

  _decoratePinyinForge() {
    this.mainSetpiece.position.set(1.55, 1.0, 0.0);
    // 3 Hovering beveled glowing 3D Rune Tablets (声母 / 韵母 / 声调) above the handcrafted cauldron!
    const slots = [];
    const cols = [0x42a8ff, 0x3ec97f, 0xffca3a];
    const tags = ['声', '韵', '调'];
    cols.forEach((col, i) => {
      const tab = createRuneTabletMesh(col, tags[i]);
      tab.position.set(1.55 + (i - 1) * 0.68, 2.95, 0.08);
      this.setpieceGroup.add(tab);
      slots.push(tab);
    });
    // Rising golden Hanzi victory crystal (hidden until forge succeeds!)
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      mkMat(0xffe055, 0.22, { emissive: 0xffa812, emissiveIntensity: 1.25 })
    );
    crystal.position.set(1.55, 2.4, 0.0);
    crystal.scale.setScalar(0.001);
    this.setpieceGroup.add(crystal);
    this.pinyinRefs = { slots, hanziCrystal: crystal, crystalTimer: 0 };
  }

  /**
   * Update a hovering 3D Pinyin Rune Tablet's live face text & lock highlight (zero texture leak!)
   */
  updatePinyinSlotLabel(slotIdx, labelText, locked = false) {
    const tab = this.pinyinRefs?.slots?.[slotIdx];
    if (tab && typeof tab.userData?.redraw === 'function') {
      tab.userData.redraw(labelText, locked);
    }
  }

  /**
   * Juicy physical 3D rune drop into cauldron every time the child taps a Pinyin block!
   */
  pulsePinyinSlot(slotIdx, labelText = '') {
    const tab = this.pinyinRefs?.slots?.[slotIdx];
    const cols = [0x42a8ff, 0x3ec97f, 0xffca3a];
    const col = cols[slotIdx] || 0xffca3a;
    if (tab) {
      tab.scale.setScalar(1.42);
      if (typeof tab.userData?.redraw === 'function') {
        tab.userData.redraw(labelText || ['声', '韵', '调'][slotIdx]);
      }
    }
    // Spawn a physical 3D glowing rune block that drops straight into the lava cauldron with splash sparks!
    const drop = createRuneTabletMesh(col, labelText);
    drop.position.set(1.55 + (slotIdx - 1) * 0.55, 3.2, 0.08);
    this.fxGroup.add(drop);
    this.fallingObjects.push({
      mesh: drop,
      target: new THREE.Vector3(1.55, 2.15, 0.0),
      age: 0,
      dur: 0.34,
      color: col,
    });
    this.sound.playBrickSnap();
  }

  _spawnShockwave(pos, colorHex = 0xffd24c, maxScale = 1.8) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.38, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos);
    this.fxGroup.add(ring);
    this.shockwaves.push({ mesh: ring, age: 0, dur: 0.55, maxScale });
  }

  /**
   * Rich Subject-Specific & Streak-Escalating 3-Beat Hit Celebration!
   */
  playHitCelebration(streak = 1) {
    this.hero?.playAnim('Cast', false);
    this.heroJumpTimer = 0.001; // Triggers big elastic celebration bounce!
    this.sound.playSuccess();
    this.engine.pulseCameraImpact(streak >= 3 ? 0.85 : 0.52);

    // Beat 1: Subject-themed spiral comet projectile with glowing trail!
    const beamColors = {
      chinese: 0xff8bb5,
      math: 0x42b4ff,
      english: 0xff70a6,
      science: 0x3ce0c4,
      pinyin: 0xff9b26,
    };
    const col = beamColors[this.subject] || 0xffe055;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 12),
      mkMat(col, 0.15, { emissive: col, emissiveIntensity: 1.8 })
    );
    const start = new THREE.Vector3(-1.35, 2.05, 0.4);
    const end = new THREE.Vector3(1.55, 2.25, 0.0);
    orb.position.copy(start);
    this.fxGroup.add(orb);
    this.projectiles.push({ mesh: orb, start, end, age: 0, dur: 0.34, color: col });

    // Beat 2: Dramatic subject-specific impact explosion!
    setTimeout(() => {
      if (!this.active) return;
      this.hero?.playAnim('Cheer', false);
      this.setpieceShake = 0.45;
      this._spawnShockwave(new THREE.Vector3(1.55, 1.06, 0.0), col, 2.6);
      this._spawnShockwave(new THREE.Vector3(1.55, 2.25, 0.0), 0xffe66b, 1.9);

      if (this.subject === 'chinese') {
        if (this.chineseBuds) {
          const bud = this.chineseBuds[this.bloomCount % this.chineseBuds.length];
          if (bud) bud.userData.targetScale = 1.35;
          this.bloomCount += 1;
        }
        this._spawnCelebrationBurst(new THREE.Vector3(1.55, 2.6, 0.1), 'petal', 34);
      } else if (this.subject === 'math') {
        this.weldAllMathBricks();
        this._spawnCelebrationBurst(new THREE.Vector3(1.55, 2.3, 0.1), 'star', 34);
      } else if (this.subject === 'english') {
        this.ally?.playAnim('Cheer', false);
        this.allySpinTimer = 0.85; // Pigeon does a joyful 360° celebration spin!
        this._spawnCelebrationBurst(new THREE.Vector3(1.55, 2.4, -0.4), 'heart', 24);
      } else if (this.subject === 'science') {
        this.triggerScienceExperiment();
        this._spawnCelebrationBurst(new THREE.Vector3(1.55, 2.3, 0.1), 'bubble', 32);
      } else if (this.subject === 'pinyin') {
        // Erupt fiery rainbow fireworks + raise glowing golden Hanzi crystal!
        if (this.pinyinRefs?.hanziCrystal) {
          this.pinyinRefs.crystalTimer = 1.8;
        }
        this._spawnCelebrationBurst(new THREE.Vector3(1.55, 2.35, 0.0), 'fire', 40);
      }

      // Bonus Rainbow Fever burst on Streak >= 3!
      if (streak >= 3) {
        this._spawnCelebrationBurst(new THREE.Vector3(-2.05, 2.8, 0.35), 'star', 22);
      }
    }, 330);
  }

  playSoftHintFeedback() {
    this.sound.playSoftHint();
    this.heroWobbleTimer = 0.55;
    this._spawnShockwave(new THREE.Vector3(1.55, 1.8, 0.0), 0x99d8ff, 1.1);
  }

  showAllyDemoHelper() {
    if (this.ally) {
      this.ally.root.visible = true;
      this.allySwoopTimer = 0.7; // Ally swoops down from sky!
      this.ally.playAnim('Cheer', true);
      this.sound.playHeart();
    }
  }

  _spawnCelebrationBurst(origin, kind = 'star', count = 28) {
    const palettes = {
      petal: [0xff9ec4, 0xffc7da, 0xffe49e, 0xffffff],
      star: [0xffd24c, 0x42b4ff, 0x52de8c, 0xff789c, 0xc39bff],
      heart: [0xff6b9e, 0xff9ec4, 0xff4d88, 0xffd24c],
      bubble: [0x66e8ff, 0x7effc8, 0xffe066, 0xffa6d0],
      fire: [0xff7a1a, 0xffd24c, 0xff4d4d, 0x62d9ff, 0x98ff7a],
    };
    const colors = palettes[kind] || palettes.star;
    for (let i = 0; i < count; i++) {
      let m;
      const c = colors[i % colors.length];
      if (kind === 'heart') {
        m = createHeartMesh(c);
      } else if (kind === 'petal') {
        m = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.16), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      } else if (kind === 'bubble') {
        m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mkMat(c, 0.12, { emissive: c, emissiveIntensity: 0.75 }));
      } else {
        m = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), mkMat(c, 0.25, { emissive: c, emissiveIntensity: 0.95 }));
      }
      m.position.copy(origin);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.6 + Math.random() * 2.4;
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: (kind === 'fire' || kind === 'bubble' ? 3.2 : 2.3) + Math.random() * 2.2,
        vz: Math.sin(ang) * spd * 0.7,
        grav: kind === 'petal' ? 1.4 : kind === 'bubble' ? -0.4 : 4.2,
        age: 0,
        life: 1.25 + Math.random() * 0.35,
      });
    }
  }

  activate() {
    this.active = true;
    this.group.visible = true;
    this.engine.setEnvironmentVisible(true);
    // Refined miniature Pokopia diorama distance (NOT over-zoomed!) with generous room for bottom toy card!
    // Frame diorama slightly higher in viewport so bottom mission/pinyin panel never covers the hero or setpiece!
    this.engine.setCameraTarget([0.0, 6.4, 13.0], [0.0, 0.18, 0.45]);
  }

  deactivate() {
    this.active = false;
    this.group.visible = false;
    this.engine.restoreClimateSky();
  }

  update(dt, elapsed) {
    if (!this.active) return;
    this.hero?.update(dt);
    this.ally?.update(dt);

    // Hero elastic celebration jump!
    if (this.hero && this.heroJumpTimer > 0) {
      this.heroJumpTimer += dt;
      const t = this.heroJumpTimer / 0.72;
      if (t >= 1) {
        this.heroJumpTimer = 0;
        this.hero.root.position.copy(this.heroBasePos);
        this.hero.root.scale.setScalar(0.76);
      } else {
        const hop = Math.sin(t * Math.PI) * 0.72;
        this.hero.root.position.y = this.heroBasePos.y + hop;
        const sy = 0.76 * (1 + Math.sin(t * Math.PI * 2) * 0.12);
        const sxz = 0.76 * (1 - Math.sin(t * Math.PI * 2) * 0.06);
        this.hero.root.scale.set(sxz, sy, sxz);
      }
    }

    // Hero playful soft-hint wobble
    if (this.hero && this.heroWobbleTimer > 0) {
      this.heroWobbleTimer = Math.max(0, this.heroWobbleTimer - dt);
      this.hero.root.rotation.z = Math.sin(this.heroWobbleTimer * 26) * 0.16 * (this.heroWobbleTimer / 0.55);
    } else if (this.hero) {
      this.hero.root.rotation.z = 0;
    }

    // Ally sky-swoop entrance & celebration spin
    if (this.ally && this.allySwoopTimer > 0) {
      this.allySwoopTimer = Math.max(0, this.allySwoopTimer - dt);
      this.ally.root.position.y = 1.0 + (this.allySwoopTimer / 0.7) * 3.5;
    }
    if (this.ally && this.allySpinTimer > 0) {
      this.allySpinTimer = Math.max(0, this.allySpinTimer - dt);
      const p = 1 - this.allySpinTimer / 0.85;
      this.ally.root.rotation.y = -0.1 + p * Math.PI * 2;
      this.ally.root.position.y = 1.0 + Math.sin(p * Math.PI) * 0.72;
    }

    // Setpiece impact shake-bounce!
    if (this.mainSetpiece && this.setpieceShake > 0) {
      this.setpieceShake = Math.max(0, this.setpieceShake - dt);
      const s = 1 + Math.sin(this.setpieceShake * 32) * 0.08 * (this.setpieceShake / 0.45);
      this.mainSetpiece.scale.set(s, 2 - s, s);
    } else if (this.mainSetpiece) {
      this.mainSetpiece.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 8));
    }

    // Chinese magic buds
    if (this.subject === 'chinese' && this.chineseBuds) {
      for (const bud of this.chineseBuds) {
        const ts = bud.userData.targetScale || 0.3;
        const c = bud.scale.x;
        bud.scale.setScalar(c + (ts - c) * Math.min(1, dt * 8));
        bud.rotation.y += dt * 1.5;
      }
    }

    // Math falling bricks + scale ruler pulse!
    if (this.subject === 'math') {
      if (this.mathBlueprint.mode === 'scale') {
        if (this.mathBlueprint.flag) {
          this.mathBlueprint.flag.rotation.y = Math.sin(elapsed * 4.5) * 0.16;
        }
        if (this.mathBlueprint.pulseT > 0 && this.mathBlueprint.ruler) {
          this.mathBlueprint.pulseT = Math.max(0, this.mathBlueprint.pulseT - dt * 1.4);
          const sc = 1 + Math.sin(this.mathBlueprint.pulseT * Math.PI * 2) * 0.16;
          this.mathBlueprint.ruler.scale.set(sc, sc, sc);
        }
      } else if (this.mathBlueprint.solidBricks) {
        for (const b of this.mathBlueprint.solidBricks) {
          if (!b.userData.landed) {
            b.userData.velY -= 14 * dt;
            b.position.y += b.userData.velY * dt;
            if (b.position.y <= b.userData.targetY) {
              b.position.y = b.userData.targetY;
              b.userData.landed = true;
            }
          }
        }
      }
    }

    // Science live 3D experiments (magnet / bridge / light / magnifying glass inspect!)
    if (this.subject === 'science') {
      const { mode, refs } = this.scienceState;
      if (mode === 'inspect' && refs.hexNut) {
        refs.hexNut.rotation.y += dt * (this.scienceState.active ? 5.0 : 0.8);
      }
      if (this.scienceState.active) {
        this.scienceState.t += dt;
        const t = this.scienceState.t;
        if (mode === 'magnet' && refs.magnet && refs.ironRing) {
          const dip = Math.sin(Math.min(Math.PI, t * 2.1));
          refs.magnet.position.y = 0.88 - dip * 0.34;
          refs.ironRing.position.y = t > 0.32 && t < 1.35 ? 0.38 : 0.06;
          if (t > 1.55) this.scienceState.active = false;
        } else if (mode === 'bridge' && refs.car) {
          const f = Math.min(1, t / 1.35);
          refs.car.position.x = -0.62 + f * 1.24;
          refs.car.position.y = 0.48 + Math.sin(f * Math.PI * 8) * 0.015;
          if (t > 1.55) {
            refs.car.position.x = -0.62;
            this.scienceState.active = false;
          }
        } else if (mode === 'light' && refs.beam) {
          refs.beam.material.opacity = t < 1.5 ? 0.56 : 0.0;
          if (t > 1.6) this.scienceState.active = false;
        } else if (mode === 'inspect' && refs.loupe) {
          refs.loupe.position.x = Math.cos(t * 4.2) * 0.24;
          refs.loupe.position.y = 0.68 + Math.sin(t * 4.2) * 0.10;
          if (t > 1.6) {
            refs.loupe.position.set(0.24, 0.72, 0.12);
            this.scienceState.active = false;
          }
        }
      }
    }

    // Pinyin floating rune tablets + rising golden crystal
    if (this.subject === 'pinyin' && this.pinyinRefs.slots) {
      this.pinyinRefs.slots.forEach((c, i) => {
        c.position.y = 2.95 + Math.sin(elapsed * 2.4 + i * 1.2) * 0.08;
        c.rotation.y = Math.sin(elapsed * 1.4 + i) * 0.22;
        c.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 7));
      });
      if (this.pinyinRefs.crystalTimer > 0 && this.pinyinRefs.hanziCrystal) {
        this.pinyinRefs.crystalTimer = Math.max(0, this.pinyinRefs.crystalTimer - dt);
        const f = 1 - this.pinyinRefs.crystalTimer / 1.8;
        const sc = f < 0.25 ? f / 0.25 : f > 0.8 ? (1 - f) / 0.2 : 1.0;
        this.pinyinRefs.hanziCrystal.scale.setScalar(Math.max(0.001, sc * 1.15));
        this.pinyinRefs.hanziCrystal.position.y = 2.35 + f * 1.15;
        this.pinyinRefs.hanziCrystal.rotation.y += dt * 4.5;
      }
    }

    // Falling 3D rune drops into crucible
    for (let i = this.fallingObjects.length - 1; i >= 0; i--) {
      const f = this.fallingObjects[i];
      f.age += dt;
      const t = Math.min(1, f.age / f.dur);
      f.mesh.position.y = 3.2 * (1 - t * t) + f.target.y * (t * t);
      f.mesh.position.x += (f.target.x - f.mesh.position.x) * dt * 6;
      f.mesh.rotation.x += dt * 8;
      f.mesh.rotation.y += dt * 6;
      if (t >= 1) {
        this.fxGroup.remove(f.mesh);
        this.fallingObjects.splice(i, 1);
        this.setpieceShake = 0.22;
        this._spawnShockwave(new THREE.Vector3(1.55, 2.25, 0.0), f.color, 1.35);
        this._spawnCelebrationBurst(new THREE.Vector3(1.55, 2.28, 0.0), 'fire', 10);
      }
    }

    // Projectiles + glowing trail puffs
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      const f = Math.min(1, p.age / p.dur);
      p.mesh.position.lerpVectors(p.start, p.end, f);
      p.mesh.position.y += Math.sin(f * Math.PI) * 1.05;
      // Leave shimmering trail sparkles!
      const spark = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 6),
        mkMat(p.color, 0.2, { emissive: p.color, emissiveIntensity: 1.4 })
      );
      spark.position.copy(p.mesh.position);
      this.fxGroup.add(spark);
      this.particles.push({ mesh: spark, vx: 0, vy: 0.3, vz: 0, grav: 0, age: 0, life: 0.28 });
      if (f >= 1) {
        this.fxGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Expanding shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const f = sw.age / sw.dur;
      if (f >= 1) {
        this.fxGroup.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
      } else {
        sw.mesh.scale.setScalar(0.4 + f * sw.maxScale);
        sw.mesh.material.opacity = (1 - f) * 0.85;
      }
    }

    // Celebration particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.fxGroup.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vy -= (p.grav ?? 3.8) * dt;
        p.mesh.rotation.x += dt * 3.0;
        p.mesh.rotation.y += dt * 4.2;
        p.mesh.scale.setScalar(Math.max(0.05, 1 - (p.age / p.life) * 0.65));
      }
    }
  }
}
