import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  Matrix4,
  Path,
  Shape,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ev63Keys, type Ev63Key } from '@/data/ev63-layout';
import {
  EV63_METRICS,
  ev63BezelOpening,
  ev63KeyCenter,
  ev63KeyField,
  ev63KeycapBottom,
  ev63KeycapSize,
  ev63KeycapTop,
  ev63Placements,
  type Ev63Placement,
} from '@/lib/ev63-model';

/**
 * EV63 程序化几何：全部为纯函数，不依赖 React / DOM，
 * 场景组件与 scripts/export-ev63-model.mjs 共用同一份几何。
 */

export type Vec3 = [number, number, number];

export type Ev63Part = { geometry: BufferGeometry; position: Vec3 };

export type Ev63KeycapPart = Ev63Part & { id: string; key: Ev63Key };

export type Ev63Assembly = {
  /** 键区斜面变换（模型空间）：局部 y=0 平面与上盖顶面重合 */
  stack: Matrix4;
  keycaps: Ev63KeycapPart[];
  switches: { housing: BufferGeometry; stem: BufferGeometry };
  plate: Ev63Part;
  foam: Ev63Part;
  pcb: Ev63Part;
  caseBottom: Ev63Part;
  caseBezel: Ev63Part;
};

/** 圆角矩形路径，centerY 为形状平面内的纵向中心。 */
export function roundedRect(
  target: Shape | Path,
  width: number,
  depth: number,
  radius: number,
  centerY = 0,
): void {
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const limit = Math.max(0, Math.min(radius, halfWidth, halfDepth));
  target.moveTo(-halfWidth + limit, centerY - halfDepth);
  target.lineTo(halfWidth - limit, centerY - halfDepth);
  target.quadraticCurveTo(halfWidth, centerY - halfDepth, halfWidth, centerY - halfDepth + limit);
  target.lineTo(halfWidth, centerY + halfDepth - limit);
  target.quadraticCurveTo(halfWidth, centerY + halfDepth, halfWidth - limit, centerY + halfDepth);
  target.lineTo(-halfWidth + limit, centerY + halfDepth);
  target.quadraticCurveTo(-halfWidth, centerY + halfDepth, -halfWidth, centerY + halfDepth - limit);
  target.lineTo(-halfWidth, centerY - halfDepth + limit);
  target.quadraticCurveTo(-halfWidth, centerY - halfDepth, -halfWidth + limit, centerY - halfDepth);
}

/**
 * 单个键帽：圆角挤出 + 顶部收腰（底面与顶面尺寸不同，接近真实键帽轮廓）。
 * 几何最低点在 y = -keycapBevel，最高点在 y = keycapHeight - keycapBevel。
 */
