import { describe, expect, it } from 'vitest';
import { applyBossTurn, createBossBattle } from '../src/boss-battle';
import { computeIChingResult } from '../src/iching-engine';
import type { AuditReport, ScoreTuple } from '../src/schema';

function makeMockReport(scores: ScoreTuple): AuditReport {
  const iching = computeIChingResult(scores);
  const avg = Math.round(scores.reduce((a, b) => a + b, 0) / 6);

  return {
    session_id: 'boss_test_001',
    standard_version: 'v3.0',
    created_at: '2026-12-25T10:00:00.000Z',
    mode: 'exam',
    meta: {
      span_days: 30,
      total_signals: 20,
      sampled_signals: 20,
      confidence: 'high',
      phase: 'stable',
      phase_reason: 'test',
      strategic_autopilot_ids: [],
      guardrails_triggered: [],
      evidence_pass_rate: 1,
      rejected_evidence_count: 0,
      pii_scrubbed_count: 0,
      sources_included: ['work_log']
    },
    pre_metrics: {
      total_signals: 20,
      total_words: 1000,
      span_days: 30,
      time_entropy: 0.5,
      topic_time_entropy: 0.5,
      regularity_index: 0.5,
      stationarity_index: 0.5,
      lexical_repetition_rate: 0.1,
      cliche_lsm_rate: 0.1,
      authentic_detail_rate: 0.6,
      active_passive_ratio: 0.6,
      question_to_command_ratio: null,
      off_map_glitch_ratio: 0.2
    },
    archetype: {
      id: iching.archetype.id,
      name: iching.archetype.name,
      camp: iching.archetype.camp,
      inner_tier: iching.innerTier,
      outer_tier: iching.outerTier,
      kegan_stage: iching.archetype.kegan_stage,
      tagline: iching.archetype.tagline,
      description: iching.archetype.description,
      hexagram: {
        code: iching.hexagram.code,
        number: iching.hexagram.number,
        name: iching.hexagram.name
      }
    },
    verdict: {
      one_line_diagnosis: 'test',
      summary: 'test',
      player_index: avg
    },
    yaos: iching.yaos,
    raw_scores: scores,
    domain_slices: [],
    evidence_ledger: [],
    next_patch: {
      target_hexagram: {
        code: iching.targetHexagram.code,
        name: iching.targetHexagram.name
      },
      target_archetype: iching.targetArchetype.name,
      primary_moving_yaos: iching.primaryMovingYaos.map((y) => y.index),
      cool_down_action: '降温',
      wake_up_action: '唤醒'
    }
  };
}

describe('boss-battle', () => {
  it('generates tailored bosses for old_yin, mixed old_yin/old_yang, and static hexagrams', () => {
    const yinBattle = createBossBattle(makeMockReport([18, 30, 35, 40, 20, 42]));
    expect(yinBattle.boss.focusYaos).toContain(1);
    expect(yinBattle.turns).toHaveLength(4);
    expect(yinBattle.ap).toBe(10);

    const mixedBattle = createBossBattle(makeMockReport([32, 19, 41, 86, 68, 59]));
    expect(mixedBattle.boss.focusYaos).toEqual([2, 4]);
    expect(mixedBattle.initialIChing.hexagram.name).toBe('天地否');
    expect(mixedBattle.targetHexagram.name).toBe('风水涣');

    const staticBattle = createBossBattle(makeMockReport([58, 60, 62, 55, 65, 60]));
    expect(staticBattle.boss.id).toBe('boss_static_comfort');
    expect(staticBattle.initialIChing.movingYaos).toHaveLength(0);

    for (const battle of [yinBattle, mixedBattle, staticBattle]) {
      for (const turn of battle.turns) {
        expect(turn.cards).toHaveLength(3);
        expect(turn.cards.some((c) => c.apDelta >= 0)).toBe(true);
      }
    }
  });

  it('enforces AP budget strictly and prevents soft-lock with autopilot cards', () => {
    let state = createBossBattle(makeMockReport([32, 19, 41, 86, 68, 59]));
    // T1: -4 -> 6 AP
    state = applyBossTurn(state, 't1_fix');
    expect(state.ap).toBe(6);
    // T2: -3 -> 3 AP
    state = applyBossTurn(state, 't2_fix');
    expect(state.ap).toBe(3);
    // T3: trying to play -4 card with 3 AP throws!
    expect(() => applyBossTurn(state, 't3_fix')).toThrow(/Insufficient AP/);
    // Recovery autopilot card (+3 AP) succeeds
    state = applyBossTurn(state, 't3_auto');
    expect(state.ap).toBe(6);
    // T4: -3 -> 3 AP finishes battle cleanly
    state = applyBossTurn(state, 't4_fix');
    expect(state.ap).toBe(3);
    expect(state.status).not.toBe('playing');
    expect(state.logs).toHaveLength(4);
  });

  it('flips moving yaos live via computeIChingResult and awards victory on smart play', () => {
    let state = createBossBattle(makeMockReport([32, 19, 41, 86, 68, 59]));
    // T1 -4 (6 AP) -> T2 +3 (9 AP) -> T3 -4 (5 AP) -> T4 -3 (2 AP)
    state = applyBossTurn(state, 't1_fix');
    state = applyBossTurn(state, 't2_auto');
    state = applyBossTurn(state, 't3_fix');
    expect(state.currentIChing.yaos[1]!.is_moving).toBe(false);
    expect(state.logs.some((l) => l.flippedYaos.includes(2))).toBe(true);

    state = applyBossTurn(state, 't4_fix');
    expect(state.status).toBe('victory');
    expect(state.verdictHeadline).toContain('破壁成功');
    expect(state.takeaway).toBeTruthy();
  });

  it('reaches victory on static comfort-zone boss when maintaining harmony without traps', () => {
    let state = createBossBattle(makeMockReport([56, 58, 60, 52, 58, 55]));
    state = applyBossTurn(state, 't1_fix');
    state = applyBossTurn(state, 't2_auto');
    state = applyBossTurn(state, 't3_fix');
    state = applyBossTurn(state, 't4_fix');
    expect(state.status).toBe('victory');
  });

  it('marks battle as captured when player submits to all 0-AP script traps', () => {
    let state = createBossBattle(makeMockReport([32, 19, 41, 86, 68, 59]));
    state = applyBossTurn(state, 't1_trap');
    state = applyBossTurn(state, 't2_trap');
    state = applyBossTurn(state, 't3_trap');
    state = applyBossTurn(state, 't4_trap');
    expect(state.status).toBe('captured');
    expect(state.verdictHeadline).toContain('脚本接管');
    expect(state.ap).toBe(10);
  });
});
