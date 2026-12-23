'use client';

import { useEffect, useMemo } from 'react';
import { buildEv63Assembly, disposeEv63Assembly } from '@/lib/ev63-geometry';
import { createEv63Materials, disposeEv63Materials } from '@/lib/ev63-materials';
import Ev63Case from './Ev63Case';
import Ev63Keycaps from './Ev63Keycaps';
import useEv63Layers from './useEv63Layers';

/** 拆解进度：0 为合体，1 为完全拆开。 */
export type Ev63Progress = number;

export default function Ev63Model({
  progress,
  selectedId,
  onSelect,
}: {
  progress: Ev63Progress;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const assembly = useMemo(() => buildEv63Assembly(), []);
  const materials = useMemo(() => createEv63Materials(), []);
  const { bindLayer } = useEv63Layers(progress);

  useEffect(
    () => () => {
      disposeEv63Assembly(assembly);
      disposeEv63Materials(materials);
    },
    [assembly, materials],
  );

  return (
    <group>
      {/* 键区与上盖共用 6° 斜面；拆解时外壳固定，其余层向上抬升 */}
      <group matrixAutoUpdate={false} matrix={assembly.stack}>
        <group ref={bindLayer('keycaps')}>
          <Ev63Keycaps
            assembly={assembly}
            materials={materials}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        </group>
        <group ref={bindLayer('switches')}>
          <mesh
            geometry={assembly.switches.housing}
            material={materials.switchHousing}
            castShadow
          />
          <mesh geometry={assembly.switches.stem} material={materials.switchStem} />
        </group>
        <group ref={bindLayer('plate')}>
          <mesh
            geometry={assembly.plate.geometry}
            material={materials.plate}
            position={assembly.plate.position}
            castShadow
            receiveShadow
          />
        </group>
        <group ref={bindLayer('foam')}>
          <mesh
            geometry={assembly.foam.geometry}
            material={materials.foam}
            position={assembly.foam.position}
            receiveShadow
          />
        </group>
        <group ref={bindLayer('pcb')}>
          <mesh
            geometry={assembly.pcb.geometry}
            material={materials.pcb}
            position={assembly.pcb.position}
            receiveShadow
          />
        </group>
      </group>
      <group ref={bindLayer('case')}>
        <Ev63Case assembly={assembly} materials={materials} />
      </group>
    </group>
  );
}
