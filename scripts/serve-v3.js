/** Zero-dependency local HTTP static server for 启动学习工作台.bat / .command */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

function getLanIps() {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces() || {})) {
    for (const info of list || []) {
      if (info && info.family === 'IPv4' && !info.internal) ips.push(info.address);
    }
  }
  return ips;
}

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.argv[2] || 8765);
const HOST = process.env.HOST || '0.0.0.0';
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
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  const safe = path.normalize(u).replace(/^(\.\.[/\\])+/, '');
  let full = path.join(ROOT, safe);
  if (fs.existsSync(full) && fs.statSync(full).isDirectory()) full = path.join(full, 'index.html');
  if (!fs.existsSync(full)) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(full).pipe(res);
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.log(`[提示] 端口 ${PORT} 已在运行，请直接在浏览器打开 http://127.0.0.1:${PORT}/web/v3/index.html`);
    process.exit(0);
  }
  console.error('[启动失败]', err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`[电脑本机访问] http://127.0.0.1:${PORT}/web/v3/index.html`);
  const lanIps = getLanIps();
  if (lanIps.length > 0) {
    console.log(`[同 Wi-Fi 平板/手机访问] http://${lanIps[0]}:${PORT}/web/v3/index.html`);
  }
});
