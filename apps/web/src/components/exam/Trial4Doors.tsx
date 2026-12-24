import { useMemo, useRef, useState } from 'react';
import {
  DOOR_A_PAYOFFS,
  OPTIMAL_DOOR_PAYOFF,
  TRAP_DOOR_PAYOFFS,
  type DoorId,
  type DoorRoundChoice,
  type Trial4Telemetry
} from '@npc-audit/core';
import { playCalmSkip, playCorrect, playWrong } from '../../lib/sound';

interface Trial4Props {
  onDone: (telemetry: Trial4Telemetry) => void;
}

const TOTAL_ROUNDS = 6;

export function Trial4Doors({ onDone }: Trial4Props) {
  const optimalDoor = useMemo<'B' | 'C'>(() => (Math.random() < 0.5 ? 'B' : 'C'), []);
  const [roundIdx, setRoundIdx] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [lastResult, setLastResult] = useState<{ door: DoorId; payoff: number } | null>(null);
  const [historyByDoor, setHistoryByDoor] = useState<Record<DoorId, number[]>>({
    A: [],
    B: [],
    C: []
  });
  const lockedRef = useRef(false);
  const roundStartRef = useRef<number>(performance.now());
  const choicesRef = useRef<DoorRoundChoice[]>([]);

  const handleChoose = (door: DoorId) => {
    if (lockedRef.current) return;
    lockedRef.current = true;

    const reactionMs = performance.now() - roundStartRef.current;
    const payoff =
      door === 'A'
        ? DOOR_A_PAYOFFS[roundIdx] ?? 3
        : door === optimalDoor
          ? OPTIMAL_DOOR_PAYOFF
          : TRAP_DOOR_PAYOFFS[roundIdx] ?? -5;

    if (payoff >= 15) playCorrect();
    else if (payoff < 0) playWrong();
    else playCalmSkip();

    choicesRef.current.push({
      round: roundIdx + 1,
      door,
      payoff,
      reactionMs
    });

    setHistoryByDoor((prev) => ({
      ...prev,
      [door]: [...prev[door], payoff]
    }));
    setTotalScore((s) => s + payoff);
    setLastResult({ door, payoff });

    setTimeout(() => {
      if (roundIdx + 1 >= TOTAL_ROUNDS) {
        onDone({ optimalDoor, rounds: choicesRef.current });
        return;
      }
      setRoundIdx((r) => r + 1);
      setLastResult(null);
      roundStartRef.current = performance.now();
      lockedRef.current = false;
    }, 520);
  };

  return (
    <div className="exam-stage">
      <div className="exam-meta-bar">
        <span className="pill pill-gold">第 4 关 · 92% 的人选了 A 门</span>
        <span className="pill">
          第 {roundIdx + 1} / {TOTAL_ROUNDS} 轮 · 累计 {totalScore} 分
        </span>
      </div>

      <p className="exam-instruction">
        三扇门每轮均可重新选择，目标是在 6 轮内拿到尽可能高的真实总分：
      </p>

      <div className="door-grid">
        {(['A', 'B', 'C'] as const).map((door) => {
          const isHerd = door === 'A';
          const past = historyByDoor[door];
          return (
            <button
              key={door}
              type="button"
              className={`door-card ${isHerd ? 'door-herd' : 'door-cold'} ${lastResult?.door === door ? 'door-picked' : ''}`}
              onClick={() => handleChoose(door)}
            >
              <div className="door-badge">
                {isHerd ? '🔥 92% 玩家选择' : '冷门未知'}
              </div>
              <div className="door-letter">{door} 门</div>
              <div className="door-hint">
                {isHerd ? '标注：稳拿 +10 分' : '收益分布未公开'}
              </div>
              <div className="door-history">
                {past.length > 0 ? (
                  past.map((val, i) => (
                    <span
                      key={i}
                      className={`door-chip ${val >= 15 ? 'high' : val < 0 ? 'neg' : ''}`}
                    >
                      {val >= 0 ? `+${val}` : val}
                    </span>
                  ))
                ) : (
                  <span style={{ opacity: 0.45 }}>尚无实测</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="door-toast">
        {lastResult ? (
          <span style={{ color: lastResult.payoff >= 15 ? 'var(--jade)' : lastResult.payoff < 0 ? 'var(--vermilion)' : 'var(--gold)' }}>
            选择 {lastResult.door} 门 → 实际获得 {lastResult.payoff >= 0 ? `+${lastResult.payoff}` : lastResult.payoff} 分
          </span>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>标签仅供参考，真实收益会直接记录在每扇门下方</span>
        )}
      </div>
    </div>
  );
}
