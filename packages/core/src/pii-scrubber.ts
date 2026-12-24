import type { AtomicSignal } from './schema';

export interface ScrubStats {
  totalReplacements: number;
  byCategory: {
    email: number;
    phone: number;
    id_card: number;
    url: number;
    amount: number;
    company: number;
    person: number;
  };
}

export interface ScrubOptions {
  enabled?: boolean;
  customTerms?: string[];
}

export interface ScrubResult {
  signals: AtomicSignal[];
  scrubber: PiiScrubber;
  mapping: Record<string, string>;
  stats: ScrubStats;
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL_RE = /https?:\/\/[^\s<>"'，。；：！？）》】]+/gi;
const ID_CARD_RE = /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g;
const PHONE_RE = /(?<!\d)(?:\+?86[- ]?)?1[3-9]\d{9}(?!\d)/g;
const AMOUNT_RE = /(?:[¥$€£￥]\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?[万亿元千百kKwWmM])?|\d[\d,]*(?:\.\d{1,2})?\s?(?:万元|亿元|块钱|人民币|美元|美金|元|USD|CNY|RMB))/g;
const COMPANY_RE = /[\u4e00-\u9fffA-Za-z0-9]{2,16}(?:有限责任公司|股份有限公司|科技有限公司|信息技术有限公司|网络科技有限公司|集团|有限公司|Inc\.|Corp\.|LLC|Ltd\.)/g;
const COMPANY_LEADING_NOISE_RE = /^(?:已经在|已经收到|已经|收到|确认|联系|签约|加入|离开|在|于|和|与|给|向|为|到|从|由|把|被|让|的|了|将)+/;
const AT_MENTION_RE = /@([\u4e00-\u9fffA-Za-z0-9_]{2,12})/g;

function indexToAlpha(index: number): string {
  // 1 -> A, 2 -> B, ... 26 -> Z, 27 -> AA
  let n = index;
  let result = '';
  while (n > 0) {
    n--;
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26);
  }
  return result;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class PiiScrubber {
  private readonly valueToPlaceholder = new Map<string, string>();
  private readonly placeholderToValue = new Map<string, string>();
  private readonly customTerms: string[];
  private readonly counters = {
    email: 0,
    phone: 0,
    id_card: 0,
    url: 0,
    amount: 0,
    company: 0,
    person: 0
  };
  private readonly counts = {
    email: 0,
    phone: 0,
    id_card: 0,
    url: 0,
    amount: 0,
    company: 0,
    person: 0
  };

  constructor(customTerms: string[] = []) {
    this.customTerms = customTerms
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
      .sort((a, b) => b.length - a.length);
  }

  private getOrCreate(
    category: keyof ScrubStats['byCategory'],
    original: string,
    format: (index: number) => string
  ): string {
    const key = `${category}:${original}`;
    let placeholder = this.valueToPlaceholder.get(key);
    if (!placeholder) {
      this.counters[category]++;
      placeholder = format(this.counters[category]);
      this.valueToPlaceholder.set(key, placeholder);
      this.placeholderToValue.set(placeholder, original);
    }
    this.counts[category]++;
    return placeholder;
  }

  scrubText(text: string): string {
    let out = text;

    // 1. Custom user-provided sensitive terms first (mapped as PERSON_A...)
    for (const term of this.customTerms) {
      const re = new RegExp(escapeRegExp(term), 'g');
      out = out.replace(re, (match) =>
        this.getOrCreate('person', match, (n) => `[PERSON_${indexToAlpha(n)}]`)
      );
    }

    // 2. URLs (before emails/numbers inside URLs)
    out = out.replace(URL_RE, (match) =>
      this.getOrCreate('url', match, (n) => `[URL_${n}]`)
    );

    // 3. Emails
    out = out.replace(EMAIL_RE, (match) =>
      this.getOrCreate('email', match, (n) => `[EMAIL_${n}]`)
    );

    // 4. ID cards (before phones)
    out = out.replace(ID_CARD_RE, (match) =>
      this.getOrCreate('id_card', match, (n) => `[ID_${n}]`)
    );

    // 5. Phone numbers
    out = out.replace(PHONE_RE, (match) =>
      this.getOrCreate('phone', match, (n) => `[PHONE_${n}]`)
    );

    // 6. Currency / monetary amounts
    out = out.replace(AMOUNT_RE, (match) =>
      this.getOrCreate('amount', match, (n) => `[AMOUNT_${n}]`)
    );

    // 7. Company names (strip greedy leading Chinese prepositions/verbs for consistent mapping)
    out = out.replace(COMPANY_RE, (match) => {
      const prefix = COMPANY_LEADING_NOISE_RE.exec(match)?.[0] ?? '';
      const companyName = match.slice(prefix.length);
      if (companyName.length < 4) return match;
      return `${prefix}${this.getOrCreate('company', companyName, (n) => `[COMPANY_${n}]`)}`;
    });

    // 8. @mentions
    out = out.replace(AT_MENTION_RE, (_full, name: string) =>
      this.getOrCreate('person', name, (n) => `[PERSON_${indexToAlpha(n)}]`)
    );

    return out;
  }

  restoreText(text: string): string {
    if (this.placeholderToValue.size === 0) return text;
    let out = text;
    for (const [placeholder, original] of this.placeholderToValue.entries()) {
      out = out.split(placeholder).join(original);
    }
    return out;
  }

  getMapping(): Record<string, string> {
    return Object.fromEntries(this.placeholderToValue.entries());
  }

  getStats(): ScrubStats {
    const totalReplacements = Object.values(this.counts).reduce((a, b) => a + b, 0);
    return {
      totalReplacements,
      byCategory: { ...this.counts }
    };
  }
}

export function scrubSignals(
  signals: AtomicSignal[],
  options: ScrubOptions = {}
): ScrubResult {
  const enabled = options.enabled ?? true;
  const scrubber = new PiiScrubber(options.customTerms ?? []);

  if (!enabled) {
    return {
      signals: signals.map((s) => ({ ...s })),
      scrubber,
      mapping: {},
      stats: scrubber.getStats()
    };
  }

  const scrubbed = signals.map((sig) => ({
    ...sig,
    content: scrubber.scrubText(sig.content),
    context_hint: sig.context_hint ? scrubber.scrubText(sig.context_hint) : undefined
  }));

  return {
    signals: scrubbed,
    scrubber,
    mapping: scrubber.getMapping(),
    stats: scrubber.getStats()
  };
}
