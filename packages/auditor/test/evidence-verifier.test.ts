import { describe, expect, it } from 'vitest';
import type { AtomicSignal, SignalStream } from '@npc-audit/core';
import {
  countVerifiedT1Evidence,
  verifyEvidenceLedger
} from '../src/evidence-verifier';
import { runAuditPipeline } from '../src/pipeline';
import { OpenAICompatibleClient, type StructuredLlmClient } from '../src/llm-client';
import { z } from 'zod';

const SAMPLE_SIGNALS: AtomicSignal[] = [
  {
    signal_id: 'sig_0001',
    timestamp: '2026-12-01T10:00:00Z',
    source_type: 'work_log',
    domain_tag: 'work',
    is_original: true,
    content: '本周连夜跟进新框架部署，虽然还没想好业务怎么用，但先跑通再说。'
  },
  {
    signal_id: 'sig_0002',
    timestamp: '2026-12-12T10:00:00Z',
    source_type: 'diary',
    domain_tag: 'side_project',
    is_original: true,
    content: '花 8 小时亲自做出一个极简检索工具并开源发布，实测比以前快两倍。'
  }
];

describe('evidence-verifier', () => {
  it('verifies exact and slightly omitted quotes, rejects fabricated IDs and misquotes', () => {
    const res = verifyEvidenceLedger(
      [
        {
          yao_index: 4,
          type: 'npc_rigid',
          tier: 'T2',
          signal_id: 'sig_0001',
          excerpt: '本周连夜跟进新框架部署，虽然还没想好业务怎么用，但先跑通再说。',
          reason: '盲目跟风执行'
        },
        {
          yao_index: 5,
          type: 'player_agency',
          tier: 'T1',
          signal_id: 'sig_0002',
          excerpt: '花 8 小时亲自做出一个极简检索工具并开源发布',
          reason: '真实代价落子'
        },
        {
          yao_index: 1,
          type: 'player_agency',
          tier: 'T1',
          signal_id: 'sig_9999',
          excerpt: '编造的不存在证据',
          reason: '假信号'
        },
        {
          yao_index: 2,
          type: 'player_agency',
          tier: 'T1',
          signal_id: 'sig_0001',
          excerpt: '我深思熟虑之后主动放弃了这个风口项目并且公开认错',
          reason: '篡改原话'
        }
      ],
      SAMPLE_SIGNALS
    );

    expect(res.verified).toHaveLength(2);
    expect(res.rejected).toHaveLength(2);
    expect(res.rejected[0]!.reason).toBe('signal_id_not_found');
    expect(res.rejected[1]!.reason).toBe('excerpt_mismatch');
    expect(res.passRate).toBe(0.5);
    expect(countVerifiedT1Evidence(res.verified)).toBe(1);
  });

  it('retries Arbiter once when LLM hallucinates quotes and enforces Guardrail 1 when zero verified T1 exist', async () => {
    let arbiterCalls = 0;
    const mockClient: StructuredLlmClient = {
      async completeJson(stage) {
        if (stage === 'profiler') {
          return {
            phase: 'stable',
            phase_reason: '常规期',
            strategic_autopilot_ids: [],
            strategic_autopilot_summary: ''
          } as never;
        }
        if (stage === 'prosecutor' || stage === 'defender') {
          return { stance_summary: 'ok', findings: [] } as never;
        }
        if (stage === 'arbiter') {
          arbiterCalls++;
          // First attempt cites a fabricated signal_id
          return {
            raw_scores: [55, 55, 55, 55, 80, 55],
            domain_slices: [{ domain: 'work', player_ratio: 50 }],
            evidence_ledger: [
              {
                yao_index: 5,
                type: 'player_agency',
                tier: 'T1',
                signal_id: 'sig_ghost',
                excerpt: '虚假的 T1 落子',
                reason: '幻觉'
              }
            ],
            rationale: 'first try'
          } as never;
        }
        if (stage === 'arbiter_retry') {
          arbiterCalls++;
          // Retry returns only a T2 npc_rigid quote (0 verified player T1!)
          return {
            raw_scores: [55, 55, 55, 55, 80, 55],
            domain_slices: [{ domain: 'work', player_ratio: 45 }],
            evidence_ledger: [
              {
                yao_index: 4,
                type: 'npc_rigid',
                tier: 'T2', // Non-T1 quote must NOT bypass Guardrail 1
                signal_id: 'sig_0001',
                excerpt: '本周连夜跟进新框架部署，虽然还没想好业务怎么用，但先跑通再说。',
                reason: '无目标盲目部署'
              }
            ],
            rationale: 'retry ok'
          } as never;
        }
        return {
          one_line_diagnosis: '测验完成',
          summary: '这是测试摘要。',
          cool_down_action: '暂停无效部署',
          wake_up_action: '明确唯一核心目标'
        } as never;
      }
    };

    const stream: SignalStream = {
      session_id: 'retry_test',
      window: { start_date: '2026-12-01', end_date: '2026-12-12', span_days: 11 },
      sources_included: ['work_log', 'diary'],
      signals: SAMPLE_SIGNALS
    };

    const report = await runAuditPipeline(stream, {
      mode: 'llm',
      llmClient: mockClient,
      scrubPii: false
    });

    expect(arbiterCalls).toBe(2);
    expect(report.evidence_ledger).toHaveLength(1);
    expect(report.meta.guardrails_triggered).toContain('ACTION_CEILING_TRIGGERED');
    expect(report.yaos[4]!.score).toBe(45);
  });

  it('falls back gracefully when upstream LLM rejects response_format with HTTP 400', async () => {
    const seenBodies: Array<Record<string, unknown>> = [];
    const mockFetcher: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      seenBodies.push(body);
      if (body.response_format) {
        return new Response('response_format is not supported', { status: 400 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '```json\n{"ok":true}\n```' } }]
        }),
        { status: 200 }
      );
    };

    const client = new OpenAICompatibleClient({
      baseUrl: 'https://example.com/v1',
      model: 'tiny-reasoning-model',
      fetcher: mockFetcher
    });

    const parsed = await client.completeJson(
      'fallback_test',
      [{ role: 'user', content: 'test' }],
      z.object({ ok: z.boolean() })
    );
    expect(parsed).toEqual({ ok: true });
    expect(seenBodies).toHaveLength(2);
    expect(seenBodies[0]!.response_format).toBeDefined();
    expect(seenBodies[1]!.response_format).toBeUndefined();
  });
});
