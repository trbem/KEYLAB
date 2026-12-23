'use client';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { getLayout } from '@/data/layouts';
import { HERO_PALETTES } from '@/lib/hero-scene';
import HeroPlate from './HeroPlate';
import HeroSwitch, { type SwitchPlacement } from './HeroSwitch';
import useHeroTheme from './useHeroTheme';

const UNIT = 0.019;
const LAYOUT_ID = 'layout-75-ansi-81';

function Keycaps({ placements, widths, color }: { placements: SwitchPlacement[]; widths: number[]; color: string }) {
  const geometry = useMemo(() => new BoxGeometry(0.0165, 0.0085, 0.0165), []);
  const material = useMemo(
    () => new MeshStandardMaterial({ roughness: 0.6, metalness: 0.02 }),
    [],
  );
  const meshRef = useRef<InstancedMesh | null>(null);

  useEffect(() => {
    material.color.set(color);
  }, [color, material]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new Object3D();
    placements.forEach((placement, index) => {
      dummy.position.set(placement.x, 0.0313, placement.z);
      dummy.scale.set(widths[index], 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements, widths]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, Math.max(placements.length, 1)]}
      castShadow
      receiveShadow
    />
  );
}

/** GLB 加载失败时的程序化 75% 键盘，仍是真实 Canvas（AGENTS 规则 1、7）。 */
export default function HeroFallback() {
  const theme = useHeroTheme();
  const palette = HERO_PALETTES[theme];
  const layout = getLayout(LAYOUT_ID);
  const { placements, widths, boardWidth, boardDepth } = useMemo(() => {
    const list: SwitchPlacement[] = [];
    const capWidths: number[] = [];
    layout.keys.forEach((key) => {
      const x = (key.x + key.width / 2 - layout.width / 2) * UNIT;
      const z = (key.y + 0.5 - layout.height / 2) * UNIT;
      list.push({ id: key.id, x, z });
      capWidths.push((key.width * UNIT - 0.001) / 0.0165);
    });
    return {
      placements: list,
      widths: capWidths,
      boardWidth: layout.width * UNIT,
      boardDepth: layout.height * UNIT,
    };
  }, [layout]);

  const wall = 0.006;
  const caseHeight = 0.02;

  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0.7, 0.5, 0.8], fov: 38 }} gl={{ antialias: true }}>
      <ambientLight intensity={0.4} />
      <directionalLight position={[0.5, 0.8, 0.6]} intensity={2.1} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <directionalLight position={[-0.6, 0.4, -0.4]} intensity={0.9} color={palette.rim} />
      <mesh position={[0, 0.006, 0]} castShadow receiveShadow>
        <boxGeometry args={[boardWidth + wall * 2, 0.01, boardDepth + wall * 2]} />
        <meshStandardMaterial color={palette.case} metalness={0.5} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.01 + caseHeight / 2, boardDepth / 2 + wall / 2]} castShadow>
        <boxGeometry args={[boardWidth + wall * 2, caseHeight, wall]} />
        <meshStandardMaterial color={palette.case} metalness={0.5} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.01 + caseHeight / 2, -boardDepth / 2 - wall / 2]} castShadow>
        <boxGeometry args={[boardWidth + wall * 2, caseHeight, wall]} />
        <meshStandardMaterial color={palette.case} metalness={0.5} roughness={0.38} />
      </mesh>
      <mesh position={[boardWidth / 2 + wall / 2, 0.01 + caseHeight / 2, 0]} castShadow>
        <boxGeometry args={[wall, caseHeight, boardDepth]} />
        <meshStandardMaterial color={palette.case} metalness={0.5} roughness={0.38} />
      </mesh>
      <mesh position={[-boardWidth / 2 - wall / 2, 0.01 + caseHeight / 2, 0]} castShadow>
        <boxGeometry args={[wall, caseHeight, boardDepth]} />
        <meshStandardMaterial color={palette.case} metalness={0.5} roughness={0.38} />
      </mesh>
      <HeroPlate
        placements={placements}
        color={palette.plate}
        width={boardWidth + 0.004}
        depth={boardDepth + 0.004}
      />
      <HeroSwitch
        placements={placements}
        housingColor={palette.switchHousing}
        stemColor={palette.switchStem}
      />
      <Keycaps placements={placements} widths={widths} color={palette.keycapBase} />
      <OrbitControls makeDefault enablePan={false} minDistance={0.3} maxDistance={2.4} />
    </Canvas>
  );
}