export function buildEv63KeycapGeometry(width: number, depth: number): ExtrudeGeometry {
  const { keycapHeight, keycapBevel, keycapRadius, keycapTaperX, keycapTaperZ } = EV63_METRICS;
  const body = keycapHeight - keycapBevel * 2;
  const shape = new Shape();
  roundedRect(shape, width - keycapBevel * 2, depth - keycapBevel * 2, keycapRadius);
  const geometry = new ExtrudeGeometry(shape, {
    depth: body,
    bevelEnabled: true,
    bevelSize: keycapBevel,
    bevelThickness: keycapBevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const scaleX = (halfWidth - keycapTaperX) / halfWidth;
  const scaleZ = (halfDepth - keycapTaperZ) / halfDepth;
  for (let index = 0; index < position.count; index += 1) {
    if (position.getY(index) > body / 2) {
      position.setX(index, position.getX(index) * scaleX);
      position.setZ(index, position.getZ(index) * scaleZ);
    }
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

/** 键帽图例面片：所有图例合并为一个几何，共享图集贴图。 */
export function buildEv63LegendGeometry(
  uv: Record<string, [number, number, number, number]>,
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const { keycapTaperZ } = EV63_METRICS;
  ev63Keys.forEach((key) => {
    if (key.label === 'Space') return;
    const rect = uv[key.id];
    if (!rect) return;
    const center = ev63KeyCenter(key);
    const size = ev63KeycapSize(key);
    const half = (size.depth - keycapTaperZ * 2) * 0.45;
    const y = ev63KeycapTop(key) + 0.00006;
    const corners: [number, number, number, number][] = [
      [-half, half, rect[0], rect[1]],
      [half, half, rect[2], rect[1]],
      [half, -half, rect[2], rect[3]],
      [-half, half, rect[0], rect[1]],
      [half, -half, rect[2], rect[3]],
      [-half, -half, rect[0], rect[3]],
    ];
    corners.forEach(([dx, dz, u, v]) => {
      positions.push(center.x + dx, y, center.z + dz);
      uvs.push(u, v);
      normals.push(0, 1, 0);
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/** 带标准方孔的层板（定位板 / 棉 / PCB 共用），顶面在 y = 0。 */
export function buildEv63SlabGeometry({
  width,
  depth,
  thickness,
  offsetZ = 0,
  holes,
}: {
  width: number;
  depth: number;
  thickness: number;
  offsetZ?: number;
  holes: Ev63Placement[];
}): ExtrudeGeometry {
  const shape = new Shape();
  roundedRect(shape, width, depth, EV63_METRICS.caseRadius, -offsetZ);
  const half = EV63_METRICS.holeSize / 2;
  holes.forEach((hole) => {
    const path = new Path();
    path.moveTo(hole.x - half, -hole.z - half);
    path.lineTo(hole.x - half, -hole.z + half);
    path.lineTo(hole.x + half, -hole.z + half);
    path.lineTo(hole.x + half, -hole.z - half);
    path.closePath();
    shape.holes.push(path);
  });
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 4,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -thickness, 0);
  geometry.computeVertexNormals();
  return geometry;
}

/** 底壳：平放在桌面，y 从 0 到 bottomThickness。 */
export function buildEv63CaseBottomGeometry(): ExtrudeGeometry {
  const { caseWidth, caseDepth, caseRadius, bottomThickness } = EV63_METRICS;
  const shape = new Shape();
  roundedRect(shape, caseWidth, caseDepth, caseRadius);
  const geometry = new ExtrudeGeometry(shape, {
    depth: bottomThickness,
    bevelEnabled: false,
    curveSegments: 4,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * 上盖：带键区开孔的框体，顶面按 6° 打字角做成斜面（只抬升顶面顶点），
 * 因此后高前低，底面仍与底壳贴合。y 从 0 到 frontHeight（前沿）/+D·tanθ（后沿）。
 */
export function buildEv63CaseBezelGeometry(): ExtrudeGeometry {
  const { caseWidth, caseDepth, caseRadius, bottomThickness, frontHeight, typingAngle } =
    EV63_METRICS;
  const opening = ev63BezelOpening();
  const shape = new Shape();
  roundedRect(shape, caseWidth, caseDepth, caseRadius);
  const hole = new Path();
  roundedRect(hole, opening.width, opening.depth, 0.002, -EV63_METRICS.keyFieldOffsetZ);
  shape.holes.push(hole);
  const height = frontHeight - bottomThickness;
  const geometry = new ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 4,
  });
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  const slope = Math.tan(typingAngle);
  const front = caseDepth / 2;
  for (let index = 0; index < position.count; index += 1) {
    if (position.getY(index) > height / 2) {
      position.setY(index, position.getY(index) + (front - position.getZ(index)) * slope);
    }
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function buildSwitchHousing(): BufferGeometry {
  const base = new BoxGeometry(0.0125, 0.0028, 0.0125);
  base.translate(0, 0.0014, 0);
  const top = new BoxGeometry(EV63_METRICS.switchSize, 0.0037, EV63_METRICS.switchSize);
  top.translate(0, 0.00465, 0);
  const merged = mergeGeometries([base, top]);
  base.dispose();
  top.dispose();
  return merged ?? new BoxGeometry(EV63_METRICS.switchSize, EV63_METRICS.switchHeight, EV63_METRICS.switchSize);
}

/** 霍尔磁轴轴心：十字结构，拆解视图里露在键帽上方。 */
function buildSwitchStem(): BufferGeometry {
  const stemX = new BoxGeometry(0.0041, 0.0034, 0.00135);
  stemX.translate(0, 0.0081, 0);
  const stemZ = new BoxGeometry(0.00135, 0.0034, 0.0041);
  stemZ.translate(0, 0.0081, 0);
  const merged = mergeGeometries([stemX, stemZ]);
  stemX.dispose();
  stemZ.dispose();
  return merged ?? new BoxGeometry(0.0041, 0.0034, 0.0041);
}

/** 全部轴体合并为两个几何（外壳 / 轴心），位于键区斜面的局部坐标。 */
export function buildEv63SwitchGeometry(placements: Ev63Placement[]): {
  housing: BufferGeometry;
  stem: BufferGeometry;
} {
  const baseY = EV63_METRICS.plateTopOffset;
  const housingBase = buildSwitchHousing();
  const stemBase = buildSwitchStem();
  const housings = placements.map((placement) =>
    housingBase.clone().translate(placement.x, baseY, placement.z),
  );
  const stems = placements.map((placement) =>
    stemBase.clone().translate(placement.x, baseY, placement.z),
  );
  const housing = mergeGeometries(housings) ?? housingBase;
  const stem = mergeGeometries(stems) ?? stemBase;
  housings.forEach((geometry) => geometry.dispose());
  stems.forEach((geometry) => geometry.dispose());
  if (housing !== housingBase) housingBase.dispose();
  if (stem !== stemBase) stemBase.dispose();
  return { housing, stem };
}

/** 键区斜面变换：局部 y=0 平面与上盖顶面重合，枢轴在键盘中心。 */
export function ev63StackMatrix(): Matrix4 {
  const { frontHeight, caseDepth, typingAngle } = EV63_METRICS;
  return new Matrix4()
    .makeRotationX(typingAngle)
    .setPosition(0, frontHeight + (caseDepth / 2) * Math.tan(typingAngle), 0);
}

/** 组装完整 EV63 几何（合体状态，模型空间单位为米）。 */
export function buildEv63Assembly(): Ev63Assembly {
  const placements = ev63Placements();
  const field = ev63KeyField();
  const cache = new Map<string, BufferGeometry>();

  const keycaps = ev63Keys.map((key) => {
    const size = ev63KeycapSize(key);
    const cacheKey = size.width.toFixed(6);
    let geometry = cache.get(cacheKey);
    if (!geometry) {
      geometry = buildEv63KeycapGeometry(size.width, size.depth);
      cache.set(cacheKey, geometry);
    }
    const center = ev63KeyCenter(key);
    return {
      id: key.id,
      key,
      geometry,
      position: [center.x, ev63KeycapBottom(key) + EV63_METRICS.keycapBevel, center.z] as Vec3,
    };
  });

  return {
    stack: ev63StackMatrix(),
    keycaps,
    switches: buildEv63SwitchGeometry(placements),
    plate: {
      geometry: buildEv63SlabGeometry({
        width: field.width,
        depth: field.depth,
        thickness: EV63_METRICS.plateThickness,
        offsetZ: EV63_METRICS.keyFieldOffsetZ,
        holes: placements,
      }),
      position: [0, EV63_METRICS.plateTopOffset, 0],
    },
    foam: {
      geometry: buildEv63SlabGeometry({
        width: field.width - 0.004,
        depth: field.depth - 0.004,
        thickness: EV63_METRICS.foamThickness,
        offsetZ: EV63_METRICS.keyFieldOffsetZ,
        holes: placements,
      }),
      position: [0, EV63_METRICS.foamTopOffset, 0],
    },
    pcb: {
      geometry: buildEv63SlabGeometry({
        width: field.width,
        depth: field.depth,
        thickness: EV63_METRICS.pcbThickness,
        offsetZ: EV63_METRICS.keyFieldOffsetZ,
        holes: placements,
      }),
      position: [0, EV63_METRICS.pcbTopOffset, 0],
    },
    caseBottom: { geometry: buildEv63CaseBottomGeometry(), position: [0, 0, 0] },
    caseBezel: {
      geometry: buildEv63CaseBezelGeometry(),
      position: [0, EV63_METRICS.bottomThickness, 0],
    },
  };
}

/** 释放装配体持有的全部几何（相同几何只释放一次）。 */
export function disposeEv63Assembly(assembly: Ev63Assembly): void {
  const unique = new Set<BufferGeometry>();
  assembly.keycaps.forEach((part) => unique.add(part.geometry));
  unique.add(assembly.switches.housing);
  unique.add(assembly.switches.stem);
  unique.add(assembly.plate.geometry);
  unique.add(assembly.foam.geometry);
  unique.add(assembly.pcb.geometry);
  unique.add(assembly.caseBottom.geometry);
  unique.add(assembly.caseBezel.geometry);
  unique.forEach((geometry) => geometry.dispose());
}
