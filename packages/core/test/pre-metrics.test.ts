import { describe, expect, it } from 'vitest';
import { computePreMetrics, countEffectiveWords } from '../src/pre-metrics';
import type { AtomicSignal } from '../src/schema';

function makeSignal(
  id: string,
  ts: string,
  content: string,
  source_type: AtomicSignal['source_type'] = 'work_log',
  domain_tag = 'general',
  is_original = true
): AtomicSignal {
  return {
    signal_id: id,
    timestamp: ts,
    source_type,
    domain_tag,
    is_original,
    content
  };
}

describe('pre-metrics (v3.0)', () => {
  it('handles empty input cleanly', () => {
    expect(computePreMetrics([])).toEqual({
      total_signals: 0,
      total_words: 0,
      span_days: 0,
      time_entropy: 0,
      topic_time_entropy: 0,
      regularity_index: 0,
      stationarity_index: 0,
      lexical_repetition_rate: 0,
      cliche_lsm_rate: 0,
      authentic_detail_rate: 0,
      active_passive_ratio: 0.5,
      question_to_command_ratio: null,
      off_map_glitch_ratio: 0
    });
  });

  it('counts Chinese characters and English tokens for LIWC word floor', () => {
    expect(countEffectiveWords('实测 High Agency 方案 100')).toBe(7);
  });

  it('computes span_days, entropy, regularity vs stationarity, repetition, cliche/authentic, active/passive, and off-map ratio', () => {
    const stuckFsm = [
      makeSignal('s1', '2026-11-02T10:00:00Z', '今天按要求加班处理上线故障，需求和排期非常混乱，套用模板拉齐认知', 'work_log', 'work'),
      makeSignal('s2', '2026-11-09T10:00:00Z', '还是按要求加班处理上线故障，需求排期依然混乱，对齐颗粒度照常完成', 'work_log', 'work'),
      makeSignal('s3', '2026-11-16T10:00:00Z', '今天按要求加班处理上线故障，需求和排期非常混乱，赋能抓手先这样吧', 'work_log', 'work'),
      makeSignal('s4', '2026-11-23T10:00:00Z', '还是按要求加班处理上线故障，需求排期依然混乱，标准格式例行完成', 'work_log', 'work')
    ];
    const mStuck = computePreMetrics(stuckFsm);
    expect(mStuck.total_signals).toBe(4);
    expect(mStuck.total_words).toBeGreaterThan(80);
    expect(mStuck.span_days).toBe(21);
    expect(mStuck.time_entropy).toBe(0);
    expect(mStuck.regularity_index).toBe(1);
    expect(mStuck.lexical_repetition_rate).toBeGreaterThan(0.3);
    expect(mStuck.stationarity_index).toBeGreaterThan(0.6);
    expect(mStuck.cliche_lsm_rate).toBe(1);
    expect(mStuck.authentic_detail_rate).toBe(0);
    expect(mStuck.active_passive_ratio).toBe(0);
    expect(mStuck.off_map_glitch_ratio).toBe(0);

    // Highly regular BUT reflective/authentic strategist -> high regularity, much lower stationarity
    const intentional = [
      makeSignal('p1', '2026-11-02T07:00:00Z', '早上 7 点亲自复盘并推翻旧的笔记结构，原来以为分类越细越好结果阻力越大', 'diary', 'learning'),
      makeSignal('p2', '2026-11-09T07:00:00Z', '花 6 小时实测本地检索工具，主动放弃商业云端方案，代价是多了配置步骤', 'diary', 'side_project'),
      makeSignal('p3', '2026-11-16T07:00:00Z', '公开修正上周博客推导错题，矛盾在于追求简洁与边界完备之间需要权衡', 'blog_rss', 'side_project'),
      makeSignal('p4', '2026-11-23T07:00:00Z', '质疑默认工作流假设，主动退出三个无意义群聊，不认同流行模板说法', 'diary', 'life')
    ];
    const mIntentional = computePreMetrics(intentional);
    expect(mIntentional.regularity_index).toBe(1);
    expect(mIntentional.stationarity_index).toBeLessThan(0.25);
    expect(mIntentional.topic_time_entropy).toBeGreaterThan(0);
    expect(mIntentional.authentic_detail_rate).toBe(1);
    expect(mIntentional.cliche_lsm_rate).toBe(0);
    expect(mIntentional.active_passive_ratio).toBe(1);
    expect(mIntentional.off_map_glitch_ratio).toBe(1);
  });

  it('computes question_to_command_ratio for ai_chat signals', () => {
    const aiSignals: AtomicSignal[] = [
      makeSignal('a1', '2026-12-01T10:00:00Z', '为什么这个架构的边界条件会失效？帮我反驳我的假设', 'ai_chat'),
      makeSignal('a2', '2026-12-02T10:00:00Z', '请帮我评估两种设计方案的底层权衡', 'ai_chat'),
      makeSignal('a3', '2026-12-03T10:00:00Z', '帮我润色这段周会汇报邮件', 'ai_chat'),
      makeSignal('a4', '2026-12-04T10:00:00Z', '帮我翻译这段英文技术文档', 'ai_chat')
    ];
    const metrics = computePreMetrics(aiSignals);
    expect(metrics.question_to_command_ratio).toBe(0.5);
  });
});
