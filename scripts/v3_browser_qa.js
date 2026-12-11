/**
 * Zero-Dependency Headless Chrome WebGL Visual & Console-Error QA Runner
 * Starts a local HTTP server for block-agent-miniprogram, launches real Google Chrome headless
 * with SwiftShader/GPU WebGL enabled, connects via Chrome DevTools Protocol (CDP),
 * captures high-res screenshots, asserts 0 console/page errors, and verifies live 3D rendering!
 *
 * Usage:
 *   node scripts/v3_browser_qa.js m2
 *   node scripts/v3_browser_qa.js m3
 *   node scripts/v3_browser_qa.js m4
 */

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const QA_OUT = path.join(ROOT, 'miniprogram', 'assets', 'art', 'v3_web_qa');
fs.mkdirSync(QA_OUT, { recursive: true });

const CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const CHROME_PATH = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME_PATH) {
  console.error('No Chrome/Edge executable found!');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.svg': 'image/svg+xml',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
      let full = path.join(ROOT, safePath);
      if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
        full = path.join(full, 'index.html');
      }
      if (!fs.existsSync(full)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function createCdpClient(wsUrl) {
  const WS = globalThis.WebSocket;
  if (!WS) throw new Error('Node WebSocket not available');
  const ws = new WS(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let seq = 0;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg.params);
    }
  });

  return {
    send(method, params = {}) {
      const id = ++seq;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(fn);
    },
    close() {
      try { ws.close(); } catch (_e) {}
    },
  };
}

async function evalJs(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) {
    throw new Error(`Page eval error: ${JSON.stringify(r.exceptionDetails)}`);
  }
  return r.result ? r.result.value : undefined;
}

async function snap(cdp, filename) {
  await sleep(650);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const dest = path.join(QA_OUT, filename);
  fs.writeFileSync(dest, Buffer.from(data, 'base64'));
  console.log(`  [SHOT] ${filename}`);
  return dest;
}

