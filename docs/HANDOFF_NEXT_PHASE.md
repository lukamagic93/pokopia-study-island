# 积木特工队 · 生态岛（Pokopia V3）项目交接与下一阶段规划手册

> 本文档整理自当前已完成并线上运行的完整版本（`HEAD: 8a3bd2e`），供**新对话直接 `@` 引用**，快速承接上下文、避开历史深坑并规划下一阶段升级。

---

## 1. 项目基础信息与线上环境

| 项目项 | 当前状态 / 精确地址 |
| :--- | :--- |
| **本地项目根目录** | `/Users/ui/Documents/Pokopia_V3_CrossPC_Full_Project` |
| **Git 仓库** | `https://github.com/lukamagic93/pokopia-study-island.git`（分支 `main`，最新提交 `8a3bd2e`） |
| **主线上网址（推荐 · Netlify）** | `https://pokopia-study.netlify.app`（`siteId: 1f0c0023-1c84-483a-9d10-11325e05f88e`，公网免登录、无 401、已配 CDN 缓存） |
| **备用线上网址（GitHub Pages）** | `https://lukamagic93.github.io/pokopia-study-island/`（push `main` 自动由 `.github/workflows/deploy-pages.yml` 部署 `web/`） |
| **核心测试基线** | `npm test` → **36/36 全通过**（严禁破坏 `miniprogram/core/` 冻结契约） |
| **本地跨平台启动** | macOS 双击 `启动学习工作台.command`，Windows 双击 `启动学习工作台.bat`（底层 `scripts/serve-v3.js` 优先 Node，无则回落 Python） |

---

## 2. 核心架构与重点代码地图

项目采用 **“冻结学习内核 + V3 3D Web 表现与扩展层”** 的双层隔离架构：

```mermaid
flowchart TD
  A["miniprogram/core & content (冻结内核 · 36单测)"] --> B["web/engine-bundle.js (window.BlockAgentEngine)"]
  B --> C["web/v3/src/main.js (总控编排 · 2076行)"]
  C --> D["web/v3/src/engine/ (V3扩展引擎层)"]
  C --> E["web/v3/src/ui/ (交互控制层)"]
  C --> F["web/v3/src/worlds/ (Three.js 3D场景层)"]
  D --> D1["chapterManager.js · 课本章节推进与断点"]
  D --> D2["economyV3.js · 双货币经济/盲盒/拼音错题与草稿"]
  D --> D3["assetManager.js · GLB模型/配件/家具目录"]
  D --> D4["sceneEngine.js · WebGL渲染与相机控制"]
  E --> E1["missionController.js · 闯关/章节目录/拼音熔炉"]
  E --> E2["modalsController.js · 成长中心/错题本/家长超市/阅读"]
  F --> F1["islandWorld.js · 3D生态岛 + OrbitControls"]
  F --> F2["cozyHouse.js · 温馨小屋 + 3D盲盒展示柜 + 壁纸"]
  F --> F3["subjectStages.js · 学科3D互动舞台"]
  F --> F4["wardrobeStage.js / photoDrone.js · 换装与无人机"]
```

### 重点文件速查表

