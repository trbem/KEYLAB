'use client';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Box3, Group, Material, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import {
  HERO_EXPLODE_GAP,
  HERO_MODEL_URL,
  HERO_PALETTES,
  classifyHeroNode,
  computeExplodeOffsets,
  mixHex,
  type HeroLayer,
  type HeroTheme,
} from '@/lib/hero-scene';
import HeroPlate from './HeroPlate';
import HeroSwitch, { type SwitchPlacement } from './HeroSwitch';

export type HeroMode = 'assembled' | 'exploded';
export type HeroFrame = { radius: number };

const LAYERS: HeroLayer[] = ['keycaps', 'switches', 'plate', 'pcb', 'case', 'trim'];

type LayerMesh = { mesh: Mesh; modifier: boolean };
type SceneParts = {
  layers: Record<HeroLayer, LayerMesh[]>;
  switches: SwitchPlacement[];
  sources: { case?: Material; keycapBase?: Material; keycapModifier?: Material; pcb?: Material };
  size: Vector3;
  center: Vector3;
};

function buildParts(source: Object3D): SceneParts {
  const layers = {} as Record<HeroLayer, LayerMesh[]>;
  LAYERS.forEach((layer) => {
    layers[layer] = [];
  });
  const switches: SwitchPlacement[] = [];
  const sources: SceneParts['sources'] = {};

  source.traverse((node) => {
    const original = node as Mesh;
    if (!original.isMesh) return;
    const mesh = original.clone();
    const kind = classifyHeroNode(mesh.name);
    if (kind.layer === 'switches') {
      switches.push({ id: mesh.name, x: mesh.position.x, z: mesh.position.z });
    }
    layers[kind.layer].push({ mesh, modifier: kind.modifier });
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!material) return;
    if (kind.layer === 'case' && !sources.case) sources.case = material;
    if (kind.layer === 'pcb' && !sources.pcb) sources.pcb = material;
    if (kind.layer === 'keycaps') {
      if (kind.modifier && !sources.keycapModifier) sources.keycapModifier = material;
      if (!kind.modifier && !sources.keycapBase) sources.keycapBase = material;
    }
  });

  const box = new Box3().setFromObject(source);
  return {
    layers,
    switches,
    sources,
    size: box.getSize(new Vector3()),
    center: box.getCenter(new Vector3()),
  };
}

function makeMaterial(
  source: Material | undefined,
  color: string,
  metalness: number,
  roughness: number,
  envMapIntensity: number,
): MeshStandardMaterial {
  const material = (source ? source.clone() : new MeshStandardMaterial()) as MeshStandardMaterial;
  material.color.set(color);
  material.metalness = metalness;
  material.roughness = roughness;
  material.envMapIntensity = envMapIntensity;
  return material;
}

