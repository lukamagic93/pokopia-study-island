/**
 * Downloads and caches Three.js r170.0 ES Modules + Draco WASM decoder + Post-processing passes
 * locally into web/vendor/three/ so the Pokopia V3 app runs 100% offline with zero CDN dependency!
 */
const fs = require('fs');
const path = require('path');

const VERSION = '0.170.0';
const BASE_URL = `https://unpkg.com/three@${VERSION}`;
const OUT_ROOT = path.resolve(__dirname, '..', 'web', 'vendor', 'three');

const FILES = [
  'build/three.module.js',
  'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/loaders/DRACOLoader.js',
  'examples/jsm/controls/OrbitControls.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
  'examples/jsm/postprocessing/EffectComposer.js',
  'examples/jsm/postprocessing/Pass.js',
  'examples/jsm/postprocessing/RenderPass.js',
  'examples/jsm/postprocessing/MaskPass.js',
  'examples/jsm/postprocessing/ShaderPass.js',
  'examples/jsm/postprocessing/UnrealBloomPass.js',
  'examples/jsm/postprocessing/OutputPass.js',
  'examples/jsm/shaders/CopyShader.js',
  'examples/jsm/shaders/LuminosityHighPassShader.js',
  'examples/jsm/shaders/OutputShader.js',
  'examples/jsm/libs/draco/gltf/draco_decoder.wasm',
  'examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js',
];

const MIRRORS = [
  `https://cdn.jsdelivr.net/npm/three@${VERSION}`,
  `https://unpkg.com/three@${VERSION}`,
];

async function download(rel) {
  const dest = path.join(OUT_ROOT, rel);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 100) {
    console.log(`  [CACHED] ${rel}`);
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let lastErr;
  for (const base of MIRRORS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const url = `${base}/${rel}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(dest, buf);
        console.log(`  [SAVED]  ${rel} (${(buf.length / 1024).toFixed(1)} KB)`);
        return;
      } catch (err) {
        lastErr = err;
      }
    }
  }
  throw lastErr;
}

async function main() {
  console.log(`Vendoring Three.js r${VERSION} ESM + Draco WASM -> web/vendor/three/`);
  for (const f of FILES) {
    await download(f);
  }
  console.log('[OK] Three.js r170.0 vendored locally!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
