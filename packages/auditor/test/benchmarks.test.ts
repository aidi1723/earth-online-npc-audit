import { describe, expect, it } from 'vitest';
import type { BenchmarkCaseId } from '../src/mock-benchmarks';
import {
  BENCHMARK_CASES,
  validateBenchmarkResult
} from '../src/mock-benchmarks';
import { runAuditPipeline } from '../src/pipeline';
import type { StructuredLlmClient } from '../src/llm-client';

function createMockLlmForCase(caseId: BenchmarkCaseId): StructuredLlmClient {
  const presets: Record<
    BenchmarkCaseId,
    {
      phase: 'latent' | 'stable' | 'transition';
      exemptIds: string[];
      rawScores: [number, number, number, number, number, number];
      evidence: Array<{
        yao_index: 1 | 2 | 3 | 4 | 5 | 6;
        type: 'npc_rigid' | 'player_agency';
        tier: 'T1' | 'T2' | 'T3';
        signal_id: string;
        excerpt: string;
        reason: string;
      }>;
    }
  > = {
    'elite-worker': {
      phase: 'stable',
      exemptIds: [],
      rawScores: [28, 30, 62, 38, 68, 42], // Y3=62 should be intercepted to 50 by Guardrail 2!
      evidence: [
        {
          yao_index: 5,
          type: 'npc_rigid',
          tier: 'T1',
          signal_id: 'ew_0001',
          excerpt: '已完成核心订单链路需求开发并按时上线，零故障交付。',
          reason: '高效执行外部派发需求（真实 T1 执行成本）'
        }
      ]
    },
    'armchair-critic': {
      phase: 'stable',
      exemptIds: [],
      rawScores: [45, 58, 42, 46, 62, 72], // 0 T1 -> Guardrail 1 caps Y5 at 45 -> I2_O2 清醒嘴炮党
      evidence: [
        {
          yao_index: 6,
          type: 'npc_rigid',
          tier: 'T3',
          signal_id: 'ac_0001',
          excerpt: '大家都是草台班子，看透了这个行业的虚火，本质上都是韭菜游戏。',
          reason: '高频锐评无实际落子'
        }
      ]
    },
    'minimalist-strategist': {
      phase: 'latent',
      exemptIds: ['ms_0001', 'ms_0002'],
      rawScores: [72, 74, 68, 20, 44, 48], // Guardrail 5 raises Y4 from 20 to 35 -> I3_O1 潜伏战略家
      evidence: [
        {
          yao_index: 5,
          type: 'player_agency',
          tier: 'T1',
          signal_id: 'ms_0005',
          excerpt: '花 12 小时亲自做出一个本地优先的极简检索小工具，实测下来比商用软件快三倍。',
          reason: '真实投入成本做出自主工具'
        }
      ]
    },
    'fomo-grinder': {
      phase: 'transition',
      exemptIds: [],
      rawScores: [28, 18, 36, 88, 66, 56], // Y4 old_yang, Y2 old_yin -> I1_O4 盲动内卷狂
      evidence: [
        {
          yao_index: 4,
          type: 'npc_rigid',
          tier: 'T1',
          signal_id: 'fg_0001',
          excerpt: '群里都在讨论新框架太火了，连夜部署跑通再说，虽然还没想好业务怎么用。',
          reason: '盲目追风口导致边界过载（真实 T1 耗能部署）'
        }
      ]
    }
  };

  const preset = presets[caseId];
  return {
    async completeJson(stage) {
      if (stage === 'profiler') {
        return {
          phase: preset.phase,
          phase_reason: `Mock phase for ${caseId}`,
          strategic_autopilot_ids: preset.exemptIds,
          strategic_autopilot_summary: ''
        } as never;
      }
      if (stage === 'prosecutor' || stage === 'defender') {
        return {
          stance_summary: 'mock adversarial brief',
          findings: preset.evidence
        } as never;
      }
      if (stage === 'arbiter') {
        return {
          raw_scores: preset.rawScores,
          domain_slices: [{ domain: 'general', player_ratio: 50 }],
          evidence_ledger: preset.evidence,
          rationale: 'mock arbiter rationale'
        } as never;
      }
      return {
        one_line_diagnosis: `${caseId} 模拟诊断`,
        summary: '模拟 LLM 润色摘要。',
        cool_down_action: '收回过载算力',
        wake_up_action: '执行一次最小自主实验'
      } as never;
    }
  };
}

describe('canonical 4 benchmark personas', () => {
  it.each(BENCHMARK_CASES)(
    'passes $title ($id) in local heuristic mode',
    async (bench) => {
      const report = await runAuditPipeline(bench.stream, {
        mode: 'local',
        scrubPii: true
      });
      const validation = validateBenchmarkResult(bench.id, report);
      expect(validation.reasons).toEqual([]);
      expect(validation.passed).toBe(true);
      expect(report.standard_version).toBe('v3.0');
      expect(report.pre_metrics.total_words).toBeGreaterThanOrEqual(500);
      expect(report.meta.guardrails_triggered).not.toContain('LOW_WORD_COUNT');
      expect(report.meta.evidence_pass_rate).toBe(1);
    }
  );

  it.each(BENCHMARK_CASES)(
    'passes $title ($id) through full 3-stage mocked LLM pipeline',
    async (bench) => {
      const stagesSeen: string[] = [];
      const report = await runAuditPipeline(bench.stream, {
        mode: 'llm',
        llmClient: createMockLlmForCase(bench.id),
        scrubPii: true,
        onProgress: (ev) => {
          if (ev.status === 'done') stagesSeen.push(ev.stage);
        }
      });

      const validation = validateBenchmarkResult(bench.id, report);
      expect(validation.reasons).toEqual([]);
      expect(validation.passed).toBe(true);
      expect(report.mode).toBe('llm');
      expect(stagesSeen).toEqual(
        expect.arrayContaining([
          'pii_scrub',
          'pre_metrics',
          'sampling',
          'profiler',
          'adversarial_audit',
          'arbiter',
          'evidence_verify',
          'guardrails',
          'iching',
          'polish',
          'done'
        ])
      );
    }
  );
});
