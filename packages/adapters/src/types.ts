import {
  computePreMetrics,
  type AtomicSignal,
  type SignalStream,
  type SourceType
} from '@npc-audit/core';

export interface AdapterResult {
  signals: AtomicSignal[];
  droppedCount: number;
  warnings: string[];
  stats: {
    rawCount: number;
    keptCount: number;
    filteredNoiseCount: number;
    repostCount: number;
    instructionDensity?: number;
  };
}

export function formatSignalId(prefix: string, index: number): string {
  return `${prefix}_${String(index).padStart(4, '0')}`;
}

export function inferDomainTag(text: string, sourceType: SourceType): string {
  const lower = text.toLowerCase();
  if (/(副业|开源|个人项目|独立开发|side project|indie|自己做|业余|周末项目|小工具|demo|mvp)/i.test(lower)) {
    return 'side_project';
  }
  if (/(kpi|okr|周报|汇报|上线|需求|排期|老板|同事|会议|复盘会|客户|季度|绩效|加班|部署|发版|sprint|pr|mr)/i.test(lower)) {
    return 'work';
  }
  if (/(阅读|论文|课程|学习|读书|笔记|原理|算法|架构|英语|书摘|研究)/.test(lower)) {
    return 'learning';
  }
  if (/(健身|跑步|睡眠|体检|父母|家人|朋友|旅行|电影|做饭|早起|冥想|情绪|休息|饮食)/.test(lower)) {
    return 'life';
  }
  if (sourceType === 'work_log') return 'work';
  if (sourceType === 'blog_rss') return 'side_project';
  if (sourceType === 'diary') return 'life';
  return 'general';
}

export function normalizeTimestamp(raw: string | number | Date | undefined, fallbackIso: string): string {
  if (raw === undefined || raw === null || raw === '') return fallbackIso;

  if (typeof raw === 'number') {
    // Handle Unix seconds vs milliseconds
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? fallbackIso : d.toISOString();
  }

  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? fallbackIso : raw.toISOString();
  }

  const trimmed = String(raw).trim();
  if (!trimmed) return fallbackIso;

  // Match Chinese date format like 2026年12月5日 21:14
  const zhMatch = /^(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/.exec(trimmed);
  if (zhMatch) {
    const y = zhMatch[1]!;
    const m = zhMatch[2]!.padStart(2, '0');
    const d = zhMatch[3]!.padStart(2, '0');
    const hh = (zhMatch[4] ?? '12').padStart(2, '0');
    const mm = (zhMatch[5] ?? '00').padStart(2, '0');
    const ss = (zhMatch[6] ?? '00').padStart(2, '0');
    return `${y}-${m}-${d}T${hh}:${mm}:${ss}Z`;
  }

  // Match YYYY/MM/DD or YYYY-MM-DD or YYYY.MM.DD
  const ymdMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(trimmed);
  if (ymdMatch) {
    const y = ymdMatch[1]!;
    const m = ymdMatch[2]!.padStart(2, '0');
    const d = ymdMatch[3]!.padStart(2, '0');
    const hh = (ymdMatch[4] ?? '12').padStart(2, '0');
    const mm = (ymdMatch[5] ?? '00').padStart(2, '0');
    const ss = (ymdMatch[6] ?? '00').padStart(2, '0');
    const tz = ymdMatch[7] ?? 'Z';
    return `${y}-${m}-${d}T${hh}:${mm}:${ss}${tz}`;
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }
  return fallbackIso;
}

const PURE_NOISE_AI_PATTERNS: RegExp[] = [
  /^(好的|谢谢|收到|继续|再来|换一个|ok|thanks|continue|yes|no)[。.!！?？]*$/i,
  /^(帮我)?(翻译(成|为)?(英文|中文|英语|日语|汉语)?|translate(\s+to\s+\w+)?)[:：\s]*$/i,
  /^(帮我)?(改(一下)?错别字|检查错别字|校对|fix typos?|proofread)[:：\s]*$/i
];

export function isTrivialAiNoise(text: string): boolean {
  const cleaned = text.trim();
  if (cleaned.length < 5) return true;
  if (PURE_NOISE_AI_PATTERNS.some((re) => re.test(cleaned))) return true;
  // Pure short translation request with no substantive user reasoning
  if (/^(请|帮我)?翻译(成|为)(英文|中文|英语|日语)[:：]/.test(cleaned) && cleaned.length < 80) {
    return true;
  }
  if (/^(请|帮我)?(修正|改)错别字[:：]/.test(cleaned) && cleaned.length < 80) {
    return true;
  }
  return false;
}

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<pre[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<code[\s\S]*?<\/code>/gi, ' ')
    .replace(/<\/?(p|div|br|li|h[1-6]|blockquote|tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(Number(code)))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function summarizeHint(text: string, maxLen = 72): string {
  const single = text.replace(/\s+/g, ' ').trim();
  if (single.length <= maxLen) return single;
  return `${single.slice(0, maxLen)}…`;
}

export function buildSignalStream(
  signals: AtomicSignal[],
  sessionId?: string
): SignalStream {
  const sorted = [...signals].sort((a, b) => {
    const ta = Date.parse(a.timestamp);
    const tb = Date.parse(b.timestamp);
    if (Number.isNaN(ta) || Number.isNaN(tb)) return a.signal_id.localeCompare(b.signal_id);
    return ta - tb;
  });

  const sourcesSet = new Set<SourceType>();
  for (const s of sorted) {
    sourcesSet.add(s.source_type);
  }

  const metrics = computePreMetrics(sorted);
  const firstDate = sorted[0]?.timestamp.slice(0, 10) ?? new Date().toISOString().slice(0, 10);
  const lastDate = sorted[sorted.length - 1]?.timestamp.slice(0, 10) ?? firstDate;

  const generatedId =
    sessionId ??
    `audit_${lastDate.replace(/-/g, '')}_${Math.random().toString(36).slice(2, 6)}`;

  return {
    session_id: generatedId,
    window: {
      start_date: firstDate,
      end_date: lastDate,
      span_days: metrics.span_days
    },
    sources_included: [...sourcesSet],
    signals: sorted
  };
}
