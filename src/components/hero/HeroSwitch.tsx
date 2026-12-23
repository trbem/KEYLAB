'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HERO_MODEL_METRICS } from '@/lib/hero-scene';

export type SwitchPlacement = { id: string; x: number; z: number };

/** 程序化 MX 轴体：底座 + 上盖（外壳），尺寸贴合 GLB 原轴体（13.5mm 见方、6mm 高）。 */
function buildHousingGeometry() {
  const base = new BoxGeometry(0.0125, 0.0026, 0.0125);
  base.translate(0, -0.0017, 0);
  const housing = new BoxGeometry(0.0135, 0.0026, 0.0135);
  housing.translate(0, 0.0009, 0);
  const merged = mergeGeometries([base, housing]);
  base.dispose();
  housing.dispose();
  return (
    merged ??
    new BoxGeometry(HERO_MODEL_METRICS.switchSize, 0.006, HERO_MODEL_METRICS.switchSize)
  );
}

/** 十字轴：装在键帽内，拆解视图中可见。 */
function buildStemGeometry() {
  const stemX = new BoxGeometry(0.0041, 0.0034, 0.00135);
  stemX.translate(0, 0.0032, 0);
  const stemZ = new BoxGeometry(0.00135, 0.0034, 0.0041);
  stemZ.translate(0, 0.0032, 0);
  const merged = mergeGeometries([stemX, stemZ]);
  stemX.dispose();
  stemZ.dispose();
  return merged ?? new BoxGeometry(0.0041, 0.0034, 0.0041);
}

type InstancedProps = {
  geometry: ReturnType<typeof buildHousingGeometry>;
  material: MeshStandardMaterial;
  placements: SwitchPlacement[];
};

function InstancedSwitchPart({ geometry, material, placements }: InstancedProps) {
  const meshRef = useRef<InstancedMesh | null>(null);

  const applyMatrices = useCallback(
    (mesh: InstancedMesh | null) => {
      meshRef.current = mesh;
      if (!mesh) return;
      const dummy = new Object3D();
      placements.forEach((placement, index) => {
        dummy.position.set(placement.x, HERO_MODEL_METRICS.switchY, placement.z);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    },
    [placements],
  );

  useLayoutEffect(() => {
    applyMatrices(meshRef.current);
  }, [applyMatrices]);

  return (
    <instancedMesh
      ref={applyMatrices}
      args={[geometry, material, Math.max(placements.length, 1)]}
      castShadow
      receiveShadow
    />
  );
}

export default function HeroSwitch({
  placements,
  housingColor,
  stemColor,
}: {
  placements: SwitchPlacement[];
  housingColor: string;
  stemColor: string;
}) {
  const housingGeometry = useMemo(() => buildHousingGeometry(), []);
  const stemGeometry = useMemo(() => buildStemGeometry(), []);
  const housingMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        roughness: 0.55,
        metalness: 0.06,
        envMapIntensity: 0.9,
      }),
    [],
  );
  const stemMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        roughness: 0.45,
        metalness: 0.02,
        envMapIntensity: 0.7,
      }),
    [],
  );

  useEffect(() => {
    housingMaterial.color.set(housingColor);
  }, [housingColor, housingMaterial]);
  useEffect(() => {
    stemMaterial.color.set(stemColor);
  }, [stemColor, stemMaterial]);

  useEffect(
    () => () => {
      housingGeometry.dispose();
      stemGeometry.dispose();
      housingMaterial.dispose();
      stemMaterial.dispose();
    },
    [housingGeometry, stemGeometry, housingMaterial, stemMaterial],
  );

  return (
    <>
      <InstancedSwitchPart
        geometry={housingGeometry}
        material={housingMaterial}
        placements={placements}
      />
      <InstancedSwitchPart
        geometry={stemGeometry}
        material={stemMaterial}
        placements={placements}
      />
    </>
  );
}
