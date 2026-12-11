/**
 * Pokopia V3 360° Zero-Clipping Wardrobe Turntable Stage
 * - OrbitControls smooth 360° spin + quick 4-angle QA snaps (正面/侧面/背面/斜45°)
 * - Instant Duck <-> Capybara switch & co-origin SOCKET_* equipment swap (0.00mm clipping!)
 * - Live Idle / Walk / Cheer / Cast animation preview
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class WardrobeStage {
  constructor(engine, assets, sound) {
    this.engine = engine;
    this.assets = assets;
    this.sound = sound;

    this.group = new THREE.Group();
    this.group.name = 'PokopiaWardrobeStage';
    this.group.visible = false;
    this.active = false;
    this.hero = null;
    this.controls = null;
    this._heroLoadSeq = 0;
  }

  async init(heroCharId, equippedGearIds) {
    // Cozy Pokopia wooden turntable pedestal surrounded by voxel flowerbeds!
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.82, 0.36, 36),
      new THREE.MeshStandardMaterial({ color: 0xe6be8a, roughness: 0.62 })
    );
    ped.position.y = -0.18;
    ped.receiveShadow = true;
    ped.castShadow = true;
    this.group.add(ped);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.68, 0.08, 12, 42),
      new THREE.MeshStandardMaterial({ color: 0xffd24c, roughness: 0.42 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.01;
    this.group.add(rim);

    // Clean warm creamy Pop-Mart cyclorama studio floor matching reference photo!
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(22, 48),
      new THREE.MeshStandardMaterial({ color: 0xf1ece3, roughness: 0.92 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.36;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Subtle soft warm decorative outer pedestal ring for museum collectible feel
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.22, 48),
      new THREE.MeshBasicMaterial({ color: 0xedd8b8, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = -0.352;
    this.group.add(outerRing);

    this.controls = new OrbitControls(this.engine.camera, this.engine.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 7.2;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.target.set(0, 1.05, 0);
    this.controls.enabled = false;

    await this.showHero(heroCharId, equippedGearIds);
  }

  async showHero(charId, equippedGearIds = []) {
    const seq = ++this._heroLoadSeq;
    const inst = await this.assets.createCharacterInstance(charId, equippedGearIds);
    if (seq !== this._heroLoadSeq) return; // Stale concurrent load — discard cleanly!
    // Remove any existing hero instance so two heroes can NEVER overlap on the pedestal
    for (const child of [...this.group.children]) {
      if (child.name && child.name.startsWith('CharInstance_')) {
        this.group.remove(child);
      }
    }
    this.hero = inst;
    this.hero.root.position.set(0, 0, 0);
    this.hero.root.scale.setScalar(1.0);
    this.group.add(this.hero.root);
  }

  async updateGear(equippedGearIds = []) {
    if (this.hero) {
      await this.hero.applyEquippedGear(equippedGearIds);
      this.hero.playAnim('Cheer', false);
      this.sound.playPop();
    }
  }

  playPose(poseName) {
    if (!this.hero) return;
    const loop = poseName === 'Idle' || poseName === 'Walk';
    this.hero.playAnim(poseName, loop);
    this.sound.playPop();
  }

  snapAngle(angleKey) {
    // Shift lookAt target slightly right (+0.58) so hero frames cleanly in left-center 65% clear of side panel!
    const poses = {
      front: [0.58, 1.48, 5.45],
      side: [5.45, 1.48, 0.35],
      back: [-0.58, 1.48, -5.45],
      iso: [3.85, 2.52, 4.05],
    };
    const p = poses[angleKey] || poses.iso;
    this.engine.camera.position.set(p[0], p[1], p[2]);
    this.controls.target.set(angleKey === 'back' ? -0.45 : 0.45, 1.02, 0);
    this.controls.update();
    this.sound.playPop();
  }

  activate() {
    this.active = true;
    this.group.visible = true;
    this.engine.setStudioMode(true);
    this.engine.manualCameraControl = true;
    this.controls.enabled = true;
    this.snapAngle('iso');
  }

  deactivate() {
    this.active = false;
    this.group.visible = false;
    this.controls.enabled = false;
    this.engine.manualCameraControl = false;
    this.engine.setStudioMode(false);
  }

  update(dt) {
    if (!this.active) return;
    this.controls.update();
    if (this.hero) this.hero.update(dt);
  }
}
