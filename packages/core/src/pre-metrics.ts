import type { AtomicSignal, PreMetrics } from './schema';

const MS_PER_DAY = 86_400_000;
const HOUR_OF_WEEK_BUCKETS = 168; // 24 * 7

const ZH_STOPWORDS = new Set([
  '的是', '是在', '在了', '了的', '我们', '你们', '他们', '自己', '这个', '那个',
  '一个', '一些', '什么', '怎么', '为什么', '因为', '所以', '但是', '不过', '还是',
  '就是', '不是', '没有', '可以', '能够', '需要', '应该', '已经', '觉得', '认为',
  '今天', '昨天', '明天', '本周', '上周', '下周', '现在', '目前', '然后', '接着',
  '继续', '进行', '完成', '一下', '一点', '很多', '非常', '比较', '真的', '其实',
  '如果', '虽然', '或者', '而且', '以及', '关于', '对于', '通过', '按照', '根据',
  '开始', '结束', '问题', '方案', '事情', '时间', '工作', '东西', '地方', '可能',
  '这么', '那么', '这里', '那里', '这样', '那样', '还有', '也是', '都是', '只是',
  '要把', '正在', '准备', '打算', '计划'
]);

const EN_STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'has', 'had',
  'was', 'were', 'are', 'but', 'not', 'you', 'your', 'can', 'will', 'just',
  'about', 'into', 'over', 'then', 'than', 'them', 'they', 'their', 'what',
  'when', 'where', 'which', 'would', 'could', 'should', 'also', 'some', 'more',
  'very', 'here', 'there', 'only', 'been', 'being', 'does', 'did', 'done'
]);

const EXPLORATORY_PATTERNS: RegExp[] = [
  /[?？]/,
  /为什么|为何|怎么理解|本质|底层|原理|逻辑|权衡|边界条件|假设|推演|反驳|质疑|缺陷|漏洞|盲区|风险|替代方案|换个角度|如果.{0,12}呢|值不值得|要不要|拆解|对比|评估|检查|挑错|挑刺|锐评|推翻|默认/,
  /\b(why|how does|trade-?off|edge case|assumption|critique|challenge|counterargument|first principles|architecture|design)\b/i
];

const COMMAND_PATTERNS: RegExp[] = [
  /帮我(翻译|润色|改写|扩写|缩写|总结|整理|写一[份封篇段个]|生成|起草|回复|修改病句|查错|改错别字|排版|格式化|列出|提炼)/,
  /^(翻译|润色|改写|总结|整理|改错|扩写|缩写|生成|写一个|写一份|帮写)/,
  /把这段.{0,10}(翻译|润色|改写|整理|总结|缩短|扩写|改成|发给)/,
  /照着.{0,8}模板|套用.{0,8}模板|按.{0,8}格式输出/,
  /\b(translate|rewrite|polish|summarize|fix grammar|proofread|rephrase|format this|draft an email)\b/i
];

// v3.0 LIWC-22 proxy: Cliché / corporate buzzwords / LSM conformity markers
const CLICHE_LSM_RE = /(赋能|抓手|闭环生态|降本增效|拉齐认知|对齐颗粒度|心智占领|底层逻辑|破局之路|打通链路|按模板|标准格式|高大上|爆款模板|风口红利|赛道红利|人类清醒|人间清醒|说白了|大家都知道|所有人都在|99%\s*的人|干货满满|强烈推荐|先马住|全网最强|颠覆行业|韭菜游戏|草台班子)/;

// v3.0 LIWC-22 Authentic + Cognitive Tension proxy: concrete first-person details, costs, pitfalls, tension
const AUTHENTIC_DETAIL_RE = /(实测|亲自|踩坑|花.{0,6}(小时|天|分钟|元|块|万)|代价是|权衡下来|矛盾在于|原来以为.{0,16}(结果|但是|发现)|一方面.{0,16}另一方面|公开修正|删掉旧|数据对比|错题|推翻.{0,12}(假设|方案|结论)|一手经验|不认同|具体的?案例)/;

