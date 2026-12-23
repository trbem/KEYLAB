'use client';
import Image from 'next/image';
import { useEffect, useState, type FormEvent } from 'react';
import type { KeyboardCatalog } from '@/lib/keyboard-catalog';
import { parseSetups, safeImageUrl, SETUP_STORAGE_KEY, type PeripheralSetup, type SetupItem } from '@/lib/peripheral-setups';

function Device({ label, item }: { label: string; item: SetupItem }) {
  const [failed, setFailed] = useState(false);
  return <div className="setup-device"><div className="setup-image">{item.imageUrl && !failed ? <Image src={item.imageUrl} width={240} height={150} unoptimized alt="" onError={() => setFailed(true)}/> : <span aria-hidden="true">{label === '键盘' ? '⌨' : label === '鼠标' ? '◉' : '♫'}</span>}</div><small>{label}</small><strong>{item.name}</strong></div>;
}

export default function PeripheralSetups() {
  const [catalog, setCatalog] = useState<KeyboardCatalog | null>(null);
  const [saved, setSaved] = useState<PeripheralSetup[]>([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [message, setMessage] = useState('');
  const [title, setTitle] = useState('');
  const [keyboardId, setKeyboardId] = useState('');
  const [keyboardName, setKeyboardName] = useState('');
  const [mouse, setMouse] = useState('');
  const [headset, setHeadset] = useState('');
  const [mouseImage, setMouseImage] = useState('');
  const [headsetImage, setHeadsetImage] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/keyboard-catalog', { signal: controller.signal }).then(r => { if (!r.ok) throw Error(); return r.json() as Promise<KeyboardCatalog>; }).then(setCatalog).catch(() => { if (!controller.signal.aborted) setCatalog({ status: 'invalid', products: [] }); });
    const timer = setTimeout(() => { try { setSaved(parseSetups(localStorage.getItem(SETUP_STORAGE_KEY))); } catch { setStorageError('本地搭配数据无法读取，原数据已保留；请先备份或修复浏览器存储。'); } setReady(true); }, 0);
    return () => { controller.abort(); clearTimeout(timer); };
  }, []);
  const save = (event: FormEvent) => {
    event.preventDefault(); setMessage('');
    const keyboard = catalog?.products.find(product => product.id === keyboardId);
    const keyboardItem = keyboard ? { name: `${keyboard.brand} ${keyboard.name}`, imageUrl: keyboard.imageUrl } : { name: keyboardName.trim(), imageUrl: null };
    if (!title.trim() || !keyboardItem.name || !mouse.trim() || !headset.trim()) { setMessage('请填写方案名称和三种设备的型号。'); return; }
    if ((mouseImage.trim() && !safeImageUrl(mouseImage)) || (headsetImage.trim() && !safeImageUrl(headsetImage))) { setMessage('图片地址须为有效的 HTTPS 链接。'); return; }
    try {
      const current = parseSetups(localStorage.getItem(SETUP_STORAGE_KEY));
      const item: PeripheralSetup = { id: crypto.randomUUID(), title: title.trim(), keyboard: keyboardItem, mouse: { name: mouse.trim(), imageUrl: safeImageUrl(mouseImage) }, headset: { name: headset.trim(), imageUrl: safeImageUrl(headsetImage) }, createdAt: new Date().toISOString() };
      const next = [item, ...current]; localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify(next)); setSaved(next); setMessage('搭配已保存在此浏览器。');
    } catch { setMessage('保存失败，原有数据未覆盖；请检查浏览器存储。'); }
  };
  const remove = (id: string) => {
    if (!confirm('确定删除这个搭配？')) return;
    try { const next = parseSetups(localStorage.getItem(SETUP_STORAGE_KEY)).filter(item => item.id !== id); localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify(next)); setSaved(next); setMessage('搭配已删除。'); } catch { setMessage('删除失败，原有数据未覆盖。'); }
  };
  return <main className="setup-page"><div className="eyebrow">YOUR SETUP / 外设搭配</div><h1>搭配你的<span className="accent">游戏桌面。</span></h1><p className="muted">选择已有键盘，填入鼠标和耳机型号，保存一套属于你的外设组合。</p><p className="setup-notice">此功能使用本地浏览器保存；手动填写的设备资料未经核验，不代表价格、库存或兼容性。</p>
    <form className="setup-form" onSubmit={save}><h2>创建搭配</h2><div className="setup-fields"><label>方案名称<input maxLength={80} value={title} onChange={e => setTitle(e.target.value)} placeholder="例如：我的电竞桌面"/></label><label>选择成品键盘<select value={keyboardId} onChange={e => setKeyboardId(e.target.value)}><option value="">手动填写键盘</option>{catalog?.products.map(p => <option key={p.id} value={p.id}>{p.brand} · {p.name}</option>)}</select></label>{!keyboardId && <label>键盘型号<input maxLength={120} value={keyboardName} onChange={e => setKeyboardName(e.target.value)} placeholder="输入键盘型号"/></label>}<label>鼠标型号<input maxLength={120} value={mouse} onChange={e => setMouse(e.target.value)} placeholder="输入鼠标型号"/></label><label>鼠标图片 HTTPS 地址（选填）<input value={mouseImage} onChange={e => setMouseImage(e.target.value)} placeholder="https://…"/></label><label>耳机型号<input maxLength={120} value={headset} onChange={e => setHeadset(e.target.value)} placeholder="输入耳机型号"/></label><label>耳机图片 HTTPS 地址（选填）<input value={headsetImage} onChange={e => setHeadsetImage(e.target.value)} placeholder="https://…"/></label></div>{catalog?.status !== 'ready' && <p className="muted">成品键盘目录暂不可用，仍可手动填写。</p>}{storageError && <p role="alert">{storageError}</p>}{message && <p role="status">{message}</p>}<button className="button primary" disabled={!ready || !!storageError} type="submit">保存搭配 ↗</button></form>
    <section className="setup-collection"><h2>我的搭配</h2>{!ready ? <p>正在读取搭配…</p> : saved.length === 0 ? <div className="setup-empty">还没有保存的搭配。填写上方设备信息，创建第一套组合。</div> : saved.map(item => <article className="setup-card" key={item.id}><div className="setup-card-head"><div><small>本地搭配 · 设备资料待核验</small><h3>{item.title}</h3></div><button onClick={() => remove(item.id)}>删除</button></div><div className="setup-devices"><Device label="键盘" item={item.keyboard}/><Device label="鼠标" item={item.mouse}/><Device label="耳机" item={item.headset}/></div></article>)}</section>
  </main>;
}
