# 多 Agent 与 ChatGPT 精准分工协作规划（含「绑骨骼动画」专项评估）

> **核心原则**：把**强推理、创意策划、教材出题、提示词工程、架构评审**交给 **ChatGPT**；把**直接操作本地文件系统、运行 Blender 5.3.1 / Node / 无头 Chrome 闭环截图自检**的任务交给 **本地执行型 Agent（Antigravity / Claude Code / Codex CLI）**。

---

## 一、专项回答：「绑骨骼动画」适不适合交给 ChatGPT 做？

### 结论：**不适合让 ChatGPT 单独完成，只适合让它当“算法参谋/审稿”，真正落地必须交给带本地 Blender + Chrome 截图闭环的执行型 Agent（或直接在本机跑）！**

原因非常客观，踩过就知道：

| 维度 | ChatGPT（网页/无本机 Blender 闭环） | 本地执行型 Agent（能直调 `G:\blender\blender.exe` + Chrome QA） |
| :--- | :--- | :--- |
| **写 `bpy` 绑骨脚本语法** | 容易混用 Blender 3.x/4.x 过时 API（本机是 **Blender 5.3.1**，如 `Action/NLA`、权重、glTF 导出参数均有细微变化） | 可当场实跑验证，报错秒修 |
| **盲盒非人型体型权重调参** | **最大死穴！** 小黄鸭和卡皮巴拉是“梨形短腿肥肚 + 贴身小翅膀 + 手持盾牌/枪械”的非标准体型，纯靠脑补猜骨骼坐标和权重半径，极易把胸甲拉变形、把盾牌扯歪、把鸭嘴拉裂 | 跑完脚本立刻截 4 视角动图/关键帧（迈步抬脚、欢呼举手、发射后坐力），亲眼看有没有撕裂穿模再迭代微调 |
| **glTF 导出与 Three.js 联调** | 无法实测 `AnimationMixer` 播放效果和法线/阴影是否异常 | 导完直接进 Chrome WebGL 实拍验证，确保 0 报错 |

> **最佳实践建议**：
> - **绑骨骼动画（以及 Blender 挂点对齐、混元拆分件入库、Three.js 渲染联调）**：留在本地交给能调用 `G:\blender\blender.exe` 的本地 Agent 做，或者如果你有现成的人工 Blender 经验，用我生成的脚本打好基础骨架后再手修权重。
> - 如果你想让 ChatGPT 帮忙，可以让它先帮你**设计动作分镜表**（例如：二年级孩子最喜欢的“答对庆祝动作节奏、错题挠头卖萌动作曲线、走路步频参数”），再把规格书交给本地 Agent 实现！

---

## 二、最适合交给 ChatGPT 做的 5 大高价值板块（强项拉满！）

以下任务**完全不需要碰本地 Blender/Chrome**，恰恰是 ChatGPT（尤其是 GPT-4o / o3 / GPT-5 等推理与多模态强项）最擅长、性价比最高的分工：

### 1. 混元 3D「光头休闲素体 + 独立装备件」生成提示词与三视图策划（⭐⭐⭐⭐⭐ 强烈推荐）
- **为什么最适合 ChatGPT**：你要做终极可拆装版，必须先产出高度风格统一的**正/侧/背三视图**（再喂给混元 3D 生模型）。ChatGPT 极擅长写结构化生图 Prompt、统一比例/色卡规范（确保休闲素体光头圆润、双手自然张开呈 T/A-pose 方便后期绑骨，以及每个独立头盔/盾牌/枪械的开口预留），还能用 GPT 图像生成直接先出标准三视图给你把关！
- **产出物**：2 套休闲素体三视图 Prompt + 8~12 件独立装备单品图 Prompt 与配色表。

### 2. 二年级上册全学期五科题库批量编写与教学法审核（⭐⭐⭐⭐⭐ 强烈推荐）
- **为什么最适合 ChatGPT**：本项目内核 `miniprogram/content/**` 的 JSON/JS Schema 已经 100% 稳定。把 `contracts.d.ts` 与现有 `seed.js` 喂给 ChatGPT，它可以极其高效地按**已锁定的 2024 人教版二上语文/数学、福建版新交际英语 3、2024 苏教科学、拼音易错点**批量产出高质量、有趣味情境、带“一错线索 + 二错示范解析”的新单元题库。
- **注意防坑**：写完后拿回本地跑一遍 `node scripts/validate-content.js` 和 `tests/*.test.js` 自动验算数学答案与 Schema。