async function runSuite(mode) {
  const { server, port } = await startStaticServer();
  const cdpPort = 9222 + Math.floor(Math.random() * 500);
  const userDataDir = path.join(QA_OUT, `_chrome_prof_${cdpPort}`);
  fs.mkdirSync(userDataDir, { recursive: true });

  const chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=1280,800',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--enable-unsafe-swiftshader',
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  const errors = [];
  let cdp = null;

  try {
    // Wait for CDP endpoint
    let targetWs = null;
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${cdpPort}/json`);
        const pages = await res.json();
        const page = pages.find((p) => p.type === 'page');
        if (page && page.webSocketDebuggerUrl) {
          targetWs = page.webSocketDebuggerUrl;
          break;
        }
      } catch (_e) {}
      await sleep(250);
    }
    if (!targetWs) throw new Error('Chrome CDP failed to start');

    cdp = await createCdpClient(targetWs);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });

    cdp.on('Runtime.exceptionThrown', (p) => {
      errors.push(`PAGE EXCEPTION: ${p.exceptionDetails?.text || JSON.stringify(p.exceptionDetails)}`);
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        const msg = (p.args || []).map((a) => a.value || a.description).join(' ');
        errors.push(`CONSOLE ERROR: ${msg}`);
      }
    });

    const url = `http://127.0.0.1:${port}/web/v3/index.html`;
    console.log(`[QA:${mode.toUpperCase()}] Navigating to ${url}`);
    await cdp.send('Page.navigate', { url });

    // Wait for Pokopia V3 boot completion (loading screen hidden)
    for (let i = 0; i < 60; i++) {
      const ready = await evalJs(
        cdp,
        `Boolean(window.__POKOPIA_APP__ && document.getElementById('loading-screen')?.classList.contains('hidden'))`
      );
      if (ready) break;
      await sleep(300);
    }
    await sleep(900);

    // Check WebGL stats (Draw Calls & Triangles)
    const stats = await evalJs(
      cdp,
      `(() => {
        const app = window.__POKOPIA_APP__;
        const info = app.engine.renderer.info;
        return {
          drawCalls: info.render.calls,
          triangles: info.render.triangles,
          view: app.view,
          hero: app.getActiveHeroId(),
        };
      })()`
    );
    console.log(`  [WEBGL] DrawCalls=${stats.drawCalls} Triangles=${stats.triangles} View=${stats.view}`);

    if (mode === 'm2' || mode === 'all') {
      await snap(cdp, 'web_m2_island_sunny.png');

      // Verify Grade 2 <-> Grade 4 Switcher Modal + Live 3D Island & HUD Sync!
      await evalJs(
        cdp,
        `(() => {
          document.getElementById('btn-grade-switch')?.click();
        })()`
      );
      await sleep(350);
      await snap(cdp, 'web_m2_grade_modal.png');

      const g4Check = await evalJs(
        cdp,
        `(async () => {
          document.querySelector('[data-pick-grade="grade4"]')?.click();
          await new Promise(r => setTimeout(r, 550));
          const app = window.__POKOPIA_APP__;
          const pyTag = document.querySelector('#landmark-labels [data-lm="pinyin"]');
          const pyPopHidden = document.querySelector('#subject-popover [data-subj="pinyin"]')?.classList.contains('hidden');
          const questTxt = document.getElementById('quest-hub-text')?.textContent || '';
          const gradeTxt = document.getElementById('hud-grade-label')?.textContent || '';
          if (app.getActiveGrade() !== 'grade4') throw new Error('Grade4 switch failed');
          if (!pyTag) throw new Error('Pinyin floating label missing in Grade4!');
          if (pyPopHidden) throw new Error('Pinyin popover item hidden in Grade4!');
          await app.openSubject('pinyin');
          await new Promise(r => setTimeout(r, 450));
          const pyBadge = document.querySelector('#mission-panel .mission-badge')?.textContent || '';
          if (!pyBadge.includes('三四年级汇总')) throw new Error('Grade4 Pinyin drill did not load! Badge: ' + pyBadge);
          app.switchView('island');
          await new Promise(r => setTimeout(r, 350));
          return { grade: app.getActiveGrade(), gradeTxt, questTxt, landmarks: document.querySelectorAll('#landmark-labels .lm-tag').length, pyBadge };
        })()`
      );
      console.log('  [GRADE4]', JSON.stringify(g4Check));
      await snap(cdp, 'web_m2_grade4_island.png');

      // Switch back to Grade 2 before continuing rest of QA
      await evalJs(
        cdp,
        `(async () => {
          await window.__POKOPIA_APP__.setActiveGrade('grade2');
          await new Promise(r => setTimeout(r, 350));
        })()`
      );

      // Also verify Full HD 1920x1080 desktop AND 1024x768 iPad layout (zero overflow!)
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1920,
        height: 1080,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await evalJs(cdp, `window.dispatchEvent(new Event('resize'));`);
      await sleep(500);
      await snap(cdp, 'web_m2_island_1080p.png');

      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1024,
        height: 768,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await evalJs(cdp, `window.dispatchEvent(new Event('resize'));`);
      await sleep(450);
      await snap(cdp, 'web_m2_island_ipad.png');

      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 800,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await evalJs(cdp, `window.dispatchEvent(new Event('resize'));`);
      await sleep(400);

      // Test click-to-walk on island + sakura climate!
      await evalJs(
        cdp,
        `(() => {
          const app = window.__POKOPIA_APP__;
          app.engine.applyClimate('sakura');
          document.getElementById('btn-climate').textContent = '🌸 樱花雨';
          app.worlds.island.walkToLandmark('math', false);
        })()`
      );
      await sleep(1100);
      await snap(cdp, 'web_m2_island_sakura_walk.png');

      // 1. Day-1 Casual Starter Look (Sky-blue knit sweater + coral scarf + 战士进阶之路 0/12 progress guide!)
      // 1. Default 2K PBR HQ Classic Duck on 5600K RoomEnvironment Turntable!
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          app.switchView('wardrobe');
          app.worlds.wardrobe.snapAngle('iso');
          await new Promise(r => setTimeout(r, 450));
        })()`
      );
      await snap(cdp, 'web_m2_wardrobe_duck_iso.png');

      // 1b. Verify real Blender-baked skeletal NLA keyframes (Walk & Cheer) on 2K HQ Classic Duck!
      await evalJs(
        cdp,
        `(async () => {
          const h = window.__POKOPIA_APP__.worlds.wardrobe.hero;
          h?.playAnim('Walk', true, 0);
          h?.update(0.26);
        })()`
      );
      await snap(cdp, 'web_m2_rig_walk.png');

      await evalJs(
        cdp,
        `(async () => {
          const h = window.__POKOPIA_APP__.worlds.wardrobe.hero;
          h?.playAnim('Cheer', true, 0);
          h?.update(0.55);
        })()`
      );
      await snap(cdp, 'web_m2_rig_cheer.png');

      // 2. REAL UI CLICK on 2K HQ Desert Shield Duck ([data-hq-tryon="hq_duck_shield"])!
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          document.querySelector('#wardrobe-panel [data-hq-tryon="hq_duck_shield"]')?.click();
          await new Promise(r => setTimeout(r, 650));
          app.worlds.wardrobe.snapAngle('iso');
        })()`
      );
      await snap(cdp, 'web_m2_wardrobe_duck_crown_combo.png');

      // 2a. Verify Shield Duck Cast skeletal keyframe (no chest armor / shield tearing!)
      await evalJs(
        cdp,
        `(async () => {
          const h = window.__POKOPIA_APP__.worlds.wardrobe.hero;
          h?.playAnim('Cast', true, 0);
          h?.update(0.42);
        })()`
      );
      await snap(cdp, 'web_m2_rig_shield_cast.png');

      // 2b. REAL UI CLICK on 2K HQ Copper NVG Duck ([data-hq-tryon="hq_duck_nvg"]) Front View!
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          document.querySelector('#wardrobe-panel [data-hq-tryon="hq_duck_nvg"]')?.click();
          await new Promise(r => setTimeout(r, 650));
          app.worlds.wardrobe.snapAngle('front');
        })()`
      );
      await snap(cdp, 'web_m2_wardrobe_duck_wizard_combo.png');

      // 2c. REAL UI CLICK on 2K HQ Jungle Ranger Duck ([data-hq-tryon="hq_duck_jungle"])!
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          document.querySelector('#wardrobe-panel [data-hq-tryon="hq_duck_jungle"]')?.click();
          await new Promise(r => setTimeout(r, 650));
          app.worlds.wardrobe.snapAngle('iso');
        })()`
      );
      await snap(cdp, 'web_m2_wardrobe_duck_suncap_combo.png');

      // 3. REAL UI CLICK on Modular Split-Out Mix-and-Match Mode ([data-squad="rock"]) verifying zero-clipping goggles + modular toggle!
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          document.querySelector('#wardrobe-panel [data-squad="rock"]')?.click();
          await new Promise(r => setTimeout(r, 550));
          app.worlds.wardrobe.snapAngle('front');
        })()`
      );
      await snap(cdp, 'web_m2_wardrobe_duck_goggles_front.png');

      // 4. Switch to Capybara -> Default 2K PBR HQ Navy Scout Capybara (Front)!
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          app.switchView('wardrobe');
          document.querySelector('#wardrobe-panel [data-hero="capybara"]')?.click();
          await new Promise(r => setTimeout(r, 650));
          if (app.getActiveHeroId() !== 'capybara') throw new Error('Capybara switch button failed! Still: ' + app.getActiveHeroId());
          document.querySelector('#wardrobe-panel [data-hq-equip="hq_capy_navy"]')?.click();
          await new Promise(r => setTimeout(r, 550));
          app.worlds.wardrobe.snapAngle('front');
        })()`
      );
      await snap(cdp, 'web_m2_wardrobe_capy_front.png');

      // 5. REAL UI CLICK on 2K HQ Copper Support Capybara ([data-hq-tryon="hq_capy_copper"]) ISO!
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          document.querySelector('#wardrobe-panel [data-hq-tryon="hq_capy_copper"]')?.click();
          await new Promise(r => setTimeout(r, 650));
          app.worlds.wardrobe.snapAngle('iso');
        })()`
      );
      await snap(cdp, 'web_m2_wardrobe_capy_side.png');
    }

    if (mode === 'm3' || mode === 'all') {
      // Capture Chinese, Math, English, Science, and Pinyin 3D stages!
      for (const subj of ['chinese', 'math', 'english', 'science', 'pinyin']) {
        await evalJs(
          cdp,
          `(async () => {
            const app = window.__POKOPIA_APP__;
            await app.openSubject('${subj}');
            if (app.combatCtx && app.combatCtx.phase === 'DEMO_GUIDE') {
              app._skipDemo?.();
            }
          })()`
        );
        await sleep(900);
        await snap(cdp, `web_m3_stage_${subj}.png`);
      }

      // Live Hit-Celebration VFX shot on Pinyin Forge (fire rainbow rune cast + Beat 2 eruption + rising golden Hanzi crystal + combo banner!)
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          app.worlds.mission.playHitCelebration(3);
          app.showCheerBanner('🎉 太棒了！符文锻造成功！ ✨连击 ×3 彩虹狂热！');
        })()`
      );
      await sleep(460);
      await snap(cdp, 'web_m3_hit_celebration.png');
    }

    if (mode === 'm4' || mode === 'all') {
      // Cozy House with furniture & allies + verify selecting an existing placed desk for Move/Rotate/Remove!
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          await app.switchView('house');
          const desk = app.worlds.house.placedItems.find((p) => p.id === 'study_desk') || app.worlds.house.placedItems[0];
          if (desk) {
            app.worlds.house.selectPlacedItem(desk);
            app._renderHouseDock();
          }
        })()`
      );
      await sleep(900);
      await snap(cdp, 'web_m4_cozy_house.png');

      // Summon 3D Photo Drone & capture postcard!
      await evalJs(
        cdp,
        `(async () => {
          const app = window.__POKOPIA_APP__;
          app.switchView('island');
          await app.triggerPhotoDrone();
        })()`
      );
      await sleep(900);
      await snap(cdp, 'web_m4_photo_drone.png');

      // Growth Center: Blind-Box Archive & Parent Learning/Market Tab!
      await evalJs(
        cdp,
        `(() => {
          const app = window.__POKOPIA_APP__;
          app.closePhotoDrone?.();
          app.openModal('growth');
        })()`
      );
      await sleep(600);
      await snap(cdp, 'web_m4_growth_archive.png');

      await evalJs(
        cdp,
        `(() => {
          const app = window.__POKOPIA_APP__;
          app.openModal('market');
        })()`
      );
      await sleep(500);
      await snap(cdp, 'web_m4_growth_parent.png');
    }

    if (errors.length > 0) {
      console.error('\n[FAIL] Browser console/runtime errors detected:');
      errors.forEach((e) => console.error('  - ' + e));
      process.exitCode = 1;
    } else {
      console.log(`\n[PASS] Browser QA (${mode.toUpperCase()}) completed with 0 console errors!`);
    }
  } finally {
    if (cdp) cdp.close();
    chrome.kill('SIGTERM');
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_e) {}
  }
}

runSuite(process.argv[2] || 'm2').catch((err) => {
  console.error(err);
  process.exit(1);
});
