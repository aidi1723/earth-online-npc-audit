import { z } from 'zod';

export const STANDARD_VERSION = 'v3.0' as const;

export interface CoreAxiom {
  id: number;
  title: string;
  summary: string;
}

/**
 * 五条底层公理（v3.0 融合版）：划定判定边界，防误杀与假阳性。
 */
export const CORE_AXIOMS: readonly CoreAxiom[] = [
  {
    id: 1,
    title: '测切片状态，不判终身身份',
    summary: 'Kegan 理论指出人会在不同情境下呈现不同阶层；本系统只审计特定时间窗口内的运行态，不贴永久标签。'
  },
  {
    id: 2,
    title: '主体性 ≠ 能力与成就',
    summary: 'SoAS 与 High Agency 均强调将主体性与效率、听话度、世俗成功或工作狂剥离；在别人定好的赛道拿满分仍是 Kegan 3 阶高阶精英 NPC。'
  },
  {
    id: 3,
    title: '动态平衡优于极端满分',
    summary: '完全被动是纯脚本挂机，但过度亢奋满载也会掉入燃尽与内耗陷阱；保持清醒主导、对琐事主动省电托管才是最可持续的玩家态。'
  },
  {
    id: 4,
    title: '主动规律 ≠ 机械停滞',
    summary: '必须把周期性规律（Regularity）与长期单调停滞（Stationarity）拆开看；为了省电而刻意固化的低决策琐事属于主动托管，不能扣分。'
  },
  {
    id: 5,
    title: '行为代价压倒观点声明',
    summary: '遵循「知行合一」校验，口头宣称独立思考几乎不产生高分，必须看真实付出的时间、机会成本或打破默认路径的社交摩擦。'
  }
] as const;

export const SourceTypeSchema = z.enum([
  'ai_chat',
  'work_log',
  'blog_rss',
  'social_feed',
  'diary',
  'github'
]);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const DomainTagSchema = z.string().min(1);
export type DomainTag = z.infer<typeof DomainTagSchema>;

export const AtomicSignalSchema = z.object({
  signal_id: z.string().min(1),
  timestamp: z.string().min(1),
  source_type: SourceTypeSchema,
  domain_tag: DomainTagSchema.default('general'),
  is_original: z.boolean().default(true),
  content: z.string().min(1),
  context_hint: z.string().optional()
});
export type AtomicSignal = z.infer<typeof AtomicSignalSchema>;

export const SignalStreamWindowSchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  span_days: z.number().nonnegative()
});

export const SignalStreamSchema = z.object({
  session_id: z.string().min(1),
  window: SignalStreamWindowSchema,
  sources_included: z.array(SourceTypeSchema),
  signals: z.array(AtomicSignalSchema)
});
export type SignalStream = z.infer<typeof SignalStreamSchema>;

export const PreMetricsSchema = z.object({
  total_signals: z.number().int().nonnegative(),
  total_words: z.number().int().nonnegative(),
  span_days: z.number().nonnegative(),
  time_entropy: z.number().min(0).max(1),
  topic_time_entropy: z.number().min(0).max(1),
  regularity_index: z.number().min(0).max(1),
  stationarity_index: z.number().min(0).max(1),
  lexical_repetition_rate: z.number().min(0).max(1),
  cliche_lsm_rate: z.number().min(0).max(1),
  authentic_detail_rate: z.number().min(0).max(1),
  active_passive_ratio: z.number().min(0).max(1),
  question_to_command_ratio: z.number().min(0).max(1).nullable(),
  off_map_glitch_ratio: z.number().min(0).max(1)
});
export type PreMetrics = z.infer<typeof PreMetricsSchema>;

export const EvidenceTierSchema = z.enum(['T1', 'T2', 'T3']);
export type EvidenceTier = z.infer<typeof EvidenceTierSchema>;

export const EVIDENCE_WEIGHTS: Record<EvidenceTier, number> = {
  T1: 1.0,
  T2: 0.5,
  T3: 0.1
};

export const PhaseTypeSchema = z.enum(['latent', 'stable', 'transition']);
export type PhaseType = z.infer<typeof PhaseTypeSchema>;

export const ConfidenceLevelSchema = z.enum(['high', 'medium', 'low']);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevelSchema>;

export const YaoStateSchema = z.enum([
  'old_yin',
  'young_yin',
  'young_yang',
  'old_yang'
]);
export type YaoState = z.infer<typeof YaoStateSchema>;

export const GuardrailFlagSchema = z.enum([
  'ACTION_CEILING_TRIGGERED',
  'ELITE_NPC_INTERCEPT',
  'SPAN_TOO_SHORT_Y3_DISABLED',
  'LOW_SAMPLE_SIZE',
  'LOW_WORD_COUNT',
  'LATENT_PHASE_EXEMPTION'
]);
export type GuardrailFlag = z.infer<typeof GuardrailFlagSchema>;

export const YaoIndexSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6)
]);
export type YaoIndex = z.infer<typeof YaoIndexSchema>;

