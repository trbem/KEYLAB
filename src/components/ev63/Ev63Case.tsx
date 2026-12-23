'use client';

import { useEffect, useMemo } from 'react';
import type { Ev63Assembly } from '@/lib/ev63-geometry';
import type { Ev63Materials } from '@/lib/ev63-materials';
import { EV63_METRICS, EV63_PALETTE } from '@/lib/ev63-model';
import { buildBadgeTexture, buildCarbonTexture } from './ev63-textures';

/**
 * EV63 外壳：底壳 + 上盖 + 饰条。上盖顶面按 6° 打字角做成斜面，
 * 底壳平放在桌面，键区与上盖共用同一斜面（见 ev63-geometry.ts）。
 */
export default function Ev63Case({
  assembly,
  materials,
}: {
  assembly: Ev63Assembly;
  materials: Ev63Materials;
}) {
  const { caseWidth, caseDepth, frontHeight, typingAngle } = EV63_METRICS;
  const carbonTexture = useMemo(() => buildCarbonTexture(), []);
  const badgeTexture = useMemo(() => buildBadgeTexture('EV63'), []);

  useEffect(
    () => () => {
      carbonTexture.dispose();
      badgeTexture.dispose();
    },
    [carbonTexture, badgeTexture],
  );

  const badgeZ = -caseDepth / 2 + 0.0052;
  const badgeY =
    frontHeight + (caseDepth / 2 + badgeZ) * Math.tan(typingAngle) + 0.00025;

  return (
    <group>
      <mesh
        geometry={assembly.caseBottom.geometry}
        material={materials.caseBottom}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={assembly.caseBezel.geometry}
        material={materials.caseTop}
        position={assembly.caseBezel.position}
        castShadow
        receiveShadow
      />
      {/* 前面板锻造碳纤维饰条 */}
      <mesh position={[0, 0.0036, caseDepth / 2 + 0.0004]} castShadow>
        <boxGeometry args={[caseWidth * 0.965, 0.0042, 0.0008]} />
        <meshStandardMaterial
          map={carbonTexture}
          color="#ffffff"
          metalness={0.5}
          roughness={0.38}
          envMapIntensity={0.9}
        />
      </mesh>
      {/* 侧发光条 */}
      <mesh position={[0, 0.0118, caseDepth / 2 + 0.0003]}>
        <boxGeometry args={[EV63_METRICS.ledStripWidth, EV63_METRICS.ledStripHeight, 0.0006]} />
        <meshStandardMaterial
          color={EV63_PALETTE.led}
          emissive={EV63_PALETTE.led}
          emissiveIntensity={1.4}
          roughness={0.4}
        />
      </mesh>
      {/* 后侧 USB-C 接口示意 */}
      <mesh position={[0, 0.0034, -caseDepth / 2 - 0.0002]}>
        <boxGeometry args={[0.0092, 0.0032, 0.0006]} />
        <meshStandardMaterial color={EV63_PALETTE.caseAccent} metalness={0.4} roughness={0.6} />
      </mesh>
      {/* 上盖铭牌 */}
      <mesh
        position={[caseWidth / 2 - 0.042, badgeY, badgeZ]}
        rotation={[-Math.PI / 2 + typingAngle, 0, 0]}
      >
        <planeGeometry args={[0.024, 0.009]} />
        <meshBasicMaterial map={badgeTexture} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
