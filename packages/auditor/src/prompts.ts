import { z } from 'zod';
import {
  CORE_AXIOMS,
  YAO_META,
  DomainSliceSchema,
  EvidenceTierSchema,
  EvidenceTypeSchema,
  PhaseTypeSchema,
  YaoIndexSchema,
  type ArchetypeInfo,
  type AtomicSignal,
  type EvidenceItem,
  type HexagramInfo,
  type PreMetrics,
  type YaoResult
} from '@npc-audit/core';
import type { ChatMessage } from './llm-client';

export const ProfilerOutputSchema = z.object({
  phase: PhaseTypeSchema,
  phase_reason: z.string().min(1),
  strategic_autopilot_ids: z.array(z.string()).default([]),
  strategic_autopilot_summary: z.string().default('')
});
export type ProfilerOutput = z.infer<typeof ProfilerOutputSchema>;

export const RawEvidenceItemSchema = z.object({
  yao_index: YaoIndexSchema,
  type: EvidenceTypeSchema,
  tier: EvidenceTierSchema,
  signal_id: z.string().min(1),
  excerpt: z.string().min(1),
  reason: z.string().min(1)
});
export type RawEvidenceItem = z.infer<typeof RawEvidenceItemSchema>;

export const AdversarialBriefSchema = z.object({
  stance_summary: z.string().default(''),
  findings: z.array(RawEvidenceItemSchema).default([])
});
export type AdversarialBrief = z.infer<typeof AdversarialBriefSchema>;

export const ArbiterOutputSchema = z.object({
  raw_scores: z.tuple([
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number()
  ]),
  domain_slices: z.array(DomainSliceSchema).default([]),
  evidence_ledger: z.array(RawEvidenceItemSchema).default([]),
  rationale: z.string().default('')
});
export type ArbiterOutput = z.infer<typeof ArbiterOutputSchema>;

export const PolisherOutputSchema = z.object({
  one_line_diagnosis: z.string().min(1),
  summary: z.string().min(1),
  cool_down_action: z.string().min(1),
  wake_up_action: z.string().min(1)
});
export type PolisherOutput = z.infer<typeof PolisherOutputSchema>;

function formatSignalsForPrompt(signals: AtomicSignal[]): string {
  return signals
    .map((s) => {
      const orig = s.is_original ? '原创' : '非原创/转发';
      const hint = s.context_hint ? ` | hint=${s.context_hint}` : '';
      return `[${s.signal_id}] ${s.timestamp.slice(0, 16)} | ${s.source_type} | ${s.domain_tag} | ${orig}${hint}\n${s.content}`;
    })
    .join('\n---\n');
}

function formatYaoAnchorsTable(): string {
  return YAO_META.map(
    (y) =>
      `${y.code}(${y.name}/${y.subtitle}) — 理论锚点: ${y.frameworkAnchor}\n` +
      `  0-25(老阴/僵化): ${y.anchors.old_yin}\n` +
      `  26-50(少阴/托管): ${y.anchors.young_yin}\n` +
      `  51-75(少阳/健康接管): ${y.anchors.young_yang}\n` +
      `  76-100(老阳/过载预警): ${y.anchors.old_yang}`
  ).join('\n');
}

function formatAxiomsBlock(): string {
  return CORE_AXIOMS.map((a) => `${a.id}. ${a.title}：${a.summary}`).join('\n');
}

export function buildProfilerPrompt(
  signals: AtomicSignal[],
  preMetrics: PreMetrics
): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `你是「地球 Online」v3.0 融合版主体性审计流水线的【阶段 A：时位与战略托管识别器】。
任务：
1. 根据本地硬指标与原子信号流，判断用户当前所处周期时位（phase）：
   - latent：潜伏蓄力/高强度闭关交付期（内核清醒但主动压低外部探索熵）
   - stable：平稳常规期
   - transition：震荡转型期（密集试错、推翻或切换轨道）
2. 严格区分「规律性（regularity_index）」与「停滞度（stationarity_index）」（公理 4：主动规律 ≠ 机械停滞）：
   - 只有明确包含“为了腾出算力/专注核心目标而有意固定下来”的省电习惯才列入 strategic_autopilot_ids 豁免。
   - 纯被动打卡、麻木重复或高停滞抱怨绝不能列入豁免。
只输出合法 JSON：{"phase":"latent|stable|transition","phase_reason":"...","strategic_autopilot_ids":["sig_0001"],"strategic_autopilot_summary":"..."}`
    },
    {
      role: 'user',
      content: `本地硬指标（v3.0）：${JSON.stringify(preMetrics)}\n\n信号流（共 ${signals.length} 条）：\n${formatSignalsForPrompt(signals)}`
    }
  ];
}

