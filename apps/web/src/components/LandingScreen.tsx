import type { PkChallenge } from '@npc-audit/core';
import type { HistoryEntry } from '../lib/storage';
import { HistoryTrendChart } from './HistoryTrendChart';

interface LandingScreenProps {
  history: HistoryEntry[];
  friendChallenge?: PkChallenge | null;
  onDismissFriendChallenge?: () => void;
  onStartExam: () => void;
  onOpenAdvanced?: () => void;
  onLoadHistoryReport: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
}

const STAGES = [
  '01 入场协议',
  '02 快门广场',
  '03 规则暗改',
  '04 从众盲门',
  '05 气球代价',
  '06 台词镜子'
];

export function LandingScreen({
  history,
  friendChallenge,
  onDismissFriendChallenge,
  onStartExam,
  onOpenAdvanced,
  onLoadHistoryReport,
  onClearHistory
}: LandingScreenProps) {
  const friendLabel = friendChallenge?.name || '一位好友';

  return (
    <div className="landing-stage">
      {friendChallenge && (
        <div className="pk-banner">
          <div className="pk-banner-info">
            <span className="pill pill-gold">⚔️ 好友发起地球 Online 身份 PK 挑战</span>
            <div className="pk-banner-title">
              <strong>{friendLabel}</strong> 鉴定为「{friendChallenge.archetype_name}」
            </div>
            <div className="pk-banner-meta">
              剧情 NPC <strong style={{ color: 'var(--vermilion)' }}>{100 - friendChallenge.player_index}%</strong> · 自由玩家{' '}
              <strong style={{ color: 'var(--jade)' }}>{friendChallenge.player_index}%</strong> · {friendChallenge.camp}
            </div>
          </div>
          {onDismissFriendChallenge && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onDismissFriendChallenge}
            >
              忽略挑战，单独自测
            </button>
          )}
        </div>
      )}

      <div className="landing-pills">
        <span className="pill pill-player">约 2 分钟 · 免登录 · 零 API</span>
        <span className="pill pill-gold">纯浏览器本地运算</span>
      </div>

      <h1 className="landing-title">
        在「地球 Online」里，<br />
        你是 NPC，还是玩家？
      </h1>

      <p className="landing-sub">
        不靠容易自欺的心理问卷。用 6 个 20 秒行为小实验，直接抓包你的手指实录，看看你是「剧情 NPC（发任务中）」还是「自由玩家」。
      </p>

      <div className="landing-cta-wrap">
        <button type="button" className="btn btn-primary landing-cta" onClick={onStartExam}>
          {friendChallenge ? '⚔️ 接受挑战，开始 6 关体检 →' : '⚡ 开始 6 关体检 →'}
        </button>
      </div>

      <div className="landing-chips">
        {STAGES.map((label) => (
          <span key={label} className="landing-chip">
            {label}
          </span>
        ))}
      </div>

      {history.length > 0 && (
        <div className="panel landing-history">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div className="section-label" style={{ marginBottom: 0 }}>我的本地历史档案</div>
            <button type="button" className="btn btn-sm" onClick={onClearHistory}>
              清空记录
            </button>
          </div>
          <HistoryTrendChart history={history} />
          <div className="history-strip">
            {history.slice(0, 6).map((h) => (
              <button
                key={h.id}
                type="button"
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

      <footer className="landing-footer">
        <span>所有计算 100% 在当前浏览器本地完成，不上传任何数据。</span>
        {onOpenAdvanced && (
          <button type="button" className="landing-link-btn" onClick={onOpenAdvanced}>
            进阶：导入 30 天聊天 / 周报日志深度审计 →
          </button>
        )}
      </footer>
    </div>
  );
}
