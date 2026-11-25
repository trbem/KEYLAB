<div align="center">

<img src="docs/assets/banner.png" alt="KEYLAB — 浏览器里的 3D 键盘组装工作室" width="100%"/>

<br/>

**打造属于你的机械键盘 —— 浏览器里的 3D 组装工作室**

拆解 · 换装 · 逐键设计 · 兼容性检测 · 购买清单

[![CI](https://github.com/trbem/KEYLAB/actions/workflows/ci.yml/badge.svg)](https://github.com/trbem/KEYLAB/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?logo=three.js)
![Supabase](https://img.shields.io/badge/Supabase-optional-3ecf8e?logo=supabase&logoColor=white)

[快速开始](#-快速开始) · [功能一览](#-功能一览) · [界面预览](#-界面预览) · [架构](#-项目结构) · [连接 Supabase](#-连接-supabase可选) · [路线图](#-路线图)

</div>

> [!NOTE]
> 商品、品牌、商家和价格默认均为**明确标注的演示数据**，不代表真实在售商品。未配置数据库时应用完全离线可用。

---

## ✨ 功能一览

| | 模块 | 说明 |
|---|---|---|
| 🧊 | **真 3D 工作台** | 可交互 Canvas：旋转 / 缩放 / 爆炸视图 / 图层管理，支持点击选中与替换零件 |
| 🎯 | **拖拽吸附安装** | 商品卡片拖到对应 3D 槽位自动吸附；不兼容配件在源头禁止拖拽与安装 |
| ⌨️ | **四种配列** | 60%（61 键）、75% ANSI（81 键）、TKL（87 键）、全尺寸（104 键）演示模板 |
| 🎨 | **键帽工坊** | 逐键颜色 / 图例 / 贴图上传，五种键帽高度，平面与 3D 双视图编辑 |
| ✅ | **兼容性引擎** | `compatible / incompatible / unknown / warning` 四态；无法验证绝不默认兼容 |
| 🛒 | **购买清单** | 价格以整数分计算；平台自营入购物车，第三方跳转外链，缺价显示"暂无报价" |
| 💾 | **方案保存** | IndexedDB 持久化 + 旧版 localStorage 迁移；PNG / JSON 工程导出导入 |
| ☁️ | **云端同步（可选）** | 配置 Supabase 后登录同步方案，RLS 行级隔离；断网自动回退本地演示目录 |
| 🖼️ | **成品键盘研究** | Ace 68 GT 交互式外观示意（非官方模型，明确标注未核验） |

## 📸 界面预览

<div align="center">
<img src="docs/screenshots/home.png" alt="首页 — 3D 键盘展示" width="49%"/>
<img src="docs/screenshots/builder-exploded.png" alt="工作台 — 爆炸视图与配置面板" width="49%"/>
<img src="docs/screenshots/keycap-studio.png" alt="键帽工坊 — 逐键设计" width="49%"/>
<img src="docs/screenshots/parts-library.png" alt="配件商城 — 筛选与商品卡片" width="49%"/>
</div>

<details>
<summary>🔍 更多：Ace 68 GT 产品研究页</summary>
<br/>
<img src="docs/screenshots/ace68-preview.png" alt="Ace 68 GT 银羽 — 拆解预览" width="100%"/>
</details>

## 🚀 快速开始

**环境要求**：Node.js ≥ 20.9 · pnpm

```bash
git clone https://github.com/trbem/KEYLAB.git
cd KEYLAB
pnpm install
pnpm dev
```

访问 <http://localhost:3000>。无需任何环境变量即可体验完整演示流程。

Windows 用户也可以直接运行 `start.cmd`。

## 🧱 项目结构

```
src/
├── app/                  # Next.js App Router 页面（SSR/CSR 边界清晰）
├── components/           # UI 组件：3D 场景与 DOM 面板分离
│   ├── KeyboardCanvas    #   R3F 场景、射线拾取、拖拽桥接
│   ├── Builder           #   工作台编排
│   └── Workshop          #   键帽工坊
├── data/                 # 数据层：演示商品、兼容规则、配列定义
├── lib/                  # 纯逻辑：兼容性引擎、价格计算、存储、工程解析
└── stores/               # Zustand 状态（精确订阅，避免冗余渲染）
tests/                    # Vitest 单测 + PGlite 数据库测试 + Playwright e2e
supabase/                 # SQL 迁移与演示种子（需人工审核后执行）
scripts/                  # 数据整理、校验、种子生成工具
```

**工程原则**：数据模型 / 兼容性判断 / 价格计算与 UI 完全分离；价格一律整数分，缺价为 `null` 而非 0；所有按钮都有真实行为。

## 🔌 连接 Supabase（可选）

不配置时显示本地演示目录，已有草稿继续保留。启用步骤：

1. 复制 `.env.example` 为 `.env.local`，填入项目 URL 和 **publishable key**（不要放 service-role / secret key）。
2. `pnpm check:supabase` —— 只读检查配置、网络与 `products` 表可达性，输出不含密钥。
3. 审核 `supabase/migrations/` 与 `supabase/seed.sql` 后自行执行（迁移包含方案表与函数，勿在已有数据的项目盲跑）。
4. 重启开发服务器；工作台来源标签应显示 "Supabase 商品目录"，失败时提供重试入口。

<details>
<summary>📚 数据库结构与注意事项</summary>

- 表：`brands` `categories` `products` `product_specs` `product_models` `product_offers` `compatibility_rules` `merchants` `user_builds` `build_items`
- 商品目录只公开 `status = active` 数据；用户方案由 Supabase Auth + RLS 隔离。
- `seed.sql` 含 150 条演示商品与 300 条演示报价，重新生成：`node scripts/generate-seed.mjs`。
- 录入真实商品需填写真实品牌、价格、规格、图片与已验证链接，并将 `is_demo` 设为 `false`。
- 云端方案功能需另行配置 Email Auth 与重定向地址；商品展示无需启用。
- `NEXT_PUBLIC_` 配置会进入浏览器代码，变更后需重新构建。

</details>

## 🧪 开发验证

```bash
pnpm lint        # ESLint
pnpm typecheck   # tsc --noEmit
pnpm test        # Vitest：兼容性 / 价格 / 数据校验 / PGlite 迁移与 RLS
pnpm test:e2e    # Playwright：真实 3D 拖拽、WebGL 降级、窄屏、方案迁移
pnpm build       # 生产构建
```

CI 在每次 push / PR 时运行 lint、typecheck、单测与构建（见 [`.github/workflows/ci.yml`](.github/workflows/ci.yml)）。浏览器测试需要 Chrome 或 Playwright Chromium。

## 🗺️ 路线图

- [x] 3D 工作台：四种配列、爆炸视图、拖拽吸附、图层管理
- [x] 键帽工坊：逐键设计、贴图、PNG / JSON 工程
- [x] 兼容性引擎 + 购买清单 + 本地 / 云端方案保存
- [x] 成品键盘资料库与 Ace 68 GT 外观研究页
- [ ] 外设搭配（鼠标 / 耳机，无需 3D）与职业选手方案库
- [ ] 图文社区：游客浏览、邮箱登录、发布 / 点赞 / 收藏 / 评论 / 举报
- [ ] 首个小范围公开测试

长期规划与 Agent 协作规范见 [开发计划](docs/KEYLAB_长期开发与Agent协作计划.md)。

## 📄 文档索引

| 文档 | 内容 |
|---|---|
| [长期开发与 Agent 协作计划](docs/KEYLAB_长期开发与Agent协作计划.md) | 路线图、当前状态、交接规范 |
| [数据整理说明](data-templates/README.md) | 商品 / 选手资料 CSV 模板与本地校验 |
| [成品键盘数据说明](docs/成品键盘数据与数据库映射.md) | 本地成品目录与数据库映射 |
| [社区模块部署与验证](docs/社区模块部署与验证.md) | Supabase 迁移、权限与验证步骤 |
| [3D 模型来源](public/models/SOURCES.md) | CC0 模型出处与结构检查 |

> [!IMPORTANT]
> "选手外设"页面在开发环境预览 `local-data/` 中整理的 CSV，来源与时间未知的条目均标为**未核验**；生产构建不读取这些本地文件。社区迁移尚未自动应用到任何远端项目。

## 🤝 贡献

欢迎 Issue 与 PR！请先阅读 [贡献指南](CONTRIBUTING.md) 与 [工程规则](AGENTS.md)。

## 📜 许可证

[Apache License 2.0](LICENSE) © 2026 trbem

3D 模型素材遵循各自来源许可，见 [public/models/SOURCES.md](public/models/SOURCES.md)。