### 3. 游戏化成长激励、剧情文案与二年级儿童交互引导设计（⭐⭐⭐⭐⭐ 强烈推荐）
- **为什么最适合 ChatGPT**：比如：
  - 小屋点击小动物时的 50 条暖心治愈台词（结合当天学习进度动态鼓励）；
  - 战士军衔进阶故事线（见习小岛民 → 青灰巡防新兵 → 传奇赤铜特工的勋章颁奖词）；
  - 家长端每周学情诊断报告的话术模板（把 BKT/HLR 数据翻译成家长看得懂、不焦虑的暖心建议）；
  - 20 分钟护眼休息提醒的趣味引导台词。

### 4. 换装与闯关玩法数值平衡设计（⭐⭐⭐⭐ 推荐）
- **为什么最适合 ChatGPT**：计算二年级孩子每天 20 分钟（4~5 科）大约能攒多少 ⭐星光 和 🧱积木，设计 **Day 1 / Day 3 / Day 7 / Day 14 / Day 30** 的精准解锁节奏曲线（保证第 1 天就能解锁第 1 件新装备有正反馈，第 7 天拿到一整套 2K 高精皮肤，第 30 天集齐全部 9 套盲盒）。

### 5. 红队体验评审与架构方案批判（⭐⭐⭐⭐ 推荐）
- 把本压缩包里的 `visual_baseline/` 8 张最新真机实拍截图直接丢给 ChatGPT，让它站在**“二年级小学生 + 挑剔的家长 + 任天堂 UX 总监”**三个视角做界面可用性、视觉层级、激励留存的挑刺与改版提案，再把精选建议派回本地 Agent 落地。

---

## 三、推荐的多 Agent 分工总表（一张表看清谁干什么）

| 任务类型 | 推荐负责方 | 原因 |
| :--- | :--- | :--- |
| **9 款 2K 高精整模自动绑骨 + 4 套骨骼动画** | **本地执行型 Agent**（如 Antigravity / Claude Code） | 必须直调本地 `Blender 5.3.1` 实测蒙皮与权重 + Chrome WebGL 截关键帧验防撕裂 |
| **混元 3D 素体+独立装备拆分件对齐/挂点入库** | **本地执行型 Agent** | 需实地测尺寸、写 `SOCKET_*`、跑 `v3_verify_m1.js` 与多视角 0 穿模实拍 |
| **Three.js 场景特效/小屋互动/音效/微信分包** | **本地执行型 Agent** | 需改 `web/v3/src/**` 并跑 `v3_browser_qa.js` + `30/30` 单测闭环 |
| **混元 3D 素体与单件装备三视图设计 & Prompt** | **ChatGPT** | 多模态视觉审美与三视图规范控制极强，可先出图把关再进混元 3D |
| **二年级上册后续单元五科题库扩充** | **ChatGPT**（本地脚本校验） | 教学语感、故事写话、童趣情境出题极强，严守教材目录即可 |
| **角色互动台词 / 成长激励文案 / 解锁数值表** | **ChatGPT** | 文案共情与游戏化数值推演效率极高，纯文档/JSON 交付零环境依赖 |
| **UX 视觉与儿童交互红队评审** | **ChatGPT**（看 `visual_baseline/` 图） | 擅长跳出代码视角提出产品级体验优化清单 |
| **四年级多 Grade 数据内核/隔离存储/四年级题库/单测/构建 `engine-bundle.js`** | **GPT Codex** | 纯 JS/TS 工程重构、多档隔离存储、大批量严谨教材题库与自动化单测是 Codex 最强项，与前端 3D 目录零冲突 |
| **四年级切换入口 UI、3D 生态岛地标联动、2K 整模 Blender 绑骨动画** | **Windows Antigravity** | 需改 `web/v3/**` UI 与 3D 场景 + 直调本机 Blender 5.3.1 + Chrome WebGL 真机实拍验收 |

---

## 三·补充、「新增四年级学科 + 年级切换入口」零冲突双 Agent 划分

| 维度 | GPT Codex（独占负责） | Windows Antigravity（独占负责） |
| :--- | :--- | :--- |
| **修改目录边界** | `miniprogram/types/**`、`miniprogram/core/**`、`miniprogram/content/grade4/**`、`tests/**`、`web/engine-bundle.js` | `web/v3/**`、`scripts/v3_*.py`、`scripts/v3_browser_qa.js`、`web/assets/v3/**` |
| **零冲突保障** | **严禁改动 `web/v3/**` 与任何 `.glb` / Blender 脚本**；不传年级时默认 `'grade2'`，保持原 30/30 单测全绿 | **严禁改动 `miniprogram/core/**` 与 `miniprogram/content/**`**；只通过 `store.getActiveGrade() / setActiveGrade() / getAvailableGrades()` 调用（若 Codex 尚未合入，先优雅降级兼容） |
| **交付验收标准** | 原 30 个二年级测试 + 新增四年级切换/防串档测试全部 PASS + 更新 `web/engine-bundle.js` | 年级切换按钮清晰不遮挡 + 切四年级后 3D 地标/题库/档案实时刷新 + 0 Console Error + Chrome WebGL 实拍截图验收 |

