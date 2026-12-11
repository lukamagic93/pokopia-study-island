# 《积木特工队 V3 · 微缩箱庭生态岛》完整项目交接手册

> **生成时间**：2026-12-11  
> **适用对象**：接手后续 3D 建模、骨骼动画、玩法深化、题库扩展或微信小程序发布的 AI Agent 与人工开发者  
> **项目根目录**：`c:\Users\A9905\Downloads\学习闯关游戏\block-agent-miniprogram`  
> **一键本地运行**：双击根目录 `启动学习工作台.bat`（自动起本地 HTTP 服务并打开 `http://127.0.0.1:8765/web/v3/index.html`）

---

## 一、项目定位与当前总进度

本项目是面向**小学二年级上册（每日 20 分钟护眼学习效率）**的 3D 微缩箱庭学习闯关游戏，画风对标 **Pokémon Pokopia + Pop-Mart 盲盒手办软陶质感**。

### 当前已完成状态（全部通过自动化与真机实拍验收）

| 模块 | 当前状态 | 关键成果与验收指标 |
| :--- | :---: | :--- |
| **学习与成长内核** (`miniprogram/core/**`) | **已冻结 ✅** | BKT 掌握度、HLR 艾宾浩斯错题复习、1.2s 防盲猜锁、一错提示/二错队友示范、5+5 断点续关、GrowthHub 成长档案与盲盒抽卡；**30 / 30 单元测试全绿（~200ms）** |
| **已核实教材题库** (`miniprogram/content/**`) | **已冻结 ✅** | 2024 人教版二上语文 & 数学（1~6 乘除法+厘米和米，无旧版超纲题）、外研社福建版《新交际英语 3》、2024 苏教版二上科学、8 组 48 词拼音训练包 |
| **3D 资产与渲染引擎** (`web/v3/**`) | **M1–M4 完成 ✅** | 56 个 GLB 全部通过合约门禁（`scripts/v3_verify_m1.js`），含 **9 款 6 万面 + 2K PBR 盲盒整模**（`web/assets/v3/models/hq/`）+ **47 款 Blender 5.3.1 高清 Draco 模型**（4 位角色 + 19 件共原点 0 穿模装备 + 6 种体素地形块 + 12 件家具 + 5 座学科场景 + 拍照无人机） |
| **主生态岛与五科舞台** | **完成 ✅** | 3 气候切换（晴天/落日/樱花雨）、5 学科独立微缩场景舞台（语文樱花树林/数学云端工坊/英语灯塔码头/科学奇趣营地/拼音符文熔炉）、答题联动 3D 反馈与正确粒子动效 |
| **360° 换装台（双模式）** | **完成 ✅** | 默认启用 **9 款 2K PBR 高精盲盒整模**（小黄鸭 5 款 / 卡皮巴拉 4 款，5600K `RoomEnvironment` 标准白光棚 + 程序化呼吸/走步/欢呼/发射动画）；支持**一键切回「休闲初始卫衣 + 19 件独立拆装配件」自由混搭模式**；具备军衔进阶进度条、当前穿搭总览条与**一键取消试穿** |
| **3D 温馨小屋** | **完成 ✅** | 默认安全自由互动模式（杜绝误放）、直接点击房间里已摆家具弹出高亮绿环与 **`移动位置 / 原地旋转 / 收纳删掉 / 取消选中`**、20 步撤销、防小动物穿模保护 |
| **自动化验收工具链** | **完成 ✅** | 30/30 内核单测 + 56/56 GLB 合约脚本 + 无头 Chrome WebGL 真机截图 QA 脚本（0 Console Error） |

---

## 二、核心代码地图与本地工具路径

### 1. 本地关键可执行文件路径（Windows）
- **Node.js v20**：`"C:\Program Files\Adobe\Adobe Creative Cloud Experience\libs\node.exe"`
- **Blender 5.3.1**：`"G:\blender\blender.exe"`
- **Chrome（无头 WebGL QA 用）**：`C:\Program Files\Google\Chrome\Application\chrome.exe`

### 2. 核心目录与职责划分