export interface YaoMeta {
  index: YaoIndex;
  code: 'Y1' | 'Y2' | 'Y3' | 'Y4' | 'Y5' | 'Y6';
  trigramRole: 'inner' | 'outer';
  name: string;
  subtitle: string;
  frameworkAnchor: string;
  anchors: {
    old_yin: string;
    young_yin: string;
    young_yang: string;
    old_yang: string;
  };
}

export const YAO_META: readonly YaoMeta[] = [
  {
    index: 1,
    code: 'Y1',
    trigramRole: 'inner',
    name: '默认质询与起念',
    subtitle: '触发源',
    frameworkAnchor: 'High Agency「拒绝把默认当铁律」+ Reddit「非响应式启动」',
    anchors: {
      old_yin: '纯外部催办、焦虑反射，把默认设置当物理定律',
      young_yin: '偶有自发念头，但迅速被外部日程与催促吞没',
      young_yang: '常在无外部施压下主动质疑默认路径并立项',
      old_yang: '频繁并发大量强内生冲动，缺乏节制与收束'
    }
  },
  {
    index: 2,
    code: 'Y2',
    trigramRole: 'inner',
    name: '主客体转化力',
    subtitle: '视角抽离',
    frameworkAnchor: 'Kegan Subject-Object Shift + MAAS 正念觉察',
    anchors: {
      old_yin: '被情绪、头衔与群体评价完全绑架（锁死在 Subject）',
      young_yin: '仅在受挫后被动复盘失误，不审视底层前提',
      young_yang: '能把自身情绪、群体规则抽离为可分析对象（Object）',
      old_yang: '极度高频自我剖析，陷入过度反刍内耗（Rumination Trap）'
    }
  },
  {
    index: 3,
    code: 'Y3',
    trigramRole: 'inner',
    name: '策略覆写与迭代',
    subtitle: '权重更新',
    frameworkAnchor: 'Kegan 5 阶框架自省 + KnowHub 错题覆写机制',
    anchors: {
      old_yin: '跨周期重复相同抱怨与同类踩坑（FSM 权重冻结）',
      young_yin: '意识到问题，但后续行动记录纹丝不动',
      young_yang: '出现清晰“踩坑 → 修正假设 → 改变做法”闭环',
      old_yang: '高频推翻重来，策略震荡、难以沉淀'
    }
  },
  {
    index: 4,
    code: 'Y4',
    trigramRole: 'outer',
    name: '有效探索熵与不盲从',
    subtitle: '边界试探',
    frameworkAnchor: 'Song 时序熵 + High Agency Disagreeability 与观点不可预测性',
    anchors: {
      old_yin: '轨迹与偏好高度可压缩预测，严格迎合主流',
      young_yin: '仅在熟悉安全区边缘微调，紧跟主流攻略',
      young_yang: '定期脱离默认收益函数进行跨界探索、敢承受异类代价',
      old_yang: '盲目追风口、短期铺开过多战线，分散失焦'
    }
  },
  {
    index: 5,
    code: 'Y5',
    trigramRole: 'outer',
    name: '物理落子与行动偏置',
    subtitle: '真实代价',
    frameworkAnchor: 'High Agency Bias to Action + SoAS 正向行动归属',
    anchors: {
      old_yin: '零 T1 落地，停留在收藏、空想或情绪吐槽',
      young_yin: '仅完成外部派发的基础交付，无自主落子',
      young_yang: '能跨过最小第一步，付出真实成本跑完验证闭环',
      old_yang: '透支型极限交付，已显现生理燃尽风险'
    }
  },
  {
    index: 6,
    code: 'Y6',
    trigramRole: 'outer',
    name: '语言真实度与去台词',
    subtitle: '外部界面',
    frameworkAnchor: 'LIWC-22 Authentic、LSM（低从众匹配）与认知张力',
    anchors: {
      old_yin: '高频行业黑话、官腔套话与二手观点复读',
      young_yin: '二手观点拼接为主，缺少一手体感与具体细节',
      young_yang: '一手踩坑体感、清晰个人视角与真实认知张力',
      old_yang: '高密度锐评输出，但表达能耗远超现实行动'
    }
  }
] as const;

export const YaoResultSchema = z.object({
  index: YaoIndexSchema,
  name: z.string(),
  score: z.number().int().min(0).max(100),
  bit: z.union([z.literal(0), z.literal(1)]),
  state: YaoStateSchema,
  label: z.string(),
  is_moving: z.boolean()
});
export type YaoResult = z.infer<typeof YaoResultSchema>;

export const InnerTierSchema = z.enum(['I1', 'I2', 'I3']);
export type InnerTier = z.infer<typeof InnerTierSchema>;

export interface KeganStageInfo {
  stage: string;
  label: string;
  summary: string;
}

export const KEGAN_TIER_MAP: Record<InnerTier, KeganStageInfo> = {
  I1: {
    stage: 'Kegan 3 阶',
    label: '社会化心智（托管内核）',
    summary: '自我由他人期待与群体规范编织，高度依赖外部打分与默认轨道。'
  },
  I2: {
    stage: 'Kegan 3→4 阶',
    label: '过渡觉醒态（半醒内核）',
    summary: '已开始察觉群体脚本与情绪惯性，但自主覆写闭环尚未彻底稳固。'
  },
  I3: {
    stage: 'Kegan 4–5 阶',
    label: '自主编写 / 自我转化心智（主控内核）',
    summary: '完成主客体转化，能把群体规则乃至自身旧框架作为对象持续审视与改写。'
  }
};