---

## 四、开箱即用的交接 Prompt 模板（直接复制可用）

### 模板 A：发给「本地执行型 Agent」（做 9 款 2K 整模自动绑骨动画）
```text
请先阅读项目根目录 docs/HANDOVER_MASTER_GUIDE.md 与 manifests/hq-models-manifest.json。
我的目标：为 web/assets/v3/models/hq/ 下全部 9 款 2K PBR 盲盒模型（duck_*_hq.glb 与 capybara_*_hq.glb）
使用本地 Blender 5.3.1（G:\blender\blender.exe）编写自动化绑骨与骨骼动画脚本：
1. 保留原始 2K PBR 贴图与白平衡、法线强度 0.25、高度=1.0、脚底Y=0、朝+Z；
2. 植入简化盲盒 Armature（Root -> Body -> Head + Foot_L/R + Arm_L/R），对贴胸/持盾手臂使用保守权重避免胸甲与盾牌撕裂；
3. 导出 4 套真实 glTF NLA 骨骼动画（Idle / Walk / Cheer / Cast）并更新 web/v3/src/engine/assetManager.js 优先播放真实 AnimationMixer；
4. 严禁修改 miniprogram/core/** 与 miniprogram/content/**，完成后必须跑通 30/30 单测 + v3_verify_m1.js + Chrome WebGL 实拍截图确认无网格撕裂后再交付！
```

### 模板 B：发给「ChatGPT」（策划混元 3D 休闲素体 + 独立拆装装备三视图）
```text
我附件里是一份 3D 儿童学习闯关游戏《积木特工队 V3》的精简交接包（含当前 8 张实拍图与规范文档）。
请你帮我做两件事（先不要写代码）：
1. 设计「战术小黄鸭」和「佛系卡皮巴拉」的「光头空手休闲初始素体」三视图（正/侧/背）生图 Prompt，要求：
   - 风格与附件 visual_baseline 里现有的 Pop-Mart 盲盒软陶手办 100% 一致；
   - 光头无帽、双臂自然微外展（方便后续 Blender 绑骨和持握武器）、身穿清爽休闲卫衣/T恤；
2. 配套列出 8 件最值得用混元 3D 单独生成的独立拆装装备（头盔/护目镜/背包/盾牌/玩具枪）的单独建模提示词与统一比例约束，确保后期挂到素体上零穿模、最受二年级孩子喜欢。
```

### 模板 C：发给「ChatGPT」（扩充二年级五科题库 / 数值与互动台词）
```text
请阅读附件中的 00_HANDOVER_MASTER_GUIDE.md（注意教材版本红线：2024人教二上语数、外研社福建版新交际英语3、2024苏教二上科学、拼音易错音）。
请帮我规划：
1. 面向二年级每日 20 分钟学习的「30 天星光与积木解锁节奏表」，将现有的 9 款 2K 盲盒整模皮肤 + 19 件独立拆装配件排成最让人有成就感的渐进解锁阶梯；
2. 为温馨小屋里的 4 只小动物（小黄鸭、卡皮巴拉、邮差鸽子、探险企鹅）各写 15 条点击互动气泡台词（暖心、简短、不超过 18 字、结合学习鼓励）。
```

