import { useState } from 'react';
import {
  applyBossTurn,
  computePlayerIndexFromScores,
  createBossBattle,
  DIMENSION_SHORT_NAMES,
  getNpcPlayerSplit,
  type AuditReport,
  type BossBattleState,
  type BossCard
} from '@npc-audit/core';
import {
  playCalmSkip,
  playCorrect,
  playStamp,
  playTrapReceipt,
  playUnlock
} from '../lib/sound';

interface BossBattleModalProps {
  report: AuditReport;
  onClose: () => void;
}

const KIND_BADGE: Record<BossCard['kind'], { label: string; cls: string }> = {
  breakthrough: { label: '破壁落子', cls: 'pill-player' },
  cooldown: { label: '降温收口', cls: 'pill-gold' },
  autopilot: { label: '战略省电', cls: 'pill-trans' },
  script_trap: { label: '默认诱惑', cls: 'pill-npc' }
};

export function BossBattleModal({ report, onClose }: BossBattleModalProps) {
  const [state, setState] = useState<BossBattleState>(() => createBossBattle(report));

  const currentTurn = state.turns[state.turnIndex];
  const lastLog = state.logs[state.logs.length - 1];

  const livePlayerPct = computePlayerIndexFromScores(state.currentScores);
  const liveSplit = getNpcPlayerSplit(livePlayerPct);

  const handleChooseCard = (card: BossCard) => {
    if (state.status !== 'playing') return;
    if (state.ap + card.apDelta < 0) return;

    const next = applyBossTurn(state, card.id);
    const latest = next.logs[next.logs.length - 1];

    if (next.status !== 'playing') {
      playStamp();
    } else if (card.kind === 'script_trap') {
      playTrapReceipt();
    } else if (card.kind === 'autopilot') {
      playCalmSkip();
    } else if (latest && latest.flippedYaos.length > 0) {
      playUnlock();
    } else {
      playCorrect();
    }

    setState(next);
  };

  const handleRestart = () => {
    setState(createBossBattle(report));
  };

  const statusPillClass =
    state.status === 'victory'
      ? 'pill-player'
      : state.status === 'partial'
        ? 'pill-trans'
        : state.status === 'captured'
          ? 'pill-npc'
          : 'pill-gold';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal boss-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="boss-head">
          <div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className={`pill ${statusPillClass}`}>
                {state.status === 'playing'
                  ? `第 ${state.turnIndex + 1} / ${state.turns.length} 回合`
                  : state.status === 'victory'
                    ? '🏆 破壁通关'
                    : state.status === 'partial'
                      ? '⚡ 半程突破'
                      : '⚠️ 脚本接管'}
              </span>
              <span className="pill">{state.boss.title}</span>
            </div>
            <h2 className="boss-title">🎮 专属 Boss：{state.boss.name}</h2>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            关闭
          </button>
        </div>

        {/* AP Energy Bar */}
        <div className="boss-ap-row">
          <span className="boss-ap-label">清醒算力 AP</span>
          <div className="boss-ap-bar" aria-label={`AP ${state.ap} / ${state.maxAp}`}>
            {Array.from({ length: state.maxAp }, (_, idx) => (
              <span
                key={idx}
                className={`boss-ap-pip ${idx < state.ap ? 'filled' : ''}`}
              />
            ))}
          </div>
          <span className="boss-ap-num">
            {state.ap}/{state.maxAp}
          </span>
        </div>

        {/* Live NPC% vs Target Persona Strip */}
        <div className="boss-live-strip">
          <div className="boss-live-card current">
            <div className="pk-role-tag">
              {state.status === 'playing' ? '当前实时状态' : '终局状态'}
            </div>
            <div className="boss-live-pct">
              <span style={{ color: 'var(--vermilion)' }}>{liveSplit.npcPercent}% 剧情 NPC</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}> / </span>
              <span style={{ color: 'var(--jade)' }}>{liveSplit.playerPercent}% 自由玩家</span>
            </div>
            <div className="boss-live-name">{state.currentIChing.archetype.name}</div>
            <div className="boss-dim-dots">
              {state.currentIChing.yaos.map((y) => {
                const cls =
                  y.state === 'old_yang'
                    ? 'overload'
                    : y.state === 'old_yin'
                      ? 'rigid'
                      : y.state === 'young_yang'
                        ? 'good'
                        : 'auto';
                return (
                  <span
                    key={y.index}
                    className={`boss-dim-dot ${cls}`}
                    title={`${DIMENSION_SHORT_NAMES[y.index]}：${y.score}`}
                  >
                    {DIMENSION_SHORT_NAMES[y.index].slice(0, 2)}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="boss-hex-arrow">→</div>

          <div className="boss-live-card target">
            <div className="pk-role-tag">目标画像</div>
            <div className="boss-live-name" style={{ color: 'var(--gold)', marginTop: 6 }}>
              {state.targetArchetype.name}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              {state.targetArchetype.camp}
            </div>
          </div>
        </div>

        {/* Last Turn Feedback Toast */}
        {lastLog && (
          <div
            className={`boss-flip-toast ${
              lastLog.card.kind === 'script_trap'
                ? 'trap'
                : lastLog.flippedYaos.length > 0
                  ? 'flipped'
                  : ''
            }`}
          >
            <div style={{ fontWeight: 700, fontSize: 13 }}>
              上回合「{lastLog.card.title}」
              {lastLog.flippedYaos.length > 0 && (
                <span style={{ color: 'var(--jade)', marginLeft: 8 }}>
                  ⚡ 维度突破：{lastLog.flippedYaos.map((y) => DIMENSION_SHORT_NAMES[y]).join('、')}
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              {lastLog.card.outcomeText}
            </div>
          </div>
        )}

        {/* Active Turn vs Settlement */}
        {state.status === 'playing' && currentTurn ? (
          <div className="boss-turn-area">
            <div className="boss-turn-phase">{currentTurn.phaseTitle}</div>
            <div className="boss-quote">{currentTurn.bossQuote}</div>
            <div className="boss-weakness">软肋提示：{state.boss.weakness}</div>

            <div className="boss-card-grid">
              {currentTurn.cards.map((card) => {
                const badge = KIND_BADGE[card.kind];
                const affordable = state.ap + card.apDelta >= 0;
                const apLabel =
                  card.apDelta < 0
                    ? `${card.apDelta} AP`
                    : card.apDelta > 0
                      ? `+${card.apDelta} AP`
                      : '0 AP';

                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={!affordable}
                    className={`boss-card kind-${card.kind}`}
                    onClick={() => handleChooseCard(card)}
                  >
                    <div className="boss-card-top">
                      <span className={`pill ${badge.cls}`}>{badge.label}</span>
                      <span
                        className={`boss-card-ap ${
                          card.apDelta > 0 ? 'recover' : card.apDelta < 0 ? 'cost' : 'free'
                        }`}
                      >
                        {apLabel}
                      </span>
                    </div>
                    <div className="boss-card-title">{card.title}</div>
                    <div className="boss-card-desc">{card.description}</div>
                    {!affordable && (
                      <div className="boss-card-lock">AP 不足，先用省电卡回血</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="boss-result-area">
            <h3 className="boss-result-title">{state.verdictHeadline}</h3>
            <p className="boss-result-text">{state.takeaway}</p>

            <div className="boss-log-list">
              {state.logs.map((l) => (
                <div key={l.turnNumber} className="boss-log-item">
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>
                    T{l.turnNumber}
                  </span>
                  <span style={{ fontWeight: 600 }}>{l.card.title}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {l.beforeArchetype} → {l.afterArchetype}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 18 }}>
              <button type="button" className="btn btn-primary" onClick={handleRestart}>
                再打一局
              </button>
              <button type="button" className="btn" onClick={onClose}>
                返回档案
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
