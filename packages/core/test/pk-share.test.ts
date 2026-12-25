import { describe, expect, it } from 'vitest';
import { computeIChingResult } from '../src/iching-engine';
import {
  buildPkShareableText,
  compareReports,
  decodePkChallenge,
  encodePkChallenge,
  extractPkTokenFromLocation
} from '../src/pk-share';
import type { AuditReport, ScoreTuple } from '../src/schema';

function makeMockReport(
  scores: ScoreTuple,
  options: {
    mode?: AuditReport['mode'];
    playerIndex?: number;
    selfRatedPurity?: number;
    createdAt?: string;
  } = {}
): AuditReport {
  const iching = computeIChingResult(scores);
  const avg = Math.round(scores.reduce((a, b) => a + b, 0) / 6);
  const playerIndex = options.playerIndex ?? avg;

  return {
    session_id: 'test_session_001',
    standard_version: 'v3.0',
    created_at: options.createdAt ?? '2026-12-25T10:00:00.000Z',
    mode: options.mode ?? 'exam',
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
      one_line_diagnosis: '测试诊断',
      summary: '测试摘要',
      player_index: playerIndex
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
    },
    behavioral_exam:
      options.selfRatedPurity !== undefined
        ? {
            duration_ms: 120000,
            self_rated_purity: options.selfRatedPurity,
            objective_avg: avg,
            calibration_gap: options.selfRatedPurity - avg,
            overconfidence_crit: options.selfRatedPurity - avg >= 25,
            trial_logs: []
          }
        : undefined
  };
}

describe('pk-share', () => {
  it('roundtrips UTF-8 Chinese nicknames & emoji cleanly without Node Buffer', () => {
    const report = makeMockReport([32, 19, 41, 86, 68, 59], {
      mode: 'exam',
      playerIndex: 51,
      selfRatedPurity: 82,
      createdAt: '2026-12-25T08:30:00Z'
    });

    const token = encodePkChallenge(report, '地球摸鱼侠🎮');
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);

    const decoded = decodePkChallenge(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.v).toBe(1);
    expect(decoded?.name).toBe('地球摸鱼侠🎮');
    expect(decoded?.scores).toEqual([32, 19, 41, 86, 68, 59]);
    expect(decoded?.player_index).toBe(51);
    expect(decoded?.mode).toBe('exam');
    expect(decoded?.self_rated_purity).toBe(82);
    expect(decoded?.created_date).toBe('2026-12-25');
    expect(decoded?.hexagram_code).toBe('000111');
    expect(decoded?.hexagram_name).toBe('天地否');
    expect(decoded?.archetype_name).toBe('盲动内卷狂');
  });

  it('extracts and decodes tokens from #vs=, ?vs=, and full URLs', () => {
    const report = makeMockReport([65, 62, 70, 48, 66, 60], { mode: 'llm', playerIndex: 69 });
    const token = encodePkChallenge(report, '阿明');

    expect(extractPkTokenFromLocation({ hash: `#vs=${token}` })).toBe(token);
    expect(extractPkTokenFromLocation({ hash: `#tab=1&vs=${encodeURIComponent(token)}` })).toBe(token);
    expect(extractPkTokenFromLocation({ search: `?vs=${token}` })).toBe(token);
    expect(extractPkTokenFromLocation({ hash: '', search: '' })).toBeNull();

    expect(decodePkChallenge(`#vs=${token}`)?.archetype_name).toBe('稳健操盘大师');
    expect(decodePkChallenge(`?vs=${token}`)?.mode).toBe('llm');
    expect(decodePkChallenge(`https://aidi1723.github.io/earth-online-npc-audit/#vs=${token}`)?.name).toBe('阿明');
  });

  it('rejects malformed tokens safely without throwing', () => {
    expect(decodePkChallenge('')).toBeNull();
    expect(decodePkChallenge('not-valid-base64!!!')).toBeNull();
    expect(decodePkChallenge('https://example.com/#other=123')).toBeNull();

    const wrongVersion = btoa(JSON.stringify({ v: 2, s: [50, 50, 50, 50, 50, 50], p: 50, m: 'e' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
    expect(decodePkChallenge(wrongVersion)).toBeNull();

    const badScores = btoa(JSON.stringify({ v: 1, s: [50, 50, 50], p: 50, m: 'e' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
    expect(decodePkChallenge(badScores)).toBeNull();
  });

  it('compares me vs friend across win, loss, tie, and sameArchetype scenarios', () => {
    const highReport = makeMockReport([70, 68, 72, 66, 70, 64], { playerIndex: 74 });
    const lowReport = makeMockReport([28, 30, 35, 22, 20, 42], { playerIndex: 30 });
    const nearReport = makeMockReport([68, 66, 70, 65, 68, 63], { playerIndex: 72 });

    const lowFriend = decodePkChallenge(encodePkChallenge(lowReport, '挂机老王'))!;
    const winCmp = compareReports(highReport, lowFriend);
    expect(winCmp.winner).toBe('me');
    expect(winCmp.indexDelta).toBe(44);
    expect(winCmp.myStrongestEdge?.index).toBe(5);
    expect(winCmp.yaoDeltas).toHaveLength(6);
    expect(winCmp.headline).toContain('挂机老王');

    const highFriend = decodePkChallenge(encodePkChallenge(highReport, '破壁大佬'))!;
    const loseCmp = compareReports(lowReport, highFriend);
    expect(loseCmp.winner).toBe('friend');
    expect(loseCmp.friendStrongestEdge?.index).toBe(5);

    const nearFriend = decodePkChallenge(encodePkChallenge(nearReport, '镜像搭子'))!;
    const tieCmp = compareReports(highReport, nearFriend);
    expect(tieCmp.winner).toBe('tie');
    expect(tieCmp.sameArchetype).toBe(true);
    expect(tieCmp.headline).toContain('镜像同频局');

    const shareText = buildPkShareableText(
      highReport,
      lowFriend,
      winCmp,
      'https://aidi1723.github.io/earth-online-npc-audit/#vs=abc'
    );
    expect(shareText).toContain('挂机老王');
    expect(shareText).toContain('https://aidi1723.github.io/earth-online-npc-audit/#vs=abc');
  });

  it('detects inner-vs-outer complementary split in roastLine', () => {
    const innerStrong = makeMockReport([72, 70, 68, 30, 32, 35], { playerIndex: 55 });
    const outerStrong = makeMockReport([35, 34, 38, 72, 70, 68], { playerIndex: 55 });
    const friend = decodePkChallenge(encodePkChallenge(outerStrong, '实干派'))!;
    const cmp = compareReports(innerStrong, friend);
    expect(cmp.winner).toBe('tie');
    expect(cmp.roastLine).toContain('你心智内核更清醒');
    expect(cmp.roastLine).toContain('实干派');
  });
});
