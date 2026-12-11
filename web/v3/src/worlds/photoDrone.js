/**
 * Pokopia V3 Summonable 3D Photo Drone & Growth Postcard Generator (M4)
 * - Spawns our real M1 prop_photo_drone.glb hovering beside the hero
 * - Switches camera to cinematic close-up diorama framing
 * - Captures high-res PNG postcard with warm Pokopia stamp frame -> saves to localStorage & downloadable!
 */
import * as THREE from 'three';

const POSTCARD_STORAGE_KEY = 'pokopia_v3_postcards_v1';

export class PhotoDroneController {
  constructor(engine, assets, sound) {
    this.engine = engine;
    this.assets = assets;
    this.sound = sound;
    this.droneMesh = null;
    this.active = false;
    this.savedCameraPos = new THREE.Vector3();
    this.savedCameraLook = new THREE.Vector3();
  }

  async init() {
    // Lazy-loaded on first open() so Tier-1 startup stays blazing fast!
  }

  async _ensureDroneMesh() {
    if (this.droneMesh) return;
    this.droneMesh = await this.assets.createSimpleModel('prop_photo_drone.glb');
    this.droneMesh.scale.setScalar(0.85);
    this.droneMesh.visible = false;
    this.engine.scene.add(this.droneMesh);
  }

  listPostcards() {
    try {
      const raw = localStorage.getItem(POSTCARD_STORAGE_KEY);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) return list;
      }
    } catch (_e) {}
    return [];
  }

  _savePostcard(card) {
    const list = this.listPostcards();
    list.unshift(card);
    // Keep up to 10 compact postcards; auto-trim older ones if localStorage approaches quota
    let trimmed = list.slice(0, 10);
    while (trimmed.length > 0) {
      try {
        localStorage.setItem(POSTCARD_STORAGE_KEY, JSON.stringify(trimmed));
        return { ok: true, list: trimmed };
      } catch (_e) {
        trimmed = trimmed.slice(0, trimmed.length - 1);
      }
    }
    return { ok: false, list: [] };
  }

  async open(focusPos = new THREE.Vector3(0, 1.4, 0)) {
    if (this.active) return null;
    await this._ensureDroneMesh();
    this.active = true;
    this.savedCameraPos.copy(this.engine.camTargetPos);
    this.savedCameraLook.copy(this.engine.camTargetLook);

    const camPos = [focusPos.x + 2.2, focusPos.y + 1.8, focusPos.z + 4.3];
    if (this.droneMesh) {
      this.droneMesh.visible = true;
      // Hover cleanly to the upper-left/side of the hero so the hero's smiling face stays 100% unobstructed!
      this.droneMesh.position.set(focusPos.x - 1.55, focusPos.y + 1.35, focusPos.z + 0.35);
      this.droneMesh.lookAt(focusPos.x, focusPos.y + 0.35, focusPos.z);
    }

    // Cinematic 3D close-up hero angle!
    this.engine.setCameraTarget(camPos, [focusPos.x - 0.15, focusPos.y + 0.35, focusPos.z]);
    this.sound.playPop();
    return camPos;
  }

  close() {
    if (!this.active) return;
    this.active = false;
    if (this.droneMesh) this.droneMesh.visible = false;
    this.engine.setCameraTarget(
      [this.savedCameraPos.x, this.savedCameraPos.y, this.savedCameraPos.z],
      [this.savedCameraLook.x, this.savedCameraLook.y, this.savedCameraLook.z]
    );
  }

  /**
   * Snap a crisp framed "成长纪念明信片" PNG dataURL!
   */
  capturePostcard(caption = '积木特工队 · 生态岛纪念') {
    this.sound.playShutter();
    // Hide the floating 3D drone prop for the captured frame so it never photobombs the postcard!
    const wasDroneVisible = Boolean(this.droneMesh?.visible);
    if (this.droneMesh) this.droneMesh.visible = false;
    this.engine.composer?.render();

    // Compose decorative cream postcard frame on an offscreen 2D canvas
    const srcW = this.engine.canvas.width;
    const srcH = this.engine.canvas.height;
    const outW = 640;
    const outH = 426;
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#FFF9EE';
    ctx.fillRect(0, 0, outW, outH);

    // Draw scaled WebGL frame inside warm cream border
    const pad = 26;
    const imgW = outW - pad * 2;
    const imgH = outH - pad * 2 - 58;
    const srcAspect = srcW / Math.max(1, srcH);
    const dstAspect = imgW / imgH;
    let sx = 0, sy = 0, sw = srcW, sh = srcH;
    if (srcAspect > dstAspect) {
      sw = srcH * dstAspect;
      sx = (srcW - sw) / 2;
    } else {
      sh = srcW / dstAspect;
      sy = (srcH - sh) / 2;
    }
    ctx.drawImage(this.engine.canvas, sx, sy, sw, sh, pad, pad, imgW, imgH);
    if (this.droneMesh && wasDroneVisible) this.droneMesh.visible = true;

    // Warm border & clean non-overlapping postcard caption stamp
    ctx.strokeStyle = '#E6CEAE';
    ctx.lineWidth = 4;
    ctx.strokeRect(pad, pad, imgW, imgH);

    const dateStr = new Date().toLocaleDateString('zh-CN');
    ctx.fillStyle = '#4A3324';
    ctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`📸 ${caption}`, pad + 6, outH - 28, imgW - 210);

    ctx.fillStyle = '#8B6B52';
    ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`积木特工队 · ${dateStr}`, outW - pad - 6, outH - 28);

    const dataUrl = c.toDataURL('image/jpeg', 0.88);
    const card = {
      id: `pc_${Date.now()}`,
      caption,
      date: dateStr,
      dataUrl,
      rawUrl: null,
    };
    this._savePostcard(card);
    return card;
  }

  update(dt, elapsed) {
    if (!this.active || !this.droneMesh) return;
    this.droneMesh.position.y += Math.sin(elapsed * 3.2) * 0.004;
    this.droneMesh.rotation.z = Math.sin(elapsed * 2.1) * 0.08;
  }
}
