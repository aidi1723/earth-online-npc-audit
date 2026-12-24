import { parseWallClockTimestamp } from './pre-metrics';
import type { AtomicSignal } from './schema';

export interface SamplingOptions {
  maxSignals?: number;
  maxChars?: number;
}

export interface SamplingResult {
  signals: AtomicSignal[];
  wasSampled: boolean;
  totalBefore: number;
  totalCharsBefore: number;
  totalCharsAfter: number;
  segmentCounts: [number, number, number];
}

const DEFAULT_MAX_SIGNALS = 150;
const DEFAULT_MAX_CHARS = 30_000;

const PIVOT_WORDS = [
  '但是', '推翻', '重做', '放弃', '发现', '复盘', '踩坑', '拆解',
  '砍掉', '修正', '停止', '然而', '转折', '反思', '质疑', '醒悟',
  '重构', '暂停', '取消', 'pivot', 'rebuild', 'abandon', 'mistake'
];

function scoreSignalPriority(signal: AtomicSignal): number {
  let score = 0;
  const text = signal.content;
  const lower = text.toLowerCase();

  for (const kw of PIVOT_WORDS) {
    if (lower.includes(kw)) {
      score += 3;
    }
  }

  if (text.length >= 120) {
    score += 3;
  } else if (text.length >= 60) {
    score += 1;
  }

  if (signal.is_original) {
    score += 1.5;
  }

  const clock = parseWallClockTimestamp(signal.timestamp);
  if (clock) {
    const isWeekend = clock.dayOfWeek === 0 || clock.dayOfWeek === 6;
    const isOffHours = clock.hour < 8 || clock.hour >= 20;
    if (isWeekend) score += 2;
    if (isOffHours) score += 1.5;
  }

  return score;
}

/**
 * Three-segment stratified sampling preserving early/middle/late evolution
 * and prioritizing high-signal entries (pivots, long reflections, off-hours).
 */
export function sampleSignals(
  signals: AtomicSignal[],
  opts: SamplingOptions = {}
): SamplingResult {
  const maxSignals = opts.maxSignals ?? DEFAULT_MAX_SIGNALS;
  const maxChars = opts.maxChars ?? DEFAULT_MAX_CHARS;

  const totalCharsBefore = signals.reduce((sum, s) => sum + s.content.length, 0);

  if (signals.length <= maxSignals && totalCharsBefore <= maxChars) {
    const n = signals.length;
    const third = Math.ceil(n / 3);
    const seg0 = Math.min(n, third);
    const seg1 = Math.max(0, Math.min(n - seg0, third));
    const seg2 = Math.max(0, n - seg0 - seg1);
    return {
      signals: [...signals],
      wasSampled: false,
      totalBefore: n,
      totalCharsBefore,
      totalCharsAfter: totalCharsBefore,
      segmentCounts: [seg0, seg1, seg2]
    };
  }

  const withTime = signals.map((signal, idx) => {
    const clock = parseWallClockTimestamp(signal.timestamp);
    return {
      signal,
      idx,
      ms: clock ? clock.ms : idx,
      priority: scoreSignalPriority(signal)
    };
  });

  withTime.sort((a, b) => a.ms - b.ms || a.idx - b.idx);

  const minMs = withTime[0]!.ms;
  const maxMs = withTime[withTime.length - 1]!.ms;
  const range = maxMs - minMs;

  const segments: [typeof withTime, typeof withTime, typeof withTime] = [[], [], []];
  if (range > 0) {
    const t1 = minMs + range / 3;
    const t2 = minMs + (range * 2) / 3;
    for (const item of withTime) {
      if (item.ms < t1) segments[0].push(item);
      else if (item.ms < t2) segments[1].push(item);
      else segments[2].push(item);
    }
  } else {
    const segSize = Math.ceil(withTime.length / 3);
    segments[0] = withTime.slice(0, segSize);
    segments[1] = withTime.slice(segSize, segSize * 2);
    segments[2] = withTime.slice(segSize * 2);
  }

  // Sort each segment by priority descending so we retain highest-value signals first
  const rankedSegments = segments.map((seg) =>
    [...seg].sort((a, b) => b.priority - a.priority || b.signal.content.length - a.signal.content.length)
  );

  const selectedIds = new Set<string>();
  const selected: typeof withTime = [];
  const segmentCounts: [number, number, number] = [0, 0, 0];
  let charBudget = 0;

  // Target per-segment signal quota (redistribute leftover automatically in round-robin)
  const cursors = [0, 0, 0];
  let madeProgress = true;
  while (selected.length < maxSignals && madeProgress) {
    madeProgress = false;
    for (let s = 0; s < 3; s++) {
      if (selected.length >= maxSignals) break;
      const list = rankedSegments[s]!;
      while (cursors[s]! < list.length) {
        const candidate = list[cursors[s]!]!;
        cursors[s] = cursors[s]! + 1;
        if (selectedIds.has(candidate.signal.signal_id)) continue;
        const len = candidate.signal.content.length;
        // Always allow at least 1 signal per segment if empty, otherwise honor char budget
        if (charBudget + len > maxChars && selected.length >= 3) {
          continue;
        }
        selectedIds.add(candidate.signal.signal_id);
        selected.push(candidate);
        segmentCounts[s] = (segmentCounts[s] ?? 0) + 1;
        charBudget += len;
        madeProgress = true;
        break;
      }
    }
  }

  selected.sort((a, b) => a.ms - b.ms || a.idx - b.idx);
  const totalCharsAfter = selected.reduce((sum, item) => sum + item.signal.content.length, 0);

  return {
    signals: selected.map((item) => item.signal),
    wasSampled: true,
    totalBefore: signals.length,
    totalCharsBefore,
    totalCharsAfter,
    segmentCounts
  };
}
