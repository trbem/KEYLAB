'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { EV63_PRODUCT, ev63Keys } from '@/lib/ev63-model';
import Ev63Scene from './ev63/Ev63Scene';

export default function Ev63Preview() {
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [progress, setProgress] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [cameraKey, setCameraKey] = useState(0);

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

  const selectedKey = useMemo(
    () => ev63Keys.find((key) => key.id === selected) ?? null,
    [selected],
  );

  return (
    <main className="ev63-preview">
      <div className="ev63-heading">
        <div>
          <span>KEYLAB / PRODUCT STUDY</span>
          <h1>
            {EV63_PRODUCT.brand} {EV63_PRODUCT.name} <em>{EV63_PRODUCT.variant}</em>
          </h1>
          <p>{EV63_PRODUCT.summary} · 交互式 3D 外观建模</p>
        </div>
        <Link href="/parts">← 返回配件商城</Link>
      </div>
      <p className="ev63-notice">
        依据公开产品图与官方参数重建的外观示意模型，非官方模型；内部结构、尺寸与配件兼容性未核验，参数以官方页面为准。本页不含价格与购买链接。
      </p>
      <div className="ev63-body">
        <section className="ev63-stage">
          <div className="ev63-toolbar">
            <button onClick={() => setProgress(0)} aria-pressed={progress === 0}>
              合体
            </button>
            <button onClick={() => setProgress(1)} aria-pressed={progress === 1}>
              拆解
            </button>
            <label>
              爆炸程度
              <input
                aria-label="爆炸程度"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={progress}
                onChange={(event) => setProgress(Number(event.target.value))}
              />
            </label>
            <button onClick={() => setCameraKey((value) => value + 1)}>重置视角</button>
          </div>
          <div className="ev63-canvas">
            {webgl === null ? (
              <div className="canvas-fallback">正在准备 3D 预览…</div>
            ) : !webgl ? (
              <div className="canvas-fallback">
                此浏览器无法使用 WebGL，请使用支持 WebGL 的浏览器查看 3D 预览。
              </div>
            ) : (
              <Ev63Scene
                key={cameraKey}
                progress={progress}
                selectedId={selected}
                onSelect={(id) => setSelected((current) => (current === id ? null : id))}
              />
            )}
          </div>
          <div className="ev63-footer">
            <span>拖动旋转 · 滚轮缩放 · 点击键帽查看</span>
            <span>
              {selectedKey
                ? `已选择：${selectedKey.label}`
                : '选择任意键帽查看'}
            </span>
          </div>
        </section>
        <aside className="ev63-panel">
          <h2>型号参数</h2>
          <dl>
            {EV63_PRODUCT.specs.map((spec) => (
              <div key={spec.label}>
                <dt>{spec.label}</dt>
                <dd>{spec.value}</dd>
              </div>
            ))}
          </dl>
          <p className="ev63-source">
            参数来源：
            <a href={EV63_PRODUCT.source.url} target="_blank" rel="noreferrer noopener">
              {EV63_PRODUCT.source.label} ↗
            </a>
            （{EV63_PRODUCT.source.capturedAt} 采集）
          </p>
          <h2>建模说明</h2>
          <ul>
            <li>64 个键位按官方产品图重建，键宽与间隙为近似值</li>
            <li>外壳、定位板、PCB 均为程序化几何体，未使用官方 3D 资源</li>
            <li>配色为 Dark Knight 配色的近似还原，材质为示意</li>
            <li>拆解分层用于说明结构顺序，不代表可拆装或兼容结论</li>
          </ul>
        </aside>
      </div>
    </main>
  );
}
