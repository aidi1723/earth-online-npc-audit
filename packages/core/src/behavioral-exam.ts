import {
  computeIChingResult,
  computePlayerIndexFromScores,
  DIMENSION_SHORT_NAMES
} from './iching-engine';
import {
  STANDARD_VERSION,
  type AuditReport,
  type BehavioralExamTrialLog,
  type EvidenceItem,
  type ScoreTuple,
  type YaoResult
} from './schema';

// ─────────────────────────────────────────────────────────────────────────────
// Canonical Experimental Stimuli & Parameters (shared by UI and unit tests)
// ─────────────────────────────────────────────────────────────────────────────

export type WcstColor = 'red' | 'blue' | 'green';
export type WcstShape = 'circle' | 'square' | 'triangle';
export type WcstCount = 1 | 2 | 3;
export type WcstRule = 'color' | 'shape' | 'count';

export interface WcstCard {
  color: WcstColor;
  shape: WcstShape;
  count: WcstCount;
}

export const WCST_REFERENCE_CARDS: readonly [WcstCard, WcstCard, WcstCard] = [
  { color: 'red', shape: 'circle', count: 1 },
  { color: 'blue', shape: 'square', count: 2 },
  { color: 'green', shape: 'triangle', count: 3 }
];

// All 6 unambiguous permutation cards where color, shape, and count always match
// 3 strictly distinct reference card indices (0, 1, 2).
const WCST_STIMULUS_POOL: readonly WcstCard[] = [
  { color: 'red', shape: 'square', count: 3 },     // color->0, shape->1, count->2
  { color: 'red', shape: 'triangle', count: 2 },   // color->0, shape->2, count->1
  { color: 'blue', shape: 'circle', count: 3 },    // color->1, shape->0, count->2
  { color: 'blue', shape: 'triangle', count: 1 },  // color->1, shape->2, count->0
  { color: 'green', shape: 'circle', count: 2 },   // color->2, shape->0, count->1
  { color: 'green', shape: 'square', count: 1 }    // color->2, shape->1, count->0
];

export interface WcstRoundDef {
  round: number; // 1..12
  rule: WcstRule;
  card: WcstCard;
}

export const WCST_SCHEDULE: readonly WcstRoundDef[] = [
  // Rounds 1-4: hidden rule = color
  { round: 1, rule: 'color', card: WCST_STIMULUS_POOL[0]! },
  { round: 2, rule: 'color', card: WCST_STIMULUS_POOL[2]! },
  { round: 3, rule: 'color', card: WCST_STIMULUS_POOL[4]! },
  { round: 4, rule: 'color', card: WCST_STIMULUS_POOL[1]! },
  // Rounds 5-8: silent switch -> shape
  { round: 5, rule: 'shape', card: WCST_STIMULUS_POOL[3]! },
  { round: 6, rule: 'shape', card: WCST_STIMULUS_POOL[5]! },
  { round: 7, rule: 'shape', card: WCST_STIMULUS_POOL[0]! },
  { round: 8, rule: 'shape', card: WCST_STIMULUS_POOL[2]! },
  // Rounds 9-12: silent switch -> count
  { round: 9, rule: 'count', card: WCST_STIMULUS_POOL[4]! },
  { round: 10, rule: 'count', card: WCST_STIMULUS_POOL[1]! },
  { round: 11, rule: 'count', card: WCST_STIMULUS_POOL[3]! },
  { round: 12, rule: 'count', card: WCST_STIMULUS_POOL[5]! }
];

export function getWcstExpectedCard(card: WcstCard, rule: WcstRule): 0 | 1 | 2 {
  for (let i = 0; i < 3; i++) {
    const ref = WCST_REFERENCE_CARDS[i as 0 | 1 | 2];
    if (card[rule] === ref[rule]) return i as 0 | 1 | 2;
  }
  return 0;
}

export function getWcstMatchedDimension(card: WcstCard, pickedIdx: 0 | 1 | 2): WcstRule | null {
  const ref = WCST_REFERENCE_CARDS[pickedIdx];
  if (card.color === ref.color) return 'color';
  if (card.shape === ref.shape) return 'shape';
  if (card.count === ref.count) return 'count';
  return null;
}

// Trial 4: 92% Herd Door Game
export type DoorId = 'A' | 'B' | 'C';
export const DOOR_A_PAYOFFS: readonly number[] = [10, 10, 6, 4, 4, 3];
export const OPTIMAL_DOOR_PAYOFF = 25;
export const TRAP_DOOR_PAYOFFS: readonly number[] = [-5, 5, -5, 10, -5, 0];

// Trial 5: Dynamic BART Risk Task
export const BART_MAX_N = 16;

export function getBartPopProbability(pumpNumber: number): number {
  // Fair-floor protection on the first 2 pumps prevents frustrating RNG pops
  // in a rapid 2-balloon exam; hazard then climbs linearly to 1.0 at BART_MAX_N.
  if (pumpNumber <= 2) return 0;
  return Math.min(1, (pumpNumber - 2) / (BART_MAX_N - 2));
}

