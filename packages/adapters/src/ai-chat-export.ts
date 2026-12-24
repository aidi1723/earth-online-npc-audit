import type { AtomicSignal } from '@npc-audit/core';
import {
  formatSignalId,
  inferDomainTag,
  isTrivialAiNoise,
  normalizeTimestamp,
  summarizeHint,
  type AdapterResult
} from './types';

export interface AiChatExportOptions {
  idPrefix?: string;
  fallbackDate?: string;
}

interface RawTurn {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: string | number;
  title?: string;
}

function extractTextContent(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object' && 'text' in item && typeof (item as { text: unknown }).text === 'string') {
          return (item as { text: string }).text;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n')
      .trim();
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.parts)) return extractTextContent(obj.parts);
    if (typeof obj.text === 'string') return obj.text.trim();
    if (typeof obj.content === 'string') return obj.content.trim();
  }
  return '';
}

function extractTurnsFromChatGptConversation(conv: Record<string, unknown>): RawTurn[] {
  const title = typeof conv.title === 'string' ? conv.title : undefined;
  const mapping = conv.mapping;
  if (!mapping || typeof mapping !== 'object') return [];

  const nodes = Object.values(mapping as Record<string, Record<string, unknown>>);
  const turns: RawTurn[] = [];

  for (const node of nodes) {
    const msg = node?.message as Record<string, unknown> | undefined;
    if (!msg) continue;
    const author = msg.author as Record<string, unknown> | undefined;
    const roleRaw = typeof author?.role === 'string' ? author.role : '';
    if (roleRaw !== 'user' && roleRaw !== 'assistant') continue;
    const content = extractTextContent(msg.content);
    if (!content) continue;
    const createTime =
      typeof msg.create_time === 'number' || typeof msg.create_time === 'string'
        ? msg.create_time
        : typeof conv.create_time === 'number' || typeof conv.create_time === 'string'
          ? conv.create_time
          : undefined;
    turns.push({ role: roleRaw, content, timestamp: createTime, title });
  }

  turns.sort((a, b) => {
    const ta = typeof a.timestamp === 'number' ? a.timestamp : Date.parse(String(a.timestamp ?? 0)) || 0;
    const tb = typeof b.timestamp === 'number' ? b.timestamp : Date.parse(String(b.timestamp ?? 0)) || 0;
    return ta - tb;
  });

  return turns;
}

function extractTurnsFromClaudeConversation(conv: Record<string, unknown>): RawTurn[] {
  const title = typeof conv.name === 'string' ? conv.name : undefined;
  const chatMessages = conv.chat_messages;
  if (!Array.isArray(chatMessages)) return [];

  const turns: RawTurn[] = [];
  for (const msg of chatMessages) {
    if (!msg || typeof msg !== 'object') continue;
    const rec = msg as Record<string, unknown>;
    const sender = typeof rec.sender === 'string' ? rec.sender.toLowerCase() : '';
    const role = sender === 'human' || sender === 'user' ? 'user' : sender === 'assistant' ? 'assistant' : null;
    if (!role) continue;
    const content =
      extractTextContent(rec.text) || extractTextContent(rec.content);
    if (!content) continue;
    const ts =
      typeof rec.created_at === 'string' || typeof rec.created_at === 'number'
        ? rec.created_at
        : typeof conv.created_at === 'string'
          ? conv.created_at
          : undefined;
    turns.push({ role, content, timestamp: ts, title });
  }
  return turns;
}

function extractTurnsFromGenericMessages(messages: unknown[]): RawTurn[] {
  const turns: RawTurn[] = [];
  for (const item of messages) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const roleRaw = String(rec.role ?? rec.sender ?? '').toLowerCase();
    const role =
      roleRaw === 'user' || roleRaw === 'human'
        ? 'user'
        : roleRaw === 'assistant' || roleRaw === 'ai' || roleRaw === 'bot' || roleRaw === 'chatgpt' || roleRaw === 'claude'
          ? 'assistant'
          : null;
    if (!role) continue;
    const content = extractTextContent(rec.content ?? rec.text ?? rec.message);
    if (!content) continue;
    const ts =
      typeof rec.timestamp === 'string' || typeof rec.timestamp === 'number'
        ? rec.timestamp
        : typeof rec.created_at === 'string' || typeof rec.created_at === 'number'
          ? rec.created_at
          : typeof rec.create_time === 'number'
            ? rec.create_time
            : undefined;
    turns.push({ role, content, timestamp: ts });
  }
  return turns;
}

