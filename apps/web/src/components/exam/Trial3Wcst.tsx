import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getWcstExpectedCard,
  WCST_REFERENCE_CARDS,
  WCST_SCHEDULE,
  type Trial3Telemetry,
  type WcstCard,
  type WcstRoundChoice
} from '@npc-audit/core';
import { playCorrect, playWrong } from '../../lib/sound';

interface Trial3Props {
  onDone: (telemetry: Trial3Telemetry) => void;
}

const COLOR_HEX: Record<WcstCard['color'], string> = {
  red: '#e85d3f',
  blue: '#4d96ff',
  green: '#44c28f'
};

function CardSymbols({ card }: { card: WcstCard }) {
  const fill = COLOR_HEX[card.color];
  const indices = Array.from({ length: card.count }, (_, i) => i);

  return (
    <div className="wcst-symbols">
      {indices.map((i) => (
        <svg key={i} width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
          {card.shape === 'circle' && <circle cx="16" cy="16" r="12" fill={fill} />}
          {card.shape === 'square' && <rect x="4" y="4" width="24" height="24" rx="4" fill={fill} />}
          {card.shape === 'triangle' && <polygon points="16,3 29,28 3,28" fill={fill} />}
        </svg>
      ))}
    </div>
  );
}

export function Trial3Wcst({ onDone }: Trial3Props) {
  const [roundIdx, setRoundIdx] = useState(0);
  const [feedback, setFeedback] = useState<'ok' | 'err' | null>(null);
  const [combo, setCombo] = useState(0);
  const [comboBroken, setComboBroken] = useState(false);
  const lockedRef = useRef(false);
  const roundStartRef = useRef<number>(performance.now());
  const choicesRef = useRef<WcstRoundChoice[]>([]);

  const curRound = WCST_SCHEDULE[roundIdx]!;

  const handlePick = useCallback(
    (pickedIdx: 0 | 1 | 2) => {
      if (lockedRef.current) return;
      lockedRef.current = true;

      const reactionMs = performance.now() - roundStartRef.current;
      const expected = getWcstExpectedCard(curRound.card, curRound.rule);
      const isOk = pickedIdx === expected;

      choicesRef.current.push({
        round: curRound.round,
        pickedCardIndex: pickedIdx,
        reactionMs
      });

      if (isOk) {
        playCorrect();
        setCombo((c) => c + 1);
        setComboBroken(false);
      } else {
        playWrong();
        setCombo((prev) => {
          if (prev >= 2) setComboBroken(true);
          return 0;
        });
      }

      setFeedback(isOk ? 'ok' : 'err');
      setTimeout(() => {
        setFeedback(null);
        setComboBroken(false);
        if (roundIdx + 1 >= WCST_SCHEDULE.length) {
          onDone({ rounds: choicesRef.current });
          return;
        }
        setRoundIdx((r) => r + 1);
        roundStartRef.current = performance.now();
        lockedRef.current = false;
      }, 330);
    },
    [curRound, onDone, roundIdx]
  );

  // Keyboard shortcuts: 1 / 2 / 3 for fast desktop play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1') handlePick(0);
      else if (e.key === '2') handlePick(1);
      else if (e.key === '3') handlePick(2);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePick]);

  return (
    <div className="exam-stage">
      <div className="exam-meta-bar">
        <span className="pill pill-gold">第 3 关 · 暗改规则的极速配对</span>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {combo >= 2 && <span className="pill pill-player combo-pop">COMBO ×{combo}</span>}
          {comboBroken && <span className="pill pill-npc">连击中断</span>}
          <span className="pill">{roundIdx + 1} / {WCST_SCHEDULE.length}</span>
        </div>
      </div>

      <p className="exam-instruction">
        根据反馈找到隐藏匹配规律（支持键盘 1 / 2 / 3 快捷键，规则随时暗改不提示）：
      </p>

      <div className="wcst-ref-grid">
        {WCST_REFERENCE_CARDS.map((refCard, idx) => (
          <button
            key={idx}
            type="button"
            className="wcst-card wcst-ref-card"
            onClick={() => handlePick(idx as 0 | 1 | 2)}
          >
            <span className="wcst-keycap">{idx + 1}</span>
            <CardSymbols card={refCard} />
          </button>
        ))}
      </div>

      <div className="wcst-target-wrap">
        <div
          className={`wcst-card wcst-target-card ${
            feedback === 'ok' ? 'wcst-ok' : feedback === 'err' ? 'wcst-err shake-quick' : ''
          }`}
        >
          <CardSymbols card={curRound.card} />
        </div>
        <div className={`wcst-feedback ${feedback === 'ok' ? 'ok' : feedback === 'err' ? 'err' : ''}`}>
          {feedback === 'ok'
            ? '✓ 匹配正确'
            : feedback === 'err'
              ? comboBroken
                ? '✗ 匹配错误 · 规律变了吗？'
                : '✗ 匹配错误'
              : '点击上方卡片或按 1 / 2 / 3 归类'}
        </div>
      </div>
    </div>
  );
}
