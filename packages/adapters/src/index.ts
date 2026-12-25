import { SignalStreamSchema, type AtomicSignal, type SignalStream } from '@npc-audit/core';
import { parseAiChatExport } from './ai-chat-export';
import { parseMarkdownLog } from './markdown-log';
import { parseRssXml } from './rss-blog';
import { parseSocialFeed } from './social-feed';
import { buildSignalStream, formatSignalId, type AdapterResult } from './types';

export * from './types';
export * from './markdown-log';
export * from './ai-chat-export';
export * from './rss-blog';
export * from './social-feed';
export * from './github-activity';

export interface AutoParseInputOptions {
  filename?: string;
  content: string;
  idPrefix?: string;
}

export interface AutoParseResult extends AdapterResult {
  detectedAdapter: 'signal_stream' | 'ai_chat' | 'rss_blog' | 'social_feed' | 'markdown_log';
  stream: SignalStream;
}

/**
 * Automatically route raw file/pasted content to the matching adapter and
 * return a normalized SignalStream.
 */
export function autoParseInput(options: AutoParseInputOptions): AutoParseResult {
  const filename = (options.filename ?? '').toLowerCase();
  const content = options.content.trim();
  const idPrefix = options.idPrefix ?? 'sig';

  // 1. Check already-normalized SignalStream JSON
  if (filename.endsWith('.json') || content.startsWith('{')) {
    try {
      const parsed = JSON.parse(content) as unknown;
      const check = SignalStreamSchema.safeParse(parsed);
      if (check.success) {
        const signals = check.data.signals.map((s, idx) => ({
          ...s,
          signal_id: s.signal_id || formatSignalId(idPrefix, idx + 1)
        }));
        return {
          detectedAdapter: 'signal_stream',
          signals,
          droppedCount: 0,
          warnings: [],
          stats: {
            rawCount: signals.length,
            keptCount: signals.length,
            filteredNoiseCount: 0,
            repostCount: signals.filter((s) => !s.is_original).length
          },
          stream: buildSignalStream(signals, check.data.session_id)
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. RSS / Atom XML
  if (
    filename.endsWith('.xml') ||
    filename.endsWith('.rss') ||
    filename.endsWith('.atom') ||
    /<(rss|feed)(\s|>)/i.test(content.slice(0, 300))
  ) {
    const res = parseRssXml(content, { idPrefix });
    return {
      detectedAdapter: 'rss_blog',
      ...res,
      stream: buildSignalStream(res.signals)
    };
  }

  // 3. CSV social feed
  if (filename.endsWith('.csv')) {
    const res = parseSocialFeed(content, { idPrefix });
    return {
      detectedAdapter: 'social_feed',
      ...res,
      stream: buildSignalStream(res.signals)
    };
  }

  // 4. JSON AI chat vs social JSON
  if (filename.endsWith('.json') || content.startsWith('[') || content.startsWith('{')) {
    try {
      const parsed = JSON.parse(content) as unknown;
      const first = Array.isArray(parsed) ? parsed[0] : parsed;
      const isAiShape =
        first &&
        typeof first === 'object' &&
        ('mapping' in first ||
          'chat_messages' in first ||
          'conversations' in first ||
          'messages' in first ||
          'role' in first ||
          'sender' in first);
      if (isAiShape) {
        const res = parseAiChatExport(content, { idPrefix });
        return {
          detectedAdapter: 'ai_chat',
          ...res,
          stream: buildSignalStream(res.signals)
        };
      }
      const res = parseSocialFeed(content, { idPrefix });
      return {
        detectedAdapter: 'social_feed',
        ...res,
        stream: buildSignalStream(res.signals)
      };
    } catch {
      // fall through to text heuristics
    }
  }

  // 5. Markdown AI chat transcript detection
  if (/^(User|Human|Assistant|ChatGPT|Claude)\s*(\([^)]*\))?\s*[:：]/im.test(content)) {
    const res = parseAiChatExport(content, { idPrefix });
    return {
      detectedAdapter: 'ai_chat',
      ...res,
      stream: buildSignalStream(res.signals)
    };
  }

  // 6. Default: Markdown / plain text work log or diary
  const isDiary = /diary|日记|随笔|生活/.test(filename);
  const res = parseMarkdownLog(content, {
    sourceType: isDiary ? 'diary' : 'work_log',
    idPrefix
  });
  return {
    detectedAdapter: 'markdown_log',
    ...res,
    stream: buildSignalStream(res.signals)
  };
}

/**
 * Merge multiple AdapterResults into a single SignalStream with unique sequential IDs.
 */
export function mergeSignals(groups: AtomicSignal[][], sessionId?: string): SignalStream {
  const merged: AtomicSignal[] = [];
  const usedIds = new Set<string>();
  let counter = 1;

  for (const group of groups) {
    for (const sig of group) {
      let id = sig.signal_id;
      if (!id || usedIds.has(id)) {
        do {
          id = formatSignalId('sig', counter++);
        } while (usedIds.has(id));
      }
      usedIds.add(id);
      merged.push({ ...sig, signal_id: id });
    }
  }

  return buildSignalStream(merged, sessionId);
}
