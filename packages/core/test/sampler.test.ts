import { describe, expect, it } from 'vitest';
import { sampleSignals } from '../src/sampler';
import type { AtomicSignal } from '../src/schema';

describe('sampler', () => {
  it('returns all signals untouched when within limits', () => {
    const signals: AtomicSignal[] = Array.from({ length: 5 }, (_, i) => ({
      signal_id: `s_${i}`,
      timestamp: `2026-12-0${i + 1}T10:00:00Z`,
      source_type: 'work_log',
      domain_tag: 'work',
      is_original: true,
      content: `记录 ${i}`
    }));
    const res = sampleSignals(signals, { maxSignals: 150, maxChars: 30000 });
    expect(res.wasSampled).toBe(false);
    expect(res.signals).toHaveLength(5);
  });

  it('performs 3-segment stratified sampling and retains pivot signals', () => {
    const startMs = Date.parse('2026-11-01T10:00:00Z');
    const signals: AtomicSignal[] = Array.from({ length: 180 }, (_, i) => ({
      signal_id: `s_${String(i).padStart(3, '0')}`,
      timestamp: new Date(startMs + i * 4 * 3_600_000).toISOString(),
      source_type: 'diary',
      domain_tag: 'life',
      is_original: true,
      content:
        i === 90
          ? '但是今天我彻底推翻了旧方案，放弃了原来的套路，重做了一个全新的实验并发现关键盲区！'.repeat(2)
          : `常规打卡记录第 ${i} 条`
    }));

    const res = sampleSignals(signals, { maxSignals: 30, maxChars: 30000 });
    expect(res.wasSampled).toBe(true);
    expect(res.signals).toHaveLength(30);
    expect(res.segmentCounts[0]).toBeGreaterThan(0);
    expect(res.segmentCounts[1]).toBeGreaterThan(0);
    expect(res.segmentCounts[2]).toBeGreaterThan(0);
    expect(res.signals.some((s) => s.signal_id === 's_090')).toBe(true);
  });
});
