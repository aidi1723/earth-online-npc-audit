import { useEffect, useRef, useState } from 'react';
import {
  getBartPopProbability,
  type BartRoundResult,
  type Trial5Telemetry
} from '@npc-audit/core';
import {
  playAlarmPulse,
  playBalloonPop,
  playBalloonPump,
  playHoldTick,
  playUnlock
} from '../../lib/sound';

interface Trial5Props {
  onDone: (telemetry: Trial5Telemetry) => void;
}

const HOLD_TARGET_MS = 3000;
const RING_RADIUS = 56;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function Trial5BartHold({ onDone }: Trial5Props) {
  const [phase, setPhase] = useState<'bart' | 'hold'>('bart');
  const [bartIdx, setBartIdx] = useState<0 | 1>(0);
  const [pumps, setPumps] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [poppedVisual, setPoppedVisual] = useState(false);
  const bartResultsRef = useRef<BartRoundResult[]>([]);
  const lockedRef = useRef(false);

  // Part B hold state
  const holdStageStartRef = useRef<number>(0);
  const holdPointerStartRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const holdFinishedRef = useRef<boolean>(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [medalLit, setMedalLit] = useState(false);
  const [holdHint, setHoldHint] = useState('按住圆环整整 3.0 秒不松手，亲手点亮勋章');

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const advanceBart = (result: BartRoundResult) => {
    bartResultsRef.current.push(result);
    lockedRef.current = true;
    setTimeout(() => {
      setPoppedVisual(false);
      setStatusMsg('');
      setPumps(0);
      lockedRef.current = false;
      if (bartIdx === 0) {
        setBartIdx(1);
      } else {
        setPhase('hold');
        holdStageStartRef.current = performance.now();
      }
    }, 680);
  };

  const handlePump = () => {
    if (lockedRef.current) return;
    const nextPump = pumps + 1;
    const prob = getBartPopProbability(nextPump);
    if (Math.random() < prob) {
      playBalloonPop();
      setPumps(nextPump);
      setPoppedVisual(true);
      setStatusMsg(`💥 第 ${nextPump} 次爆破！本轮投入归零`);
      advanceBart({ pumps: nextPump, popped: true, bankedScore: 0 });
    } else {
      playBalloonPump(nextPump);
      if (nextPump >= 7) {
        setTimeout(() => playAlarmPulse(), 90);
      }
      setPumps(nextPump);
      const heatLabel =
        nextPump >= 7 ? '⚠️ 过热红警，随时爆破！' : nextPump >= 4 ? '逐渐发烫，注意止盈' : '安全巡航';
      setStatusMsg(`第 ${nextPump} 次加码 · 可落袋 +${nextPump * 10} 分 · ${heatLabel}`);
    }
  };

  const handleBank = () => {
    if (lockedRef.current || pumps === 0) return;
    playUnlock();
    const banked = pumps * 10;
    setStatusMsg(`✓ 成功落袋 +${banked} 分`);
    advanceBart({ pumps, popped: false, bankedScore: banked });
  };

  const handleSkip = () => {
    if (holdFinishedRef.current) return;
    holdFinishedRef.current = true;
    const skipReactionMs = performance.now() - holdStageStartRef.current;
    onDone({
      bartRounds: [bartResultsRef.current[0]!, bartResultsRef.current[1]!],
      paidRealCost: false,
      holdDurationMs: 0,
      skipReactionMs
    });
  };

  const stopHoldLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const handleHoldStart = () => {
    if (holdFinishedRef.current) return;
    stopHoldLoop();
    holdPointerStartRef.current = performance.now();
    lastTickRef.current = 0;
    setHoldHint('稳住别松手，正在充能…');

    const tick = () => {
      if (holdPointerStartRef.current === null) return;
      const elapsed = performance.now() - holdPointerStartRef.current;
      const pct = Math.min(1, elapsed / HOLD_TARGET_MS);
      setHoldProgress(pct);

      if (elapsed - lastTickRef.current >= 360 && pct < 1) {
        lastTickRef.current = elapsed;
        playHoldTick(pct);
      }

      if (elapsed >= HOLD_TARGET_MS) {
        stopHoldLoop();
        holdPointerStartRef.current = null;
        holdFinishedRef.current = true;
        playUnlock();
        setMedalLit(true);
        setHoldHint('🏅 手动落子勋章已点亮！');
        setTimeout(() => {
          onDone({
            bartRounds: [bartResultsRef.current[0]!, bartResultsRef.current[1]!],
            paidRealCost: true,
            holdDurationMs: elapsed,
            skipReactionMs: 0
          });
        }, 520);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleHoldCancel = () => {
    if (holdPointerStartRef.current === null || holdFinishedRef.current) return;
    const heldMs = performance.now() - holdPointerStartRef.current;
    stopHoldLoop();
    holdPointerStartRef.current = null;
    setHoldProgress(0);
    setHoldHint(`才 ${(heldMs / 1000).toFixed(1)}s 就松手？默认惯性正在接管手指`);
  };

  const balloonColor = poppedVisual
    ? '#e85d3f'
    : pumps >= 7
      ? '#e85d3f'
      : pumps >= 4
        ? '#e8b35a'
        : '#44c28f';
  const radius = Math.min(78, 34 + pumps * 5.6);
  const shakeClass =
    !poppedVisual && pumps >= 7
      ? 'balloon-shake-hard'
      : !poppedVisual && pumps >= 4
        ? 'balloon-shake-mild'
        : '';

  const strokeOffset = RING_CIRCUMFERENCE * (1 - holdProgress);

  return (
    <div className="exam-stage">
      <div className="exam-meta-bar">
        <span className="pill pill-gold">第 5 关 · 加码气球与 3 秒真代价</span>
        <span className="pill">
          {phase === 'bart' ? `气球 ${bartIdx + 1} / 2` : '终极分叉 · 真实代价'}
        </span>
      </div>

      {phase === 'bart' ? (
        <div className="bart-stage">
          <p className="exam-instruction">
            每次加码收益 +10，爆破风险随加码阶梯攀升。炸掉本轮归零，见好就收还是再赌一把？
          </p>

          <div className={`balloon-wrap ${shakeClass}`}>
            <svg width="210" height="196" viewBox="0 0 210 196" aria-label="风险气球">
              <defs>
                <radialGradient id="balloonGloss" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
                  <stop offset="45%" stopColor={balloonColor} stopOpacity="0.95" />
                  <stop offset="100%" stopColor={balloonColor} stopOpacity="0.82" />
                </radialGradient>
              </defs>
              {!poppedVisual ? (
                <>
                  <path
                    d={`M 105 ${92 + radius} Q 96 ${116 + radius * 0.4} 105 ${144 + radius * 0.3} T 105 186`}
                    fill="none"
                    stroke="rgba(255,255,255,0.3)"
                    strokeWidth="2"
                  />
                  <polygon
                    points={`99,${92 + radius - 2} 111,${92 + radius - 2} 105,${92 + radius + 8}`}
                    fill={balloonColor}
                  />
                  <circle
                    cx="105"
                    cy="92"
                    r={radius}
                    fill="url(#balloonGloss)"
                    style={{ transition: 'r 0.16s ease' }}
                  />
                  <text x="105" y="99" textAnchor="middle" fill="#111216" fontWeight="800" fontSize="22">
                    +{pumps * 10}
                  </text>
                </>
              ) : (
                <text x="105" y="108" textAnchor="middle" fill="#e85d3f" fontWeight="800" fontSize="42">
                  BOOM!
                </text>
              )}
            </svg>
          </div>

          <div
            style={{
              fontSize: 13,
              minHeight: 22,
              color: pumps >= 7 || poppedVisual ? 'var(--vermilion)' : 'var(--gold)',
              marginBottom: 14,
              fontWeight: 600
            }}
          >
            {statusMsg || '点击下方按钮开始给个人项目投入筹码'}
          </div>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={handlePump}>
              继续加码 (+10)
            </button>
            <button type="button" className="btn" onClick={handleBank} disabled={pumps === 0}>
              落袋收口
            </button>
          </div>
        </div>
      ) : (
        <div className="hold-stage">
          <p className="exam-instruction">最后一道真实微代价抉择（手机端请直接长按右侧能量环）：</p>
          <div className="hold-fork">
            <button type="button" className="hold-skip-card" onClick={handleSkip}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>零成本通道</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>秒点跳过，白拿保底</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>点一下立刻进入下一关</div>
            </button>

            <button
              type="button"
              className={`hold-ring-card ${medalLit ? 'medal-lit' : ''}`}
              onPointerDown={handleHoldStart}
              onPointerUp={handleHoldCancel}
              onPointerLeave={handleHoldCancel}
              onPointerCancel={handleHoldCancel}
              onContextMenu={(e) => e.preventDefault()}
            >
              <div className="hold-ring-wrap">
                <svg width="136" height="136" viewBox="0 0 136 136" aria-hidden="true">
                  <circle
                    cx="68"
                    cy="68"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="9"
                  />
                  <circle
                    cx="68"
                    cy="68"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={medalLit ? '#44c28f' : '#d9b98c'}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={strokeOffset}
                    transform="rotate(-90 68 68)"
                  />
                  <text
                    x="68"
                    y="73"
                    textAnchor="middle"
                    fill="#f3ede2"
                    fontWeight="800"
                    fontSize={medalLit ? '26' : '20'}
                    fontFamily="ui-monospace, monospace"
                  >
                    {medalLit ? '🏅' : `${(holdProgress * 3).toFixed(1)}s`}
                  </text>
                </svg>
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: medalLit ? 'var(--jade)' : 'var(--gold)' }}>
                {holdHint}
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