```text
block-agent-miniprogram/
├── miniprogram/
│   ├── core/                    # [🔴 绝对冻结] BKT/HLR/FSM/Store/GrowthHub，严禁改动
│   ├── content/                 # [🔴 绝对冻结] 已核实五科题库，仅允许按原 Schema 追加新单元
│   └── types/                   # [🔴 绝对冻结] contracts.d.ts 与 constants.js
├── web/
│   ├── vendor/three/            # 离线 Three.js r170 + Draco WASM + RoomEnvironment.js
│   ├── assets/v3/models/
│   │   ├── hq/                  # 9 款 6 万面 2K PBR 盲盒整模（纯 glTF 2.0 Core，高度=1.0，朝+Z）
│   │   └── *.glb                # 47 款 Blender Draco 模型（角色含 5 个 SOCKET_* + 4 套 NLA 动画）
│   └── v3/
│       ├── index.html           # V3 入口（含 Three.js importmap）
│       ├── styles.css           # Nintendo/Pokopia 暖色圆角 UI 样式
│       └── src/
│           ├── main.js          # 全局编排、换装台双模式 UI、温馨小屋 UI、状态持久化
│           ├── engine/
│           │   ├── assetManager.js  # GLB 缓存、HQ/拆装双模式切换、程序化动画、服饰配色联动
│           │   ├── sceneEngine.js   # Khronos NeutralToneMapping、5600K RoomEnvironment、三气候与后处理
│           │   └── soundFx.js       # WebAudio 合成音效 + 语音朗读
│           ├── worlds/
│           │   ├── islandWorld.js   # 体素梯田生态岛（InstancedMesh 批处理）
│           │   ├── wardrobeStage.js # 360° 换装转盘舞台（OrbitControls）
│           │   ├── subjectStages.js # 五科差异化 3D 微缩场景与答题联动
│           │   ├── cozyHouse.js     # 3D 温馨小屋（选家具二次移动/旋转/收纳/20步撤销）
│           │   └── photoDrone.js    # 3D 拍照无人机（自动招手合影）
│           └── ui/
│               ├── missionController.js # 闯关答题流程、防盲猜、拼音拼读槽交互
│               └── modalsController.js  # 成长档案、家长设置、盲盒抽卡、错题本
├── scripts/
│   ├── v3_build_characters_and_gear.py  # Blender 5.3.1 角色与 19 件配件建模 + Cycles AO 烘焙
│   ├── v3_painterly_textures.py         # 256×256 软陶/水彩贴图 + 微绒法线贴图生成器
│   ├── v3_build_world_and_furniture.py  # 体素地形块 + 12 件家具 + 无人机
│   ├── v3_build_setpieces.py            # 五科地标装置
│   ├── v3_verify_m1.js                  # 56 个 GLB 自动化合约门禁脚本
│   └── v3_browser_qa.js                 # 无头 Chrome WebGL 多场景真机截图 + 0 报错门禁
└── tests/                               # 30 个核心基线单元测试
```

### 3. 必跑的三条验收命令（Windows PowerShell 5.1）

> ⚠️ 本机默认是 **Windows PowerShell 5.1**，**严禁使用 `&&` 或 `||`**，需用 `;` 与 `$LASTEXITCODE`。

```powershell
Set-Location "c:\Users\A9905\Downloads\学习闯关游戏\block-agent-miniprogram"
$NODE = "C:\Program Files\Adobe\Adobe Creative Cloud Experience\libs\node.exe"

# 1. 基线单元测试（必须 30/30 PASS）
& $NODE --test (Get-ChildItem tests\*.test.js | ForEach-Object { $_.FullName })

# 2. 56 个 GLB 资产合约门禁（必须 56/56 PASS）
& $NODE scripts\v3_verify_m1.js

# 3. 无头 Chrome WebGL 真机实拍（必须加 --experimental-websocket，且 0 Console Error）
& $NODE --experimental-websocket scripts\v3_browser_qa.js m2
& $NODE --experimental-websocket scripts\v3_browser_qa.js m3
& $NODE --experimental-websocket scripts\v3_browser_qa.js m4
```
截图输出目录：`miniprogram\assets\art\v3_web_qa\web_m*.png`

---

## 三、下一步优化计划（按优先级排序）

### P0 · 角色动态与终极拆装二选一（或分步推进）
1. **阶段 A（立即可做，最快见效）——为现有 9 款 2K 高精盲盒整模绑定真实骨骼动画**：
   - 现状：9 款 `hq/*.glb` 均为 `anims=0` 的静态雕刻整模，当前仅靠 `assetManager.js` 的整体果冻弹跳/呼吸/摇摆动画驱动，双脚、头部、手臂未独立运动。
   - 目标：在本地 Blender 5.3.1 中写自动化绑骨脚本，对 9 款模型植入简化盲盒骨架（`Root → Body → Head` + `Foot_L / Foot_R` + `Arm_L / Arm_R`），自动权重蒙皮（对贴胸/持盾手臂限制权重半径防撕裂），导出带真正 `SkinnedMesh` 动画（`Idle / Walk / Cheer / Cast`）的 GLB，让脚丫真正交替迈步、脑袋张望点头。