// v3.0 Active questioning vs passive compliance phrasing across all signals
const ACTIVE_PHRASE_RE = /(为什么默认|打破默认|不按默认|质疑默认|拒绝默认|凭什么只能|我想推翻|反例是什么|主动发起|自己决定|自己立项|亲自做出|公开修正|拒绝了|主动退出|拆解.{0,8}(假设|前提)|审视.{0,8}(规则|前提)|反驳)/;
const PASSIVE_PHRASE_RE = /(按要求|按排期|照做|照常完成|老板要求|领导催|上级指派|需求方|客户催|帮我润色|帮我翻译|帮我总结|套用模板|照着.{0,8}模板|按流程|准点打卡|必须跟上|怕落后|不敢停|先这样吧|没精力改|例行完成)/;

const PIVOT_VARIETY_RE = /(推翻|重做|修正|调整策略|跨界|实验|打破常规|新领域|反思|察觉|意识到|权衡|矛盾在于)/;

interface ParsedWallClock {
  ms: number;
  dayOfWeek: number; // 0-6 (Sun=0)
  hour: number;      // 0-23
}

/**
 * Count effective words (Chinese CJK characters + English/alphanumeric tokens)
 * for LIWC minimum statistical reliability checks.
 */
export function countEffectiveWords(text: string): number {
  const zhChars = text.match(/[\u4e00-\u9fff]/g)?.length ?? 0;
  const enTokens = text.match(/[a-zA-Z0-9]+/g)?.length ?? 0;
  return zhChars + enTokens;
}

/**
 * Parse ISO timestamp preserving wall-clock day/hour when an explicit offset or Z is present.
 */
export function parseWallClockTimestamp(ts: string): ParsedWallClock | null {
  const trimmed = ts.trim();
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const hour = isoMatch[4] !== undefined ? Number(isoMatch[4]) : 12;
    const utcDay = new Date(Date.UTC(year, month, day)).getUTCDay();
    return {
      ms: parsedMs,
      dayOfWeek: utcDay,
      hour: Math.min(23, Math.max(0, hour))
    };
  }

  const d = new Date(parsedMs);
  return {
    ms: parsedMs,
    dayOfWeek: d.getUTCDay(),
    hour: d.getUTCHours()
  };
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function clamp01(value: number): number {
  return roundTo(Math.min(1, Math.max(0, value)), 4);
}

function extractTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  const lower = text.toLowerCase();

  const enWords = lower.match(/[a-z][a-z0-9_-]{2,}/g) ?? [];
  for (const w of enWords) {
    if (!EN_STOPWORDS.has(w)) {
      tokens.add(`en:${w}`);
    }
  }

  const zhRuns = lower.match(/[\u4e00-\u9fff]{2,}/g) ?? [];
  for (const run of zhRuns) {
    for (let i = 0; i < run.length - 1; i++) {
      const bg = run.slice(i, i + 2);
      if (!ZH_STOPWORDS.has(bg)) {
        tokens.add(`zh:${bg}`);
      }
    }
  }

  return tokens;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function computeTimeEntropy(parsed: ParsedWallClock[]): number {
  if (parsed.length <= 1) return 0;
  const counts = new Array<number>(HOUR_OF_WEEK_BUCKETS).fill(0);
  for (const item of parsed) {
    const bucket = item.dayOfWeek * 24 + item.hour;
    counts[bucket] = (counts[bucket] ?? 0) + 1;
  }
  const total = parsed.length;
  let entropy = 0;
  for (const c of counts) {
    if (c === 0) continue;
    const p = c / total;
    entropy -= p * Math.log2(p);
  }
  return clamp01(entropy / Math.log2(HOUR_OF_WEEK_BUCKETS));
}

