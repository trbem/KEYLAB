'use client';
import { useEffect, useMemo } from 'react';
import { ExtrudeGeometry, Path, Shape } from 'three';
import { HERO_MODEL_METRICS } from '@/lib/hero-scene';
import type { SwitchPlacement } from './HeroSwitch';

/**
 * 程序化定位板：替代 GLB 自带的实心铝板（原模型该网格没有开孔，
 * 视觉上只是一块平板），这里按轴体坐标开 14×14mm 标准方孔并挤出 1.5mm 厚度。
 */
export default function HeroPlate({
  placements,
  color,
  width = HERO_MODEL_METRICS.plateWidth,
  depth = HERO_MODEL_METRICS.plateDepth,
}: {
  placements: SwitchPlacement[];
  color: string;
  width?: number;
  depth?: number;
}) {
  const geometry = useMemo(() => {
    const halfWidth = width / 2;
    const halfDepth = depth / 2;
    const shape = new Shape();
    shape.moveTo(-halfWidth, -halfDepth);
    shape.lineTo(halfWidth, -halfDepth);
    shape.lineTo(halfWidth, halfDepth);
    shape.lineTo(-halfWidth, halfDepth);
    shape.closePath();
    const hole = HERO_MODEL_METRICS.holeSize / 2;
    placements.forEach((placement) => {
      const path = new Path();
      path.moveTo(placement.x - hole, -placement.z - hole);
      path.lineTo(placement.x - hole, -placement.z + hole);
      path.lineTo(placement.x + hole, -placement.z + hole);
      path.lineTo(placement.x + hole, -placement.z - hole);
      path.closePath();
      shape.holes.push(path);
    });
    const extruded = new ExtrudeGeometry(shape, {
      depth: HERO_MODEL_METRICS.plateThickness,
      bevelEnabled: false,
      curveSegments: 1,
    });
    extruded.computeVertexNormals();
    return extruded;
  }, [placements, width, depth]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh
      geometry={geometry}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, HERO_MODEL_METRICS.plateY - HERO_MODEL_METRICS.plateThickness / 2, 0]}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial color={color} metalness={0.9} roughness={0.28} envMapIntensity={1.1} />
    </mesh>
  );
}