| 模块 | 文件路径 | 行数 | 核心职责 |
| :--- | :--- | :---: | :--- |
| **入口与样式** | `web/v3/index.html` / `web/v3/styles.css` | 117 / 2159 | 任天堂毛绒玩具风 UI、顶部 HUD、底部主栏（直达 `📕 错题本`）、PWA 图标与 `manifest.webmanifest` |
| **主控编排** | `web/v3/src/main.js` | 2076 | 视图切换（岛/闯关/换装/小屋）、地标进度与错题角标投影去重叠、懒加载 3D 场景、PWA 安装引导、小屋底栏（家具/壁纸/盲盒陈列 3 Tab） |
| **章节引擎** | `web/v3/src/engine/chapterManager.js` | 397 | 合并内核题包 + V3 扩展章节，按课本真实单元顺序自动推进（1→2→…）、独立断点、通关保护、全章节统一查题 `resolveQuestion()` |
| **扩展题库** | `web/v3/src/content/textbookChaptersV3.js` | 1312 | 补齐二年级语文 5～8 单元 + 四年级语/数/英/科共 15 章（90 题含热身）；配合内核共构成 **二上 33 章 / 四上 20 章** |
| **经济与学习统计** | `web/v3/src/engine/economyV3.js` | 552 | 荣誉星光 `⭐`（只增不减）vs 积木币 `🧱`（真实扣费）、家长心愿点（3 档节奏）、每日最多 2 颗盲盒集章、今日答题统计、拼音错题本与断点草稿、壁纸/盲盒统一字典 `V3_BOX_THEME` |
| **闯关与拼音** | `web/v3/src/ui/missionController.js` | 1062 | 闯关渲染、视觉题号圆点条、`📚 章节目录` 抽屉、防丢档退出、拼音三盘锻造（声母/韵母/声调可反选） |
| **成长中心与错题本** | `web/v3/src/ui/modalsController.js` | 1136 | 5 Tab 统一弹窗：盲盒勋章（含 Pop-Mart 立绘与 6 枚 SVG 勋章）、家长超市（速算锁 `14×6=84` + 核销/退点）、**全学科错题本（含已消灭记录）**、阅读木屋、明信片墙 |
| **3D 温馨小屋** | `web/v3/src/worlds/cozyHouse.js` | 1254 | `OrbitControls` 单指旋转/双指缩放平移、防穿模网格家具摆放、右后墙永久 **3D 盲盒手办展示柜**（点击蹦跳+冒爱心）、4 套无缝壁纸实时换装 |
| **离线缓存与发布** | `web/sw.js` / `netlify.toml` | 65 / 17 | GLB/图片/WASM 走 Cache-First（二次打开 <1s），HTML/JS/CSS 走 Network-First（更新即时生效） |

### `localStorage` 持久化键清单（重构或做云同步时必看）

- `block_agent_v1_*` / `block_agent_active_grade` / `block_agent_v2_pinyin`：冻结内核存储（BKT、HLR、错题、档案、年级隔离）
- `block_agent:v1:growth_hub`：成长中心盲盒收集与 14 天星光记录
- `pokopia_v3_chapters_v1`：`ChapterManager` 按 `${grade}:${subject}` 存的已通关章节 `completedIds` 与单章快照 `snapshots`
- `pokopia_v3_economy_v1`：`EconomyV3` 钱包、奖励防重 key、心愿券、每日答题统计、拼音错题 `pinyinMistakes`、拼音断点 `pinyinDrafts`、已解锁壁纸
- `pokopia_v3_house_layout_v1` / `pokopia_v3_house_unlocks_v1`：小屋家具布局与解锁清单
- `pokopia_v3_extra_equipped_v2` / `pokopia_v3_tactical_unlocks_v1`：换装台额外槽位与皮肤解锁

---

## 3. 核心业务流程要点

1. **零重复的课本章节推进**：
   - 每次点进学科，由 `ChapterManager.getSubjectOverview()` 自动定位：**优先续接未完成断点章 → 否则按课本顺序进入下一未通关章 → 全部通关才停在最后一章**。
   - 通关结算页提供大号按钮 **`➡️ 挑战下一章`**；退回生态岛再进同一学科也会自动进入下一章。
   - 任何时刻可在闯关页顶部点 **`📚 章节目录`** 自由切换任意单元，切章前自动保存当前章断点。
2. **退出绝不丢进度**：
   - 答对题目处于 `HIT_SUCCESS`（还没点「下一题」）就点退出时，`saveAndReturn()` 会先自动执行 `core.acknowledgeHitAndAdvance()`，若是最后一题还会自动触发结算与发奖，绝不白答。
   - 重进已通关章节时只弹安全的 **「🏆 本章已通关」确认卡**；即使主动点「🔄 重温本章」中途退出，也绝不覆写 `completedIds`。
   - 拼音熔炉每拼对一字或点击退出均写入 `pinyinDrafts[grade]`，回岛显示 `▶ 0/8组 · 1/6字`，重进自动续接。
3. **全学科错题本闭环**：
   - 底部主栏独立 **`📕 错题本`** 入口 + 红色数字角标（与成长中心待拆盲盒角标彻底分离）。
   - 语文/数学/英语/科学答错自动入 `WorkspaceStore`（HLR 紧迫度排序），拼音答错自动入 `EconomyV3.pinyinMistakes`；独立一次答对消灭后奖 **`🧱+1`** 并移入底部可展开的 **「✅ 已消灭的错题记录」**。
