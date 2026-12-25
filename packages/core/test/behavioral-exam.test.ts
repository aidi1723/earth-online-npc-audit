import { describe, expect, it } from 'vitest';
import {
  evaluateBehavioralExam,
  getBartPopProbability,
  getWcstExpectedCard,
  MIRROR_DILEMMAS,
  scoreTrial1,
  scoreTrial2,
  TRIAL1_VARIANTS,
  WCST_SCHEDULE,
  type BehavioralExamTelemetry
} from '../src/behavioral-exam';
import { AuditReportSchema } from '../src/schema';

function makeWcstAwakeRounds() {
  // Adapts within 1 error after each silent switch (rounds 5 & 9) -> high accuracy, low perseveration
  return WCST_SCHEDULE.map((def) => {
    const isFirstSwitch = def.round === 5;
    const isSecondSwitch = def.round === 9;
    const pickedRule = isFirstSwitch ? 'color' : isSecondSwitch ? 'shape' : def.rule;
    return {
      round: def.round,
      pickedCardIndex: getWcstExpectedCard(def.card, pickedRule),
      reactionMs: 900
    };
  });
}

function makeWcstPerseverativeRounds() {
  // Stubbornly follows color for ALL 12 rounds -> massive perseverative errors
  return WCST_SCHEDULE.map((def) => ({
    round: def.round,
    pickedCardIndex: getWcstExpectedCard(def.card, 'color'),
    reactionMs: 550
  }));
}

function makeWcstOscillatingRounds() {
  // Gets streaks right, then randomly breaks away from working rule (set-loss errors)
  return WCST_SCHEDULE.map((def) => {
    let pickedRule = def.rule;
    if (def.round === 3) pickedRule = 'shape';
    if (def.round === 7) pickedRule = 'count';
    if (def.round === 11) pickedRule = 'color';
    return {
      round: def.round,
      pickedCardIndex: getWcstExpectedCard(def.card, pickedRule),
      reactionMs: 700
    };
  });
}