### 模板 D：发给「GPT 的 Codex」（负责多 Grade 内核扩展、四年级题库与防串档测试）
```text
请先阅读项目根目录 docs/HANDOVER_MASTER_GUIDE.md 和 docs/MULTI_AGENT_AND_CHATGPT_SPLIT.md。
你的独占职责范围（严格不要修改 web/v3/** 与任何 3D 模型/Blender 脚本）：
仅在 miniprogram/types/**、miniprogram/core/**、miniprogram/content/**、tests/** 以及构建产物 web/engine-bundle.js 中完成「二年级 / 四年级双年级内容隔离体系」：

1. 多 Grade 架构与严格向后兼容：
   - 新增 GradeId = 'grade2' | 'grade4'，默认值为 'grade2'；
   - 在 WorkspaceStore 中新增并导出以下 4 个契约方法供前端 V3 直接调用：
     * store.getAvailableGrades() -> 返回二年级上册（语文/数学/英语/科学/拼音）与四年级上册（语文/数学/英语/科学）配置；
     * store.getActiveGrade() -> 返回当前激活年级（持久化到 StorageAdapter）；
     * store.setActiveGrade(gradeId) -> 切换当前年级并立即切换对应年级的学科任务列表、BKT/HLR 掌握度、每日断点进度与错题队列；
     * store.getSubjectsForGrade(gradeId) -> 返回该年级开放的学科列表；
   - 数据隔离原则：二年级与四年级的学习进度、BKT/HLR 错题与每日结算严格按年级隔离绝不串档；星光（stars）、积木（parts）、盲盒胶囊与已解锁角色/换装资产跨年级共享，保证长期正向激励。
2. 四年级上册首批可运行题库（miniprogram/content/grade4/）：
   - 严格保持原有二年级所有内容 100% 不动；
   - 按现有 contracts.d.ts 的完整 Schema 编写四年级上册首批标杆题库（语文：古诗/词语辨析/阅读理解与写话；数学：大数的认识/三位数乘两位数/角度与面积，5+5 分段；英语：四年级高频句型与情境对话含 audioText；科学：声音/电路/运动与力等核心单元），每题必须包含一错针对性提示与二错示范解析，并在元数据中清晰标注教材版次，方便后续按实物教材核对替换。
3. 重新生成 web/engine-bundle.js，并确保：
   - 原有 30/30 二年级基线单元测试 100% 零改动全绿；
   - 新增专门的 tests/multi-grade.test.js 自动化测试，覆盖：切到四年级答题与错题记录 → 切回二年级验证零串档 → 重启持久化恢复年级 → 共享星光奖励幂等不双倍发奖。
```

### 模板 E：发给「Windows 上的 Antigravity」（负责前端年级切换入口、3D 生态岛联动、2K 盲盒模型 Blender 绑骨动画）
```text
请先阅读项目根目录 docs/HANDOVER_MASTER_GUIDE.md、docs/MULTI_AGENT_AND_CHATGPT_SPLIT.md 与 README_CROSS_PC_SETUP.md。
你的独占职责范围（严格不要修改 miniprogram/core/** 与 miniprogram/content/**；只做 web/v3/**、scripts/v3_*.py、web/assets/v3/** 与 Chrome WebGL 真机实拍验收）：

任务一：前端「二年级 / 四年级」可切换入口与 3D 生态岛动态联动（web/v3/**）
1. 在顶部 HUD（web/v3/index.html + main.js + styles.css）增加清晰大触控区、不遮挡任何 3D 场景的「年级切换胶囊按钮」（如 `🎒 二年级 ▾` / `🚀 四年级 ▾`），点击弹出友好双年级选择卡片（展示各年级学科标签）。
2. 优先调用 Codex 提供的 store.getActiveGrade() / store.setActiveGrade(gradeId) / store.getAvailableGrades()（若当前仓库尚未合入 Codex 提交，则优雅兼容降级为 V3 本地状态占位并保留无缝对接接口）。
3. 切换年级后实时联动刷新：
   - 顶部「今日冒险」胶囊与快捷学科弹窗（四年级自动隐藏二年级专属的「拼音」入口，仅展示四年级对应学科）；
   - 3D 生态岛上的悬浮学科地标标签与对应 3D 地标状态（四年级下将「拼音符文熔炉」隐藏或切换为四年级专属地标视觉，严禁 3D 标签裁切或重叠）；
   - 学科舞台题库与成长档案/错题本立即切换为当前所选年级数据。

任务二：为 9 款 2K PBR 高精盲盒整模（web/assets/v3/models/hq/*.glb）做 Blender 5.3.1 自动绑骨骨骼动画
1. 使用本地 Blender 5.3.1 为 9 款 6 万面 2K PBR 盲盒原模植入简化盲盒骨架（Root -> Body -> Head + Foot_L/R + Arm_L/R），对贴胸/持盾手臂控制温和权重避免撕裂，保留原 2K PBR 白平衡贴图与 normalScale=0.25；
2. 烘焙导出 4 套真实 glTF NLA 骨骼动画（Idle / Walk / Cheer / Cast），并在 web/v3/src/engine/assetManager.js 中优先播放真实 AnimationMixer（若某模型无动画则平滑回退程序化动画）。

强制验收门禁（缺一不可）：
- 跑通 30/30（或 Codex 合入后的全部）基线单测；
- 跑通 node scripts/v3_verify_m1.js（56/56 PASS）；
- 在 scripts/v3_browser_qa.js 新增二年级/四年级切换截图，跑通 Chrome WebGL 实拍（0 Console Error）并亲眼检查渲染图确认 0 穿模、0 网格撕裂、0 UI 遮挡后再交付！
```
