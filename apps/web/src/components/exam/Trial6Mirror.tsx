import { useEffect, useMemo, useRef, useState } from 'react';
import { MIRROR_DILEMMAS, type Trial6Telemetry } from '@npc-audit/core';
import { playCalmSkip, playCorrect } from '../../lib/sound';

interface Trial6Props {
  onDone: (telemetry: Trial6Telemetry) => void;
}

export function Trial6Mirror({ onDone }: Trial6Props) {
  const dilemma = useMemo(
    () => MIRROR_DILEMMAS[Math.floor(Math.random() * MIRROR_DILEMMAS.length)]!,
    []
  );
  const [step, setStep] = useState<'choice' | 'slider'>('choice');
  const [remainingMs, setRemainingMs] = useState(dilemma.countdownMs);
  const [selfRated, setSelfRated] = useState(65);
  const lastSecRef = useRef<number>(5);
  const choiceStartRef = useRef<number>(performance.now());
  const choiceResultRef = useRef<{
    pickedOptionId: string | null;
    pickedHonest: boolean;
    timedOut: boolean;
    choiceReactionMs: number;
  } | null>(null);

  const shuffledOptions = useMemo(() => {
    const arr = [...dilemma.options];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    }
    return arr;
  }, [dilemma]);

  useEffect(() => {
    if (step !== 'choice') return;
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - choiceStartRef.current;
      const left = Math.max(0, dilemma.countdownMs - elapsed);
      setRemainingMs(left);

      const curSec = Math.ceil(left / 1000);
      if (curSec < lastSecRef.current && curSec <= 2 && curSec >= 1) {
        lastSecRef.current = curSec;
        playCalmSkip();
      }

      if (left <= 0) {
        window.clearInterval(timer);
        if (!choiceResultRef.current) {
          choiceResultRef.current = {
            pickedOptionId: null,
            pickedHonest: false,
            timedOut: true,
            choiceReactionMs: dilemma.countdownMs
          };
          setStep('slider');
        }
      }
    }, 60);
    return () => window.clearInterval(timer);
  }, [step, dilemma]);

  const handleSelect = (optionId: string, isHonest: boolean) => {
    if (choiceResultRef.current) return;
    playCorrect();
    choiceResultRef.current = {
      pickedOptionId: optionId,
      pickedHonest: isHonest,
      timedOut: false,
      choiceReactionMs: performance.now() - choiceStartRef.current
    };
    setStep('slider');
  };

  const handleSubmit = () => {
    const res = choiceResultRef.current ?? {
      pickedOptionId: null,
      pickedHonest: false,
      timedOut: true,
      choiceReactionMs: dilemma.countdownMs
    };
    onDone({
      ...res,
      selfRatedPurity: selfRated
    });
  };

  const pct = Math.max(0, Math.min(100, (remainingMs / dilemma.countdownMs) * 100));
  const ratingMood =
    selfRated >= 85
      ? '满血自信！马上对照你的手指实录'
      : selfRated >= 66
        ? '相当清醒的自我预期'
        : selfRated >= 30
          ? '保守稳健估分'
          : '坦诚怀疑自己正在挂机';

  return (
    <div className="exam-stage">
      <div className="exam-meta-bar">
        <span className="pill pill-gold">第 6 关 · 台词照妖镜</span>
        <span className="pill">
          {step === 'choice' ? `${(remainingMs / 1000).toFixed(1)}s 倒计时` : '终极校准'}
        </span>
      </div>

      {step === 'choice' ? (
        <>
          <div className="meter-track" style={{ marginBottom: 18 }}>
            <div
              className="meter-fill"
              style={{
                width: `${pct}%`,
                background: pct < 35 ? 'var(--vermilion)' : 'var(--gold)',
                transition: 'width 0.06s linear'
              }}
            />
          </div>
          <p className="exam-instruction" style={{ fontSize: 16, color: 'var(--text)' }}>
            {dilemma.prompt}
          </p>
          <div className="mirror-options">
            {shuffledOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="mirror-opt-btn"
                onClick={() => handleSelect(opt.id, opt.isHonest)}
              >
                {opt.text}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="slider-stage">
          <h3 style={{ margin: '8px 0 6px', fontSize: 22 }}>
            最后一问：凭感觉给刚才的自己打个分
          </h3>
          <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--text-muted)' }}>
            你觉得刚才前 5 关，自己的「玩家纯度」大概有几成？
          </p>

          <div className="slider-value">{selfRated}%</div>
          <div style={{ fontSize: 13, color: selfRated >= 85 ? '#ff9c88' : 'var(--gold)', marginBottom: 16 }}>
            {ratingMood}
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={selfRated}
            onChange={(e) => setSelfRated(Number(e.target.value))}
            className="purity-slider"
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
            <span>0% 纯挂机 NPC</span>
            <span>50% 半醒过渡</span>
            <span>100% 满血真玩家</span>
          </div>

          <div style={{ marginTop: 28, textAlign: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={handleSubmit}>
              揭晓「自我感觉 vs 手指实录」→
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