function getHourBand(hour: number): string {
  if (hour < 6) return 'night';
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

function computeTopicTimeEntropy(
  parsedEntries: Array<{ signal: AtomicSignal; clock: ParsedWallClock }>
): number {
  if (parsedEntries.length <= 1) return 0;
  const counts = new Map<string, number>();
  for (const entry of parsedEntries) {
    const isWeekend = entry.clock.dayOfWeek === 0 || entry.clock.dayOfWeek === 6 ? 'wknd' : 'wkdy';
    const key = `${isWeekend}:${getHourBand(entry.clock.hour)}:${entry.signal.domain_tag}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const total = parsedEntries.length;
  let entropy = 0;
  for (const c of counts.values()) {
    const p = c / total;
    entropy -= p * Math.log2(p);
  }
  // Normalize against theoretical upper bound across observed/typical bins (min 8 to avoid inflating tiny datasets)
  const maxEntropy = Math.log2(Math.max(8, counts.size));
  return clamp01(entropy / maxEntropy);
}

function computeDomainConcentration(signals: AtomicSignal[]): {
  dominantDomain: string;
  herfindahl: number;
} {
  if (signals.length === 0) return { dominantDomain: 'general', herfindahl: 0 };
  const counts = new Map<string, number>();
  for (const s of signals) {
    counts.set(s.domain_tag, (counts.get(s.domain_tag) ?? 0) + 1);
  }
  let dominantDomain = 'general';
  let maxCount = -1;
  let herfindahl = 0;
  for (const [domain, c] of counts.entries()) {
    const share = c / signals.length;
    herfindahl += share * share;
    if (c > maxCount) {
      maxCount = c;
      dominantDomain = domain;
    }
  }
  return { dominantDomain, herfindahl };
}

function computeLexicalRepetitionRate(
  sorted: Array<{ signal: AtomicSignal; ms: number }>,
  spanDays: number
): number {
  if (sorted.length < 4) return 0;

  let buckets: AtomicSignal[][] = [];
  if (spanDays >= 14) {
    const minMs = sorted[0]!.ms;
    const weekMap = new Map<number, AtomicSignal[]>();
    for (const entry of sorted) {
      const weekIdx = Math.floor((entry.ms - minMs) / (7 * MS_PER_DAY));
      const list = weekMap.get(weekIdx) ?? [];
      list.push(entry.signal);
      weekMap.set(weekIdx, list);
    }
    const keys = [...weekMap.keys()].sort((a, b) => a - b);
    buckets = keys.map((k) => weekMap.get(k)!).filter((b) => b.length > 0);
  }

  if (buckets.length < 2) {
    const chunkCount = sorted.length >= 9 ? 3 : 2;
    const chunkSize = Math.ceil(sorted.length / chunkCount);
    buckets = [];
    for (let i = 0; i < sorted.length; i += chunkSize) {
      buckets.push(sorted.slice(i, i + chunkSize).map((e) => e.signal));
    }
  }

  if (buckets.length < 2) return 0;

  const bucketTokens = buckets.map((group) => {
    const combined = new Set<string>();
    for (const sig of group) {
      for (const t of extractTokens(sig.content)) {
        combined.add(t);
      }
    }
    return combined;
  });

  let sum = 0;
  let comparisons = 0;
  for (let i = 0; i < bucketTokens.length - 1; i++) {
    sum += jaccardSimilarity(bucketTokens[i]!, bucketTokens[i + 1]!);
    comparisons++;
  }

  if (comparisons === 0) return 0;
  return clamp01(sum / comparisons);
}

function computeQuestionToCommandRatio(signals: AtomicSignal[]): number | null {
  const aiSignals = signals.filter((s) => s.source_type === 'ai_chat');
  if (aiSignals.length === 0) return null;

  let exploratory = 0;
  let command = 0;
  for (const sig of aiSignals) {
    const text = sig.content.trim();
    const isCmd = COMMAND_PATTERNS.some((re) => re.test(text));
    const isExp = EXPLORATORY_PATTERNS.some((re) => re.test(text));
    if (isExp && !isCmd) {
      exploratory++;
    } else if (isCmd && !isExp) {
      command++;
    } else if (isExp && isCmd) {
      if (/[?？]|为什么|本质|原理|边界条件|推演|拆解|反思|质疑|默认/.test(text)) {
        exploratory++;
      } else {
        command++;
      }
    }
  }

  if (exploratory + command === 0) return 0.5;
  return clamp01(exploratory / (exploratory + command));
}

export function computePreMetrics(signals: AtomicSignal[]): PreMetrics {
  const total_signals = signals.length;
  if (total_signals === 0) {
    return {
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
    };
  }

  const parsedEntries: Array<{ signal: AtomicSignal; clock: ParsedWallClock }> = [];
  let total_words = 0;
  let clicheCount = 0;
  let authenticCount = 0;
  let activeCount = 0;
  let passiveCount = 0;
  let pivotVarietyCount = 0;

  for (const signal of signals) {
    total_words += countEffectiveWords(signal.content);
    const clock = parseWallClockTimestamp(signal.timestamp);
    if (clock) {
      parsedEntries.push({ signal, clock });
    }
    if (CLICHE_LSM_RE.test(signal.content) || !signal.is_original) {
      clicheCount++;
    }
    if (AUTHENTIC_DETAIL_RE.test(signal.content)) {
      authenticCount++;
    }
    if (ACTIVE_PHRASE_RE.test(signal.content)) {
      activeCount++;
    }
    if (PASSIVE_PHRASE_RE.test(signal.content)) {
      passiveCount++;
    }
    if (PIVOT_VARIETY_RE.test(signal.content)) {
      pivotVarietyCount++;
    }
  }

  parsedEntries.sort((a, b) => a.clock.ms - b.clock.ms);

  let span_days = 0;
  if (parsedEntries.length >= 2) {
    const minMs = parsedEntries[0]!.clock.ms;
    const maxMs = parsedEntries[parsedEntries.length - 1]!.clock.ms;
    span_days = roundTo(Math.max(0, (maxMs - minMs) / MS_PER_DAY), 1);
  }

  const time_entropy = computeTimeEntropy(parsedEntries.map((e) => e.clock));
  const topic_time_entropy = computeTopicTimeEntropy(parsedEntries);
  const regularity_index = total_signals >= 2 ? clamp01(1 - time_entropy) : 0;

  const lexical_repetition_rate = computeLexicalRepetitionRate(
    parsedEntries.map((e) => ({ signal: e.signal, ms: e.clock.ms })),
    span_days
  );

  // Separate Stationarity (stagnation/monotony) from Regularity (intentional schedule):
  // High domain concentration + high lexical repetition raise stationarity;
  // genuine pivots/cognitive updates & authentic details discount it.
  const { dominantDomain, herfindahl } = computeDomainConcentration(signals);
  const authentic_detail_rate = clamp01(authenticCount / total_signals);
  const pivotRate = pivotVarietyCount / total_signals;
  const rawStationarity = herfindahl * 0.45 + lexical_repetition_rate * 0.55;
  const stationarity_index = clamp01(rawStationarity - Math.min(0.45, pivotRate * 0.35 + authentic_detail_rate * 0.25));

  const cliche_lsm_rate = clamp01(clicheCount / total_signals);
  const active_passive_ratio =
    activeCount + passiveCount === 0
      ? 0.5
      : clamp01(activeCount / (activeCount + passiveCount));

  const question_to_command_ratio = computeQuestionToCommandRatio(signals);

  // Off-map glitch ratio: signals outside standard weekday work hours (Mon-Fri 09:00-19:00) OR outside dominant domain
  let offMapCount = 0;
  for (const entry of parsedEntries) {
    const isWeekend = entry.clock.dayOfWeek === 0 || entry.clock.dayOfWeek === 6;
    const isOffWorkHour = entry.clock.hour < 9 || entry.clock.hour >= 19;
    const isNonDominantDomain = entry.signal.domain_tag !== dominantDomain;
    if (isWeekend || isOffWorkHour || isNonDominantDomain) {
      offMapCount++;
    }
  }
  const off_map_glitch_ratio =
    parsedEntries.length === 0 ? 0 : clamp01(offMapCount / parsedEntries.length);

  return {
    total_signals,
    total_words,
    span_days,
    time_entropy,
    topic_time_entropy,
    regularity_index,
    stationarity_index,
    lexical_repetition_rate,
    cliche_lsm_rate,
    authentic_detail_rate,
    active_passive_ratio,
    question_to_command_ratio,
    off_map_glitch_ratio
  };
}