export const OuterTierSchema = z.enum(['O1', 'O2', 'O3', 'O4']);
export type OuterTier = z.infer<typeof OuterTierSchema>;

export const HexagramInfoSchema = z.object({
  code: z.string().regex(/^[01]{6}$/),
  number: z.number().int().min(1).max(64),
  name: z.string(),
  upper_trigram: z.string(),
  lower_trigram: z.string()
});
export type HexagramInfo = z.infer<typeof HexagramInfoSchema>;

export const ArchetypeInfoSchema = z.object({
  id: z.number().int().min(1).max(12),
  name: z.string(),
  camp: z.string(),
  inner_tier: InnerTierSchema,
  outer_tier: OuterTierSchema,
  kegan_stage: z.string(),
  tagline: z.string(),
  description: z.string()
});
export type ArchetypeInfo = z.infer<typeof ArchetypeInfoSchema>;

export const DomainSliceSchema = z.object({
  domain: z.string(),
  player_ratio: z.number().int().min(0).max(100)
});
export type DomainSlice = z.infer<typeof DomainSliceSchema>;

export const EvidenceTypeSchema = z.enum(['npc_rigid', 'player_agency']);
export type EvidenceType = z.infer<typeof EvidenceTypeSchema>;

export const EvidenceItemSchema = z.object({
  yao_index: YaoIndexSchema,
  type: EvidenceTypeSchema,
  tier: EvidenceTierSchema,
  signal_id: z.string(),
  timestamp: z.string(),
  excerpt: z.string(),
  reason: z.string()
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const NextPatchSchema = z.object({
  target_hexagram: z.object({
    code: z.string().regex(/^[01]{6}$/),
    name: z.string()
  }),
  target_archetype: z.string(),
  primary_moving_yaos: z.array(YaoIndexSchema),
  cool_down_action: z.string(),
  wake_up_action: z.string()
});
export type NextPatch = z.infer<typeof NextPatchSchema>;

export const BehavioralExamTrialLogSchema = z.object({
  trial: z.number().int().min(1).max(6),
  yao_index: YaoIndexSchema,
  title: z.string(),
  score: z.number().int().min(0).max(100),
  headline: z.string(),
  metrics: z.record(z.union([z.string(), z.number(), z.boolean()]))
});
export type BehavioralExamTrialLog = z.infer<typeof BehavioralExamTrialLogSchema>;

export const BehavioralExamSummarySchema = z.object({
  duration_ms: z.number().nonnegative(),
  self_rated_purity: z.number().int().min(0).max(100),
  objective_avg: z.number().int().min(0).max(100),
  calibration_gap: z.number().int(),
  overconfidence_crit: z.boolean(),
  trial_logs: z.array(BehavioralExamTrialLogSchema)
});
export type BehavioralExamSummary = z.infer<typeof BehavioralExamSummarySchema>;

export const AuditReportSchema = z.object({
  session_id: z.string(),
  standard_version: z.string().default(STANDARD_VERSION),
  created_at: z.string(),
  mode: z.enum(['llm', 'local', 'exam']),
  meta: z.object({
    span_days: z.number().nonnegative(),
    total_signals: z.number().int().nonnegative(),
    sampled_signals: z.number().int().nonnegative(),
    confidence: ConfidenceLevelSchema,
    phase: PhaseTypeSchema,
    phase_reason: z.string(),
    strategic_autopilot_ids: z.array(z.string()),
    guardrails_triggered: z.array(GuardrailFlagSchema),
    evidence_pass_rate: z.number().min(0).max(1),
    rejected_evidence_count: z.number().int().nonnegative(),
    pii_scrubbed_count: z.number().int().nonnegative(),
    sources_included: z.array(SourceTypeSchema)
  }),
  pre_metrics: PreMetricsSchema,
  archetype: z.object({
    id: z.number().int().min(1).max(12),
    name: z.string(),
    camp: z.string(),
    inner_tier: InnerTierSchema,
    outer_tier: OuterTierSchema,
    kegan_stage: z.string(),
    tagline: z.string(),
    description: z.string(),
    hexagram: z.object({
      code: z.string().regex(/^[01]{6}$/),
      number: z.number().int().min(1).max(64).optional(),
      name: z.string()
    })
  }),
  verdict: z.object({
    one_line_diagnosis: z.string(),
    summary: z.string(),
    player_index: z.number().int().min(0).max(100)
  }),
  yaos: z.array(YaoResultSchema).length(6),
  raw_scores: z.tuple([
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number()
  ]),
  domain_slices: z.array(DomainSliceSchema),
  evidence_ledger: z.array(EvidenceItemSchema),
  next_patch: NextPatchSchema,
  behavioral_exam: BehavioralExamSummarySchema.optional()
});
export type AuditReport = z.infer<typeof AuditReportSchema>;

export type ScoreTuple = [number, number, number, number, number, number];