export function buildProsecutorPrompt(
  signals: AtomicSignal[],
  preMetrics: PreMetrics,
  profile: ProfilerOutput
): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `你是「地球 Online」v3.0 融合版主体性审计流水线的【阶段 B1：脚本检察官】。
你的立场强制偏苛刻，严格依据以下三大 NPC 判据取证：
- Kegan 3 阶（社会化心智）：自我由他人期待、头衔和群体打分编织，陷在自动发生的负向主体感中。
- Low Agency：把系统默认设置当成不可改变的物理定律，把“No”当成终点；只高效执行外部 KPI 却从不质疑奖励函数。
- FSM 响应式生存 + 高 LSM / 低 Authentic：没有外部催促/焦虑就不启动，跨周期重复抱怨、套话/黑话复读或纯口头宏愿。
硬约束：
1. 必须尊重豁免列表 strategic_autopilot_ids：不要把已确认主动设计的省电模块误判为僵化病灶。
2. 每条指控必须附带原样摘录（一字不改地复制自原文）的 excerpt、对应的 signal_id、yao_index(1-6)、tier(T1/T2/T3)、type 固定为 "npc_rigid"、reason。
3. 严禁编造不存在的 signal_id 或篡改原话！
证据等级定义：
- T1（行动代价，权重1.0）：已实际付出时间/金钱/社交摩擦或推翻沉没成本的已完成事实（注：已完成上线、连夜部署等外部驱动/盲动交付事实也属 T1，但 type 标为 "npc_rigid"）。
- T2（思维轨迹，权重0.5）：针对具体对象的推理、质疑、拆解与迁移。
- T3（自我声明，权重0.1）：单纯态度表态、情绪宣泄、金句复读、纯转发或口头计划（严禁将口头计划或情绪锐评标为 T1）。
只输出合法 JSON：{"stance_summary":"...","findings":[{"yao_index":2,"type":"npc_rigid","tier":"T2","signal_id":"sig_0001","excerpt":"...","reason":"..."}]}`
    },
    {
      role: 'user',
      content: `本地硬指标（v3.0）：${JSON.stringify(preMetrics)}\n阶段A时位：${JSON.stringify(profile)}\n\n信号流：\n${formatSignalsForPrompt(signals)}`
    }
  ];
}

export function buildDefenderPrompt(
  signals: AtomicSignal[],
  preMetrics: PreMetrics,
  profile: ProfilerOutput
): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `你是「地球 Online」v3.0 融合版主体性审计流水线的【阶段 B2：玩家辩护人】。
你的立场强制偏发掘，严格依据以下三大玩家判据举证：
- High Agency 三轮车：清晰思考 + 行动偏置（Bias to Action）+ 不盲从与观点不可预测性（Disagreeability）。
- Kegan 主客体转化（Subject-Object Shift）：能把自身情绪、群体规则乃至旧框架抽离为可分析、可改写的对象。
- 认知张力（Cognitive Tension）与 LIWC Authentic：一手踩坑细节、坦诚修正错误、真实代价的 T1 物理落子。
硬约束：
1. 每条证据必须附带原样摘录（一字不改地复制自原文）的 excerpt、对应的 signal_id、yao_index(1-6)、tier(T1/T2/T3)、type 固定为 "player_agency"、reason。
2. 严禁把“老板派发的常规 KPI 交付”包装为内生起念或自主 T1 落子；严禁把“纯口号/收藏/转发”标记为 T1！
3. 严禁编造不存在的 signal_id 或篡改原话！
只输出合法 JSON：{"stance_summary":"...","findings":[{"yao_index":5,"type":"player_agency","tier":"T1","signal_id":"sig_0001","excerpt":"...","reason":"..."}]}`
    },
    {
      role: 'user',
      content: `本地硬指标（v3.0）：${JSON.stringify(preMetrics)}\n阶段A时位：${JSON.stringify(profile)}\n\n信号流：\n${formatSignalsForPrompt(signals)}`
    }
  ];
}

