# 积木特工队 · 3D 盲盒手办全套资产交付包（9 款 GLB · Windows 导入说明）

本交付包包含 **9 款** 已完成减面、焊接平滑法线、脚底归零与白平衡烘焙的标准 **glTF 2.0 Core (`.glb`)** 模型（含招牌经典原皮泪滴战术小黄鸭 + 4 套小黄鸭/卡皮巴拉成对主题皮肤），可直接导入 Windows 端的 **Three.js / Blender / Unity / 网页或小游戏工程**。

---

## 一、9 款模型清单（`models/` 目录）

| 文件名 | 主角 | 主题系列 | 中文名 | 面数（三角面） | 体积 | 贴图规格 |
|---|---|---|---|---:|---:|---|
| `duck_classic_hq.glb` | `duck` | 招牌经典原皮 | 经典原皮·反差萌战术小黄鸭 | 59,948 | 3.31 MB | 2048×2048 × 3 PBR |
| `duck_nvg_hq.glb` | `duck` | 赤铜支援组 | 夜视仪战术小黄鸭 | 60,108 | 3.58 MB | 2048×2048 × 3 PBR |
| `capybara_copper_hq.glb` | `capybara` | 赤铜支援组 | 赤铜支援兵·卡皮巴拉 | 65,088 | 3.97 MB | 2048×2048 × 3 PBR |
| `duck_shield_hq.glb` | `duck` | 重装先锋组 | 沙漠盾兵·小黄鸭 | 49,732 | 2.56 MB | 2048×2048 × 3 PBR |
| `capybara_shield_hq.glb` | `capybara` | 重装先锋组 | 沙漠盾兵·卡皮巴拉 | 49,972 | 2.28 MB | 2048×2048 × 3 PBR |
| `capybara_navy_hq.glb` | `capybara` | 深蓝突击组 | 蓝盔侦察兵·卡皮巴拉 | 59,922 | 2.93 MB | 2048×2048 × 3 PBR |
| `duck_midnight_hq.glb` | `duck` | 深蓝突击组 | 暗夜特工·小黄鸭 | 59,946 | 3.29 MB | 2048×2048 × 3 PBR |
| `duck_jungle_hq.glb` | `duck` | 丛林侦察组 | 丛林游侠·小黄鸭 | 59,958 | 2.97 MB | 2048×2048 × 3 PBR |
| `capybara_jungle_hq.glb` | `capybara` | 丛林侦察组 | 丛林游侠·卡皮巴拉 | 59,994 | 2.90 MB | 2048×2048 × 3 PBR |

> 总计 9 个模型仅 **27.8 MB**；附结构化清单 `models/models-manifest.json`。

---

## 二、统一工程规范（零适配成本）

1. **格式规范**：纯标准 **glTF 2.0 Core**（`extensionsRequired: []`，无 Draco / WebP 外部解码器依赖）。
2. **坐标与尺度统一**：正面统一朝向 **`+Z`**，水平中心对齐 **`X=0, Z=0`**，脚底严丝合缝落在 **`Y=0.0`**，高度归一化 **`1.0`**。
3. **表面顺滑与防破面**：跨 UV 缝空间焊接 + 保体积 Taubin 顺滑 + 角度加权平滑法线，内置 `normalTexture.scale = 0.25`。
4. **白平衡已直接烘焙进贴图本体**：导入后材质色保持默认纯白 `(1, 1, 1)` 即可零偏色呈现。

---

## 三、推荐渲染与打光参数（Three.js / Blender 通用）

`viewer_reference/` 附带已实测满帧（`69–131 ms` 秒开、`118–120 FPS`）的完整离线参考实现（`model3d-viewer.js` + Three.js r170）：
- **色调映射**：优先 **`THREE.NeutralToneMapping`**（Blender 对应 `Khronos PBR Neutral`），推荐曝光 `0.96`；
- **灯光色温**：**5600K 标准中性白光**（`key: #FFFFFF`, `hemiSky: #FFFFFF`, `hemiGround: #E6E9EF`, `fill: #F3F7FF`）+ `RoomEnvironment`（`environmentIntensity = 0.78`）。
