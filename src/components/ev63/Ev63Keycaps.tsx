'use client';

import { useEffect, useMemo } from 'react';
import { buildEv63LegendGeometry, type Ev63Assembly } from '@/lib/ev63-geometry';
import type { Ev63Materials } from '@/lib/ev63-materials';
import { EV63_PALETTE } from '@/lib/ev63-model';
import { buildEv63LegendAtlas } from './ev63-textures';

export default function Ev63Keycaps({
  assembly,
  materials,
  selectedId,
  onSelect,
}: {
  assembly: Ev63Assembly;
  materials: Ev63Materials;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const atlas = useMemo(() => buildEv63LegendAtlas(EV63_PALETTE.keycapLegend), []);
  const legendGeometry = useMemo(() => buildEv63LegendGeometry(atlas.uv), [atlas]);

  useEffect(
    () => () => {
      legendGeometry.dispose();
      atlas.texture.dispose();
    },
    [legendGeometry, atlas],
  );

  return (
    <group>
      {assembly.keycaps.map((part) => {
        const material =
          selectedId === part.id
            ? materials.keycapSelected
            : part.key.kind === 'alpha'
              ? materials.keycapAlpha
              : part.key.kind === 'accent'
                ? materials.keycapAccent
                : materials.keycapModifier;
        return (
          <mesh
            key={part.id}
            geometry={part.geometry}
            material={material}
            position={part.position}
            castShadow
            receiveShadow
            onClick={(event) => {
              event.stopPropagation();
              onSelect?.(part.id);
            }}
          />
        );
      })}
      <mesh geometry={legendGeometry} renderOrder={2}>
        <meshBasicMaterial
          map={atlas.texture}
          transparent
          depthWrite={false}
          opacity={0.9}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
