import {
  EV63_EXPLODE_GAP,
  EV63_EXPLODE_WEIGHTS,
  EV63_METRICS,
  ev63KeyField,
  ev63KeycapTop,
  ev63Keys,
} from '@/lib/ev63-model';

export type Ev63Bounds = { halfWidth: number; halfDepth: number; height: number };

export type Ev63CameraFit = {
  distance: number;
  target: [number, number, number];
};

/** 模型在给定拆解进度下的包围盒（米，底面在 y = 0）。 */
export function ev63Bounds(progress: number): Ev63Bounds {
  const field = ev63KeyField();
  const top = ev63Keys.reduce((max, key) => Math.max(max, ev63KeycapTop(key)), 0);
  const rise = EV63_METRICS.caseDepth * Math.tan(EV63_METRICS.typingAngle);
  return {
    halfWidth: Math.max(EV63_METRICS.caseWidth, field.width) / 2,
    halfDepth: Math.max(EV63_METRICS.caseDepth, field.depth) / 2,
    height:
      EV63_METRICS.frontHeight +
      rise +
      top +
      EV63_EXPLODE_GAP * EV63_EXPLODE_WEIGHTS.keycaps * progress,
  };
}

/**
 * 取景距离：对包围盒 8 个顶点、水平 360° 多个方位角求“刚好全部落在视锥内”的最小相机距离。
 * 比包围球拟合更贴合扁平键盘，避免上下留白过多；方位角取最大值，因此自转时距离恒定。
 */
export function fitEv63Camera({
  progress,
  fovDeg,
  aspect,
  elevationDeg = 32,
  padding = 1.14,
  azimuthSteps = 24,
}: {
  progress: number;
  fovDeg: number;
  aspect: number;
  elevationDeg?: number;
  padding?: number;
  azimuthSteps?: number;
}): Ev63CameraFit {
  const bounds = ev63Bounds(progress);
  const target: [number, number, number] = [0, bounds.height / 2, 0];
  const halfFov = ((fovDeg * Math.PI) / 180) / 2;
  const tanV = Math.tan(halfFov);
  const tanH = tanV * Math.max(aspect, 0.01);
  const elevation = (elevationDeg * Math.PI) / 180;
  let distance = 0;

  for (let step = 0; step < azimuthSteps; step += 1) {
    const azimuth = (step / azimuthSteps) * Math.PI * 2;
    // 相机方向（target → camera）
    const dir = [
      Math.cos(elevation) * Math.sin(azimuth),
      Math.sin(elevation),
      Math.cos(elevation) * Math.cos(azimuth),
    ];
    const view = [-dir[0], -dir[1], -dir[2]];
    const rightLength = Math.hypot(view[2], view[0]) || 1;
    const right = [-view[2] / rightLength, 0, view[0] / rightLength];
    const up = [
      right[1] * view[2] - right[2] * view[1],
      right[2] * view[0] - right[0] * view[2],
      right[0] * view[1] - right[1] * view[0],
    ];
    [-1, 1].forEach((sx) => {
      [0, 1].forEach((sy) => {
        [-1, 1].forEach((sz) => {
          const offset = [
            sx * bounds.halfWidth,
            sy * bounds.height - target[1],
            sz * bounds.halfDepth,
          ];
          const x = offset[0] * right[0] + offset[1] * right[1] + offset[2] * right[2];
          const y = offset[0] * up[0] + offset[1] * up[1] + offset[2] * up[2];
          const z = offset[0] * view[0] + offset[1] * view[1] + offset[2] * view[2];
          distance = Math.max(
            distance,
            (Math.abs(x) * padding) / tanH - z,
            (Math.abs(y) * padding) / tanV - z,
          );
        });
      });
    });
  }

  return { distance, target };
}
