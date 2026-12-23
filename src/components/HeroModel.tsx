'use client';

import dynamic from 'next/dynamic';
import { Component, ReactNode, Suspense, useEffect, useState } from 'react';
import HeroFallback from './hero/HeroFallback';
import Ev63Scene from './ev63/Ev63Scene';
import type { HeroMode } from './hero/HeroKeyboard';

/** EV63 建模加载失败时回退到 75% 通用结构模型，再失败才降级为静态提示。 */
const GlbHero = dynamic(() => import('./hero/HeroScene'), {
  ssr: false,
  loading: () => <div className="canvas-fallback">正在加载备用结构模型…</div>,
});

class SceneBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** 首页 3D 入口：只负责 WebGL 检测、加载占位与失败降级，场景逻辑在 ev63/ 目录。 */
export default function HeroModel({ mode = 'assembled' }: { mode?: HeroMode }) {
  const [webgl, setWebgl] = useState<boolean | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const canvas = document.createElement('canvas');
        setWebgl(!!(canvas.getContext('webgl2') || canvas.getContext('webgl')));
      } catch {
        setWebgl(false);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  if (webgl === null) return <div className="canvas-fallback">正在准备 3D 展示…</div>;
  if (!webgl)
    return (
      <div className="canvas-fallback">浏览器不支持 3D 预览，可以进入工作台继续选择配件。</div>
    );

  return (
    <SceneBoundary
      fallback={
        <SceneBoundary fallback={<HeroFallback />}>
          <GlbHero mode={mode} />
        </SceneBoundary>
      }
    >
      <Suspense fallback={<div className="canvas-fallback">正在加载键盘模型…</div>}>
        <Ev63Scene progress={mode === 'exploded' ? 1 : 0} />
      </Suspense>
    </SceneBoundary>
  );
}