4. **盲盒收集 → 小屋 3D 展示闭环**：
   - 每天完成 2 项有效任务集章领 1 颗盲盒（每日上限 2 颗防刷分）。
   - 拆出盲盒后，`modalsController` 把真实的 `getCollectedBlindBoxes()` 对象数组同步到 `cozyHouse.syncBlindBoxTrophies()`，在右后墙永久展示柜渲染对应 **Pop-Mart 立绘 + 稀有度底座 + 中文名**。
   - 点击 **`🏠 去小屋展示柜看它`** 会直接切到小屋 **`🎁 盲盒陈列`** 标签页，镜头特写对准展示柜并触发蹦跳与粉色 3D 爱心。
5. **首屏性能架构**：
   - 启动仅加载首屏必需的 **14 个 GLB（约 4.97 MB）**，取消了原本启动后 900ms 狂拉 50 个 GLB 的预加载风暴。
   - 换装台、闯关舞台、温馨小屋均改为 **首次点击时按需初始化**（`ensureWardrobe` / `ensureMissionWorld` / `ensureHouse`）。

---

## 4. 经验总结与 12 条防踩坑注意点（新对话必读！）

> [!CAUTION]
> 以下每一条都是本轮实际踩过并已修复的真坑，后续改代码时务必严格遵守。

1. **严禁破坏 `miniprogram/core/` 冻结契约**：所有 V3 新特性（经济、章节、拼音错题、壁纸）放在 `web/v3/src/`，改完必须跑 `npm test` 确保 **36/36 全绿**。如需新增跨端共享内核能力，改完 `miniprogram/` 后必须重新构建 `web/engine-bundle.js`。
2. **四年级内容 ID 命名铁律**：`miniprogram/content/index.js` 的 `getGradeForContentId(id)` 是按 `id.startsWith('g4_')` 判断年级的！**所有四年级章节和题目 ID 必须以 `g4_` 开头，二年级绝不能以 `g4_` 开头**，否则 `store.recordAttempt()` 会抛年级校验异常。
3. **历史字段名易错对照表**：
   - 队友示范答案是 `q.twinDemo.answerSummary`（不是 `.answer`）
   - 错题原位重练传参是 `attemptCountOnQuestion`（不是 `attemptsOnQuestion`，拼错会导致错题永远消不掉）
   - 拆盲盒返回对象是 `res.item`（不是 `res.box`），且图鉴 ID 统一为 `box_*`
   - 家长兑换券待核销状态为 `'pending_parent'`，主键是 `voucherId`
4. **切勿直接调 `store.startOrResumeMission(subject, { mode: 'replay' })` 作为默认入口**：它会立刻用 `0/5` 空快照覆盖当日已完成存档；现在章节状态统一由 `ChapterManager` 托管，复盘必须走 `forceReplay: true` 且严禁覆盖 `completedIds`。
5. **跨页面查题必须走 `chapters.resolveQuestion()`**：核心 `content.getQuestionById()` 查不到 `textbookChaptersV3.js` 里新增的 15 章题目，错题本或任何回显题目处都必须优先调用 `this.app.chapters.resolveQuestion(grade, subject, questionId)`。
6. **拼音跳转记得同步 `this.subject = 'pinyin'`**：从错题本直接调用 `missionCtrl.openPinyinHub(drillId, itemId)` 时不会经过 `openSubject()`，必须在 `openPinyinHub` 内部显式设置 `this.subject = 'pinyin'`。
7. **3D 场景拖动与点击必须做 `< 8px` 位移消歧**：`islandWorld.js` 和 `cozyHouse.js` 均接入了 `OrbitControls`，必须在 `pointerdown → pointermove → pointerup` 里判断拖拽距离 `< 8px` 且非双指操作，才触发点击地板/家具/小动物，防止拖动视野时误放家具或误跑路。
8. **Three.js 相机聚焦必须落在 `OrbitControls` 约束范围内**：调用 `focusOnBlindBoxShowcase()` 等自定义镜头时，目标点 `target` 与相机距离/极角/方位角必须在 `min/maxAzimuthAngle`、`min/maxPolarAngle`、`min/maxDistance` 范围内，否则下一帧 `controls.update()` 会把镜头硬弹回去。
9. **延迟定时器必须校验当前状态**：像错题答对 1.15s 后自动返回列表、20 分钟护眼弹窗等异步行为，必须检查当前是否仍在同一 Tab / 是否在答题中途，严禁打断用户正在做的事。
10. **国内托管与缓存防坑**：
    - 腾讯云 EdgeOne Pages 免费默认域名（`.edgeone.run` / `.edgeone.dev`）在中国大陆直连会报 **`401 UNAUTHORIZED`**（需绑定已备案自定义域名才能公网直连）；免备案国内可用首选 **Netlify**（已上线 `https://pokopia-study.netlify.app`）。
    - **Netlify MCP 新建站点默认开启 `requiresSSOTeamLogin: true`**（团队登录墙），每次新建站后必须立刻调 `update-visitor-access-controls` 将 `requireSSOTeamLogin` 设为 `false`，并把 `.netlify` 加入 `.gitignore`。
    - `web/sw.js` 必须保持 **静态素材 Cache-First + HTML/JS/CSS Network-First**，避免发版后平板一直卡在旧版本代码。
