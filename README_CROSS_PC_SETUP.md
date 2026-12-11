# 《积木特工队 V3 · 微缩箱庭生态岛》跨电脑开发完整工程包

本压缩包为**已精简清理的完整可运行代码与 3D 资产工程**（已自动剔除约 850 MB 的旧版截图缓存、V2 废弃模型、`.blend1` 备份与过时交接文档），解压到任意 Windows / macOS 电脑即可直接运行、测试并交由新的本地 Agent 继续开发！

## 一、新电脑 3 步快速上手

1. **解压**本压缩包到任意无特殊符号路径（例如 `D:\block-agent-miniprogram`）。
2. **立即运行游戏体验**：
   - **Windows**：双击 `启动学习工作台.bat`（自动检测 Python 或 Node.js，打开 `http://127.0.0.1:8765/web/v3/index.html`）；
   - **macOS / Linux**：终端进入目录运行 `python3 -m http.server 8765` 或 `node scripts/serve-v3.js 8765`，浏览器打开 `http://127.0.0.1:8765/web/v3/index.html`。
3. **移交给新电脑上的本地 Agent（Antigravity / Claude Code / Cursor / Codex）**：
   - 让 Agent 打开本文件夹，并发送第一条指令：
     > 「请先完整阅读 `docs/HANDOVER_MASTER_GUIDE.md` 和 `docs/MULTI_AGENT_AND_CHATGPT_SPLIT.md`，严格遵守所有工程红线与避坑记录。」

## 二、新电脑环境依赖与验收命令

- **必备**：Node.js v20+（用于跑 30/30 基线测试、56/56 GLB 门禁及本地静态服）
- **如需重做 3D 建模 / 绑骨骼动画**：安装 Blender 5.x（在命令行把 `blender` 换成新电脑的 Blender 路径）
- **如需无头 Chrome WebGL 自动截图验收**：本机已装 Google Chrome 或 Edge 即可

### 验收自检命令（解压后建议先跑一遍确认环境全绿）
```bash
# 1. 核心学习与题库单元测试（必须 30/30 PASS）
node --test tests/*.test.js
# （注：Windows PowerShell 5.1 请用：node --test (Get-ChildItem tests\*.test.js | ForEach-Object { $_.FullName })）

# 2. 56 个 3D GLB 模型合约门禁（必须 56/56 PASS）
node scripts/v3_verify_m1.js

# 3. 无头 Chrome WebGL 真机实拍（Node v20 需加 --experimental-websocket）
node --experimental-websocket scripts/v3_browser_qa.js m2
```

## 三、本包目录总览
- `docs/`：最新交接总手册（`HANDOVER_MASTER_GUIDE.md`）、多 Agent/ChatGPT 分工手册（`MULTI_AGENT_AND_CHATGPT_SPLIT.md`）、V3 蓝图、9 款 2K 原模导入规范 + `visual_baseline/`（8 张最新真机实拍基线图）
- `miniprogram/`：冻结的学习内核（`core/`）、已核实五科题库（`content/`）、接口契约（`types/`）与小程序页面
- `web/v3/`：V3 全部 Three.js 3D 场景与 UI 源码（`web/engine-bundle.js` + `web/vendor/` 全离线 Three.js r170 + Draco WASM + RoomEnvironment）
- `web/assets/v3/models/`：全部 **56 个 3D GLB 模型**（含 `hq/` 下 9 款 6 万面 2K PBR 盲盒整模 + 47 款可拆装配件/场景/家具/体素块）
- `scripts/`：全部 Blender 建模烘焙脚本、GLB 合约门禁、Chrome WebGL QA 脚本与本地服务器
- `tests/`：30 个核心基线单元测试
