import { useEffect, useRef, useState } from 'react';
import {
  evaluateBehavioralExam,
  type AuditReport,
  type BehavioralExamTelemetry,
  type Trial1Telemetry,
  type Trial2Telemetry,
  type Trial3Telemetry,
  type Trial4Telemetry,
  type Trial5Telemetry,
  type Trial6Telemetry
} from '@npc-audit/core';
import { playRevealTick, playStamp } from '../../lib/sound';
import { Trial1DarkUx } from './Trial1DarkUx';
import { Trial2FeedShutter } from './Trial2FeedShutter';
import { Trial3Wcst } from './Trial3Wcst';
import { Trial4Doors } from './Trial4Doors';
import { Trial5BartHold } from './Trial5BartHold';
import { Trial6Mirror } from './Trial6Mirror';

interface BehavioralExamProps {
  onComplete: (report: AuditReport) => void;
  onCancel: () => void;
}

const TRIAL_NAMES = ['入场协议', '快门广场', '规则暗改', '从众盲门', '气球代价', '台词镜子'];

export function BehavioralExam({ onComplete, onCancel }: BehavioralExamProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);
  const startRef = useRef<number>(performance.now());
  const telemetryRef = useRef<Partial<BehavioralExamTelemetry>>({});
  const [pendingReport, setPendingReport] = useState<AuditReport | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);

  // Dramatic 1.3s typewriter reveal after Trial 6 finishes
  useEffect(() => {
    if (step !== 7 || !pendingReport) return;
    const timers: number[] = [];
    const linesCount = 4;
    for (let i = 1; i <= linesCount; i++) {
      timers.push(
        window.setTimeout(() => {
          playRevealTick();
          setRevealedCount(i);
        }, i * 280)
      );
    }
    timers.push(
      window.setTimeout(() => {
        playStamp();
        onComplete(pendingReport);
      }, linesCount * 280 + 460)
    );
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [step, pendingReport, onComplete]);

  const handleT1 = (t1: Trial1Telemetry) => {
    telemetryRef.current.trial1 = t1;
    setStep(2);
  };
  const handleT2 = (t2: Trial2Telemetry) => {
    telemetryRef.current.trial2 = t2;
    setStep(3);
  };
  const handleT3 = (t3: Trial3Telemetry) => {
    telemetryRef.current.trial3 = t3;
    setStep(4);
  };
  const handleT4 = (t4: Trial4Telemetry) => {
    telemetryRef.current.trial4 = t4;
    setStep(5);
  };
  const handleT5 = (t5: Trial5Telemetry) => {
    telemetryRef.current.trial5 = t5;
    setStep(6);
  };
  const handleT6 = (t6: Trial6Telemetry) => {
    const full: BehavioralExamTelemetry = {
      totalDurationMs: performance.now() - startRef.current,
      trial1: telemetryRef.current.trial1!,
      trial2: telemetryRef.current.trial2!,
      trial3: telemetryRef.current.trial3!,
      trial4: telemetryRef.current.trial4!,
      trial5: telemetryRef.current.trial5!,
      trial6: t6
    };
    const report = evaluateBehavioralExam(full);
    setPendingReport(report);
    setRevealedCount(0);
    setStep(7);
  };

  const revealLines = pendingReport?.behavioral_exam
    ? [
        `[抓包 1] ${pendingReport.behavioral_exam.trial_logs[0]?.headline ?? ''}`,
        `[抓包 2] ${pendingReport.behavioral_exam.trial_logs[2]?.headline ?? ''}`,
        `[抓包 3] ${pendingReport.behavioral_exam.trial_logs[4]?.headline ?? ''}`,
        `[校准对比] 你的自评 ${pendingReport.behavioral_exam.self_rated_purity}% vs 手指实录 ${pendingReport.behavioral_exam.objective_avg}%`
      ]
    : [];

  return (
    <div className="panel-hero">
      {/* Hide the 6-step stepper during Trial 1 so there is zero spoiler before the DarkUX trap! */}
      {step === 1 ? (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
          <button type="button" className="btn btn-sm" onClick={onCancel}>
            退出
          </button>
        </div>
      ) : step <= 6 ? (
        <div className="exam-stepper-wrap">
          <div className="exam-stepper">
            {TRIAL_NAMES.map((name, idx) => {
              const num = idx + 1;
              const cls = num < step ? 'done' : num === step ? 'active' : '';
              return (
                <div key={name} className={`exam-step-pill ${cls}`}>
                  <span>{num < step ? '✓' : num}</span>
                  <span className="exam-step-label">{name}</span>
                </div>
              );
            })}
          </div>
          <button type="button" className="btn btn-sm" onClick={onCancel}>
            退出体检
          </button>
        </div>
      ) : null}

      {step === 1 && <Trial1DarkUx onDone={handleT1} />}
      {step === 2 && <Trial2FeedShutter onDone={handleT2} />}
      {step === 3 && <Trial3Wcst onDone={handleT3} />}
      {step === 4 && <Trial4Doors onDone={handleT4} />}
      {step === 5 && <Trial5BartHold onDone={handleT5} />}
      {step === 6 && <Trial6Mirror onDone={handleT6} />}
      {step === 7 && pendingReport && (
        <div className="reveal-stage">
          <div className="pill pill-gold" style={{ marginBottom: 14 }}>
            正在解密你的手指实录…
          </div>
          <div className="reveal-terminal">
            {revealLines.slice(0, revealedCount).map((line, i) => (
              <div
                key={i}
                className={`reveal-line ${i === 3 && pendingReport.behavioral_exam?.overconfidence_crit ? 'crit' : ''}`}
              >
                {line}
              </div>
            ))}
            <span className="reveal-cursor">_</span>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ marginTop: 18 }}
            onClick={() => onComplete(pendingReport)}
          >
            直接查看结果 →
          </button>
        </div>
      )}
    </div>
  );
}