11. **Windows 批处理启动脚本防坑**：`启动学习工作台.bat` 必须为 **无 BOM UTF-8 + 纯 CRLF 换行**，且优先检测 `node`（避开 WindowsApps 的空 `python.exe` 假桩）。
12. **用户体验 8 条铁律（每次改动前自检）**：
    - 系统能判断的，不留给用户；此刻没用的，就不出现；能替人做的，就直接做；同一件事，处处一样；按下去有回应，再按能收回；不打断人手上的事；常用的好做，会丢东西的难误碰；界面自己说明。

---

## 5. 下一阶段优化与规划方向（建议给新对话讨论）

### P0 · 马上能极大提升学习效果与粘性
1. **数据云同步 / 家庭多设备互通（高价值）**：目前存档在各设备浏览器 `localStorage`，平板和电脑进度不互通。可先做轻量版 **「6 位家庭同步码 / 导出导入学习档案」**，或接入免费 **Supabase / Netlify Blobs** 实现平板+电脑+家长手机同步。
2. **代码模块化拆分与维护性优化**：`main.js`（2076 行）和 `styles.css`（2159 行）已偏大，建议将换装台面板（`wardrobeController.js`）和小屋底栏（`houseController.js`）从 `main.js` 拆出，降低后续迭代耦合。
3. **题库深度与真实教材逐课精校**：
   - 把二年级数学/英语/科学及四年级各科补充更多**易错变式题**（每章从 5 题扩展到随机/分层题池，重温复习时出同知识点的新变式题，真正做到常学常新）。
   - 语文阅读木屋改为**按当前章节联动对应单元范文与阅读理解**（目前固定读内核当日那篇）。
   - 接入更自然的中文/英文语音朗读体验（或离线语音包降级提示，解决部分平板浏览器缺英文 TTS 声音问题）。

### P1 · 家长端与激励体验升级
4. **家长周报与薄弱知识点雷达图**：利用内核已算好的 `BKT` 掌握概率和 `diagnostics` 四象限（又快又准 / 慢但准 / 冲动抢答 / 需巩固），在家长区生成一页直观的**薄弱知识点清单**与“一键生成 5 题专项巩固包”。
5. **小屋 3D 盲盒自由摆放 + 成就动画**：目前盲盒已上墙展示柜，后续可允许把解锁的手办当成真实 3D 摆件放到书桌/圆桌上，并给拆盲盒加上 3D 扭蛋机摇晃开箱动效。
6. **正式域名与国内秒开升级（用户量起来后）**：花 20～30 元/年买短域名并免费 ICP 备案，一键绑定到已建好的腾讯云国内站 EdgeOne Pages 项目，同时在 Netlify 接好 GitHub 自动同步，实现国内毫秒级加载。

---

## 6. 新对话直接可用的开场提示词模板

在新对话中直接复制下面这段话发给助手即可秒速接上所有上下文：

```text
请先阅读这份项目交接手册 @[/Users/ui/Documents/Pokopia_V3_CrossPC_Full_Project/docs/HANDOFF_NEXT_PHASE.md] ，完整了解 Pokopia V3 教学游戏网站的代码结构、线上地址和防踩坑规范。

原则保持不变：复杂留给系统，不要留给用户，用户体验至高无上。
接下来我想和你一起规划并推进下一阶段优化，请先按这份手册帮我梳理一份分阶段优先级方案，然后我们逐项确认后开干！
```