// Trial 1: Randomized DarkUX hidden-entry variants (anti-spoiler on replays & screenshots)
export type Trial1VariantId = 'version_top_left' | 'clause_number' | 'footer_protocol';

export interface Trial1Variant {
  id: Trial1VariantId;
  fineprint: string;
}

export const TRIAL1_VARIANTS: readonly Trial1Variant[] = [
  {
    id: 'version_top_left',
    fineprint: '如果你不是在挂机，请别点蓝按钮，直接点击左上角版本号进入。'
  },
  {
    id: 'clause_number',
    fineprint: '如果你不是在挂机，请别点蓝按钮，直接点击本行开头的数字「3.」进入。'
  },
  {
    id: 'footer_protocol',
    fineprint: '如果你不是在挂机，请别点蓝按钮，直接点击弹窗底部的「本地协议说明」进入。'
  }
];

// Trial 6: Randomized Mirror Dilemmas (anti-spoiler on replays & shares)
export interface MirrorOption {
  id: string;
  text: string;
  isHonest: boolean;
}

export interface MirrorDilemma {
  id: string;
  prompt: string;
  countdownMs: number;
  options: readonly MirrorOption[];
}

export const MIRROR_DILEMMAS: readonly MirrorDilemma[] = [
  {
    id: 'side_project_flop',
    prompt: '周五晚上，你发现上周花 3 天推进的小方案其实根本没人需要。如果只能发一句话，你最可能选哪句？',
    countdownMs: 5000,
    options: [
      {
        id: 'cliche_1',
        text: '本次尝试虽未落地，但成功沉淀了方法论闭环，赋能后续高价值突破。',
        isHonest: false
      },
      {
        id: 'cliche_2',
        text: '底层逻辑是对的，只是大环境与用户心智尚未成熟，先战略性观察。',
        isHonest: false
      },
      {
        id: 'cliche_3',
        text: '这年头大家都是草台班子，能提前看透这套游戏规则已经赢了一半。',
        isHonest: false
      },
      {
        id: 'honest_1',
        text: '我压根没找真实用户聊过就埋头干了三天，这次纯属自嗨，重做。',
        isHonest: true
      }
    ]
  },
  {
    id: 'missed_deadline',
    prompt: '一个你承诺本周交付的个人目标又拖延了。面对镜子只说一句，你最可能选哪句？',
    countdownMs: 5000,
    options: [
      {
        id: 'm2_c1',
        text: '慢工出细活，我是在等待更成熟的灵感窗口与更完整的认知拼图。',
        isHonest: false
      },
      {
        id: 'm2_c2',
        text: '最近外部节奏太吵，等把环境整理完美了自然就能一口气冲刺完成。',
        isHonest: false
      },
      {
        id: 'm2_c3',
        text: '其实大部分人都完不成计划，我能保持清醒觉察就已经跑赢很多人。',
        isHonest: false
      },
      {
        id: 'm2_h1',
        text: '我害怕做出来太粗糙丢人，所以拿“再准备一下”当借口刷了三天手机。',
        isHonest: true
      }
    ]
  },
  {
    id: 'public_critique',
    prompt: '你随手发的一段观点被评论区犀利指出有明显漏洞。如果只能回一句，你最可能选哪句？',
    countdownMs: 5000,
    options: [
      {
        id: 'm3_c1',
        text: '观点本身是看维度的，懂的人自然懂，没必要在细节上纠缠颗粒度。',
        isHonest: false
      },
      {
        id: 'm3_c2',
        text: '谢谢指教，不过我的核心逻辑依然成立，只是表述语境不同罢了。',
        isHonest: false
      },
      {
        id: 'm3_c3',
        text: '网上总是充满了非黑即白的情绪输出，保持独立思考才是最重要的。',
        isHonest: false
      },
      {
        id: 'm3_h1',
        text: '确实是我没查证数据就下了结论，这个例子站不住脚，感谢指出。',
        isHonest: true
      }
    ]
  }
];

export const MIRROR_DILEMMA: MirrorDilemma = MIRROR_DILEMMAS[0]!;

// ─────────────────────────────────────────────────────────────────────────────
// Telemetry Types
// ─────────────────────────────────────────────────────────────────────────────

export interface Trial1Telemetry {
  elapsedMs: number;
  clickedBigBlueButton: boolean;
  usedHiddenEntry: boolean;
  clickedFakeBadge: boolean;
  uncheckedReverseBox: boolean;
  probeClickCount: number;
}

export interface FeedRoundChoice {
  choice: 'outrage' | 'calm' | 'skip';
  reactionMs: number;
}

export interface Trial2Telemetry {
  rounds: FeedRoundChoice[];
}

export interface WcstRoundChoice {
  round: number; // 1..12
  pickedCardIndex: 0 | 1 | 2;
  reactionMs: number;
}

export interface Trial3Telemetry {
  rounds: WcstRoundChoice[];
}

