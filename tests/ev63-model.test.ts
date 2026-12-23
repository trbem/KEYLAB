import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import {
  EV63_KEY_COUNT,
  EV63_LAYOUT_WIDTH,
  EV63_ROW_COUNT,
  ev63KeyKind,
  ev63Keys,
} from '@/data/ev63-layout';
import {
  EV63_EXPLODE_GAP,
  EV63_EXPLODE_WEIGHTS,
  EV63_LAYERS,
  EV63_METRICS,
  EV63_PRODUCT,
  EV63_UNIT,
  computeEv63ExplodeOffsets,
  ev63BezelOpening,
  ev63ExplodeTravel,
  ev63KeyCenter,
  ev63KeyField,
  ev63KeycapBottom,
  ev63KeycapSize,
  ev63KeycapTop,
  ev63LayerOfNodeName,
  ev63Placements,
} from '@/lib/ev63-model';
import {
  buildEv63Assembly,
  buildEv63KeycapGeometry,
  disposeEv63Assembly,
  ev63StackMatrix,
} from '@/lib/ev63-geometry';

describe('EV63 配列数据', () => {
  it('共 64 个键位且 id 唯一', () => {
    expect(EV63_KEY_COUNT).toBe(64);
    expect(ev63Keys).toHaveLength(64);
    expect(new Set(ev63Keys.map((key) => key.id)).size).toBe(64);
    expect(EV63_ROW_COUNT).toBe(5);
  });

  it('每行宽度一致且为 15.25U', () => {
    const rows = new Map<number, number>();
    ev63Keys.forEach((key) => {
      rows.set(key.row, Math.max(rows.get(key.row) ?? 0, key.x + key.width));
    });
    expect(rows.size).toBe(5);
    rows.forEach((width) => expect(width).toBeCloseTo(15.25, 6));
    expect(EV63_LAYOUT_WIDTH).toBeCloseTo(15.25, 6);
  });

  it('键位不重叠', () => {
    ev63Keys.forEach((key) => {
      ev63Keys
        .filter((other) => other.row === key.row && other.id !== key.id)
        .forEach((other) => {
          const overlap =
            key.x < other.x + other.width && other.x < key.x + key.width;
          expect(overlap).toBe(false);
        });
    });
  });

  it('区分普通键、修饰键与方向键', () => {
    expect(ev63KeyKind('A')).toBe('alpha');
    expect(ev63KeyKind('Shift')).toBe('modifier');
    expect(ev63KeyKind('Space')).toBe('modifier');
    expect(ev63KeyKind('Esc')).toBe('accent');
    expect(ev63KeyKind('Enter')).toBe('accent');
    expect(ev63KeyKind('Up')).toBe('arrow');
    expect(ev63KeyKind('Left')).toBe('arrow');
  });
});