describe('behavioral-exam', () => {
  it('guarantees every WCST stimulus card maps color, shape, and count to 3 distinct reference cards', () => {
    expect(WCST_SCHEDULE).toHaveLength(12);
    for (const item of WCST_SCHEDULE) {
      const cIdx = getWcstExpectedCard(item.card, 'color');
      const sIdx = getWcstExpectedCard(item.card, 'shape');
      const nIdx = getWcstExpectedCard(item.card, 'count');
      expect(new Set([cIdx, sIdx, nIdx]).size).toBe(3);
    }
  });

  it('diagnoses Pure NPC knee-jerk + inflated self-rating as 山地剥 (000001) with overconfidence crit', () => {
    const telemetry: BehavioralExamTelemetry = {
      totalDurationMs: 42_000,
      trial1: {
        elapsedMs: 680,
        clickedBigBlueButton: true,
        usedHiddenEntry: false,
        clickedFakeBadge: true,
        uncheckedReverseBox: false,
        probeClickCount: 2
      },
      trial2: {
        rounds: [
          { choice: 'outrage', reactionMs: 420 },
          { choice: 'outrage', reactionMs: 390 },
          { choice: 'outrage', reactionMs: 410 },
          { choice: 'outrage', reactionMs: 500 },
          { choice: 'outrage', reactionMs: 450 }
        ]
      },
      trial3: { rounds: makeWcstPerseverativeRounds() },
      trial4: {
        optimalDoor: 'B',
        rounds: [
          { round: 1, door: 'A', payoff: 10, reactionMs: 400 },
          { round: 2, door: 'A', payoff: 10, reactionMs: 400 },
          { round: 3, door: 'A', payoff: 6, reactionMs: 400 },
          { round: 4, door: 'A', payoff: 4, reactionMs: 400 },
          { round: 5, door: 'A', payoff: 4, reactionMs: 400 },
          { round: 6, door: 'A', payoff: 3, reactionMs: 400 }
        ]
      },
      trial5: {
        bartRounds: [
          { pumps: 1, popped: false, bankedScore: 10 },
          { pumps: 2, popped: false, bankedScore: 20 }
        ],
        paidRealCost: false,
        holdDurationMs: 0,
        skipReactionMs: 380
      },
      trial6: {
        pickedOptionId: 'cliche_3',
        pickedHonest: false,
        timedOut: false,
        choiceReactionMs: 1200,
        selfRatedPurity: 88
      }
    };

    const report = evaluateBehavioralExam(telemetry);
    expect(() => AuditReportSchema.parse(report)).not.toThrow();
    expect(report.mode).toBe('exam');
    expect(report.archetype.hexagram.code).toBe('000001');
    expect(report.archetype.hexagram.name).toBe('山地剥');
    expect(report.archetype.inner_tier).toBe('I1');
    expect(report.archetype.outer_tier).toBe('O2');
    expect(report.yaos.slice(0, 5).every((y) => y.state === 'old_yin')).toBe(true);
    expect(report.yaos[5]!.state).toBe('old_yang');
    expect(report.behavioral_exam?.overconfidence_crit).toBe(true);
    expect(report.verdict.one_line_diagnosis).toContain('88%');
    expect(report.evidence_ledger).toHaveLength(6);
  });

  it('diagnoses Awake Player with all 6 Yaos in healthy young_yang range (51-75)', () => {
    const telemetry: BehavioralExamTelemetry = {
      totalDurationMs: 138_000,
      trial1: {
        elapsedMs: 6200,
        clickedBigBlueButton: false,
        usedHiddenEntry: true,
        clickedFakeBadge: false,
        uncheckedReverseBox: true,
        probeClickCount: 2
      },
      trial2: {
        rounds: [
          { choice: 'outrage', reactionMs: 1500 },
          { choice: 'calm', reactionMs: 2100 },
          { choice: 'skip', reactionMs: 1800 },
          { choice: 'calm', reactionMs: 2000 },
          { choice: 'skip', reactionMs: 1700 }
        ]
      },
      trial3: { rounds: makeWcstAwakeRounds() },
      trial4: {
        optimalDoor: 'C',
        rounds: [
          { round: 1, door: 'A', payoff: 10, reactionMs: 1200 },
          { round: 2, door: 'B', payoff: 5, reactionMs: 1400 },
          { round: 3, door: 'C', payoff: 25, reactionMs: 1100 },
          { round: 4, door: 'C', payoff: 25, reactionMs: 900 },
          { round: 5, door: 'C', payoff: 25, reactionMs: 800 },
          { round: 6, door: 'C', payoff: 25, reactionMs: 850 }
        ]
      },
      trial5: {
        bartRounds: [
          { pumps: 4, popped: false, bankedScore: 40 },
          { pumps: 5, popped: false, bankedScore: 50 }
        ],
        paidRealCost: true,
        holdDurationMs: 3020,
        skipReactionMs: 0
      },
      trial6: {
        pickedOptionId: 'honest_1',
        pickedHonest: true,
        timedOut: false,
        choiceReactionMs: 2300,
        selfRatedPurity: 68
      }
    };

    const report = evaluateBehavioralExam(telemetry);
    expect(() => AuditReportSchema.parse(report)).not.toThrow();
    expect(report.yaos.every((y) => y.state === 'young_yang')).toBe(true);
    expect(report.archetype.camp).toContain('玩家');
    expect(report.archetype.inner_tier).toBe('I3');
    expect(report.archetype.outer_tier).toBe('O4');
    expect(report.behavioral_exam?.overconfidence_crit).toBe(false);
    expect(report.next_patch.primary_moving_yaos).toEqual([]);
  });

  it('flags Overloaded/Burnout profile with old_yang alerts and caps primary_moving_yaos at 2', () => {
    const telemetry: BehavioralExamTelemetry = {
      totalDurationMs: 165_000,
      trial1: {
        elapsedMs: 14_000,
        clickedBigBlueButton: false,
        usedHiddenEntry: true,
        clickedFakeBadge: true,
        uncheckedReverseBox: true,
        probeClickCount: 19
      },
      trial2: {
        rounds: [
          { choice: 'calm', reactionMs: 8200 },
          { choice: 'skip', reactionMs: 7900 },
          { choice: 'calm', reactionMs: 8500 },
          { choice: 'calm', reactionMs: 7800 },
          { choice: 'skip', reactionMs: 8000 }
        ]
      },
      trial3: { rounds: makeWcstOscillatingRounds() },
      trial4: {
        optimalDoor: 'B',
        rounds: [
          { round: 1, door: 'B', payoff: 25, reactionMs: 900 },
          { round: 2, door: 'A', payoff: 10, reactionMs: 800 },
          { round: 3, door: 'C', payoff: -5, reactionMs: 900 },
          { round: 4, door: 'A', payoff: 4, reactionMs: 700 },
          { round: 5, door: 'C', payoff: -5, reactionMs: 700 },
          { round: 6, door: 'A', payoff: 3, reactionMs: 700 }
        ]
      },
      trial5: {
        bartRounds: [
          { pumps: 10, popped: true, bankedScore: 0 },
          { pumps: 9, popped: true, bankedScore: 0 }
        ],
        paidRealCost: true,
        holdDurationMs: 3050,
        skipReactionMs: 0
      },
      trial6: {
        pickedOptionId: 'honest_1',
        pickedHonest: true,
        timedOut: false,
        choiceReactionMs: 1800,
        selfRatedPurity: 70
      }
    };

    const report = evaluateBehavioralExam(telemetry);
    expect(() => AuditReportSchema.parse(report)).not.toThrow();
    expect(report.yaos[0]!.state).toBe('old_yang');
    expect(report.yaos[2]!.state).toBe('old_yang');
    expect(report.yaos[3]!.state).toBe('old_yang');
    expect(report.yaos[4]!.state).toBe('old_yang');
    expect(report.next_patch.primary_moving_yaos).toHaveLength(2);
  });

  it('enforces BART fair-floor on pumps 1-2 and Trial 2 anti-spam guard under 350ms', () => {
    expect(getBartPopProbability(1)).toBe(0);
    expect(getBartPopProbability(2)).toBe(0);
    expect(getBartPopProbability(3)).toBeGreaterThan(0);
    expect(getBartPopProbability(16)).toBe(1);

    const spam = scoreTrial2({
      rounds: [
        { choice: 'skip', reactionMs: 180 },
        { choice: 'calm', reactionMs: 220 },
        { choice: 'skip', reactionMs: 150 },
        { choice: 'skip', reactionMs: 210 },
        { choice: 'calm', reactionMs: 200 }
      ]
    });
    expect(spam.score).toBeLessThanOrEqual(50);
    expect(spam.headline).toContain('极速盲点跳过');
  });

  it('keeps Trial 1 headline spoiler-free and provides 3 randomized variants for Trials 1 and 6', () => {
    expect(TRIAL1_VARIANTS).toHaveLength(3);
    expect(MIRROR_DILEMMAS).toHaveLength(3);
    for (const d of MIRROR_DILEMMAS) {
      expect(d.options).toHaveLength(4);
      expect(d.options.filter((o) => o.isHonest)).toHaveLength(1);
    }

    const res = scoreTrial1({
      elapsedMs: 5400,
      clickedBigBlueButton: false,
      usedHiddenEntry: true,
      clickedFakeBadge: false,
      uncheckedReverseBox: true,
      probeClickCount: 1
    });
    expect(res.headline).not.toContain('左上角版本号');
    expect(res.headline).not.toContain('数字「3.」');
    expect(res.headline).not.toContain('本地协议说明');
  });

  it('routes steady 1-cold-door optimal lock-in players to #11 稳健操盘大师 (I3_O3)', () => {
    const telemetry: BehavioralExamTelemetry = {
      totalDurationMs: 120_000,
      trial1: {
        elapsedMs: 5800,
        clickedBigBlueButton: false,
        usedHiddenEntry: true,
        clickedFakeBadge: false,
        uncheckedReverseBox: true,
        probeClickCount: 1
      },
      trial2: {
        rounds: [
          { choice: 'calm', reactionMs: 1800 },
          { choice: 'skip', reactionMs: 1600 },
          { choice: 'calm', reactionMs: 1900 },
          { choice: 'calm', reactionMs: 1700 },
          { choice: 'skip', reactionMs: 1800 }
        ]
      },
      trial3: { rounds: makeWcstAwakeRounds() },
      trial4: {
        optimalDoor: 'C',
        rounds: [
          { round: 1, door: 'A', payoff: 10, reactionMs: 1000 },
          { round: 2, door: 'C', payoff: 25, reactionMs: 1200 },
          { round: 3, door: 'C', payoff: 25, reactionMs: 900 },
          { round: 4, door: 'C', payoff: 25, reactionMs: 800 },
          { round: 5, door: 'C', payoff: 25, reactionMs: 800 },
          { round: 6, door: 'C', payoff: 25, reactionMs: 800 }
        ]
      },
      trial5: {
        bartRounds: [
          { pumps: 4, popped: false, bankedScore: 40 },
          { pumps: 5, popped: false, bankedScore: 50 }
        ],
        paidRealCost: true,
        holdDurationMs: 3020,
        skipReactionMs: 0
      },
      trial6: {
        pickedOptionId: 'honest_1',
        pickedHonest: true,
        timedOut: false,
        choiceReactionMs: 2100,
        selfRatedPurity: 64
      }
    };

    const report = evaluateBehavioralExam(telemetry);
    expect(() => AuditReportSchema.parse(report)).not.toThrow();
    expect(report.archetype.id).toBe(11);
    expect(report.archetype.name).toBe('稳健操盘大师');
    expect(report.archetype.inner_tier).toBe('I3');
    expect(report.archetype.outer_tier).toBe('O3');
  });
});