2. **阶段 B（终极手办级自由换装方案）——混元 3D「光头休闲素体 + 独立装备件」管线**：
   - 现状：现有 9 款 `hq/*.glb` 为单网格融合雕刻（`objs=1, mats=1`），头盔/衣服底下无完整素体，**无法直接切割拆分**。
   - 目标：由用户用混元 3D 分别生成「光头空手休闲素体（小黄鸭、卡皮巴拉各 1）」+「独立头盔/护目镜/背包/盾牌/枪械 GLB」，再由本地 Agent 用 Blender 脚本做：自动归一化缩放 → 绑骨加 4 套动画 → 埋设 5 个共原点 `SOCKET_*` → 将每个独立装备件原点对齐到对应挂点并压出 Draco GLB。

### P1 · 玩法趣味性与反馈深度升级
1. **五科答题 3D 演出再丰富**：连击（3 连/5 连）触发特色礼花/彩虹桥/场景装置升级（如语文樱花树盛开、科学实验台冒泡发光、数学工坊风车加速）。
2. **温馨小屋互动深化**：点击小动物触发气泡对话/喂食小橘子小互动、允许家具自由吸附开关、新增更多可解锁的学科主题纪念摆件。
3. **听觉与朗读体验**：统一优化中英文 Web Speech 朗读语速与离线回退提示，补充更有质感的积木咔哒声、翻牌声与升级音效。

### P2 · 新增「四年级」双年级切换体系 & 全学期题库扩展（Codex + Windows Antigravity 协同）
1. **双年级隔离架构（Grade 2 vs Grade 4 零串档）**：
   - **统一契约（双方对齐接口）**：
     - `GradeId = 'grade2' | 'grade4'`（默认 `'grade2'`，**严禁破坏现有 30/30 二年级基线测试**）
     - `store.getActiveGrade()` → `'grade2' | 'grade4'`
     - `store.setActiveGrade(gradeId)` → 持久化切换当前年级，并自动切换对应的学科任务列表、BKT/HLR 掌握度与错题队列（**二/四年级学习记录与错题严格隔离；星光/积木与 3D 换装小屋资产可跨年级共享，保留孩子长期收集成就感**）
     - `store.getAvailableGrades()` → `[{ id: 'grade2', label: '二年级上册', subjects: ['chinese','math','english','science','pinyin'] }, { id: 'grade4', label: '四年级上册', subjects: ['chinese','math','english','science'] }]`
   - **教材红线**：二年级现有 5 科题库 100% 保留不动；四年级新增独立目录 `miniprogram/content/grade4/`，出题前必须先明确/标注四年级教材版本（如人教版四上语数、外研社/人教版四上英语、苏教/教科版四上科学），禁止与二年级混题。
   - **前端可切换入口（Windows Antigravity 负责）**：在顶部 HUD 新增高可读年级切换胶囊（`🎒 二年级 ▾` ↔ `🚀 四年级 ▾`），切换时动态刷新 3D 生态岛学科地标（四年级自动隐藏拼音熔炉或切换为四年级特色地标）、今日冒险清单、学科舞台与成长档案。
2. **微信小程序分包与体积优化**：若要上微信小游戏/小程序真机，需对 9 款 `hq/*.glb` 做贴图降至 `1024×1024 WebP/JPEG` + `Meshopt/Draco` 压缩（可将 27.8 MB 压至 ~5–7 MB），并走微信分包/CDN 按需加载。

---

## 四、踩过的 12 个血泪大坑（🔴 接手者绝对严禁再踩！）

### 坑 1：严禁修改 `miniprogram/core/**` 与 `miniprogram/content/**`
- 任何 V3 换装扩展状态（如 `pokopia_v3_extra_equipped_v2`、`pokopia_v3_tactical_unlocks_v1`、`skin` 槽位）**必须独立保存在 `web/v3/src/main.js` 的 localStorage 层**，绝不篡改 `core/` 账本或破坏 `tests/*.test.js` 的 30/30 基线。

### 坑 2：严禁运行时靠 `Box3` 猜坐标换装
- 历史上靠 `Box3` 在 Three.js 里动态算偏移贴帽子/护目镜，会导致旋转、动画或切换鸭子/卡皮巴拉时严重穿模。
- **铁律**：所有可拆装配件必须在 Blender 里按 `SOCKET_Head / SOCKET_Eyes / SOCKET_Back / SOCKET_HandR / SOCKET_HandL` **共原点 `(0,0,0)`** 导出，运行时 `socket.add(gearClone)` 保持零偏移。

### 坑 3：严禁试图强行切割融合型 AI 3D 整模（会破大洞）
- 已用 Blender 实测确认：`hq/*_hq.glb` 全部为 `objs=1, mats=1` 的融合封闭外壳，头盔与背心下方是空的。想做手办级自由拆装，**只能分别生成素体与独立配件**，不可硬切整模。

