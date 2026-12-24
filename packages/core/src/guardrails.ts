import type {
  ConfidenceLevel,
  GuardrailFlag,
  PhaseType,
  ScoreTuple
} from './schema';

export interface CalibrationInput {
  rawScores: ScoreTuple;
  t1EvidenceCount: number;
  spanDays: number;
  totalSignals: number;
  totalWords?: number;
  phase: PhaseType;
}

export interface CalibrationResult {
  finalScores: ScoreTuple;
  flags: GuardrailFlag[];
  confidence: ConfidenceLevel;
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/**
 * Deterministic hard guardrails that override LLM raw scores where objective
 * constraints require strict caps or confidence circuit-breakers.
 */
export function applyGuardrails(input: CalibrationInput): CalibrationResult {
  const scores: ScoreTuple = [
    clampScore(input.rawScores[0]),
    clampScore(input.rawScores[1]),
    clampScore(input.rawScores[2]),
    clampScore(input.rawScores[3]),
    clampScore(input.rawScores[4]),
    clampScore(input.rawScores[5])
  ];
  const flags: GuardrailFlag[] = [];
  let confidence: ConfidenceLevel = 'high';

  // 护栏 1：行动天花板（零 T1 行动证据，物理落子 Y5 硬封顶 45）
  if (input.t1EvidenceCount === 0) {
    if (scores[4] > 45) {
      scores[4] = 45;
      flags.push('ACTION_CEILING_TRIGGERED');
    }
  }

  // 护栏 2：精英脚本拦截（无内生动机且无自省时，策略覆写 Y3 封顶 50）
  if (scores[0] < 40 && scores[1] < 40 && scores[2] > 50) {
    scores[2] = 50;
    flags.push('ELITE_NPC_INTERCEPT');
  }

  // 护栏 3：时间跨度熔断（少于 7 天禁用 Y3 策略覆写判定）
  if (input.spanDays < 7) {
    scores[2] = 45;
    confidence = 'low';
    flags.push('SPAN_TOO_SHORT_Y3_DISABLED');
  }

  // 护栏 4：样本量与 LIWC 最低词量置信度熔断
  if (input.totalSignals < 10) {
    confidence = 'low';
    flags.push('LOW_SAMPLE_SIZE');
  }
  if (input.totalWords !== undefined && input.totalWords < 500) {
    confidence = 'low';
    flags.push('LOW_WORD_COUNT');
  }
  if (
    input.totalSignals >= 10 &&
    input.totalSignals < 25 &&
    confidence === 'high'
  ) {
    confidence = 'medium';
  }

  // 护栏 5：时位校准（潜伏蓄力期且内核清醒时，豁免外卦 Y4 低熵老阴警报）
  if (input.phase === 'latent' && scores[0] > 50 && scores[1] > 50 && scores[3] <= 25) {
    scores[3] = 35;
    flags.push('LATENT_PHASE_EXEMPTION');
  }

  return { finalScores: scores, flags, confidence };
}
