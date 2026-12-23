'use client';
import { useState } from 'react';
import { money } from '@/lib/pricing';
import { useBuild } from '@/stores/build';
import { LAYOUTS } from '@/lib/assistant/intent';
import { slotLabel } from '@/lib/assistant/solver';
import type { Intent, SolveResult } from '@/lib/assistant/types';
import type { Slot } from '@/lib/types';

type ExplainResponse = {
  ok: boolean;
  source?: 'rules' | 'model';
  result?: SolveResult;
  text?: string;
  degraded?: string;
  code?: string;
};

const PRESETS: { label: string; query: string }[] = [
  { label: '安静的 75% 办公', query: '我要一把安静的 75% 键盘，主要办公打字' },
  { label: '1500 内打 FPS', query: '预算 1500 元以内，打 FPS 用，顺滑一点' },
  { label: '便宜的 60% 便携', query: '想要便宜点的 60% 小尺寸，方便带出门' },
  { label: '段落手感 TKL', query: 'TKL 配列，喜欢段落手感，预算 1600' },
];

export default function AssistantPanel({ onApplied }: { onApplied: () => void }) {
  const state = useBuild();
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SolveResult | null>(null);
  const [text, setText] = useState('');
  const [source, setSource] = useState<'rules' | 'model' | ''>('');

  const ask = async (query: string) => {
    if (!query.trim() || loading) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/assistant/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: query.trim() }),
      });
      const data = (await response.json()) as ExplainResponse;
      if (!data.ok) {
        setError(data.code === 'empty_message' ? '请先输入你的需求。' : '暂时无法生成方案，请稍后重试。');
        return;
      }
      setSource(data.source ?? 'rules');
      setResult(data.result ?? null);
      setText(data.text ?? '');
    } catch {
      setError('网络异常，未能获取方案。');
    } finally {
      setLoading(false);
    }
  };

  /** 应用方案必须复用 store 的 install()，让既有兼容性拦截与键帽冲突弹窗继续生效。 */
  const apply = (plan: SolveResult['plan']) => {
    if (!plan) return;
    const intent = result?.intent;
    if (intent && state.templateId !== intent.layoutId) state.setLayout(intent.layoutId);
    for (const slot of Object.keys(plan.selection) as Slot[]) {
      state.install(slot, plan.selection[slot]);
    }
    setError('');
    onApplied();
  };

  return (
    <div className="assistant">
      <div className="assistant-head">
        <div>
          <small>ASSISTANT / 组装助手</small>
          <h3>说说你想要什么</h3>
        </div>
        {source && <span className="assistant-badge">{source === 'model' ? '模型解析' : '规则解析'}</span>}
      </div>

      <form
        className="assistant-form"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(message);
        }}
      >
        <textarea
          aria-label="描述你的需求"
          value={message}
          maxLength={300}
          placeholder="例如：预算 1500，75% 配列，安静一点的办公键盘"
          onChange={(event) => setMessage(event.target.value)}
          rows={3}
        />
        <button className="button primary" type="submit" disabled={loading || !message.trim()}>
          {loading ? '正在求解…' : '生成方案 →'}
        </button>
      </form>

      <div className="assistant-presets">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={loading}
            onClick={() => {
              setMessage(preset.query);
              void ask(preset.query);
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {error && <p className="assistant-error" role="alert">{error}</p>}

      {result?.status === 'ok' && result.plan && (
        <div className="assistant-plan">
          <div className="assistant-plan-head">
            <div>
              <small>推荐方案 · 匹配度 {result.plan.score}</small>
              <strong>{money(result.plan.totalCents)}</strong>
            </div>
            <span>{result.stats.ms} ms</span>
          </div>

          <ul className="assistant-slots">
            {result.plan.items.map((item) => (
              <li key={item.slot}>
                <span>{slotLabel(item.slot)}</span>
                <b>{item.name}</b>
                <em className={item.priceCents === null ? 'missing' : ''}>
                  {item.priceCents === null ? '暂无报价' : money(item.priceCents)}
                </em>
              </li>
            ))}
          </ul>

          {result.plan.warningSlots.length > 0 && (
            <p className="assistant-warn">提示级状态：{result.plan.warningSlots.map(slotLabel).join('、')}，请确认内部空间。</p>
          )}

          {text && <div className="assistant-text">{text}</div>}

          <div className="assistant-actions">
            <button className="button primary" type="button" onClick={() => apply(result.plan)}>
              应用到工作台
            </button>
            {result.alternatives.length > 0 && (
              <button className="button subtle" type="button" onClick={() => setResult({ ...result, plan: result.alternatives[0], alternatives: [result.plan!, ...result.alternatives.slice(1)] })}>
                换个方案 ↻
              </button>
            )}
          </div>
        </div>
      )}

      {result && result.status === 'infeasible' && (
        <div className="assistant-plan assistant-infeasible">
          <h4>当前条件下没有可行方案</h4>
          <ul>
            {result.relaxations.map((relaxation) => (
              <li key={relaxation.code}>
                {relaxation.message}
                {relaxation.code === 'RAISE_BUDGET' && relaxation.toCents !== undefined && (
                  <button
                    type="button"
                    onClick={() => {
                      const next: Intent = { ...result.intent, budgetCents: relaxation.toCents ?? null };
                      void ask(message || next.rawQuery);
                    }}
                  >
                    按最低价再试
                  </button>
                )}
              </li>
            ))}
          </ul>
          {result.priceFloorCents !== null && (
            <p className="assistant-warn">
              该配列最低可组方案约 {money(result.priceFloorCents)}（已排除未验证与缺价零件）。
            </p>
          )}
          {text && <div className="assistant-text">{text}</div>}
        </div>
      )}

      <p className="assistant-foot">
        推荐基于本地演示目录求解，全部方案均通过兼容性校验；价格与规格仅供体验，以商家页面为准。
      </p>
      <div className="assistant-layouts" aria-hidden="true">
        {LAYOUTS.map((layout) => (
          <span key={layout.id}>{layout.label}</span>
        ))}
      </div>
    </div>
  );
}