export function buildArbiterPrompt(
  preMetrics: PreMetrics,
  profile: ProfilerOutput,
  prosecutor: AdversarialBrief,
  defender: AdversarialBrief,
  retryNote?: string
): ChatMessage[] {
  const retryBlock = retryNote
    ? `\n\n【重要修正提醒】上一轮裁判输出中有证据未通过回源校验：${retryNote}。请确保 evidence_ledger 中每一条 excerpt 都逐字来自检辩双方引用的原始片段，绝不改写！`
    : '';

  return [
    {
      role: 'system',
      content: `你是「地球 Online」v3.0 融合版主体性审计流水线的【阶段 C：终审裁判】。
任务：交叉质证检察官起诉书与辩护人辩护词，结合客观本地硬指标（含规律性 vs 停滞度、套话率 LSM、真实度 Authentic、主动被动比、非主线毛刺率），剔除无 T1/T2 支撑的空泛评价，给出六爻原始整数分 raw_scores[y1..y6]（0-100）、分领域玩家占比 domain_slices 以及选定的核心铁证 evidence_ledger（4-12 条，正反兼顾，必须逐字引用原 excerpt）。

五条底层公理（不可违背）：
${formatAxiomsBlock()}

六爻打分锚点（严格执行）：
${formatYaoAnchorsTable()}

关键防误判原则：
- 零真实 T1 物理行动落子时（仅口头计划/转发/锐评），Y5 必须给低分（≤45）。
- 只高效执行外部 KPI、缺乏自我质疑和内生动机时（高产 Kegan 3 阶精英打工人），Y1/Y2/Y3 应低于 50，已完成交付事实可记为 type:"npc_rigid" + tier:"T1"，Y5 可在 51-75。
- 高频嘴炮锐评但零物理行动时，Y6 可以较高，Y5 必须低于 45。
- 主动设计的极简自律省电模块（strategic_autopilot）不应拖累 Y1/Y2/Y3。
- 高强度追风口铺摊子且缺乏反思时，连夜部署等真实耗能事实可记为 type:"npc_rigid" + tier:"T1"，Y4 给老阳高分（≥76），Y2 给老阴低分（≤25）。

只输出合法 JSON：
{"raw_scores":[32,19,41,86,68,59],"domain_slices":[{"domain":"work","player_ratio":34}],"evidence_ledger":[{"yao_index":2,"type":"npc_rigid","tier":"T2","signal_id":"sig_0001","excerpt":"...","reason":"..."}],"rationale":"..."}`
    },
    {
      role: 'user',
      content: `本地硬指标（v3.0）：${JSON.stringify(preMetrics)}\n阶段A时位：${JSON.stringify(profile)}\n\n检察官起诉书：${JSON.stringify(prosecutor)}\n\n辩护人辩护词：${JSON.stringify(defender)}${retryBlock}`
    }
  ];
}

export function buildPolisherPrompt(params: {
  archetype: ArchetypeInfo;
  hexagram: HexagramInfo;
  targetArchetype: ArchetypeInfo;
  targetHexagram: HexagramInfo;
  primaryMovingYaos: YaoResult[];
  evidence: EvidenceItem[];
}): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `你是「地球 Online」v3.0 融合版主体性审计报告的白话润色官。
用犀利、克制、幽默但不爹味的大白话，把确定性算出的本卦原型、Kegan 阶层映射、关键动爻证据与目标之卦，转写为简洁的四段式建议：
- one_line_diagnosis：一句话扎心诊断（20-45字）
- summary：简短现状解读（60-120字，不要编造输入中没有的事实，也不要堆砌晦涩学术术语）
- cool_down_action：针对老阳过载或最耗能盲区的降温动作（具体可执行）
- wake_up_action：针对老阴僵化或当前短板的唤醒动作（明天就能做）
只输出合法 JSON：{"one_line_diagnosis":"...","summary":"...","cool_down_action":"...","wake_up_action":"..."}`
    },
    {
      role: 'user',
      content: JSON.stringify({
        本卦: `${params.hexagram.name} (${params.hexagram.code})`,
        当前原型: `${params.archetype.name} [${params.archetype.camp}]`,
        Kegan阶层: params.archetype.kegan_stage,
        主推动爻: params.primaryMovingYaos.map((y) => ({
          yao: `Y${y.index} ${y.name}`,
          score: y.score,
          state: y.label
        })),
        目标之卦: `${params.targetHexagram.name} (${params.targetHexagram.code})`,
        目标原型: `${params.targetArchetype.name} [${params.targetArchetype.camp}]`,
        核心铁证: params.evidence.slice(0, 4).map((e) => ({
          yao: `Y${e.yao_index}`,
          type: e.type,
          tier: e.tier,
          excerpt: e.excerpt.slice(0, 80)
        }))
      })
    }
  ];
}
