import type { AtomicSignal, SourceType } from '@npc-audit/core';
import {
  formatSignalId,
  inferDomainTag,
  normalizeTimestamp,
  type AdapterResult
} from './types';

export interface MarkdownLogOptions {
  sourceType?: Extract<SourceType, 'work_log' | 'diary'>;
  fallbackDate?: string;
  idPrefix?: string;
}

const HEADING_DATE_RE = /^(?:#{1,4}\s*|[-*]\s*|\*\*)?\[?(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)\]?/;
const PITFALL_MARKER_RE = /(未完成|延期|踩坑|复盘|推翻|重做|放弃|卡住|失误|问题|反思|教训|阻塞)/;

/**
 * Parse work logs / diaries in Markdown or plain text.
 * Splits by date headings or horizontal dividers; falls back to paragraphs when undated.
 */
export function parseMarkdownLog(
  text: string,
  options: MarkdownLogOptions = {}
): AdapterResult {
  const sourceType = options.sourceType ?? 'work_log';
  const idPrefix = options.idPrefix ?? 'sig';
  const baseDate = options.fallbackDate ?? new Date().toISOString();
  const baseMs = Date.parse(baseDate) || Date.now();
  const warnings: string[] = [];

  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return {
      signals: [],
      droppedCount: 0,
      warnings: ['输入内容为空'],
      stats: { rawCount: 0, keptCount: 0, filteredNoiseCount: 0, repostCount: 0 }
    };
  }

  interface RawChunk {
    dateRaw?: string;
    content: string;
  }

  const lines = normalized.split('\n');
  const chunks: RawChunk[] = [];
  let currentDate: string | undefined;
  let buffer: string[] = [];
  let foundAnyDate = false;

  const flush = () => {
    const body = buffer.join('\n').trim();
    if (body) {
      chunks.push({ dateRaw: currentDate, content: body });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^---+$/.test(trimmed)) {
      flush();
      continue;
    }

    const headingMatch = HEADING_DATE_RE.exec(trimmed);
    if (headingMatch && (trimmed.startsWith('#') || trimmed.length < 40 || trimmed.startsWith('['))) {
      flush();
      currentDate = headingMatch[1]!;
      foundAnyDate = true;
      const remainder = trimmed.slice(headingMatch[0].length).replace(/^[\s\-—:：#\]*]+/, '').trim();
      if (remainder) {
        buffer.push(remainder);
      }
      continue;
    }

    // Inline dated entry like "- 2026-12-03：完成xxx"
    if (headingMatch && /^[-*]\s+/.test(trimmed)) {
      flush();
      currentDate = headingMatch[1]!;
      foundAnyDate = true;
      const remainder = trimmed.slice(headingMatch[0].length).replace(/^[\s\-—:：]+/, '').trim();
      if (remainder) {
        buffer.push(remainder);
      }
      continue;
    }

    buffer.push(line);
  }
  flush();

  // If no date headings found and only 1 chunk, split by blank lines into paragraphs
  let finalChunks = chunks;
  if (!foundAnyDate) {
    warnings.push('未检测到明确日期标题，已按段落顺序生成参考时间戳（跨度指标仅供参考）');
    if (chunks.length <= 1) {
      finalChunks = normalized
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((content) => ({ content }));
    }
  }

  const signals: AtomicSignal[] = [];
  let droppedCount = 0;

  finalChunks.forEach((chunk, idx) => {
    const cleaned = chunk.content.replace(/^[-*]\s+/gm, '').trim();
    if (cleaned.length < 6) {
      droppedCount++;
      return;
    }

    // Preserve paragraphs with pitfall/delay/unfinished markers even if short
    const isPitfall = PITFALL_MARKER_RE.test(cleaned);
    const fallbackIso = new Date(baseMs - (finalChunks.length - 1 - idx) * 86_400_000).toISOString();
    const timestamp = normalizeTimestamp(chunk.dateRaw, fallbackIso);

    signals.push({
      signal_id: formatSignalId(idPrefix, signals.length + 1),
      timestamp,
      source_type: sourceType,
      domain_tag: inferDomainTag(cleaned, sourceType),
      is_original: true,
      content: cleaned,
      context_hint: isPitfall
        ? '包含未完成/延期/踩坑/复盘线索'
        : sourceType === 'diary'
          ? '日记/个人记录段落'
          : '工作周报/日志段落'
    });
  });

  return {
    signals,
    droppedCount,
    warnings,
    stats: {
      rawCount: finalChunks.length,
      keptCount: signals.length,
      filteredNoiseCount: droppedCount,
      repostCount: 0
    }
  };
}
