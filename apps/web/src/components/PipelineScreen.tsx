import type { PipelineProgressEvent, PipelineStage } from '@npc-audit/auditor';

interface PipelineScreenProps {
  events: PipelineProgressEvent[];
  sourceLabel: string;
  mode: 'llm' | 'local';
  error?: string;
  onCancel: () => void;
}

const ORDERED_STAGES: Array<{ stage: PipelineStage; title: string; desc: string }> = [
  { stage: 'pii_scrub', title: '本地隐私脱敏', desc: '正则与词典替换敏感字段' },
  { stage: 'pre_metrics', title: '本地硬指标计算', desc: '时间熵、跨期复读率与 AI 提问比' },
  { stage: 'sampling', title: '三段分层采样', desc: '保留早中晚演化切片与高信号记录' },
  { stage: 'profiler', title: '阶段 A · 时位识别', desc: '判定潜伏/平稳/转型并豁免主动省电模块' },
  { stage: 'adversarial_audit', title: '阶段 B · 检辩并行对抗', desc: '脚本检察官指控 ∥ 玩家辩护人举证' },
  { stage: 'arbiter', title: '阶段 C · 终审裁判打分', desc: '交叉质证输出六维原始分' },
  { stage: 'evidence_verify', title: '防幻觉回源硬校验', desc: '核验每条铁证的 signal_id 与原话相似度' },
  { stage: 'guardrails', title: '5 条硬护栏校准', desc: '行动天花板、精英脚本拦截与置信度熔断' },
  { stage: 'iching', title: '确定性画像匹配引擎', desc: '计算 NPC 属性占比与 12 种身份画像' },
  { stage: 'polish', title: '诊断档案生成', desc: '组装直接结论、核心证据与调整建议' }
];

export function PipelineScreen({
  events,
  sourceLabel,
  mode,
  error,
  onCancel
}: PipelineScreenProps) {
  const stateMap = new Map<PipelineStage, PipelineProgressEvent>();
  for (const ev of events) {
    stateMap.set(ev.stage, ev);
  }

  return (
    <div className="panel-hero">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <span className={`pill ${mode === 'llm' ? 'pill-gold' : ''}`}>
            {mode === 'llm' ? '三阶段 LLM 对抗审计' : '本地确定性启发式引擎'}
          </span>
          <h2 style={{ margin: '10px 0 4px', fontSize: 24 }}>正在鉴定你的「地球 Online」身份…</h2>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>当前样本：{sourceLabel}</p>
        </div>
        <button className="btn btn-sm" onClick={onCancel}>返回重选</button>
      </div>

      {error && (
        <div className="warn-banner" style={{ borderColor: 'rgba(232,93,63,0.45)', color: '#ffb5a4', marginTop: 16 }}>
          审计中断：{error}
        </div>
      )}

      <div className="timeline">
        {ORDERED_STAGES.map((item, idx) => {
          const ev = stateMap.get(item.stage);
          const status = ev?.status ?? 'pending';
          return (
            <div key={item.stage} className={`timeline-step ${status}`}>
              <div className="step-dot">
                {status === 'done' ? '✓' : status === 'running' ? '●' : idx + 1}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{item.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {ev?.message ?? item.desc}
                </div>
              </div>
              <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                {status === 'done' ? 'DONE' : status === 'running' ? 'RUNNING' : 'WAIT'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
