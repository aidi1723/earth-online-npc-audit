import { useMemo, useState } from 'react';
import {
  encodePkChallenge,
  KEGAN_TIER_MAP,
  YAO_META,
  type AuditReport,
  type PkChallenge
} from '@npc-audit/core';
import {
  buildPkChallengeUrl,
  buildShareableText,
  renderShareCardDataUrl
} from '../lib/export-card';
import type { HistoryEntry } from '../lib/storage';
import { BossBattleModal } from './BossBattleModal';
import { HexagramVisual } from './HexagramVisual';
import { HistoryTrendChart } from './HistoryTrendChart';
import { PkCompareCard } from './PkCompareCard';
import { ShareCardModal } from './ShareCardModal';
import { YaoRadarChart } from './YaoRadarChart';

interface ReportScreenProps {
  report: AuditReport;
  history?: HistoryEntry[];
  previousEntry?: HistoryEntry;
  counterpartEntry?: HistoryEntry;
  friendChallenge?: PkChallenge | null;
  onDismissFriendChallenge?: () => void;
  onStartExam?: () => void;
  onLoadReport?: (entry: HistoryEntry) => void;
  onReset: () => void;
}

const DOMAIN_LABELS: Record<string, string> = {
  work: '工作',
  side_project: '副业/个人项目',
  life: '生活',
  learning: '学习/研究',
  general: '综合'
};

