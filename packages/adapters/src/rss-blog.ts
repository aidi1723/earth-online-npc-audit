import type { AtomicSignal } from '@npc-audit/core';
import {
  formatSignalId,
  inferDomainTag,
  normalizeTimestamp,
  stripHtml,
  summarizeHint,
  type AdapterResult
} from './types';

export interface RssBlogOptions {
  idPrefix?: string;
  fallbackDate?: string;
}

const REPOST_MARKER_RE = /(\[转\]|【转】|^转载[:：\s]|原文链接[:：]|本文转自)/;

function unwrapCdata(raw: string): string {
  return raw.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1').trim();
}

function getTagContent(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const match = re.exec(block);
    if (match && match[1] !== undefined) {
      return unwrapCdata(match[1]);
    }
  }
  return '';
}

function extractCoreParagraphs(text: string): string {
  // Remove markdown fenced code blocks
  const noCode = text.replace(/```[\s\S]*?```/g, ' ').replace(/~~~[\s\S]*?~~~/g, ' ');
  const paragraphs = noCode
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 12);

  if (paragraphs.length === 0) return noCode.trim();

  // Prioritize reflection / viewpoint paragraphs if the post is very long
  const core = paragraphs.filter((p) =>
    /(我|认为|发现|复盘|踩坑|思考|总结|教训|推翻|观点|结论|本质|但是|然而|其实|经验)/.test(p)
  );
  const picked = core.length > 0 ? core.slice(0, 4) : paragraphs.slice(0, 3);
  return picked.join('\n\n').slice(0, 1200);
}

/**
 * Pure-JS RSS 2.0 & Atom XML parser (works identically in Browser and Node).
 */
export function parseRssXml(xml: string, options: RssBlogOptions = {}): AdapterResult {
  const idPrefix = options.idPrefix ?? 'sig';
  const baseDate = options.fallbackDate ?? new Date().toISOString();
  const baseMs = Date.parse(baseDate) || Date.now();
  const warnings: string[] = [];

  const itemBlocks = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? [];
  const entryBlocks = xml.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi) ?? [];
  const blocks = itemBlocks.length > 0 ? itemBlocks : entryBlocks;

  if (blocks.length === 0) {
    return {
      signals: [],
      droppedCount: 0,
      warnings: ['未在 XML 中识别到 RSS <item> 或 Atom <entry> 条目'],
      stats: { rawCount: 0, keptCount: 0, filteredNoiseCount: 0, repostCount: 0 }
    };
  }

  const signals: AtomicSignal[] = [];
  let repostCount = 0;
  let filteredNoiseCount = 0;

  blocks.forEach((block, idx) => {
    const title = stripHtml(getTagContent(block, ['title']));
    const rawBody =
      getTagContent(block, ['content:encoded', 'content', 'description', 'summary']) || '';
    const dateRaw = getTagContent(block, ['pubDate', 'published', 'updated', 'dc:date']);

    const plainBody = stripHtml(rawBody);
    const combinedHead = `${title}\n${plainBody.slice(0, 160)}`;
    if (REPOST_MARKER_RE.test(combinedHead)) {
      repostCount++;
      return;
    }

    const extracted = extractCoreParagraphs(plainBody);
    const content = title ? (extracted ? `${title}\n${extracted}` : title) : extracted;
    if (content.trim().length < 12) {
      filteredNoiseCount++;
      return;
    }

    const fallbackIso = new Date(baseMs - (blocks.length - 1 - idx) * 2 * 86_400_000).toISOString();
    const timestamp = normalizeTimestamp(dateRaw, fallbackIso);

    signals.push({
      signal_id: formatSignalId(idPrefix, signals.length + 1),
      timestamp,
      source_type: 'blog_rss',
      domain_tag: inferDomainTag(content, 'blog_rss'),
      is_original: true,
      content: content.trim(),
      context_hint: title ? `原创博客「${summarizeHint(title, 28)}」` : '原创博客文章'
    });
  });

  if (repostCount > 0) {
    warnings.push(`已自动剔除 ${repostCount} 篇转载标记文章`);
  }

  return {
    signals,
    droppedCount: repostCount + filteredNoiseCount,
    warnings,
    stats: {
      rawCount: blocks.length,
      keptCount: signals.length,
      filteredNoiseCount,
      repostCount
    }
  };
}

export async function fetchRssBlog(
  url: string,
  options: RssBlogOptions & { fetcher?: typeof fetch; proxyUrl?: string } = {}
): Promise<AdapterResult> {
  const fetcher = options.fetcher ?? fetch;
  const targetUrl = options.proxyUrl
    ? `${options.proxyUrl}?url=${encodeURIComponent(url)}`
    : url;

  const res = await fetcher(targetUrl);
  if (!res.ok) {
    throw new Error(`RSS 抓取失败（HTTP ${res.status}）: ${url}`);
  }
  const xml = await res.text();
  return parseRssXml(xml, options);
}
