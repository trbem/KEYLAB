# 模型素材来源与检查

以下模型的来源页面均在 2026-11-02 标注 CC0，可商业使用、修改和再分发，且不要求署名；这里记录来源便于追溯。

- `innerscene-75-case.glb`: https://www.innerscene.com/tools/library/3d-parts/75-mechanical-keyboard-with-case-f78750a2 — 195 节点、194 网格，键帽分别命名。
- `innerscene-75-no-case.glb`: https://www.innerscene.com/tools/library/3d-parts/75-mechanical-keyboard-without-case-2f19f0a0 — 191 节点、190 网格，键帽分别命名。
- `grab3d-tkl.glb`: https://grab3d.com/models/electronics/keyboard/ — 4 节点、3 网格；键帽合并，不能直接用于逐键编辑。

尺寸、颜色和节点不等于真实配件适配证明。组装器使用自有程序化可编辑模型，不将这些模型误认为真实配件数据。

## 首页 3D 主体的程序化部件

首页展示（`src/components/hero/`）在 `innerscene-75-case.glb` 基础上替换了两处部件，均为本项目自研的程序化几何体，不属于原 GLB：

- **轴体**：原 GLB 的 `Switch *` 节点是 12 面方块（13.5mm 见方、6mm 高），首页隐藏这些网格，改用 `HeroSwitch.tsx` 生成的 MX 外壳 + 十字轴（尺寸沿用原节点坐标，保证与键帽、定位板开孔同心）。
- **定位板**：原 GLB 的 `Switch mounting plate` 是无开孔的实心铝板，首页隐藏该网格，改用 `HeroPlate.tsx` 按轴体坐标开 14×14mm 方孔、挤出 1.5mm 厚度的铝板。

原 GLB 文件本身未被修改；`scripts/export-hero-model.mjs` 可把原 GLB 按层导出为 STL（毫米）供结构核对，产物写入 `tools/hero-export/`（不入库）。