function extractTurnsFromMarkdownTranscript(text: string): RawTurn[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const roleLineRe = /^(?:\*\*)?(User|Human|我|用户|Assistant|ChatGPT|Claude|AI)(?:\*\*)?\s*(?:\(([^)]+)\)|\[([^\]]+)\])?\s*[:：]\s*(.*)$/i;

  const turns: RawTurn[] = [];
  let current: RawTurn | null = null;

  for (const line of lines) {
    const match = roleLineRe.exec(line.trim());
    if (match) {
      if (current && current.content.trim()) {
        current.content = current.content.trim();
        turns.push(current);
      }
      const speaker = match[1]!.toLowerCase();
      const role: 'user' | 'assistant' =
        speaker === 'user' || speaker === 'human' || speaker === '我' || speaker === '用户'
          ? 'user'
          : 'assistant';
      const ts = match[2] ?? match[3];
      current = { role, content: match[4] ?? '', timestamp: ts };
    } else if (current) {
      current.content += `\n${line}`;
    }
  }
  if (current && current.content.trim()) {
    current.content = current.content.trim();
    turns.push(current);
  }
  return turns;
}

/**
 * Parse ChatGPT conversations.json, Claude export JSON, generic message JSON,
 * or Markdown AI chat transcripts. Keeps ONLY User-side prompts + timestamps
 * and attaches a brief summary of adjacent Assistant replies to context_hint.
 */
export function parseAiChatExport(
  input: string,
  options: AiChatExportOptions = {}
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

  let turnGroups: RawTurn[][] = [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const items = Array.isArray(parsed) ? parsed : [parsed];

      // Check if it is a single object wrapping conversations or messages
      if (!Array.isArray(parsed) && parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.conversations)) {
          for (const c of obj.conversations) {
            if (c && typeof c === 'object') {
              const rec = c as Record<string, unknown>;
              if (rec.mapping) turnGroups.push(extractTurnsFromChatGptConversation(rec));
              else if (rec.chat_messages) turnGroups.push(extractTurnsFromClaudeConversation(rec));
              else if (Array.isArray(rec.messages)) turnGroups.push(extractTurnsFromGenericMessages(rec.messages));
            }
          }
        } else if (Array.isArray(obj.messages)) {
          turnGroups.push(extractTurnsFromGenericMessages(obj.messages));
        } else if (obj.mapping) {
          turnGroups.push(extractTurnsFromChatGptConversation(obj));
        } else if (obj.chat_messages) {
          turnGroups.push(extractTurnsFromClaudeConversation(obj));
        }
      } else {
        // Array: could be conversations[] or messages[]
        const first = items[0] as Record<string, unknown> | undefined;
        if (first && typeof first === 'object' && ('role' in first || 'sender' in first)) {
          turnGroups.push(extractTurnsFromGenericMessages(items));
        } else {
          for (const item of items) {
            if (!item || typeof item !== 'object') continue;
            const rec = item as Record<string, unknown>;
            if (rec.mapping) turnGroups.push(extractTurnsFromChatGptConversation(rec));
            else if (rec.chat_messages) turnGroups.push(extractTurnsFromClaudeConversation(rec));
            else if (Array.isArray(rec.messages)) turnGroups.push(extractTurnsFromGenericMessages(rec.messages));
          }
        }
      }
    } catch {
      warnings.push('JSON 解析失败，已回退为 Markdown 对话文本解析');
      turnGroups.push(extractTurnsFromMarkdownTranscript(trimmed));
    }
  } else {
    turnGroups.push(extractTurnsFromMarkdownTranscript(trimmed));
  }

  const signals: AtomicSignal[] = [];
  let rawUserTurns = 0;
  let filteredNoiseCount = 0;

  for (const turns of turnGroups) {
    for (let i = 0; i < turns.length; i++) {
      const turn = turns[i]!;
      if (turn.role !== 'user') continue;
      rawUserTurns++;

      if (isTrivialAiNoise(turn.content)) {
        filteredNoiseCount++;
        continue;
      }

      // Attach concise hint from immediately following assistant reply (if any)
      const nextTurn = turns[i + 1];
      const assistantHint =
        nextTurn && nextTurn.role === 'assistant'
          ? `AI回复摘要：${summarizeHint(nextTurn.content, 56)}`
          : undefined;
      const titleHint = turn.title ? `对话「${summarizeHint(turn.title, 20)}」` : undefined;
      const context_hint = [titleHint, assistantHint].filter(Boolean).join(' · ') || 'AI 对话用户侧提问';

      const fallbackIso = new Date(baseMs - Math.max(0, turns.length - i) * 3_600_000).toISOString();
      const timestamp = normalizeTimestamp(turn.timestamp, fallbackIso);

      signals.push({
        signal_id: formatSignalId(idPrefix, signals.length + 1),
        timestamp,
        source_type: 'ai_chat',
        domain_tag: inferDomainTag(turn.content, 'ai_chat'),
        is_original: true,
        content: turn.content,
        context_hint
      });
    }
  }

  const instructionDensity =
    rawUserTurns > 0 ? Math.round((signals.length / rawUserTurns) * 1000) / 1000 : 0;

  return {
    signals,
    droppedCount: filteredNoiseCount,
    warnings,
    stats: {
      rawCount: rawUserTurns,
      keptCount: signals.length,
      filteredNoiseCount,
      repostCount: 0,
      instructionDensity
    }
  };
}
