# 贡献指南

感谢关注 KEYLAB！提交 PR 前请阅读根目录 [AGENTS.md](AGENTS.md) 中的工程规则，要点：

## 开发流程

1. Fork 并创建分支：`git checkout -b feat/your-feature`
2. 安装依赖：`pnpm install`（Node.js ≥ 20.9）
3. 小而完整的改动，不要一次重写多个模块
4. 提交前必须全部通过：

   ```bash
   pnpm lint && pnpm typecheck && pnpm test && pnpm build
   ```

5. 涉及交互的改动请补充或更新 `tests/e2e/` 中的 Playwright 用例

## 硬性规则

- TypeScript，避免无理由的 `any`
- 数据模型、兼容性判断、价格计算与 UI 分离
- 价格一律整数分；缺价用 `null`，不得当 0
- 不兼容配件必须阻止安装；无法验证显示 `unknown`
- 演示数据必须明确标注；不得编造真实商品品牌、价格与购买链接
- 兼容性引擎和价格计算的改动必须有单元测试

## 提交信息

使用简洁的祈使句，例如 `fix: block incompatible drag targets`、`docs: refresh README screenshots`。