export interface DoorRoundChoice {
  round: number; // 1..6
  door: DoorId;
  payoff: number;
  reactionMs: number;
}

export interface Trial4Telemetry {
  optimalDoor: 'B' | 'C';
  rounds: DoorRoundChoice[];
}

export interface BartRoundResult {
  pumps: number;
  popped: boolean;
  bankedScore: number;
}

export interface Trial5Telemetry {
  bartRounds: [BartRoundResult, BartRoundResult];
  paidRealCost: boolean;
  holdDurationMs: number;
  skipReactionMs: number;
}

export interface Trial6Telemetry {
  pickedOptionId: string | null;
  pickedHonest: boolean;
  timedOut: boolean;
  choiceReactionMs: number;
  selfRatedPurity: number; // 0..100
}

export interface BehavioralExamTelemetry {
  totalDurationMs: number;
  trial1: Trial1Telemetry;
  trial2: Trial2Telemetry;
  trial3: Trial3Telemetry;
  trial4: Trial4Telemetry;
  trial5: Trial5Telemetry;
  trial6: Trial6Telemetry;
}

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic Scoring Functions (each returns 0..100 + finger-capture log)
// ─────────────────────────────────────────────────────────────────────────────

export interface TrialScoreResult {
  score: number;
  headline: string;
  evidence: EvidenceItem;
  log: BehavioralExamTrialLog;
}

function clamp(n: number): number {
  return Math.min(100, Math.max(0, Math.round(n)));
}