### 坑 4：透明眼部护目镜的「三连穿模坑」
- 之前踩过三个连续坑：① 弧面半径太小直接竖切小黄鸭突出眼球；② 镜片加了 `solidify` 双层厚度 + `emission` 导致双层橙雾冲淡黑眼珠；③ 360° 闭合黑色绑带在透明镜片后横穿鼻梁。
- **已验证解法**：镜面半径比眼球多留 `+0.055` 净空、镜片单层曲面 `solidify=0` + `opacity=0.22, depthWrite=false, DoubleSide`、绑带改为两侧镜腿向后绕头（`+43°` 到 `+317°`）。

### 坑 5：glTF 导出会静默丢弃 Blender 程序化节点与次表面散射
- Blender 里的 `Noise -> Bump` 和 `Subsurface Scattering` 在 Cycles 离线渲染很好看，但导出 `.glb` 时会被 glTF 2.0 规范直接丢弃，网页里立刻变平变塑料。
- **已验证解法**：必须烘焙为真实图像贴图——`256×256` 色彩贴图 + 无缝 `tex_clay_velvet_normal.png` 法线贴图 + Cycles 离线烘焙 `1024px` AO 贴图写入 `glTF Material Output -> Occlusion`（`TEXCOORD_1`）。

### 坑 6：Cycles AO 烘焙的「休闲装鬼影」与「腋下黑斑」
- 若带战术口袋直接烘焙角色 AO，脱掉口袋切回休闲卫衣后肚皮上会留下黑色口袋印子；若手臂垂下贴着背心烘焙，抬手时浅色奶白背心腋下会露出一块黑斑。
- **已验证解法**：在 `v3_build_characters_and_gear.py` 中采用 **Two-Pass 烘焙**（Pass 1 隐藏战术口袋并将手臂临时外展 `±0.22`；Pass 2 再显示口袋单独烘焙），并将 AO 暗部下限抬升至 `0.40`。

### 坑 7：色调映射与色温坑（ACESFilmic 吃饱和度、暖黄灯偏色）
- `ACESFilmicToneMapping` 会把亮黄小鸭和珊瑚色洗成发灰的土黄色；而 2K 烘焙白平衡的 `hq/*.glb` 放在过暖的黄灯下会整体发黄发脏。
- **已验证解法**：全局使用 **`THREE.NeutralToneMapping`（`exposure = 0.96`）**；换装台切到 **5600K 标准中性白光 + `RoomEnvironment`（`environmentIntensity = 0.78`）**；导入的 `hq/*.glb` 材质色保持 `(1,1,1)`、`normalScale = 0.25`。

### 坑 8：温馨小屋交互坑（默认摆放模式会导致满屋误点刷书桌）
- 早期进入小屋默认是“摆放模式”，孩子随便点地板就刷出五六张重叠书桌，且无法点已摆家具移动或取消。
- **已验证解法**：默认进入**自由互动模式**；点击房间已有 3D 家具直接射线选中（绿色高亮环 + `移动位置 / 原地旋转 / 收纳删掉 / 取消选中`），保留 20 步撤销与角色位置防重叠检测。

### 坑 9：换装台试穿状态不清与无取消按钮坑
- 早期点试穿后既没有明显区分「已拥有 vs 试穿中」，也没有取消试穿按钮。
- **已验证解法**：顶部常驻「当前身上穿搭」芯片条（绿=已拥有、橙=试穿中，每项带 `×`）+ 试穿横幅带「`✖️ 取消全部试穿`」+ 卡片按钮支持再次点击取消试穿。

### 坑 10：学科舞台镜头过近会放大低模瑕疵
- 进入具体学科舞台时不要过度拉近特写镜头，保持微缩箱庭中远景（`[0, 6.1, 12.4]` 左右），整体立体层次感与精细度观感最好。

### 坑 11：环境与脚本运行坑
- **Node v20 运行 `v3_browser_qa.js` 必须加 `--experimental-websocket`**，否则 CDP 报 `Node WebSocket not available`。
- **Chrome QA 截图实际输出在 `miniprogram\assets\art\v3_web_qa\`**（不是 `v3_qa\`），拷贝复检时别看错旧目录！
- **Windows PowerShell 5.1 不支持 `&&`**，且 `node --test tests\*.test.js` 不会自动展开通配符，需用 `(Get-ChildItem tests\*.test.js | ForEach-Object { $_.FullName })`。
- **更新 GLB 后浏览器可能命中 HTTP 强缓存**，人工验收务必按 **`Ctrl + F5`** 强制刷新。

### 坑 12：严禁「只改代码不看真机截图就交付」
- 每次改动 3D 模型、材质、光照或 UI 布局后，**必须跑完 `v3_verify_m1.js` + `v3_browser_qa.js` 并亲眼目视检查渲染出的 PNG 截图**，确认 0 穿模、0 白边、0 遮挡、0 控制台报错后再向用户交付！
