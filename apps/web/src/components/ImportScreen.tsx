import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  CORE_AXIOMS,
  computePreMetrics,
  scrubSignals,
  type SignalStream
} from '@npc-audit/core';
import {
  autoParseInput,
  fetchGithubSignals,
  fetchRssBlog,
  mergeSignals
} from '@npc-audit/adapters';
import { BENCHMARK_CASES } from '@npc-audit/auditor';
import type { HistoryEntry, LlmSettings } from '../lib/storage';
import { HistoryTrendChart } from './HistoryTrendChart';

interface ImportScreenProps {
  homeTab: 'exam_home' | 'audit_home';
  onHomeTabChange: (tab: 'exam_home' | 'audit_home') => void;
  stream: SignalStream | null;
  onStreamChange: (stream: SignalStream | null, label: string) => void;
  scrubPii: boolean;
  onScrubPiiChange: (enabled: boolean) => void;
  customTerms: string;
  onCustomTermsChange: (val: string) => void;
  onStartAudit: () => void;
  onStartExam: () => void;
  settings: LlmSettings;
  onOpenSettings: () => void;
  history: HistoryEntry[];
  onLoadHistoryReport: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
}

const SOURCE_LABELS: Record<string, string> = {
  ai_chat: 'AI 对话',
  work_log: '工作周报',
  blog_rss: '博客 RSS',
  social_feed: '社交动态',
  diary: '个人日记',
  github: 'GitHub 开源轨迹'
};