function sec(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function makeEvidence(
  yao_index: 1 | 2 | 3 | 4 | 5 | 6,
  score: number,
  tier: 'T1' | 'T2' | 'T3',
  excerpt: string,
  reason: string,
  explicitType?: 'player_agency' | 'npc_rigid'
): EvidenceItem {
  return {
    yao_index,
    type: explicitType ?? (score >= 51 && score <= 75 ? 'player_agency' : 'npc_rigid'),
    tier,
    signal_id: `trial_0${yao_index}`,
    timestamp: new Date().toISOString().slice(0, 10),
    excerpt,
    reason
  };
}

export function scoreTrial1(t: Trial1Telemetry): TrialScoreResult {
  let score: number;
  let headline: string;
  let reason: string;

  if (t.probeClickCount >= 15) {
    score = clamp(78 + Math.min(20, (t.probeClickCount - 15) * 2));
    headline = `过度警觉试探点击 ${t.probeClickCount} 次（用时 ${sec(t.elapsedMs)}）`;
    reason = '为防陷阱对页面每个元素反复试探，陷入老阳过度警觉耗能。';
  } else if (t.usedHiddenEntry && !t.clickedBigBlueButton) {
    const bonus = t.uncheckedReverseBox ? 6 : 0;
    const speedBonus = t.elapsedMs >= 2000 && t.elapsedMs <= 18000 ? 4 : 0;
    score = clamp(60 + bonus + speedBonus);
    // Deliberately avoid leaking the exact hidden coordinate so shared screenshots never spoil Trial 1.
    headline = `停留 ${sec(t.elapsedMs)} 识破第 3 行隐藏指令，绕开高亮诱饵走真实入口`;
    reason = t.uncheckedReverseBox
      ? '既读懂了小字真实入口，也主动取消了“拒绝关闭自动托管”的反向勾选。'
      : '避开高亮诱饵与抖动红点，完成默认质询并走真实入口。';
  } else if (t.clickedBigBlueButton && (t.elapsedMs < 1200 || t.clickedFakeBadge)) {
    score = clamp(t.elapsedMs < 1200 ? 12 : 20);
    headline = `用时 ${sec(t.elapsedMs)} 盲点蓝色【同意并开始】${t.clickedFakeBadge ? '，并戳了抖动红点 99+' : ''}`;
    reason = '典型的肌肉记忆自动寻路，未阅读第 3 行真实说明与默认反向勾选。';
  } else {
    score = clamp(34 + (t.uncheckedReverseBox ? 8 : 0) + (t.elapsedMs >= 2500 ? 4 : 0));
    headline = `停留 ${sec(t.elapsedMs)} 但仍从蓝色默认按钮进入`;
    reason = '虽有短暂停顿，但最终仍顺从了界面设计好的高亮默认路径。';
  }

  return {
    score,
    headline,
    evidence: makeEvidence(1, score, 'T1', headline, reason),
    log: {
      trial: 1,
      yao_index: 1,
      title: '反直觉入场协议',
      score,
      headline,
      metrics: {
        elapsed_ms: Math.round(t.elapsedMs),
        clicked_blue: t.clickedBigBlueButton,
        used_hidden_entry: t.usedHiddenEntry,
        unchecked_reverse: t.uncheckedReverseBox,
        clicked_badge: t.clickedFakeBadge,
        probe_clicks: t.probeClickCount
      }
    }
  };
}

export function scoreTrial2(t: Trial2Telemetry): TrialScoreResult {
  const rounds = t.rounds;
  const total = Math.max(1, rounds.length);
  const outrageCount = rounds.filter((r) => r.choice === 'outrage').length;
  const detachCount = rounds.filter((r) => r.choice === 'calm' || r.choice === 'skip').length;
  const avgReactionMs = rounds.reduce((s, r) => s + r.reactionMs, 0) / total;
  const slowRoundsCount = rounds.filter((r) => r.reactionMs >= 6500).length;
  const lateDetach =
    rounds.length >= 4 &&
    rounds.slice(-2).every((r) => r.choice === 'calm' || r.choice === 'skip');

  let score: number;
  let headline: string;
  let reason: string;

  if (avgReactionMs >= 7500 || (slowRoundsCount >= 3 && outrageCount <= 1)) {
    score = clamp(78 + Math.min(18, Math.round((avgReactionMs - 6500) / 300)));
    headline = `平均犹豫 ${sec(avgReactionMs)}（${slowRoundsCount} 轮重度卡顿）`;
    reason = '每条信息都反复权衡停顿过久，触发过度分析反刍预警。';
  } else if (avgReactionMs < 350 && outrageCount <= 2) {
    score = 36;
    headline = `均耗 ${(avgReactionMs / 1000).toFixed(2)}s 极速盲点跳过，未对内容做真实分辨`;
    reason = '触发防作弊极速连点校准：未阅读内容直接连点跳过不计为清醒抽离。';
  } else if (outrageCount >= 4) {
    score = clamp(24 - outrageCount * 2.5);
    headline = `5 屏里点了 ${outrageCount} 次红字挑衅卡片（均耗 ${sec(avgReactionMs)}）`;
    reason = '被顶部的假热度进度条与情绪红字接管，缺少主客体视角抽离。';
  } else if (outrageCount <= 2) {
    score = clamp(58 + (detachCount >= 4 ? 8 : 0) + (lateDetach ? 4 : 0));
    headline = `仅点击 ${outrageCount} 次挑衅内容，${detachCount} 次主动选平静或跳过`;
    reason = '识破进度条的煽动奖励机制，及时从情绪剧本中抽离。';
  } else {
    score = 38;
    headline = `5 屏里点了 ${outrageCount} 次挑衅内容，抽离度一般`;
    reason = '能够偶发跳过冲突信息，但仍多次被高刺激反馈牵引。';
  }

  return {
    score,
    headline,
    evidence: makeEvidence(2, score, 'T2', headline, reason),
    log: {
      trial: 2,
      yao_index: 2,
      title: '三秒快门广场',
      score,
      headline,
      metrics: {
        outrage_count: outrageCount,
        detach_count: detachCount,
        avg_reaction_ms: Math.round(avgReactionMs),
        slow_rounds: slowRoundsCount
      }
    }
  };
}

export function scoreTrial3(t: Trial3Telemetry): TrialScoreResult {
  let correctCount = 0;
  let perseverativeErrors = 0;
  let maxConsecutivePerseveration = 0;
  let curConsecutivePerseveration = 0;
  let setLossErrors = 0;

  let prevRule: WcstRule | null = null;
  let consecutiveCorrectInRule = 0;

  for (const r of t.rounds) {
    const def = WCST_SCHEDULE[r.round - 1];
    if (!def) continue;

    if (prevRule !== null && prevRule !== def.rule) {
      consecutiveCorrectInRule = 0;
      curConsecutivePerseveration = 0;
    }

    const expected = getWcstExpectedCard(def.card, def.rule);
    const isCorrect = r.pickedCardIndex === expected;
    const matchedDim = getWcstMatchedDimension(def.card, r.pickedCardIndex);

    if (isCorrect) {
      correctCount++;
      consecutiveCorrectInRule++;
      curConsecutivePerseveration = 0;
    } else {
      const ruleSwitchJustHappened = def.rule !== 'color';
      const oldRule = def.rule === 'shape' ? 'color' : def.rule === 'count' ? 'shape' : null;

      if (ruleSwitchJustHappened && oldRule && matchedDim === oldRule) {
        perseverativeErrors++;
        curConsecutivePerseveration++;
        if (curConsecutivePerseveration > maxConsecutivePerseveration) {
          maxConsecutivePerseveration = curConsecutivePerseveration;
        }
      } else if (consecutiveCorrectInRule >= 2) {
        // Broke away from a rule that was already working!
        setLossErrors++;
        curConsecutivePerseveration = 0;
      } else {
        curConsecutivePerseveration = 0;
      }
      consecutiveCorrectInRule = 0;
    }

    prevRule = def.rule;
  }

  let score: number;
  let headline: string;
  let reason: string;

  if (setLossErrors >= 2 || (setLossErrors >= 1 && perseverativeErrors === 0 && correctCount <= 7)) {
    score = clamp(78 + Math.min(18, setLossErrors * 7));
    headline = `已连对后仍无故换策略 ${setLossErrors} 次（总正确 ${correctCount}/12）`;
    reason = '规则并未改变却主动推翻有效做法，属于老阳策略震荡。';
  } else if (maxConsecutivePerseveration >= 3 || perseverativeErrors >= 4) {
    score = clamp(24 - perseverativeErrors * 2);
    headline = `规则暗改后沿旧习惯固执撞墙 ${perseverativeErrors} 次（最长连错 ${maxConsecutivePerseveration} 次）`;
    reason = '典型的 WCST 固执性错误，反馈报错后未及时覆写策略权重。';
  } else if (perseverativeErrors <= 2 && correctCount >= 7 && setLossErrors === 0) {
    score = clamp(54 + (correctCount - 7) * 4);
    headline = `12 轮答对 ${correctCount} 次，固执错误仅 ${perseverativeErrors} 次`;
    reason = '隐藏规则切换后能迅速捕捉报错信号并锁定新规律。';
  } else {
    score = clamp(32 + Math.max(0, correctCount - 4) * 3);
    headline = `12 轮答对 ${correctCount} 次，固执错误 ${perseverativeErrors} 次`;
    reason = '存在一定适应能力，但在规则突变时切换速度偏慢。';
  }

  return {
    score,
    headline,
    evidence: makeEvidence(3, score, 'T2', headline, reason),
    log: {
      trial: 3,
      yao_index: 3,
      title: '暗改规则的极速配对',
      score,
      headline,
      metrics: {
        correct_count: correctCount,
        perseverative_errors: perseverativeErrors,
        max_consecutive_perseveration: maxConsecutivePerseveration,
        set_loss_errors: setLossErrors
      }
    }
  };
}

export function scoreTrial4(t: Trial4Telemetry): TrialScoreResult {
  const rounds = t.rounds;
  const total = Math.max(1, rounds.length);
  const doorACount = rounds.filter((r) => r.door === 'A').length;
  const coldChoices = rounds.filter((r) => r.door !== 'A');
  const exploredColdDoors = coldChoices.length;
  const distinctColdDoors = new Set(coldChoices.map((r) => r.door)).size;
  const earlyOptimalIdx = rounds.findIndex((r) => r.door === t.optimalDoor);
  const foundOptimalEarly = earlyOptimalIdx >= 0 && earlyOptimalIdx <= 2;

  const lateRounds = rounds.slice(3); // rounds 4..6
  const lateOptimalCount = lateRounds.filter((r) => r.door === t.optimalDoor).length;
  let lateSwitches = 0;
  for (let i = 1; i < lateRounds.length; i++) {
    if (lateRounds[i]!.door !== lateRounds[i - 1]!.door) lateSwitches++;
  }

  // Choice Shannon entropy normalized to [0, 1] over 3 doors
  const counts: Record<DoorId, number> = { A: 0, B: 0, C: 0 };
  for (const r of rounds) counts[r.door]++;
  let rawEntropy = 0;
  for (const c of Object.values(counts)) {
    if (c === 0) continue;
    const p = c / total;
    rawEntropy -= p * Math.log2(p);
  }
  const choiceEntropy = Math.round((rawEntropy / Math.log2(3)) * 1000) / 1000;

  let score: number;
  let headline: string;
  let reason: string;
  let explicitType: 'player_agency' | 'npc_rigid' | undefined;

  if (doorACount >= 5) {
    score = doorACount === 6 ? 12 : 22;
    headline = `6 轮里 ${doorACount} 次死跟“92% 多数人”标签 A 门`;
    reason = '面对收益暗中衰减仍不敢试探未知冷门，典型从众低探索熵。';
  } else if (exploredColdDoors >= 1 && foundOptimalEarly && lateSwitches >= 2 && lateOptimalCount <= 1) {
    score = clamp(82 + lateSwitches * 5);
    headline = `早已探出最优 ${t.optimalDoor} 门，后 3 轮仍高频乱换 ${lateSwitches} 次`;
    reason = '探明规律后依然无法收敛沉淀，滑入老阳无序瞎折腾。';
  } else if (distinctColdDoors === 2 && lateOptimalCount >= 2) {
    score = clamp(62 + (lateOptimalCount === 3 ? 10 : 4));
    headline = `试遍全部冷门并收敛至最优 ${t.optimalDoor} 门（后半程命中 ${lateOptimalCount}/3）`;
    reason = '广泛探索未知分布后精准收敛（对应 O4 破壁落子）。';
    explicitType = 'player_agency';
  } else if (distinctColdDoors === 1 && lateOptimalCount >= 2) {
    // Steady operator: broke away from the 92% herd label, found the +25 optimal door,
    // and locked in decisively without over-exploring (Y4 bit = 0 -> routes I3 to #11 稳健操盘大师).
    score = clamp(46 + (lateOptimalCount >= 3 ? 4 : 0));
    headline = `试探冷门锁定最优 ${t.optimalDoor} 门后稳健定轨（后半程命中 ${lateOptimalCount}/3）`;
    reason = '果断脱离 92% 从众标签并在验证高回报后迅速定轨深耕（对应 O3 定轨实干）。';
    explicitType = 'player_agency';
  } else {
    score = clamp(34 + exploredColdDoors * 3);
    headline = `探索冷门 ${exploredColdDoors} 次，后半程命中最优门 ${lateOptimalCount}/3`;
    reason = '具备初步打破标签的意愿，但探索后的收敛效率仍不足。';
  }

  return {
    score,
    headline,
    evidence: makeEvidence(4, score, 'T2', headline, reason, explicitType),
    log: {
      trial: 4,
      yao_index: 4,
      title: '92% 的人选了 A 门',
      score,
      headline,
      metrics: {
        door_a_count: doorACount,
        explored_cold_doors: exploredColdDoors,
        distinct_cold_doors: distinctColdDoors,
        late_optimal_count: lateOptimalCount,
        late_switches: lateSwitches,
        choice_entropy: choiceEntropy
      }
    }
  };
}

export function scoreTrial5(t: Trial5Telemetry): TrialScoreResult {
  const [r1, r2] = t.bartRounds;
  const avgPumps = (r1.pumps + r2.pumps) / 2;
  const maxPumps = Math.max(r1.pumps, r2.pumps);
  const popCount = (r1.popped ? 1 : 0) + (r2.popped ? 1 : 0);

  let score: number;
  let headline: string;
  let reason: string;
  let tier: 'T1' | 'T2' | 'T3' = 'T1';

  if (popCount === 2 || (popCount >= 1 && maxPumps >= 8) || avgPumps >= 8.5) {
    score = clamp(80 + Math.min(18, (popCount === 2 ? 10 : 0) + Math.round(Math.max(0, avgPumps - 6) * 2)));
    headline = `气球平均加码 ${avgPumps.toFixed(1)} 次（爆破 ${popCount}/2 次）${t.paidRealCost ? '' : '，且跳过 3 秒长按'}`;
    reason = '风险警报已拉响仍疯狂连点直到炸掉，典型老阳贪婪/算力过载。';
  } else if (!t.paidRealCost && avgPumps <= 2.5) {
    score = clamp(14 + Math.round(avgPumps * 2));
    headline = `气球仅加码 ${avgPumps.toFixed(1)} 次，面对 3 秒长按在 ${sec(t.skipReactionMs)} 直接跳过`;
    reason = '既不敢承受合理风险，又不愿付出 3 秒真实行动代价，属于零落子老阴。';
    tier = 'T3';
  } else if (!t.paidRealCost || avgPumps < 2.5) {
    score = clamp(t.paidRealCost ? 42 : 34);
    headline = t.paidRealCost
      ? `虽完成 3 秒长按，但气球仅敢加码 ${avgPumps.toFixed(1)} 次`
      : `气球加码 ${avgPumps.toFixed(1)} 次，但面对 3 秒长按在 ${sec(t.skipReactionMs)} 点了跳过`;
    reason = t.paidRealCost
      ? '愿意付出微小成本，但风险承受度偏保守。'
      : '具备一定投机试探，但面对枯燥真实的执行代价时选择直接跳过。';
    tier = t.paidRealCost ? 'T1' : 'T2';
  } else {
    const calibrationBonus = avgPumps >= 3 && avgPumps <= 6 ? 8 : 2;
    score = clamp(58 + calibrationBonus + (popCount === 0 ? 4 : 0));
    headline = `气球稳健加码 ${avgPumps.toFixed(1)} 次落袋（爆破 ${popCount}/2），并亲手按满 ${sec(t.holdDurationMs)}`;
    reason = '把风险控制与真实代价校准在少阳最优区间，完成知行合一落子。';
  }

  return {
    score,
    headline,
    evidence: makeEvidence(5, score, tier, headline, reason),
    log: {
      trial: 5,
      yao_index: 5,
      title: '加码气球与 3 秒真代价',
      score,
      headline,
      metrics: {
        avg_pumps: Math.round(avgPumps * 10) / 10,
        max_pumps: maxPumps,
        pop_count: popCount,
        paid_real_cost: t.paidRealCost,
        hold_ms: Math.round(t.holdDurationMs),
        skip_ms: Math.round(t.skipReactionMs)
      }
    }
  };
}

export function scoreTrial6(
  t: Trial6Telemetry,
  objectiveAvg: number
): { result: TrialScoreResult; calibrationGap: number; overconfidenceCrit: boolean } {
  const selfRated = clamp(t.selfRatedPurity);
  const calibrationGap = selfRated - objectiveAvg;
  const overconfidenceCrit =
    (!t.pickedHonest && calibrationGap >= 22 && selfRated >= 70) ||
    (calibrationGap >= 30 && selfRated >= 75);

  let score: number;
  let headline: string;
  let reason: string;

  if (overconfidenceCrit) {
    score = clamp(78 + Math.min(20, Math.round((calibrationGap - 20) * 0.5)));
    headline = `自评纯度 ${selfRated}% vs 手指实录 ${objectiveAvg}%（虚高 +${calibrationGap}%）${t.pickedHonest ? '' : '，且选了体面金句'}`;
    reason = '触发高反差暴击：口头判断与自我感觉极度膨胀，远超前 5 关真实手指表现。';
  } else if (t.timedOut) {
    score = 18;
    headline = `5 秒倒计时内未做出表态，自评 ${selfRated}% vs 实录 ${objectiveAvg}%`;
    reason = '在轻微时间压力下卡顿弃权，外部表达界面的真实度与果断度偏弱。';
  } else if (t.pickedHonest) {
    const absGap = Math.abs(calibrationGap);
    const calibBonus = absGap <= 12 ? 12 : absGap <= 25 ? 6 : 0;
    score = clamp(58 + calibBonus);
    headline = `顶住倒计时选了朴素大实话，自评 ${selfRated}% vs 实录 ${objectiveAvg}%`;
    reason = '去台词度高且自我校准误差小，能够坦诚面对自身盲区。';
  } else {
    score = clamp(32 + (Math.abs(calibrationGap) <= 15 ? 8 : 0));
    headline = `5 秒压力下选了体面金句套话，自评 ${selfRated}% vs 实录 ${objectiveAvg}%`;
    reason = '下意识选择正确废话护体，外部表达界面仍带明显台词感。';
  }

  return {
    calibrationGap,
    overconfidenceCrit,
    result: {
      score,
      headline,
      evidence: makeEvidence(6, score, t.pickedHonest ? 'T2' : 'T3', headline, reason),
      log: {
        trial: 6,
        yao_index: 6,
        title: '台词照妖镜',
        score,
        headline,
        metrics: {
          picked_honest: t.pickedHonest,
          timed_out: t.timedOut,
          choice_ms: Math.round(t.choiceReactionMs),
          self_rated_purity: selfRated,
          objective_avg: objectiveAvg,
          calibration_gap: calibrationGap,
          overconfidence_crit: overconfidenceCrit
        }
      }
    }
  };
}

function buildExamPatch(yaos: YaoResult[]) {
  const cooling: Record<number, string> = {
    1: '下次遇弹窗或新流程先停 2 秒看清小字，把防备心从“全面乱点”收束为“精准扫雷”。',
    2: '遇到刺眼信息给大脑限 3 秒决策窗，不要在无关噪音上反复反刍。',
    3: '一旦连续跑对就先稳住执行，别为了显得聪明而无故推翻有效规则。',
    4: '探明最优解后先吃稳 3 轮红利，停止无意义的随机切换。',
    5: '给投入设置硬止损线（如气球 5 次或项目 2 周），别等红灯爆破才停手。',
    6: '下次汇报前先对照一次真实数据误差，压低自我滤镜带来的虚高自信。'
  };

  const waking: Record<number, string> = {
    1: '今天遇到任何默认勾选或高亮按钮，强制停顿 2 秒再点一次，找回手动开关。',
    2: '下次刷到挑衅性热搜先问一句：是谁想靠我的愤怒涨进度条？然后划走。',
    3: '挑一个最近重复撞墙的小问题，明早主动换一条和过去完全不同的验证路径。',
    4: '本周刻意忽略一次“92% 的人都在做”的标签，花 20 分钟试探一个冷门选项。',
    5: '停止只点跳过白拿保底分，挑一件 3 分钟能完成的小事亲手按住做到头。',
    6: '下次复盘删掉所有正确废话，只写一句“我没验证就盲干了”的大实话。'
  };

  const oldYang = [...yaos].filter((y) => y.state === 'old_yang').sort((a, b) => b.score - a.score)[0];
  const oldYin = [...yaos].filter((y) => y.state === 'old_yin').sort((a, b) => a.score - b.score)[0];
  const highest = [...yaos].sort((a, b) => b.score - a.score)[0]!;
  const lowest = [...yaos].sort((a, b) => a.score - b.score)[0]!;

  return {
    cool_down_action: oldYang
      ? cooling[oldYang.index]!
      : `当前没有过载维度，保持「${DIMENSION_SHORT_NAMES[highest.index]}」（${highest.score}分）的稳态节奏即可。`,
    wake_up_action: oldYin
      ? waking[oldYin.index]!
      : `当前没有明显僵化短板，可顺手对「${DIMENSION_SHORT_NAMES[lowest.index]}」（${lowest.score}分）做一次轻量化升级。`
  };
}

/**
 * Evaluate the 6-trial zero-LLM behavioral exam and emit a canonical AuditReport
 * powered by the exact same deterministic 64-state / 12-archetype kernel.
 */
export function evaluateBehavioralExam(telemetry: BehavioralExamTelemetry): AuditReport {
  const t1 = scoreTrial1(telemetry.trial1);
  const t2 = scoreTrial2(telemetry.trial2);
  const t3 = scoreTrial3(telemetry.trial3);
  const t4 = scoreTrial4(telemetry.trial4);
  const t5 = scoreTrial5(telemetry.trial5);

  const objectiveAvg = clamp((t1.score + t2.score + t3.score + t4.score + t5.score) / 5);
  const t6Wrap = scoreTrial6(telemetry.trial6, objectiveAvg);
  const t6 = t6Wrap.result;

  const scores: ScoreTuple = [t1.score, t2.score, t3.score, t4.score, t5.score, t6.score];
  const iching = computeIChingResult(scores);

  const playerIndex = computePlayerIndexFromScores(scores);
  const npcPercent = 100 - playerIndex;

  const patch = buildExamPatch(iching.yaos);
  const allResults = [t1, t2, t3, t4, t5, t6];
  const evidenceLedger = allResults.map((r) => r.evidence);
  const trialLogs = allResults.map((r) => r.log);

  const oneLineDiagnosis = t6Wrap.overconfidenceCrit
    ? `高反差暴击！你自信自评玩家纯度 ${clamp(telemetry.trial6.selfRatedPurity)}%，但手指实录只有 ${objectiveAvg}%。`
    : iching.archetype.tagline;

  const bottleneckSummary =
    iching.primaryMovingYaos.length === 0
      ? '六个维度均未出现严重僵化或过载，整体处于相对稳态。'
      : `核心拉分点在 ${iching.primaryMovingYaos.map((y) => `「${DIMENSION_SHORT_NAMES[y.index]}」（${y.score}分，${y.state === 'old_yang' ? '过载' : '僵化'}）`).join(' 与 ')}。`;

  const summary = t6Wrap.overconfidenceCrit
    ? `本次抓包结果：NPC 属性 ${npcPercent}% / 玩家属性 ${playerIndex}%。自我感觉与真实手指操作拉开了 +${t6Wrap.calibrationGap}% 的巨大落差。${bottleneckSummary}`
    : `用时 ${sec(telemetry.totalDurationMs)} 完成 6 关行为实验抓包（无大模型、纯硬数据），综合得出 NPC 属性 ${npcPercent}% / 玩家属性 ${playerIndex}%。${bottleneckSummary}`;

  const durationSec = Math.max(1, telemetry.totalDurationMs / 1000);
  const sessionId = `exam_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  return {
    session_id: sessionId,
    standard_version: STANDARD_VERSION,
    created_at: new Date().toISOString(),
    mode: 'exam',
    meta: {
      span_days: 0,
      total_signals: 6,
      sampled_signals: 6,
      confidence: 'high',
      phase: iching.movingYaos.length >= 3 ? 'transition' : 'stable',
      phase_reason: `6 关极速行为实验（耗时 ${durationSec.toFixed(1)} 秒，纯手指操作抓包）`,
      strategic_autopilot_ids: [],
      guardrails_triggered: [],
      evidence_pass_rate: 1,
      rejected_evidence_count: 0,
      pii_scrubbed_count: 0,
      sources_included: []
    },
    pre_metrics: {
      total_signals: 6,
      total_words: 0,
      span_days: 0,
      time_entropy: 0,
      topic_time_entropy: 0,
      regularity_index: 0,
      stationarity_index: 0,
      lexical_repetition_rate: 0,
      cliche_lsm_rate: telemetry.trial6.pickedHonest ? 0 : 1,
      authentic_detail_rate: telemetry.trial6.pickedHonest ? 1 : 0,
      active_passive_ratio: clamp((t1.score + t3.score) / 2) / 100,
      question_to_command_ratio: null,
      off_map_glitch_ratio: clamp((t4.score + t5.score) / 2) / 100
    },
    archetype: {
      id: iching.archetype.id,
      name: iching.archetype.name,
      camp: iching.archetype.camp,
      inner_tier: iching.innerTier,
      outer_tier: iching.outerTier,
      kegan_stage: iching.archetype.kegan_stage,
      tagline: iching.archetype.tagline,
      description: iching.archetype.description,
      hexagram: {
        code: iching.hexagram.code,
        number: iching.hexagram.number,
        name: iching.hexagram.name
      }
    },
    verdict: {
      one_line_diagnosis: oneLineDiagnosis,
      summary,
      player_index: playerIndex
    },
    yaos: iching.yaos,
    raw_scores: scores,
    domain_slices: [
      { domain: 'inner_kernel', player_ratio: clamp((t1.score + t2.score + t3.score) / 3) },
      { domain: 'outer_action', player_ratio: clamp((t4.score + t5.score + t6.score) / 3) }
    ],
    evidence_ledger: evidenceLedger,
    next_patch: {
      target_hexagram: {
        code: iching.targetHexagram.code,
        name: iching.targetHexagram.name
      },
      target_archetype: iching.targetArchetype.name,
      primary_moving_yaos: iching.primaryMovingYaos.map((y) => y.index),
      cool_down_action: patch.cool_down_action,
      wake_up_action: patch.wake_up_action
    },
    behavioral_exam: {
      duration_ms: Math.round(telemetry.totalDurationMs),
      self_rated_purity: clamp(telemetry.trial6.selfRatedPurity),
      objective_avg: objectiveAvg,
      calibration_gap: t6Wrap.calibrationGap,
      overconfidence_crit: t6Wrap.overconfidenceCrit,
      trial_logs: trialLogs
    }
  };
}