describe('EV63 建模尺寸', () => {
  it('键区与外壳尺寸与官方标称一致', () => {
    const field = ev63KeyField();
    expect(field.width).toBeCloseTo(15.25 * EV63_UNIT, 6);
    expect(field.depth).toBeCloseTo(5 * EV63_UNIT, 6);
    expect(field.width).toBeCloseTo(0.2905, 3);
    expect(EV63_METRICS.caseWidth).toBeCloseTo(0.3009, 6);
    expect(EV63_METRICS.caseDepth).toBeCloseTo(0.126, 6);
    expect(EV63_METRICS.frontHeight).toBeCloseTo(0.0186, 6);
    expect(EV63_METRICS.typingAngle).toBeCloseTo((6 * Math.PI) / 180, 6);
  });

  it('上盖开孔大于键区且小于外壳', () => {
    const field = ev63KeyField();
    const opening = ev63BezelOpening();
    expect(opening.width).toBeGreaterThan(field.width);
    expect(opening.depth).toBeGreaterThan(field.depth);
    expect(opening.width).toBeLessThan(EV63_METRICS.caseWidth);
    expect(opening.depth).toBeLessThan(EV63_METRICS.caseDepth);
  });

  it('键帽中心在键区内且逐行向前递增', () => {
    ev63Keys.forEach((key) => {
      const center = ev63KeyCenter(key);
      expect(Math.abs(center.x)).toBeLessThan((15.25 * EV63_UNIT) / 2);
      expect(Math.abs(center.z)).toBeLessThan((5 * EV63_UNIT) / 2);
    });
    const first = ev63KeyCenter(ev63Keys[0]);
    const last = ev63KeyCenter(ev63Keys[ev63Keys.length - 1]);
    expect(first.z).toBeLessThan(last.z);
  });

  it('键帽宽度按 U 计算并留出缝隙', () => {
    const space = ev63Keys.find((key) => key.label === 'Space');
    expect(space).toBeTruthy();
    const size = ev63KeycapSize(space!);
    expect(size.width).toBeCloseTo(6.25 * EV63_UNIT - 0.0009, 6);
    expect(size.depth).toBeCloseTo(EV63_METRICS.keycapSize, 6);
  });

  it('键帽顶面高于定位板且逐行微调', () => {
    ev63Keys.forEach((key) => {
      expect(ev63KeycapTop(key)).toBeGreaterThan(ev63KeycapBottom(key));
      expect(ev63KeycapBottom(key)).toBeGreaterThan(EV63_METRICS.plateTopOffset);
    });
  });

  it('轴体坐标与键位一一对应', () => {
    const placements = ev63Placements();
    expect(placements).toHaveLength(64);
    expect(new Set(placements.map((item) => `${item.x}:${item.z}`)).size).toBe(64);
  });
});

describe('EV63 拆解偏移', () => {
  it('外壳固定，其余层自下而上依次抬升', () => {
    const offsets = computeEv63ExplodeOffsets();
    expect(offsets.case).toBe(0);
    expect(offsets.keycaps).toBeGreaterThan(offsets.switches);
    expect(offsets.switches).toBeGreaterThan(offsets.plate);
    expect(offsets.plate).toBeGreaterThan(offsets.foam);
    expect(offsets.foam).toBeGreaterThan(offsets.pcb);
    expect(offsets.pcb).toBeGreaterThan(offsets.case);
    const total = Object.values(EV63_EXPLODE_WEIGHTS).reduce((sum, value) => sum + value, 0);
    expect(ev63ExplodeTravel(offsets)).toBeCloseTo(EV63_EXPLODE_GAP * total, 10);
  });

  it('间距为毫米量级', () => {
    expect(EV63_EXPLODE_GAP).toBeLessThan(0.02);
    expect(EV63_EXPLODE_GAP).toBeGreaterThan(0.005);
  });

  it('节点名归层规则覆盖六层', () => {
    expect(ev63LayerOfNodeName('Keycap 12 A')).toBe('keycaps');
    expect(ev63LayerOfNodeName('Switch housing')).toBe('switches');
    expect(ev63LayerOfNodeName('Switch stem')).toBe('switches');
    expect(ev63LayerOfNodeName('Aluminium plate')).toBe('plate');
    expect(ev63LayerOfNodeName('Poron foam')).toBe('foam');
    expect(ev63LayerOfNodeName('Main PCB')).toBe('pcb');
    expect(ev63LayerOfNodeName('Top case')).toBe('case');
    expect(EV63_LAYERS).toHaveLength(6);
  });
});

