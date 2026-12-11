/**
 * Pokopia V3 Core 3D Scene Engine (Vibrant Sunny Edition)
 * - Crisp, joyful saturated Nintendo Pokopia color palette (ZERO milky close-range grey fog!)
 * - Distinct per-subject sky biomes (Chinese Sakura, Math Sky Cloud, English Tropical Coast, Science Mint Camp, Pinyin Warm Sunset Forge)
 * - Camera impact micro-punch & celebratory bounce + soft UnrealBloomPass
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const CLIMATES = {
  sunny: {
    label: '晴天',
    icon: '☀️',
    skyTop: 0x52b6ff,
    skyBot: 0xdff5ff,
    fogColor: 0xcbeeff,
    sunColor: 0xfffaf0,
    sunIntensity: 1.78,
    hemiSky: 0xfff7ec,
    hemiGround: 0xf5c898,
    hemiIntensity: 0.80,
    bloomStrength: 0.16,
    petalRate: 0.18,
  },
  sunset: {
    label: '落日',
    icon: '🌇',
    skyTop: 0xff8c5a,
    skyBot: 0xffe4b3,
    fogColor: 0xffd7a8,
    sunColor: 0xffce8a,
    sunIntensity: 1.85,
    hemiSky: 0xffdfc2,
    hemiGround: 0xd99b88,
    hemiIntensity: 0.78,
    bloomStrength: 0.22,
    petalRate: 0.35,
  },
  sakura: {
    label: '樱花雨',
    icon: '🌸',
    skyTop: 0xffb3cf,
    skyBot: 0xfff4eb,
    fogColor: 0xffe9f0,
    sunColor: 0xfff7f0,
    sunIntensity: 1.72,
    hemiSky: 0xffedf4,
    hemiGround: 0xf5c7b2,
    hemiIntensity: 0.82,
    bloomStrength: 0.18,
    petalRate: 1.0,
  },
};

const SUBJECT_SKIES = {
  chinese: { skyTop: 0xff9ec2, skyBot: 0xfff3e6, fogColor: 0xffe8f0, petalColor: 0xff9ec2, petalRate: 0.85 },
  math:    { skyTop: 0x3da8ff, skyBot: 0xdcf4ff, fogColor: 0xc6ebff, petalColor: 0xffe46b, petalRate: 0.25 },
  english: { skyTop: 0x3ec4ff, skyBot: 0xfff4d4, fogColor: 0xd2f4ff, petalColor: 0xffffff, petalRate: 0.2 },
  science: { skyTop: 0x4fd4c6, skyBot: 0xeafff7, fogColor: 0xd5faf2, petalColor: 0x9ef5d8, petalRate: 0.3 },
  pinyin:  { skyTop: 0xff844b, skyBot: 0xffe8ba, fogColor: 0xffdcb0, petalColor: 0xffc44d, petalRate: 0.55 },
};

export class PokopiaSceneEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.climateKey = 'sunny';
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.updatables = new Set();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Khronos PBR Neutral Tone Mapping: 100% pure juicy Pop-Mart mango/coral/meadow colors with velvety 3D depth!
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(CLIMATES.sunny.fogColor);
    // Distant linear fog ONLY (near=26, far=76) -> foreground heroes & stages stay 100% CRISP & SATURATED!
    this.scene.fog = new THREE.Fog(CLIMATES.sunny.fogColor, 26, 76);

    this.camera = new THREE.PerspectiveCamera(
      36,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      160
    );
    this.camera.position.set(0, 12.5, 16.5);
    this.camera.lookAt(0, 1.0, 0);

    this.camTargetPos = this.camera.position.clone();
    this.camTargetLook = new THREE.Vector3(0, 1.0, 0);
    this.camCurrentLook = new THREE.Vector3(0, 1.0, 0);
    this.manualCameraControl = false;
    this.cameraPunch = 0;
    this.activePetalRate = 0.2;

    this._setupStudioEnvironment();
    this._setupLights();
    this._setupSkyDome();
    this._setupPetals();

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      CLIMATES.sunny.bloomStrength,
      0.48,
      0.88
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.worldRoot = new THREE.Group();
    this.worldRoot.name = 'PokopiaWorldRoot';
    this.scene.add(this.worldRoot);

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);

    this.applyClimate('sunny');
    this._raf = 0;
    this._running = false;
  }

  _setupStudioEnvironment() {
    // Procedural Pop-Mart Softbox Studio IBL (zero network, instant warm cyclorama wrap-around satin vinyl reflections!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0xf6efe6);

    const addPanel = (color, intensity, pos, rot, size) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(size[0], size[1]),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      envScene.add(m);
    };
    // Overhead giant main softbox (creamy silk specular highlight across helmets, goggles & vinyl tops!)
    addPanel(0xfffdf8, 2.2, [0, 7, 1], [Math.PI / 2, 0, 0], [14, 14]);
    // Front-left warm apricot fill bounce (keeps cheeks, beak & feet luminous and juicy!)
    addPanel(0xffe6cc, 1.5, [-7, 2.5, 6], [0, Math.PI / 3, 0], [10, 8]);
    // Front-right soft daylight studio panel
    addPanel(0xf5f9ff, 1.35, [7, 3.0, 6], [0, -Math.PI / 3, 0], [10, 8]);
    // Back-top warm rim panel
    addPanel(0xfff1dc, 1.45, [0, 5.5, -8], [Math.PI / 6, 0, 0], [12, 6]);
    // Warm creamy studio floor bounce (eliminates dark muddy shadows under belly, chin & paws!)
    addPanel(0xffe4c4, 1.15, [0, -5, 0], [-Math.PI / 2, 0, 0], [18, 18]);

    const rt = pmrem.fromScene(envScene, 0.04);
    this.islandEnvTexture = rt.texture;
    // Neutral 5600K RoomEnvironment for 2K PBR HQ Blind-Box Showcase (exact README_WINDOWS_IMPORT.md spec!)
    this.studioEnvTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.islandEnvTexture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xfff7ec, 0xf5c898, 0.80);
    this.scene.add(this.hemiLight);

    // Warm overhead-front key light with silky soft shadow radius & crisp sculptural 3D volume
    this.sunLight = new THREE.DirectionalLight(0xfffaf0, 1.78);
    this.sunLight.position.set(7.5, 16.5, 13.5);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 52;
    const d = 15;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.020;
    this.sunLight.shadow.radius = 4.5;
    this.scene.add(this.sunLight);

    // Soft warm-apricot front-left fill light (keeps shaded side warm & rich without flattening 3D volume!)
    this.fillLight = new THREE.DirectionalLight(0xffe6c7, 0.48);
    this.fillLight.position.set(-9, 6.5, 12);
    this.scene.add(this.fillLight);

    // Warm satin top-back rim light (gives velvety Pop-Mart highlight along helmet, vest & wings!)
    this.rimLight = new THREE.DirectionalLight(0xfff1dc, 0.62);
    this.rimLight.position.set(-5, 11, -11);
    this.scene.add(this.rimLight);
  }

  _setupSkyDome() {
    const geo = new THREE.SphereGeometry(85, 24, 16);
    this.skyUniforms = {
      topColor: { value: new THREE.Color(CLIMATES.sunny.skyTop) },
      bottomColor: { value: new THREE.Color(CLIMATES.sunny.skyBot) },
    };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = smoothstep(-0.08, 0.52, h);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(geo, mat);
    this.scene.add(this.skyDome);

    this.cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.0,
    });
    const puffGeo = new THREE.SphereGeometry(1, 14, 10);
    const cloudPositions = [
      [-15, 11, -18, 1.4],
      [13, 12, -19, 1.55],
      [-19, 9.5, -2, 1.15],
      [20, 10.5, -5, 1.3],
      [0, 13.5, -23, 1.75],
    ];
    cloudPositions.forEach(([cx, cy, cz, sc], idx) => {
      const c = new THREE.Group();
      c.position.set(cx, cy, cz);
      c.scale.setScalar(sc);
      [
        [0, 0, 0, 1.4, 0.9, 1.0],
        [-1.1, -0.15, 0.2, 0.95, 0.72, 0.85],
        [1.15, -0.12, -0.15, 1.0, 0.76, 0.9],
        [0.35, 0.45, 0.1, 0.85, 0.65, 0.8],
      ].forEach(([ox, oy, oz, sx, sy, sz]) => {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        m.position.set(ox, oy, oz);
        m.scale.set(sx, sy, sz);
        c.add(m);
      });
      c.userData = { baseX: cx, speed: 0.24 + (idx % 3) * 0.08, phase: idx * 1.4 };
      this.cloudGroup.add(c);
    });
    this.scene.add(this.cloudGroup);
  }

  _setupPetals() {
    const count = 90;
    const geo = new THREE.PlaneGeometry(0.20, 0.13);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffb3cc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    this.petals = new THREE.InstancedMesh(geo, mat, count);
    this.petals.frustumCulled = false;
    this.petalData = [];
    this._dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      this.petalData.push({
        x: (Math.random() - 0.5) * 24,
        y: Math.random() * 14 + 1,
        z: (Math.random() - 0.5) * 20,
        vx: 0.35 + Math.random() * 0.45,
        vy: -(0.65 + Math.random() * 0.7),
        phase: Math.random() * Math.PI * 2,
        rotSpeed: 1.5 + Math.random() * 2.0,
      });
    }
    this.scene.add(this.petals);
  }

  applyClimate(key) {
    const c = CLIMATES[key] || CLIMATES.sunny;
    this.climateKey = key in CLIMATES ? key : 'sunny';
    this.skyUniforms.topColor.value.setHex(c.skyTop);
    this.skyUniforms.bottomColor.value.setHex(c.skyBot);
    this.scene.background.setHex(c.fogColor);
    this.scene.fog.color.setHex(c.fogColor);
    this.sunLight.color.setHex(c.sunColor);
    this.sunLight.intensity = c.sunIntensity;
    this.hemiLight.color.setHex(c.hemiSky);
    this.hemiLight.groundColor.setHex(c.hemiGround);
    this.hemiLight.intensity = c.hemiIntensity;
    this.bloomPass.strength = c.bloomStrength;
    this.activePetalRate = c.petalRate;
    this.petals.material.color.setHex(key === 'sakura' ? 0xffa3c4 : key === 'sunset' ? 0xffe09a : 0xfff5c0);
    return { key: this.climateKey, ...c };
  }

  applySubjectSky(subject) {
    const s = SUBJECT_SKIES[subject];
    if (!s) return this.applyClimate(this.climateKey);
    this.skyUniforms.topColor.value.setHex(s.skyTop);
    this.skyUniforms.bottomColor.value.setHex(s.skyBot);
    this.scene.background.setHex(s.fogColor);
    this.scene.fog.color.setHex(s.fogColor);
    this.petals.material.color.setHex(s.petalColor);
    this.activePetalRate = s.petalRate;
  }

  restoreClimateSky() {
    this.applyClimate(this.climateKey);
  }

  cycleClimate() {
    const order = ['sunny', 'sunset', 'sakura'];
    const next = order[(order.indexOf(this.climateKey) + 1) % order.length];
    return this.applyClimate(next);
  }

  pulseCameraImpact(strength = 0.55) {
    this.cameraPunch = Math.min(1.0, this.cameraPunch + strength);
  }

  setCameraTarget(pos, lookAt, immediate = false) {
    this.manualCameraControl = false;
    this.camTargetPos.set(pos[0], pos[1], pos[2]);
    this.camTargetLook.set(lookAt[0], lookAt[1], lookAt[2]);
    if (immediate) {
      this.camera.position.copy(this.camTargetPos);
      this.camCurrentLook.copy(this.camTargetLook);
      this.camera.lookAt(this.camCurrentLook);
    }
  }

  setEnvironmentVisible(visible) {
    this.cloudGroup.visible = visible;
    this.petals.visible = visible;
    this.skyDome.visible = visible;
  }

  setStudioMode(enabled) {
    if (enabled) {
      this.skyDome.visible = false;
      this.cloudGroup.visible = false;
      this.petals.visible = false;
      this.scene.background.setHex(0xece9e3);
      this.scene.fog.color.setHex(0xece9e3);
      // 5600K Neutral White Studio + RoomEnvironment (exact README_WINDOWS_IMPORT.md spec for 2K white-balanced PBR!)
      this.scene.environment = this.studioEnvTexture || this.islandEnvTexture;
      this.scene.environmentIntensity = 0.78;
      this.sunLight.color.setHex(0xffffff);
      this.sunLight.intensity = 1.32;
      this.fillLight.color.setHex(0xf3f7ff);
      this.fillLight.intensity = 0.58;
      this.rimLight.color.setHex(0xf2f7ff);
      this.rimLight.intensity = 0.75;
      this.hemiLight.color.setHex(0xffffff);
      this.hemiLight.groundColor.setHex(0xe6e9ef);
      this.hemiLight.intensity = 0.76;
      this.bloomPass.strength = 0.06;
    } else {
      this.skyDome.visible = true;
      this.scene.environment = this.islandEnvTexture;
      this.scene.environmentIntensity = 0.42;
      this.fillLight.color.setHex(0xffe6c7);
      this.fillLight.intensity = 0.48;
      this.rimLight.color.setHex(0xfff1dc);
      this.rimLight.intensity = 0.62;
      this.restoreClimateSky();
    }
  }

  addUpdatable(fn) {
    this.updatables.add(fn);
    return () => this.updatables.delete(fn);
  }

  resize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  start() {
    if (this._running) return;
    this._running = true;
    this.clock.start();
    const tick = () => {
      if (!this._running) return;
      this._raf = requestAnimationFrame(tick);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;

      if (!this.manualCameraControl) {
        const lerpAlpha = 1 - Math.exp(-5.4 * dt);
        this.camera.position.lerp(this.camTargetPos, lerpAlpha);
        this.camCurrentLook.lerp(this.camTargetLook, lerpAlpha);
        if (this.cameraPunch > 0.005) {
          this.cameraPunch *= Math.exp(-7.5 * dt);
          const dir = this.camCurrentLook.clone().sub(this.camera.position).normalize();
          this.camera.position.addScaledVector(dir, this.cameraPunch * 0.25);
          this.camera.position.y += Math.sin(this.elapsed * 42) * this.cameraPunch * 0.05;
        }
        this.camera.lookAt(this.camCurrentLook);
      }

      if (this.cloudGroup.visible) {
        for (const c of this.cloudGroup.children) {
          c.position.x += c.userData.speed * dt;
          if (c.position.x > 28) c.position.x = -28;
          c.position.y += Math.sin(this.elapsed * 0.6 + c.userData.phase) * 0.002;
        }
      }

      if (this.petals.visible) {
        const activeCount = Math.floor(this.petalData.length * this.activePetalRate);
        for (let i = 0; i < this.petalData.length; i++) {
          const p = this.petalData[i];
          if (i >= activeCount) {
            this._dummy.scale.setScalar(0);
          } else {
            p.x += (p.vx + Math.sin(this.elapsed * 1.4 + p.phase) * 0.35) * dt;
            p.y += p.vy * dt;
            if (p.y < 0.2) {
              p.y = 13 + Math.random() * 3;
              p.x = (Math.random() - 0.5) * 24;
            }
            if (p.x > 14) p.x = -14;
            this._dummy.position.set(p.x, p.y, p.z);
            this._dummy.rotation.set(
              this.elapsed * p.rotSpeed + p.phase,
              this.elapsed * p.rotSpeed * 0.7,
              p.phase
            );
            this._dummy.scale.setScalar(1.05);
          }
          this._dummy.updateMatrix();
          this.petals.setMatrixAt(i, this._dummy.matrix);
        }
        this.petals.instanceMatrix.needsUpdate = true;
      }

      for (const fn of this.updatables) {
        fn(dt, this.elapsed);
      }

      this.composer.render();
    };
    tick();
  }

  captureDataURL() {
    this.composer.render();
    return this.canvas.toDataURL('image/png');
  }
}
