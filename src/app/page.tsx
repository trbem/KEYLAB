'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { EV63_PRODUCT } from '@/lib/ev63-model';

const HeroModel = dynamic(() => import('@/components/HeroModel'), {
  ssr: false,
  loading: () => <div className="canvas-fallback">正在加载键盘模型…</div>,
});

const headlineSpecs = EV63_PRODUCT.specs.slice(0, 4);

export default function Home() {
  const [mode, setMode] = useState<'assembled' | 'exploded'>('assembled');
  const exploded = mode === 'exploded';
  return (
    <main className="home home-new">
      <div className="home-copy">
        <span className="home-eyebrow">
          {EV63_PRODUCT.brand} {EV63_PRODUCT.name} · {EV63_PRODUCT.variant}
        </span>
        <h1>
          打造属于你的
          <br />
          <em>机械键盘</em>
        </h1>
        <p>3D 在线组装 · 自由搭配 · 兼容性检测</p>
        <ul className="home-specs">
          {headlineSpecs.map((spec) => (
            <li key={spec.label}>
              <b>{spec.value}</b>
              <span>{spec.label}</span>
            </li>
          ))}
        </ul>
        <div className="home-actions">
          <Link className="button primary" href="/builder">
            开始 DIY 组装 <span>→</span>
          </Link>
          <button
            className="demo-button"
            aria-pressed={exploded}
            onClick={() => setMode(exploded ? 'assembled' : 'exploded')}
          >
            {exploded ? '↩ 回到成品' : '▷ 观看演示'}
          </button>
          <Link className="demo-button" href="/parts/ev63">
            EV63 3D 预览 <span>→</span>
          </Link>
        </div>
        <p className="home-model-note">
          首页主视觉为依据公开资料重建的 {EV63_PRODUCT.name} 外观建模示意，非官方模型；
          内部结构与配件兼容性未核验。
          <a href={EV63_PRODUCT.source.url} target="_blank" rel="noreferrer noopener">
            官方页面 ↗
          </a>
        </p>
      </div>
      <div className="home-art">
        <div className="orb" />
        <div className="hero-ring hero-ring-one" />
        <div className="hero-ring hero-ring-two" />
        <div className="home-canvas">
          <HeroModel mode={mode} />
        </div>
        <div className="home-model-tag">
          <b>{EV63_PRODUCT.name}</b>
          <span>{EV63_PRODUCT.summary}</span>
        </div>
      </div>
      <div className="hero-features">
        <Link href="/builder">
          <i>◇</i>
          <span>
            <b>3D 拆解组装</b>
            <small>自由搭配</small>
          </span>
        </Link>
        <Link href="/parts">
          <i>▦</i>
          <span>
            <b>精选演示配件</b>
            <small>一站选配</small>
          </span>
        </Link>
        <Link href="/my-builds">
          <i>✧</i>
          <span>
            <b>保存你的方案</b>
            <small>随时继续设计</small>
          </span>
        </Link>
        <Link href="/builder">
          <i>ϟ</i>
          <span>
            <b>兼容性检测</b>
            <small>清楚了解搭配</small>
          </span>
        </Link>
      </div>
    </main>
  );
}