export function ImportScreen({
  homeTab,
  onHomeTabChange,
  stream,
  onStreamChange,
  scrubPii,
  onScrubPiiChange,
  customTerms,
  onCustomTermsChange,
  onStartAudit,
  onStartExam,
  settings,
  onOpenSettings,
  history,
  onLoadHistoryReport,
  onClearHistory
}: ImportScreenProps) {
  const [tab, setTab] = useState<'file' | 'paste' | 'github' | 'rss'>('github');
  const [pasteText, setPasteText] = useState('');
  const [githubInput, setGithubInput] = useState('');
  const [githubLoading, setGithubLoading] = useState(false);
  const [rssUrl, setRssUrl] = useState('');
  const [rssLoading, setRssLoading] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const preMetrics = useMemo(
    () => (stream ? computePreMetrics(stream.signals) : null),
    [stream]
  );

  const parsedCustomTerms = useMemo(
    () =>
      customTerms
        .split(/[,，\n]/)
        .map((t) => t.trim())
        .filter(Boolean),
    [customTerms]
  );

  const scrubPreview = useMemo(() => {
    if (!stream) return null;
    return scrubSignals(stream.signals, {
      enabled: scrubPii,
      customTerms: parsedCustomTerms
    });
  }, [stream, scrubPii, parsedCustomTerms]);

  const handleFiles = async (fileList: FileList | File[]) => {
    setError('');
    setWarnings([]);
    setActiveSampleId(null);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    try {
      const groups = [];
      const collectedWarnings: string[] = [];
      for (const file of files) {
        const text = await file.text();
        const parsed = autoParseInput({ filename: file.name, content: text });
        groups.push(parsed.signals);
        collectedWarnings.push(...parsed.warnings);
      }
      const merged = mergeSignals(groups);
      if (merged.signals.length === 0) {
        setError('未识别到有效记录，请确认文件内容格式（支持 .md / .txt / .json / .csv / .xml）。');
        return;
      }
      setWarnings(collectedWarnings);
      onStreamChange(merged, files.map((f) => f.name).join(' + '));
    } catch (err) {
      setError(err instanceof Error ? err.message : '文件解析失败');
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleParsePaste = () => {
    setError('');
    setWarnings([]);
    setActiveSampleId(null);
    if (!pasteText.trim()) {
      setError('请先粘贴你的周报、日记、AI 聊天记录或动态内容。');
      return;
    }
    const parsed = autoParseInput({ content: pasteText });
    if (parsed.signals.length === 0) {
      setError('粘贴内容太短或无法切分出有效信号，请多补充几条记录。');
      return;
    }
    setWarnings(parsed.warnings);
    onStreamChange(parsed.stream, `粘贴文本（自动识别：${parsed.detectedAdapter}）`);
  };

  const handleFetchGithub = async () => {
    setError('');
    setWarnings([]);
    setActiveSampleId(null);
    if (!githubInput.trim()) {
      setError('请输入 GitHub 用户名或公开仓库链接（示例：aidi1723 或 https://github.com/owner/repo）。');
      return;
    }
    setGithubLoading(true);
    try {
      const res = await fetchGithubSignals(githubInput.trim());
      if (res.signals.length === 0) {
        setError('未在该 GitHub 主页/仓库中找到公开记录。');
        return;
      }
      const merged = mergeSignals([res.signals]);
      setWarnings(res.warnings);
      onStreamChange(merged, `GitHub: ${githubInput.trim()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub 数据拉取失败');
    } finally {
      setGithubLoading(false);
    }
  };

  const handleFetchRss = async () => {
    setError('');
    setWarnings([]);
    setActiveSampleId(null);
    if (!/^https?:\/\//i.test(rssUrl.trim())) {
      setError('请输入合法的 http(s):// 博客 RSS / Atom 链接。');
      return;
    }
    setRssLoading(true);
    try {
      const res = await fetchRssBlog(
        rssUrl.trim(),
        import.meta.env.DEV ? { proxyUrl: '/api/proxy/rss' } : {}
      );
      if (res.signals.length === 0) {
        setError('未能从该 RSS 地址提取到原创文章。');
        return;
      }
      const merged = mergeSignals([res.signals]);
      setWarnings(res.warnings);
      onStreamChange(merged, rssUrl.trim());
    } catch (err) {
      const baseMsg = err instanceof Error ? err.message : 'RSS 抓取失败';
      setError(
        import.meta.env.DEV
          ? baseMsg
          : `${baseMsg}（纯静态部署下部分博客不允许跨域直抓，可将文章全文复制到「直接粘贴」标签页。）`
      );
    } finally {
      setRssLoading(false);
    }
  };

  return (
    <div>
      <section className="hero-intro">
        <h1>在「地球 Online」里，你是在跑脚本，还是亲自接管角色？</h1>
        <p>
          基于多维行为与认知科学标准（自主性 × 主客体抽离 × 行为熵 × 语言真实度），丢入你最近的聊天记录、工作周报、日记或博客，本地先算硬指标再做对抗取证，测出你的剧情 NPC 与自由玩家占比。
        </p>
        <details style={{ marginTop: 12, fontSize: 13, color: 'var(--text-muted)' }}>
          <summary style={{ cursor: 'pointer', color: 'var(--gold)', fontWeight: 600 }}>
            查看核心判定原则（5 条底层公理）
          </summary>
          <div style={{ display: 'grid', gap: 8, marginTop: 10, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-soft)' }}>
            {CORE_AXIOMS.map((axiom) => (
              <div key={axiom.id}>
                <strong style={{ color: 'var(--text)' }}>{axiom.id}. {axiom.title}：</strong>
                <span>{axiom.summary}</span>
              </div>
            ))}
          </div>
        </details>
      </section>

      {/* Dual-Mode Focus Switcher (uncluttered default home) */}
      <div className="mode-switch-bar">
        <button
          type="button"
          className={`mode-switch-btn ${homeTab === 'exam_home' ? 'active' : ''}`}
          onClick={() => onHomeTabChange('exam_home')}
        >
          ⚡ 2.5 分钟极速体检（推荐 · 免准备）
        </button>
        <button
          type="button"
          className={`mode-switch-btn ${homeTab === 'audit_home' ? 'active' : ''}`}
          onClick={() => onHomeTabChange('audit_home')}
        >
          📂 30 天现实日志深度审计
        </button>
      </div>

      {homeTab === 'exam_home' ? (
        <div className="panel-hero exam-home-card" style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 14 }}>
            <span className="pill pill-player">免登录 · 零 API · 纯前端</span>
            <span className="pill pill-gold">毫秒级抓包 · 几乎无法作弊</span>
          </div>
          <h2 style={{ margin: '0 0 10px', fontSize: 'clamp(22px, 3.6vw, 30px)' }}>
            人类在线体检（6 关极速版）
          </h2>
          <p style={{ margin: '0 auto 22px', fontSize: 14, color: 'var(--text-muted)', maxWidth: 580 }}>
            不填自评问卷，直接用 6 个经典行为实验测出你的肌肉记忆、规则切换速度、从众比例与风险边界，揭晓「自我感觉 vs 手指实录」。
          </p>
          <div className="exam-badge-preview">
            {['入场协议', '快门广场', '规则暗改', '从众盲门', '气球代价', '台词镜子'].map((label, i) => (
              <span key={label} className="pill">
                0{i + 1} · {label}
              </span>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginTop: 24 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ fontSize: 16, padding: '14px 32px' }}
              onClick={onStartExam}
            >
              ⚡ 立刻开始 6 关体检 →
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onHomeTabChange('audit_home')}
            >
              我有聊天记录 / 周报，去深度审计
            </button>
          </div>
        </div>
      ) : (
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="section-label">一秒体验 · 4 类极端对照样本</div>
        <div className="sample-grid">
          {BENCHMARK_CASES.map((c) => (
            <button
              key={c.id}
              className={`sample-card ${activeSampleId === c.id ? 'active' : ''}`}
              onClick={() => {
                setError('');
                setWarnings([]);
                setActiveSampleId(c.id);
                onStreamChange(c.stream, `示例样本：${c.title}`);
              }}
            >
              <div className="sample-card-title">{c.title}</div>
              <div className="sample-card-desc">{c.description}</div>
            </button>
          ))}
        </div>

        <div className="section-label">或者导入你的真实记录（数据默认不出本地）</div>
        <div className="tabs">
          <button className={`tab-btn ${tab === 'github' ? 'active' : ''}`} onClick={() => setTab('github')}>
            GitHub 主页
          </button>
          <button className={`tab-btn ${tab === 'file' ? 'active' : ''}`} onClick={() => setTab('file')}>
            拖入文件
          </button>
          <button className={`tab-btn ${tab === 'paste' ? 'active' : ''}`} onClick={() => setTab('paste')}>
            直接粘贴
          </button>
          <button className={`tab-btn ${tab === 'rss' ? 'active' : ''}`} onClick={() => setTab('rss')}>
            博客 RSS
          </button>
        </div>

        {tab === 'github' && (
          <div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 240 }}
                value={githubInput}
                onChange={(e) => setGithubInput(e.target.value)}
                placeholder="输入 GitHub 用户名或链接，如 aidi1723 或 https://github.com/owner/repo"
              />
              <button className="btn" onClick={() => void handleFetchGithub()} disabled={githubLoading}>
                {githubLoading ? '拉取中…' : '拉取并分析'}
              </button>
            </div>
            <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-muted)' }}>
              直接调用 GitHub 公开 API（免 Key、支持浏览器跨域），自动区分原创仓库、Fork、提交与发布记录。
            </div>
          </div>
        )}

        {tab === 'file' && (
          <div
            className={`dropzone ${isDragging ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".md,.txt,.json,.csv,.xml,.rss,.atom"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files) void handleFiles(e.target.files);
              }}
            />
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>
              拖入 .md / .txt / .json / .csv / .xml，或点击选择文件
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              支持多文件合并导入：ChatGPT / Claude 导出 JSON、工作周报、日记、社交动态 CSV
            </div>
          </div>
        )}

        {tab === 'paste' && (
          <div>
            <textarea
              className="textarea"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`示例：\n# 2026-12-01\n今天把旧的周报模板砍掉了，打算用自己的方式复盘核心踩坑。\n\n# 2026-12-05\n连夜部署了新框架，虽然还没想好业务怎么用但先跑通再说。`}
            />
            <div style={{ marginTop: 10 }}>
              <button className="btn" onClick={handleParsePaste}>
                解析并预览信号
              </button>
            </div>
          </div>
        )}

        {tab === 'rss' && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 240 }}
              value={rssUrl}
              onChange={(e) => setRssUrl(e.target.value)}
              placeholder="https://your-blog.com/rss.xml"
            />
            <button className="btn" onClick={() => void handleFetchRss()} disabled={rssLoading}>
              {rssLoading ? '抓取中…' : '抓取并解析'}
            </button>
          </div>
        )}

        {error && (
          <div className="warn-banner" style={{ borderColor: 'rgba(232,93,63,0.45)', color: '#ffb5a4' }}>
            {error}
          </div>
        )}

        {warnings.map((w, i) => (
          <div key={i} className="warn-banner">
            {w}
          </div>
        ))}

        {stream && preMetrics && scrubPreview && (
          <>
            <div className="stats-row">
              <div className="stat-box">
                <div className="stat-label">有效信号数</div>
                <div className="stat-value">{preMetrics.total_signals}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">有效词量 (LIWC)</div>
                <div className="stat-value">{preMetrics.total_words}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">时间跨度</div>
                <div className="stat-value">{preMetrics.span_days}天</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">规律 / 停滞</div>
                <div className="stat-value" style={{ fontSize: 16 }}>
                  {Math.round(preMetrics.regularity_index * 100)}% / {Math.round(preMetrics.stationarity_index * 100)}%
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-label">数据源</div>
                <div style={{ fontSize: 13, fontWeight: 600, marginTop: 6 }}>
                  {stream.sources_included.map((s) => SOURCE_LABELS[s] ?? s).join(' / ')}
                </div>
              </div>
            </div>

            {preMetrics.total_signals < 10 && (
              <div className="warn-banner">
                温馨提示：当前仅 {preMetrics.total_signals} 条信号（低于 10 条建议阈值），审计仍可运行，但置信度会自动降级为 low。
              </div>
            )}
            {preMetrics.total_words < 500 && (
              <div className="warn-banner">
                温馨提示：当前有效词量仅 {preMetrics.total_words} 字（低于 LIWC 500 字最低信度门槛），置信度将自动降级为 low。
              </div>
            )}
            {preMetrics.span_days < 7 && (
              <div className="warn-banner">
                温馨提示：时间跨度不足 7 天，系统护栏将自动冻结「策略更新」维度判定，避免短周期误伤。
              </div>
            )}

            <div className="scrub-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={scrubPii}
                    onChange={(e) => onScrubPiiChange(e.target.checked)}
                  />
                  启用本地 PII 自动脱敏（已替换 {scrubPreview.stats.totalReplacements} 处）
                </label>
                <span className="pill">手机号 / 邮箱 / 身份证 / URL / 金额 / 公司名</span>
              </div>

              {scrubPii && (
                <div style={{ marginTop: 10 }}>
                  <input
                    className="input"
                    style={{ fontSize: 12, padding: '8px 10px' }}
                    value={customTerms}
                    onChange={(e) => onCustomTermsChange(e.target.value)}
                    placeholder="可选：补充需要替换为 [PERSON_A] 的人名/代号，用逗号分隔"
                  />
                </div>
              )}

              <div className="scrub-preview-list">
                {scrubPreview.signals.slice(0, 3).map((s) => (
                  <div key={s.signal_id} className="scrub-item">
                    [{s.signal_id}] {s.timestamp.slice(0, 10)} · {s.content.slice(0, 110)}
                    {s.content.length > 110 ? '…' : ''}
                  </div>
                ))}
              </div>
            </div>

            <div className="action-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={`pill ${settings.mode === 'llm' ? 'pill-gold' : ''}`}>
                  {settings.mode === 'llm'
                    ? `LLM 对抗审计 · ${settings.model}`
                    : '本地演示模式（免 Key）'}
                </span>
                <button className="btn btn-sm" onClick={onOpenSettings}>
                  切换模式 / 配置 Key
                </button>
              </div>
              <button className="btn btn-primary" onClick={onStartAudit}>
                开始鉴定身份 →
              </button>
            </div>
          </>
        )}
      </div>
      )}

      {history.length > 0 && (
        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div className="section-label" style={{ marginBottom: 0 }}>本地历史记录（跨周期对比）</div>
            <button type="button" className="btn btn-sm" onClick={onClearHistory}>
              清空记录
            </button>
          </div>
          <HistoryTrendChart history={history} />
          <div className="history-strip">
            {history.slice(0, 8).map((h) => (
              <button
                key={h.id}
                className="history-item"
                onClick={() => onLoadHistoryReport(h)}
              >
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {h.created_at.slice(0, 10)} · {h.mode === 'exam' ? '6关体检' : h.mode === 'llm' ? 'LLM' : '本地'}
                </div>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 2 }}>
                  剧情 NPC {100 - h.player_index}% · 自由玩家 {h.player_index}%
                </div>
                <div style={{ fontSize: 12, color: 'var(--gold)', marginTop: 2 }}>
                  {h.archetype_name}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