export function ReportScreen({
  report,
  history = [],
  previousEntry,
  counterpartEntry,
  friendChallenge,
  onDismissFriendChallenge,
  onStartExam,
  onLoadReport,
  onReset
}: ReportScreenProps) {
  const [expertOpen, setExpertOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareImageUrl, setShareImageUrl] = useState<string | null>(null);
  const [bossOpen, setBossOpen] = useState(false);
  const [pkOpen, setPkOpen] = useState(false);
  const [pkNickname, setPkNickname] = useState('');
  const [pkCopied, setPkCopied] = useState(false);
  const [sideFilter, setSideFilter] = useState<'all' | 'npc_rigid' | 'player_agency'>('all');
  const [tierFilter, setTierFilter] = useState<'all' | 'T1' | 'T2' | 'T3'>('all');

  const handleCopyPkLink = async () => {
    const token = encodePkChallenge(report, pkNickname);
    const url = buildPkChallengeUrl(token);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setPkCopied(true);
    setTimeout(() => setPkCopied(false), 2000);
  };

  const isPlayer = report.archetype.camp.includes('玩家');
  const isTransition = report.archetype.camp.includes('过渡');
  const campPillClass = isPlayer ? 'pill-player' : isTransition ? 'pill-trans' : 'pill-npc';
  const meterColor = isPlayer ? 'var(--jade)' : isTransition ? 'var(--amber)' : 'var(--vermilion)';

  const delta = previousEntry
    ? report.verdict.player_index - previousEntry.player_index
    : null;

  // Highlight 1-2 most piercing evidence quotes (prefer primary moving yaos)
  const highlightedEvidence = useMemo(() => {
    const primarySet = new Set(report.next_patch.primary_moving_yaos);
    const prioritized = [...report.evidence_ledger].sort((a, b) => {
      const aPrimary = primarySet.has(a.yao_index) ? 1 : 0;
      const bPrimary = primarySet.has(b.yao_index) ? 1 : 0;
      if (aPrimary !== bPrimary) return bPrimary - aPrimary;
      const tierRank = { T1: 3, T2: 2, T3: 1 };
      return tierRank[b.tier] - tierRank[a.tier];
    });
    return prioritized.slice(0, 2);
  }, [report]);

  const filteredLedger = useMemo(() => {
    return report.evidence_ledger.filter((e) => {
      if (sideFilter !== 'all' && e.type !== sideFilter) return false;
      if (tierFilter !== 'all' && e.tier !== tierFilter) return false;
      return true;
    });
  }, [report.evidence_ledger, sideFilter, tierFilter]);

  const handleCopyText = async () => {
    const text = buildShareableText(report);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-report-${report.session_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      {/* Hero Shareable Card */}
      <section className="panel-hero">
        <div className="report-hero-top">
          <div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className={`pill ${campPillClass}`}>{report.archetype.camp}</span>
              <span className="pill pill-gold">
                {report.archetype.kegan_stage ?? KEGAN_TIER_MAP[report.archetype.inner_tier].stage}
              </span>
              <span className="pill">
                {report.archetype.inner_tier}_{report.archetype.outer_tier} · 原型 #{report.archetype.id}
              </span>
              <span className="pill">
                {report.standard_version ?? 'v3.0'} ·{' '}
                {report.mode === 'exam'
                  ? '6 关行为体检'
                  : report.mode === 'llm'
                    ? 'LLM 对抗审计'
                    : '本地演示模式'}
              </span>
              {report.behavioral_exam?.overconfidence_crit && (
                <span className="pill pill-npc">⚡ 高反差暴击</span>
              )}
              {report.meta.confidence !== 'high' && (
                <span className="pill pill-trans">置信度：{report.meta.confidence}</span>
              )}
            </div>

            <h1 className="archetype-title">{report.archetype.name}</h1>
            <p className="diagnosis-line">{report.verdict.one_line_diagnosis}</p>
            <p className="summary-text">{report.verdict.summary}</p>
          </div>

          <HexagramVisual
            code={report.archetype.hexagram.code}
            name={report.archetype.hexagram.name}
            yaos={report.yaos}
            subtitle={`本卦 · ${report.archetype.hexagram.code}`}
          />
        </div>

        <div className="meter-wrap">
          <div className="meter-head">
            <span style={{ fontWeight: 600 }}>玩家主体性指数</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: meterColor }}>
              {report.verdict.player_index} / 100
              {delta !== null && (
                <span style={{ marginLeft: 10, fontSize: 12, color: delta > 0 ? 'var(--jade)' : delta < 0 ? 'var(--vermilion)' : 'var(--text-muted)' }}>
                  较上期 {delta > 0 ? `+${delta}（苏醒中）` : delta < 0 ? `${delta}（固化中）` : '持平'}
                </span>
              )}
            </span>
          </div>
          <div className="meter-track">
            <div
              className="meter-fill"
              style={{ width: `${report.verdict.player_index}%`, background: meterColor }}
            />
          </div>
        </div>

        {/* Trial 6 Self-Rating vs Finger-Capture Contrast Bar */}
        {report.behavioral_exam && (
          <div className="contrast-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <strong style={{ fontSize: 13, color: report.behavioral_exam.overconfidence_crit ? '#ff9d8a' : 'var(--gold)' }}>
                {report.behavioral_exam.overconfidence_crit
                  ? '⚡ 自我感觉 vs 手指实录（高反差暴击）'
                  : '自我感觉 vs 手指实录（校准对比）'}
              </strong>
              <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                误差 {report.behavioral_exam.calibration_gap >= 0 ? `+${report.behavioral_exam.calibration_gap}` : report.behavioral_exam.calibration_gap}%
              </span>
            </div>
            <div className="contrast-row">
              <span className="contrast-label">你的自评滑块</span>
              <div className="meter-track">
                <div className="meter-fill" style={{ width: `${report.behavioral_exam.self_rated_purity}%`, background: 'var(--amber)' }} />
              </div>
              <span className="contrast-num">{report.behavioral_exam.self_rated_purity}%</span>
            </div>
            <div className="contrast-row" style={{ marginTop: 8 }}>
              <span className="contrast-label">前 5 关手指实录</span>
              <div className="meter-track">
                <div className="meter-fill" style={{ width: `${report.behavioral_exam.objective_avg}%`, background: meterColor }} />
              </div>
              <span className="contrast-num">{report.behavioral_exam.objective_avg}%</span>
            </div>
          </div>
        )}

        {/* Dual-Report Overlay: Instant Exam vs 30-Day Reality Audit */}
        {counterpartEntry && (
          <div className="dual-compare-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)' }}>
                  双视角叠图：{report.mode === 'exam' ? '瞬时行为体检 vs 30 天现实审计' : '30 天现实审计 vs 瞬时行为体检'}
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                  另一份记录：
                  <strong style={{ color: 'var(--text)' }}>
                    {counterpartEntry.archetype_name}（{counterpartEntry.hexagram_name} · 指数 {counterpartEntry.player_index}）
                  </strong>
                  {' · '}
                  {Math.abs(report.verdict.player_index - counterpartEntry.player_index) >= 15
                    ? report.verdict.player_index > counterpartEntry.player_index
                      ? report.mode === 'exam'
                        ? '瞬时测试里你很清醒，但过去现实轨迹里更容易滑入托管。'
                        : '现实轨迹更扎实，但瞬时高压测试下容易被条件反射带偏。'
                      : report.mode === 'exam'
                        ? '现实长期轨迹比瞬时反应更稳健，说明你有不错的复盘修正能力。'
                        : '瞬时反应底牌很强，但长期日常里还没把这份清醒充分落子。'
                    : '瞬时反应与长期现实轨迹高度一致。'}
                </div>
              </div>
              {onLoadReport && (
                <button className="btn btn-sm" onClick={() => onLoadReport(counterpartEntry)}>
                  查看另一份
                </button>
              )}
            </div>
          </div>
        )}

        {!counterpartEntry && report.mode !== 'exam' && onStartExam && (
          <div className="dual-compare-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                想对照一下自己的“瞬时反应底牌”？再做一次 2.5 分钟 6 关行为体检，看看言行是否一致。
              </span>
              <button className="btn btn-sm" onClick={onStartExam}>
                ⚡ 补测 6 关体检
              </button>
            </div>
          </div>
        )}

        {highlightedEvidence.length > 0 && (
          <div className="evidence-highlight-grid">
            {highlightedEvidence.map((ev, i) => (
              <div
                key={`${ev.signal_id}-${i}`}
                className={`evidence-card ${ev.type === 'player_agency' ? 'player' : 'npc'}`}
              >
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className={`pill ${ev.type === 'player_agency' ? 'pill-player' : 'pill-npc'}`}>
                    {ev.type === 'player_agency' ? '玩家举证' : 'NPC 指控'}
                  </span>
                  <span className="pill">{ev.tier}</span>
                  <span className="pill">Y{ev.yao_index}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {ev.signal_id} · {ev.timestamp}
                  </span>
                </div>
                <div className="evidence-quote">“{ev.excerpt}”</div>
                <div className="evidence-reason">{ev.reason}</div>
              </div>
            ))}
          </div>
        )}

        <div className="patch-grid">
          <div className="patch-box cool">
            <div style={{ fontSize: 12, fontWeight: 700, color: '#f6b19f', marginBottom: 4 }}>
              下一周期 · 降温补丁
            </div>
            <div style={{ fontSize: 14 }}>{report.next_patch.cool_down_action}</div>
          </div>
          <div className="patch-box wake">
            <div style={{ fontSize: 12, fontWeight: 700, color: '#9be8c8', marginBottom: 4 }}>
              下一周期 · 唤醒补丁
            </div>
            <div style={{ fontSize: 14 }}>{report.next_patch.wake_up_action}</div>
          </div>
        </div>

        <div className="action-bar">
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            之卦演化目标：
            <strong style={{ color: 'var(--gold)' }}>
              {report.next_patch.target_hexagram.name} · {report.next_patch.target_archetype}
            </strong>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '9px 18px' }}
              onClick={() => setBossOpen(true)}
            >
              🎮 挑战你的专属 Boss 关
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setPkOpen((v) => !v)}
            >
              ⚔️ 邀请好友 PK
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                const url = renderShareCardDataUrl(report);
                if (url) setShareImageUrl(url);
              }}
            >
              生成分享长图 (PNG)
            </button>
            <button type="button" className="btn" onClick={() => void handleCopyText()}>
              {copied ? '✓ 已复制战报' : '复制战绩文案'}
            </button>
            <button type="button" className="btn" onClick={handleExportJson}>导出 JSON</button>
            <button type="button" className="btn" onClick={onReset}>重新鉴定</button>
          </div>
        </div>

        {pkOpen && (
          <div className="pk-share-bar">
            <input
              type="text"
              className="input"
              maxLength={16}
              value={pkNickname}
              onChange={(e) => setPkNickname(e.target.value)}
              placeholder="可选：填入你的昵称（如：地球摸鱼侠）"
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ padding: '9px 16px' }}
              onClick={() => void handleCopyPkLink()}
            >
              {pkCopied ? '✓ 已复制 PK 挑战链接' : '复制 PK 挑战链接'}
            </button>
            <span style={{ width: '100%', fontSize: 12, color: 'var(--text-muted)' }}>
              零后端机制：你的六爻得分与昵称会被编码进 URL #vs= 哈希中，不经过任何服务器。好友点开完成体检即可看到双人雷达 PK 对照卡。
            </span>
          </div>
        )}
      </section>

      {/* Friend PK Comparison Card (shown automatically when opened via #vs=... link) */}
      {friendChallenge && (
        <PkCompareCard
          report={report}
          friend={friendChallenge}
          onDismiss={onDismissFriendChallenge}
        />
      )}

      {/* Collapsible Expert Panel */}
      <div style={{ marginTop: 18 }}>
        <button
          className="btn"
          style={{ width: '100%', justifyContent: 'space-between', borderRadius: 14, padding: '14px 18px' }}
          onClick={() => setExpertOpen((v) => !v)}
        >
          <span>专家详情面板（完整六爻图、本卦→之卦、硬指标、铁证账本）</span>
          <span>{expertOpen ? '收起 ▲' : '展开 ▼'}</span>
        </button>

        {expertOpen && (
          <div className="panel" style={{ marginTop: 12, display: 'grid', gap: 24 }}>
            {/* 6-Yao Bars + Hexagon Radar */}
            <div>
              <div className="section-label">六爻完整评分（v3.0 融合标尺，上外卦现实 / 下内卦心智）</div>
              <div className="yao-radar-layout">
                <YaoRadarChart yaos={report.yaos} />
                <div>
                  {report.yaos.map((y) => {
                    const meta = YAO_META[y.index - 1];
                    const color =
                      y.state === 'old_yang'
                        ? 'var(--vermilion)'
                        : y.state === 'old_yin'
                          ? 'var(--frost)'
                          : y.state === 'young_yang'
                            ? 'var(--jade)'
                            : '#7d8594';
                    return (
                      <div key={y.index} style={{ padding: '6px 0' }} title={meta?.frameworkAnchor}>
                        <div className="yao-row" style={{ padding: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>
                            Y{y.index} {y.name}
                          </div>
                          <div className="yao-track">
                            <span className="yao-tick" style={{ left: '25%' }} />
                            <span className="yao-tick" style={{ left: '50%' }} />
                            <span className="yao-tick" style={{ left: '75%' }} />
                            <div className="yao-fill" style={{ width: `${y.score}%`, background: color }} />
                          </div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, textAlign: 'right' }}>
                            {y.score}
                          </div>
                          <div className="yao-tag-col" style={{ fontSize: 12, color }}>
                            {y.label}
                            {y.is_moving ? ' *' : ''}
                          </div>
                        </div>
                        {meta && (
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                            理论锚点：{meta.frameworkAnchor}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              <HistoryTrendChart history={history} />
            </div>

            {/* Hexagram Transformation */}
            <div>
              <div className="section-label">本卦 → 之卦推演</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                <HexagramVisual
                  code={report.archetype.hexagram.code}
                  name={report.archetype.hexagram.name}
                  yaos={report.yaos}
                  subtitle={`${report.archetype.name}`}
                />
                <div style={{ fontSize: 22, color: 'var(--gold)' }}>→</div>
                <HexagramVisual
                  code={report.next_patch.target_hexagram.code}
                  name={report.next_patch.target_hexagram.name}
                  subtitle={`${report.next_patch.target_archetype}`}
                />
                <div style={{ flex: 1, minWidth: 220, fontSize: 13, color: 'var(--text-muted)' }}>
                  <div>时位判定：<strong style={{ color: 'var(--text)' }}>{report.meta.phase}</strong> — {report.meta.phase_reason}</div>
                  <div style={{ marginTop: 6 }}>
                    主动省电豁免：<strong style={{ color: 'var(--text)' }}>{report.meta.strategic_autopilot_ids.length} 条</strong>
                  </div>
                  <div style={{ marginTop: 6 }}>
                    触发硬护栏：
                    <strong style={{ color: 'var(--gold)' }}>
                      {report.meta.guardrails_triggered.join(', ') || '无'}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Pre-metrics & Domain Slices */}
            <div>
              <div className="section-label">本地客观硬指标（v3.0 Pre-Metrics）</div>
              <div className="stats-row" style={{ marginTop: 0 }}>
                <div className="stat-box">
                  <div className="stat-label">有效词量 / 信号数</div>
                  <div className="stat-value" style={{ fontSize: 16 }}>
                    {report.pre_metrics.total_words ?? 0}字 / {report.pre_metrics.total_signals}条
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">时间跨度</div>
                  <div className="stat-value">{report.pre_metrics.span_days}天</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">时序熵 / 主题时段熵</div>
                  <div className="stat-value" style={{ fontSize: 16 }}>
                    {report.pre_metrics.time_entropy} / {report.pre_metrics.topic_time_entropy ?? 0}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">规律性 / 停滞度</div>
                  <div className="stat-value" style={{ fontSize: 16 }}>
                    {Math.round((report.pre_metrics.regularity_index ?? 0) * 100)}% / {Math.round((report.pre_metrics.stationarity_index ?? 0) * 100)}%
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">跨期复读率</div>
                  <div className="stat-value">{Math.round(report.pre_metrics.lexical_repetition_rate * 100)}%</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">套话率(LSM) / 真实度</div>
                  <div className="stat-value" style={{ fontSize: 16 }}>
                    {Math.round((report.pre_metrics.cliche_lsm_rate ?? 0) * 100)}% / {Math.round((report.pre_metrics.authentic_detail_rate ?? 0) * 100)}%
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">主动/被动比</div>
                  <div className="stat-value">{Math.round((report.pre_metrics.active_passive_ratio ?? 0.5) * 100)}%</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">非主线毛刺率</div>
                  <div className="stat-value">{Math.round((report.pre_metrics.off_map_glitch_ratio ?? 0) * 100)}%</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">AI 提问比</div>
                  <div className="stat-value">
                    {report.pre_metrics.question_to_command_ratio === null
                      ? 'N/A'
                      : report.pre_metrics.question_to_command_ratio.toFixed(2)}
                  </div>
                </div>
              </div>

              {report.domain_slices.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div className="section-label">分领域玩家占比</div>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {report.domain_slices.map((d) => (
                      <div key={d.domain} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 48px', gap: 10, alignItems: 'center' }}>
                        <span style={{ fontSize: 13 }}>{DOMAIN_LABELS[d.domain] ?? d.domain}</span>
                        <div className="meter-track">
                          <div className="meter-fill" style={{ width: `${d.player_ratio}%`, background: 'var(--gold)' }} />
                        </div>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, textAlign: 'right' }}>
                          {d.player_ratio}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Full Evidence Ledger */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <div className="section-label" style={{ marginBottom: 0 }}>
                  回源铁证账本（校验通过率 {Math.round(report.meta.evidence_pass_rate * 100)}%，丢弃 {report.meta.rejected_evidence_count} 条）
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(['all', 'npc_rigid', 'player_agency'] as const).map((s) => (
                    <button
                      key={s}
                      className={`btn btn-sm ${sideFilter === s ? 'active' : ''}`}
                      style={sideFilter === s ? { borderColor: 'var(--gold)', color: 'var(--gold)' } : undefined}
                      onClick={() => setSideFilter(s)}
                    >
                      {s === 'all' ? '全部' : s === 'npc_rigid' ? 'NPC 指控' : '玩家举证'}
                    </button>
                  ))}
                  {(['all', 'T1', 'T2', 'T3'] as const).map((t) => (
                    <button
                      key={t}
                      className="btn btn-sm"
                      style={tierFilter === t ? { borderColor: 'var(--gold)', color: 'var(--gold)' } : undefined}
                      onClick={() => setTierFilter(t)}
                    >
                      {t === 'all' ? '全等级' : t}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gap: 10 }}>
                {filteredLedger.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>当前筛选条件下无证据条目。</div>
                ) : (
                  filteredLedger.map((ev, i) => (
                    <div
                      key={`${ev.signal_id}-${ev.yao_index}-${i}`}
                      className={`evidence-card ${ev.type === 'player_agency' ? 'player' : 'npc'}`}
                    >
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <span className={`pill ${ev.type === 'player_agency' ? 'pill-player' : 'pill-npc'}`}>
                          {ev.type === 'player_agency' ? '玩家举证' : 'NPC 指控'}
                        </span>
                        <span className="pill">{ev.tier}</span>
                        <span className="pill">Y{ev.yao_index}</span>
                        <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                          {ev.signal_id} · {ev.timestamp}
                        </span>
                      </div>
                      <div className="evidence-quote">“{ev.excerpt}”</div>
                      <div className="evidence-reason">{ev.reason}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {shareImageUrl && (
        <ShareCardModal
          report={report}
          imageDataUrl={shareImageUrl}
          onClose={() => setShareImageUrl(null)}
        />
      )}

      {bossOpen && (
        <BossBattleModal
          report={report}
          onClose={() => setBossOpen(false)}
        />
      )}
    </div>
  );
}