describe('EV63 程序化几何', () => {
  const assembly = buildEv63Assembly();

  it('键帽几何高度与收腰符合设定', () => {
    const geometry = buildEv63KeycapGeometry(0.018, EV63_METRICS.keycapSize);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox as Box3;
    expect(box.min.y).toBeCloseTo(-EV63_METRICS.keycapBevel, 6);
    expect(box.max.y).toBeCloseTo(EV63_METRICS.keycapHeight - EV63_METRICS.keycapBevel, 6);
    expect(box.max.x - box.min.x).toBeCloseTo(0.018, 5);
    expect(box.max.z - box.min.z).toBeCloseTo(EV63_METRICS.keycapSize, 5);
    geometry.dispose();
  });

  it('装配体包含全部层', () => {
    expect(assembly.keycaps).toHaveLength(64);
    expect(assembly.switches.housing.getAttribute('position').count).toBeGreaterThan(0);
    expect(assembly.switches.stem.getAttribute('position').count).toBeGreaterThan(0);
    [assembly.plate, assembly.foam, assembly.pcb, assembly.caseBottom, assembly.caseBezel].forEach(
      (part) => expect(part.geometry.getAttribute('position').count).toBeGreaterThan(0),
    );
  });

  it('外壳外形尺寸与官方标称一致', () => {
    const bottom = new Box3().setFromBufferAttribute(
      assembly.caseBottom.geometry.getAttribute('position') as never,
    );
    expect(bottom.max.x - bottom.min.x).toBeCloseTo(EV63_METRICS.caseWidth, 5);
    expect(bottom.max.z - bottom.min.z).toBeCloseTo(EV63_METRICS.caseDepth, 5);
    expect(bottom.min.y).toBeCloseTo(0, 6);
    expect(bottom.max.y).toBeCloseTo(EV63_METRICS.bottomThickness, 6);
  });

  it('上盖前沿高度为 18.6mm 且后沿更高（6° 斜面）', () => {
    const position = assembly.caseBezel.geometry.getAttribute('position');
    let frontTop = -Infinity;
    let backTop = -Infinity;
    for (let index = 0; index < position.count; index += 1) {
      const z = position.getZ(index);
      const y = position.getY(index);
      if (z > EV63_METRICS.caseDepth / 2 - 0.0001) frontTop = Math.max(frontTop, y);
      if (z < -EV63_METRICS.caseDepth / 2 + 0.0001) backTop = Math.max(backTop, y);
    }
    const front = frontTop + EV63_METRICS.bottomThickness;
    const back = backTop + EV63_METRICS.bottomThickness;
    expect(front).toBeCloseTo(EV63_METRICS.frontHeight, 4);
    expect(back - front).toBeCloseTo(
      EV63_METRICS.caseDepth * Math.tan(EV63_METRICS.typingAngle),
      4,
    );
  });

  it('键区斜面与上盖顶面共面', () => {
    const stack = ev63StackMatrix();
    const slope = Math.tan(EV63_METRICS.typingAngle);
    // 上盖顶面在模型空间的平面方程：y = frontHeight + (D/2 - z)·tanθ
    [-EV63_METRICS.caseDepth / 2, -0.02, 0, 0.03, EV63_METRICS.caseDepth / 2].forEach((z) => {
      const world = new Vector3(0, 0, z).applyMatrix4(stack);
      const expected =
        EV63_METRICS.frontHeight + (EV63_METRICS.caseDepth / 2 - world.z) * slope;
      expect(world.y).toBeCloseTo(expected, 9);
    });
  });

  it('键帽位于上盖开孔内并高于上盖顶面', () => {
    const opening = ev63BezelOpening();
    const stack = ev63StackMatrix();
    assembly.keycaps.forEach((part) => {
      const center = new Vector3(...part.position).applyMatrix4(stack);
      expect(Math.abs(center.x)).toBeLessThan(opening.width / 2);
      expect(Math.abs(center.z)).toBeLessThan(opening.depth / 2 + 0.001);
      expect(ev63KeycapTop(part.key)).toBeGreaterThan(0);
    });
  });

  it('拆解后除外壳外的层全部向上抬升', () => {
    const offsets = computeEv63ExplodeOffsets();
    EV63_LAYERS.forEach((layer) => {
      if (layer === 'case') return;
      expect(offsets[layer]).toBeGreaterThan(0);
    });
  });

  it('释放装配体不报错', () => {
    expect(() => disposeEv63Assembly(assembly)).not.toThrow();
  });
});

describe('EV63 商品信息', () => {
  it('参数列表完整且不含价格字段', () => {
    expect(EV63_PRODUCT.specs.length).toBeGreaterThan(4);
    const serialized = JSON.stringify(EV63_PRODUCT);
    expect(serialized).not.toMatch(/price/i);
    expect(serialized).not.toMatch(/¥|￥/);
  });

  it('来源为 https 且采集日期格式正确', () => {
    expect(EV63_PRODUCT.source.url.startsWith('https://')).toBe(true);
    expect(EV63_PRODUCT.source.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
