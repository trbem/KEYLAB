'use client';

import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { type Object3D } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  EV63_LAYERS,
  EV63_METRICS,
  ev63LayerOfNodeName,
  type Ev63Layer,
} from '@/lib/ev63-model';
import useEv63Layers from './useEv63Layers';

/**
 * GLB 模型接口（预留）：未来拿到授权的 EV63 GLB 后，把 URL 传给本组件即可替换程序化模型。
 * 节点按 ev63LayerOfNodeName 归层，并按模型包围盒缩放到官方标称外形尺寸（300.9mm 宽）。
 * 当前没有授权模型，页面默认使用程序化几何（Ev63Model），本组件未被引用。
 */
export default function Ev63GlbModel({
  url,
  progress,
}: {
  url: string;
  progress: number;
}) {
  const { scene } = useGLTF(url);
  const { bindLayer } = useEv63Layers(progress);

  const prepared = useMemo(() => {
    const root = clone(scene) as Object3D;
    const layers = {} as Record<Ev63Layer, Object3D[]>;
    EV63_LAYERS.forEach((layer) => {
      layers[layer] = [];
    });
    root.traverse((node) => {
      if ('isMesh' in node && node.isMesh) layers[ev63LayerOfNodeName(node.name)].push(node);
    });
    return layers;
  }, [scene]);

  useEffect(() => {
    useGLTF.preload(url);
  }, [url]);

  return (
    <group scale={EV63_METRICS.caseWidth / 0.3}>
      {EV63_LAYERS.map((layer) => (
        <group key={layer} ref={bindLayer(layer)}>
          {prepared[layer].map((node) => (
            <primitive key={node.uuid} object={node} />
          ))}
        </group>
      ))}
    </group>
  );
}
