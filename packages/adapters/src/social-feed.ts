import type { AtomicSignal } from '@npc-audit/core';
import {
  formatSignalId,
  inferDomainTag,
  normalizeTimestamp,
  type AdapterResult
} from './types';

export interface SocialFeedOptions {
  idPrefix?: string;
  fallbackDate?: string;
}

const PURE_REPOST_RE = /^(RT\s*@|转发微博|转发[:：]?$|Repost[:：]?$|转[:：]?$)/i;

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i]!;
    const next = csv[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function detectRepost(content: string, flagValue?: unknown): boolean {
  if (flagValue === true || flagValue === 'true' || flagValue === '1' || flagValue === 'repost') {
    return true;
  }
  if (flagValue === false || flagValue === 'false' || flagValue === '0' || flagValue === 'original') {
    return false;
  }
  const trimmed = content.trim();
  if (PURE_REPOST_RE.test(trimmed)) return true;
  if (/^\[转发\]|^【转发】/.test(trimmed)) return true;
  if (/\/\/@/.test(trimmed) && trimmed.split('//@')[0]!.trim().length < 6) return true;
  return false;
}

/**
 * Parse social feed exports (CSV, JSON array, or pasted text stream).
 */
export function parseSocialFeed(
  input: string,
  options: SocialFeedOptions = {}
): AdapterResult {
  const idPrefix = options.idPrefix ?? 'sig';
  const baseDate = options.fallbackDate ?? new Date().toISOString();
  const baseMs = Date.parse(baseDate) || Date.now();
  const trimmed = input.trim();
  const warnings: string[] = [];

  if (!trimmed) {
    return {
      signals: [],
      droppedCount: 0,
      warnings: ['输入内容为空'],
      stats: { rawCount: 0, keptCount: 0, filteredNoiseCount: 0, repostCount: 0 }
    };
  }

  interface RawPost {
    timestamp?: string | number;
    content: string;
    isRepost: boolean;
  }

  const posts: RawPost[] = [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const content = String(rec.content ?? rec.text ?? rec.body ?? '').trim();
        if (!content) continue;
        const ts =
          typeof rec.timestamp === 'string' || typeof rec.timestamp === 'number'
            ? rec.timestamp
            : typeof rec.created_at === 'string' || typeof rec.created_at === 'number'
              ? rec.created_at
              : typeof rec.date === 'string'
                ? rec.date
                : undefined;
        const repostFlag =
          rec.is_repost ?? (rec.is_original !== undefined ? !rec.is_original : rec.type);
        posts.push({
          timestamp: ts,
          content,
          isRepost: detectRepost(content, repostFlag)
        });
      }
    } catch {
      warnings.push('JSON 解析失败，已回退为纯文本动态流');
    }
  } else {
    const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? '';
    const looksLikeCsv = firstLine.includes(',') && /(content|text|body|date|time|repost|original|内容|时间|转发)/i.test(firstLine);

    if (looksLikeCsv) {
      const rows = parseCsvRows(trimmed);
      const header = (rows[0] ?? []).map((h) => h.toLowerCase());
      const contentIdx = header.findIndex((h) => /content|text|body|内容|正文/.test(h));
      const timeIdx = header.findIndex((h) => /time|date|created|时间|日期/.test(h));
      const repostIdx = header.findIndex((h) => /repost|retweet|转发|type/.test(h));
      const originalIdx = header.findIndex((h) => /original|原创/.test(h));

      for (let r = 1; r < rows.length; r++) {
        const cols = rows[r]!;
        const content = (cols[contentIdx >= 0 ? contentIdx : cols.length - 1] ?? '').trim();
        if (!content) continue;
        const ts = timeIdx >= 0 ? cols[timeIdx] : undefined;
        let flag: unknown;
        if (repostIdx >= 0) flag = cols[repostIdx];
        else if (originalIdx >= 0) {
          const origVal = (cols[originalIdx] ?? '').toLowerCase();
          flag = origVal === 'false' || origVal === '0' || origVal === '否';
        }
        posts.push({
          timestamp: ts,
          content,
          isRepost: detectRepost(content, flag)
        });
      }
    } else {
      const lines = trimmed
        .split(/\n{2,}|\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 4);
      for (const line of lines) {
        const datePrefix = /^(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?)\s*[:：\-—]?\s*(.+)$/.exec(line);
        const ts = datePrefix ? datePrefix[1] : undefined;
        const content = (datePrefix ? datePrefix[2]! : line).trim();
        posts.push({
          timestamp: ts,
          content,
          isRepost: detectRepost(content)
        });
      }
    }
  }

  const signals: AtomicSignal[] = [];
  let repostCount = 0;
  let filteredNoiseCount = 0;

  posts.forEach((post, idx) => {
    if (post.content.length < 4) {
      filteredNoiseCount++;
      return;
    }
    if (post.isRepost) repostCount++;

    const fallbackIso = new Date(baseMs - (posts.length - 1 - idx) * 86_400_000).toISOString();
    const timestamp = normalizeTimestamp(post.timestamp, fallbackIso);

    signals.push({
      signal_id: formatSignalId(idPrefix, signals.length + 1),
      timestamp,
      source_type: 'social_feed',
      domain_tag: inferDomainTag(post.content, 'social_feed'),
      is_original: !post.isRepost,
      content: post.content,
      context_hint: post.isRepost ? '纯转发（高权重 T3 候选）' : '原创动态'
    });
  });

  return {
    signals,
    droppedCount: filteredNoiseCount,
    warnings,
    stats: {
      rawCount: posts.length,
      keptCount: signals.length,
      filteredNoiseCount,
      repostCount
    }
  };
}
