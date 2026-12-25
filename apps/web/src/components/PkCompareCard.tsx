import { useMemo, useState } from 'react';
import {
  buildPkShareableText,
  compareReports,
  DIMENSION_SHORT_NAMES,
  encodePkChallenge,
  type AuditReport,
  type PkChallenge
} from '@npc-audit/core';
import { buildPkChallengeUrl } from '../lib/export-card';
import { YaoRadarChart } from './YaoRadarChart';

interface PkCompareCardProps {
  report: AuditReport;
  friend: PkChallenge;
  onDismiss?: () => void;
}

export function PkCompareCard({ report, friend, onDismiss }: PkCompareCardProps) {
  const [copied, setCopied] = useState(false);

  const comparison = useMemo(() => compareReports(report, friend), [report, friend]);
  const friendLabel = friend.name || '好友';
  const myNpc = 100 - comparison.myIndex;
  const friendNpc = 100 - comparison.friendIndex;

  const winnerPillClass =
    comparison.winner === 'me'
      ? 'pill-player'
      : comparison.winner === 'friend'
        ? 'pill-npc'
        : 'pill-gold';

  const handleCopyPkText = async () => {
    const myUrl = buildPkChallengeUrl(encodePkChallenge(report));
    const text = buildPkShareableText(report, friend, comparison, myUrl);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="panel pk-compare-card">
      <div className="pk-compare-head">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="pill pill-gold">⚔️ 双人身份 PK</span>
          <span className={`pill ${winnerPillClass}`}>
            {comparison.winner === 'me'
              ? `你自由度更高 +${comparison.indexDelta}%`
              : comparison.winner === 'friend'
                ? `${friendLabel} 自由度更高 +${Math.abs(comparison.indexDelta)}%`
                : '势均力敌'}
          </span>
          {comparison.sameArchetype && <span className="pill pill-trans">镜像同型</span>}
        </div>
        {onDismiss && (
          <button type="button" className="btn btn-sm" onClick={onDismiss}>
            收起挑战
          </button>
        )}
      </div>

      <h2 className="pk-headline">{comparison.headline}</h2>
      <p className="pk-roast">{comparison.roastLine}</p>

      <div className="pk-vs-grid">
        <div className="pk-player-box me">
          <div className="pk-role-tag">你 · MY PROFILE</div>
          <div className="pk-archetype">{report.archetype.name}</div>
          <div className="pk-meta">
            自由玩家 {comparison.myIndex}% · {report.archetype.camp}
          </div>
          <div className="pk-score">{myNpc}% 剧情 NPC</div>
          <div className="pk-sub-avg">
            心智内核 {comparison.myInnerAvg} / 现实行动 {comparison.myOuterAvg}
          </div>
        </div>

        <div className="pk-vs-badge">VS</div>

        <div className="pk-player-box friend">
          <div className="pk-role-tag">{friendLabel} · CHALLENGER</div>
          <div className="pk-archetype">{friend.archetype_name}</div>
          <div className="pk-meta">
            自由玩家 {comparison.friendIndex}% · {friend.camp}
          </div>
          <div className="pk-score friend">{friendNpc}% 剧情 NPC</div>
          <div className="pk-sub-avg">
            心智内核 {comparison.friendInnerAvg} / 现实行动 {comparison.friendOuterAvg}
          </div>
        </div>
      </div>

      <div className="pk-body-layout">
        <YaoRadarChart
          yaos={report.yaos}
          size={268}
          compareScores={friend.scores}
          selfLabel="我"
          compareLabel={friendLabel}
        />

        <div className="pk-delta-grid">
          {comparison.yaoDeltas.map((d) => {
            const deltaColor =
              d.delta > 0 ? 'var(--jade)' : d.delta < 0 ? 'var(--frost)' : 'var(--text-muted)';
            return (
              <div key={d.index} className="pk-delta-row">
                <span className="pk-delta-name">
                  {DIMENSION_SHORT_NAMES[d.index]}
                </span>
                <span className="pk-delta-vals">
                  <strong>{d.myScore}</strong>
                  <span style={{ color: 'var(--text-muted)' }}> / </span>
                  <span style={{ color: 'var(--frost)' }}>{d.friendScore}</span>
                </span>
                <span className="pk-delta-diff" style={{ color: deltaColor }}>
                  {d.delta > 0 ? `+${d.delta}` : d.delta === 0 ? '0' : `${d.delta}`}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="action-bar" style={{ marginTop: 16 }}>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          零后端 URL 哈希对照 · 双方数据仅在当前浏览器本地比对
        </span>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleCopyPkText()}>
          {copied ? '✓ 已复制 PK 战报' : '复制双人 PK 战报'}
        </button>
      </div>
    </section>
  );
}
