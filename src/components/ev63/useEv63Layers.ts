'use client';

import { useFrame } from '@react-three/fiber';
import { useCallback, useMemo, useRef } from 'react';
import type { Group } from 'three';
import {
  EV63_LAYERS,
  computeEv63ExplodeOffsets,
  type Ev63Layer,
} from '@/lib/ev63-model';

/** 各层拆解动画：程序化模型与 GLB 模型共用。 */
export default function useEv63Layers(progress: number) {
  const offsets = useMemo(() => computeEv63ExplodeOffsets(), []);
  const layerRefs = useRef<Record<Ev63Layer, Group | null>>({
    keycaps: null,
    switches: null,
    plate: null,
    foam: null,
    pcb: null,
    case: null,
  });

  const bindLayer = useCallback(
    (layer: Ev63Layer) => (node: Group | null) => {
      layerRefs.current[layer] = node;
    },
    [],
  );

  useFrame((_, delta) => {
    const factor = Math.min(delta * 3, 1);
    EV63_LAYERS.forEach((layer) => {
      const group = layerRefs.current[layer];
      if (!group) return;
      const goal = offsets[layer] * progress;
      group.position.y += (goal - group.position.y) * factor;
    });
  });

  return { bindLayer };
}