export default function HeroKeyboard({
  mode,
  theme,
  onFrame,
}: {
  mode: HeroMode;
  theme: HeroTheme;
  onFrame?: (frame: HeroFrame) => void;
}) {
  const { scene } = useGLTF(HERO_MODEL_URL);
  const parts = useMemo(() => buildParts(scene), [scene]);
  const palette = HERO_PALETTES[theme];
  const layerRefs = useRef<Record<HeroLayer, Group | null>>({
    keycaps: null,
    switches: null,
    plate: null,
    pcb: null,
    case: null,
    trim: null,
  });
  const materialsRef = useRef<Material[]>([]);

  const assignments = useMemo(() => {
    const keycapBase = makeMaterial(
      parts.sources.keycapBase,
      mixHex('#ffffff', palette.keycapBase, 0.4),
      0.02,
      0.62,
      0.9,
    );
    const keycapModifier = makeMaterial(
      parts.sources.keycapModifier,
      palette.keycapModifier,
      0.02,
      0.58,
      0.9,
    );
    const caseMaterial = makeMaterial(
      parts.sources.case,
      mixHex('#ffffff', palette.case, 0.45),
      0.55,
      0.34,
      0.95,
    );
    const pcbMaterial = makeMaterial(parts.sources.pcb, palette.pcb, 0.2, 0.62, 0.7);
    const list: { mesh: Mesh; material: Material }[] = [];
    parts.layers.keycaps.forEach(({ mesh, modifier }) =>
      list.push({ mesh, material: modifier ? keycapModifier : keycapBase }),
    );
    parts.layers.case.forEach(({ mesh }) => list.push({ mesh, material: caseMaterial }));
    parts.layers.pcb.forEach(({ mesh }) => list.push({ mesh, material: pcbMaterial }));
    return { list, materials: [keycapBase, keycapModifier, caseMaterial, pcbMaterial] };
  }, [parts, palette]);

  useEffect(() => {
    materialsRef.current.push(...assignments.materials);
  }, [assignments]);

  useEffect(() => {
    assignments.list.forEach(({ mesh, material }) => {
      mesh.material = material;
    });
  }, [assignments]);

  useEffect(
    () => () => {
      materialsRef.current.forEach((material) => material.dispose());
      materialsRef.current = [];
    },
    [],
  );

  const stack = useMemo(() => {
    const centers: { layer: HeroLayer; centerY: number }[] = [];
    LAYERS.forEach((layer) => {
      const meshes = parts.layers[layer].map((entry) => entry.mesh);
      if (!meshes.length) return;
      const box = new Box3();
      meshes.forEach((mesh) => box.expandByObject(mesh));
      centers.push({ layer, centerY: (box.min.y + box.max.y) / 2 });
    });
    return centers;
  }, [parts]);

  const offsets = useMemo(() => computeExplodeOffsets(stack, HERO_EXPLODE_GAP), [stack]);
  const scale = useMemo(() => 6.2 / Math.max(parts.size.x, parts.size.z), [parts]);
  const frame = useMemo(() => {
    const spread = mode === 'exploded' ? HERO_EXPLODE_GAP * 2 : 0;
    const height = parts.size.y + spread;
    const radius =
      0.5 *
      Math.sqrt(parts.size.x * parts.size.x + height * height + parts.size.z * parts.size.z) *
      scale;
    return { radius };
  }, [parts, scale, mode]);

  useEffect(() => {
    onFrame?.(frame);
  }, [frame, onFrame]);

  useFrame((_, dt) => {
    const factor = Math.min(dt * 3, 1);
    LAYERS.forEach((layer) => {
      const group = layerRefs.current[layer];
      if (!group) return;
      const goal = mode === 'exploded' ? offsets[layer] : 0;
      group.position.y += (goal - group.position.y) * factor;
    });
  });

  const bindLayer = useCallback(
    (layer: HeroLayer) => (node: Group | null) => {
      layerRefs.current[layer] = node;
    },
    [],
  );

  const renderMeshes = (layer: HeroLayer) =>
    parts.layers[layer].map(({ mesh }) => (
      <primitive key={mesh.uuid} object={mesh} />
    ));

  return (
    <group
      scale={scale}
      position={[
        -parts.center.x * scale,
        -parts.center.y * scale,
        -parts.center.z * scale,
      ]}
    >
      <group ref={bindLayer('keycaps')}>{renderMeshes('keycaps')}</group>
      <group ref={bindLayer('switches')}>
        <HeroSwitch
          placements={parts.switches}
          housingColor={palette.switchHousing}
          stemColor={palette.switchStem}
        />
      </group>
      <group ref={bindLayer('plate')}>
        {parts.layers.plate
          .filter(({ mesh }) => mesh.name !== 'Switch mounting plate')
          .map(({ mesh }) => (
            <primitive key={mesh.uuid} object={mesh} />
          ))}
        <HeroPlate placements={parts.switches} color={palette.plate} />
      </group>
      <group ref={bindLayer('pcb')}>{renderMeshes('pcb')}</group>
      <group ref={bindLayer('case')}>{renderMeshes('case')}</group>
      <group ref={bindLayer('trim')}>{renderMeshes('trim')}</group>
    </group>
  );
}
