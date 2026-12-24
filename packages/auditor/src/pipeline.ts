import {
  STANDARD_VERSION,
  applyGuardrails,
  computeIChingResult,
  computePreMetrics,
  sampleSignals,
  scrubSignals,
  type ArchetypeInfo,
  type AuditReport,
  type HexagramInfo,
  type ScoreTuple,
  type SignalStream,
  type YaoResult
} from '@npc-audit/core';
import {
  countVerifiedT1Evidence,
  verifyEvidenceLedger
} from './evidence-verifier';
import {
  OpenAICompatibleClient,
  type LlmClientConfig,
  type StructuredLlmClient
} from './llm-client';
import { runLocalHeuristicAudit } from './local-heuristic';
import {
  AdversarialBriefSchema,
  ArbiterOutputSchema,
  buildArbiterPrompt,
  buildDefenderPrompt,
  buildPolisherPrompt,
  buildProfilerPrompt,
  buildProsecutorPrompt,
  PolisherOutputSchema,
  ProfilerOutputSchema,
  type ArbiterOutput,
  type ProfilerOutput
} from './prompts';

export type PipelineStage =
  | 'pii_scrub'
  | 'pre_metrics'
  | 'sampling'
  | 'profiler'
  | 'adversarial_audit'
  | 'arbiter'
  | 'evidence_verify'
  | 'guardrails'
  | 'iching'
  | 'polish'
  | 'done';

export interface PipelineProgressEvent {
  stage: PipelineStage;
  status: 'running' | 'done';
  message: string;
  detail?: Record<string, unknown>;
}

export interface AuditPipelineOptions {
  mode?: 'llm' | 'local';
  llmConfig?: LlmClientConfig;
  llmClient?: StructuredLlmClient;
  scrubPii?: boolean;
  customSensitiveTerms?: string[];
  restorePiiInReport?: boolean;
  onProgress?: (event: PipelineProgressEvent) => void;
}

function buildDeterministicNarrative(params: {
  archetype: ArchetypeInfo;
  hexagram: HexagramInfo;
  targetArchetype: ArchetypeInfo;
  targetHexagram: HexagramInfo;
  primaryMovingYaos: YaoResult[];
  yaos: YaoResult[];
}) {
  const { archetype, hexagram, targetArchetype, targetHexagram, primaryMovingYaos, yaos } = params;

  const oldYang = [...primaryMovingYaos]
    .filter((y) => y.state === 'old_yang')
    .sort((a, b) => b.score - a.score)[0];
  const oldYin = [...primaryMovingYaos]
    .filter((y) => y.state === 'old_yin')
    .sort((a, b) => a.score - b.score)[0];

  const lowestYao = [...yaos].sort((a, b) => a.score - b.score)[0]!;
  const highestYao = [...yaos].sort((a, b) => b.score - a.score)[0]!;

  const one_line_diagnosis = archetype.tagline;

  let summary: string;
  if (primaryMovingYaos.length === 0) {
    summary = `本周期本卦为「${hexagram.name}」，六爻均未触及动爻阈值（当前为静卦）。你在「${archetype.name}」轨道上运行得相当稳定，最高分在${highestYao.name}（${highestYao.score}），相对薄弱处在${lowestYao.name}（${lowestYao.score}）。`;
  } else {
    const movingDesc = primaryMovingYaos
      .map((y) => `${y.name}（${y.score}分，${y.state === 'old_yang' ? '老阳过载' : '老阴僵化'}）`)
      .join(' 与 ');
    summary = `本周期本卦为「${hexagram.name}」，关键动爻落在 ${movingDesc}。这让你当下呈现「${archetype.name}」画像；若顺势完成下面两步微调，可向之卦「${targetHexagram.name} · ${targetArchetype.name}」演进。`;
  }

  const coolDownMap: Record<number, string> = {
    1: '收束并发冲动，本周最多只保留 1 个自驱主实验，其余先放入待办冷库。',
    2: '给复盘设定 15 分钟闹钟，时间到立刻合上笔记本去吃饭或散步，阻断过度内耗。',
    3: '冻结当前方案 7 天，停止反复推翻重写，先让现有版本跑出一份真实反馈。',
    4: '立即叫停 2 个无明确产出的并行新坑，收回被风口和热点抽干的过载算力。',
    5: '强制预留半天无交付窗口，把紧绷的满负荷节奏降回到可持续巡航区。',
    6: '本周减少一半公开点评或情绪输出，把省下来的表达精力换成一次沉默的验证。'
  };

  const wakeUpMap: Record<number, string> = {
    1: '在日程里划出 30 分钟“无 KPI 空白块”，只做一件纯因你好奇而想碰的小事。',
    2: '遇到烦躁或连夜跟风时先停 3 分钟，写下一句：谁定义了这件事的成功标准？',
    3: '挑一个重复抱怨过两次的问题，明天必须执行一次与上周不同的具体做法。',
    4: '在熟悉的安全区外试探 1 个低成本小实验（1 小时内可验证），哪怕看起来没用。',
    5: '停止收藏与口头规划，本周必须交付 1 个真实可展示、带时间成本的最小成品。',
    6: '写下 3 句只属于你自己一手踩坑的真实体感，删掉里面的流行黑话和标准套话。'
  };

  const coolTarget = oldYang?.index ?? (highestYao.score >= 70 ? highestYao.index : 4);
  const wakeTarget = oldYin?.index ?? lowestYao.index;

  return {
    one_line_diagnosis,
    summary,
    cool_down_action:
      primaryMovingYaos.length === 0 && highestYao.score <= 75
        ? `当前没有过载动爻，保持${highestYao.name}（${highestYao.score}分）的巡航节奏，别盲目加码。`
        : coolDownMap[coolTarget]!,
    wake_up_action:
      primaryMovingYaos.length === 0 && lowestYao.score > 50
        ? `当前整体处于健康接管态，可针对${lowestYao.name}（${lowestYao.score}分）做一次轻量化升级。`
        : wakeUpMap[wakeTarget]!
  };
}

function computePlayerIndex(finalScores: ScoreTuple): number {
  // Inner kernel (Y1-Y3) weighted slightly higher so elite NPCs don't masquerade as players
  const weighted =
    finalScores[0] * 0.22 +
    finalScores[1] * 0.22 +
    finalScores[2] * 0.20 +
    finalScores[3] * 0.10 +
    finalScores[4] * 0.18 +
    finalScores[5] * 0.08;
  return Math.min(100, Math.max(0, Math.round(weighted)));
}

/**
 * Full 4-layer audit pipeline:
 * PII scrub → Pre-Metrics → Stratified Sampling → Adversarial Audit (LLM or Local)
 * → Evidence Verification → Hard Guardrails → Deterministic I Ching Kernel → AuditReport
 */
export async function runAuditPipeline(
  stream: SignalStream,
  options: AuditPipelineOptions = {}
): Promise<AuditReport> {
  const mode = options.mode ?? (options.llmClient || options.llmConfig ? 'llm' : 'local');
  const scrubEnabled = options.scrubPii ?? true;
  const emit = options.onProgress ?? (() => {});

  // 1. Local PII scrubbing
  emit({
    stage: 'pii_scrub',
    status: 'running',
    message: scrubEnabled ? '正在执行本地敏感信息脱敏…' : '已跳过本地脱敏'
  });
  const scrubResult = scrubSignals(stream.signals, {
    enabled: scrubEnabled,
    customTerms: options.customSensitiveTerms
  });
  const cleanStream: SignalStream = {
    ...stream,
    signals: scrubResult.signals
  };
  emit({
    stage: 'pii_scrub',
    status: 'done',
    message: `脱敏完成（替换 ${scrubResult.stats.totalReplacements} 处）`,
    detail: { replacements: scrubResult.stats.totalReplacements }
  });

  // 2. Deterministic Pre-Metrics on 100% of signals
  emit({
    stage: 'pre_metrics',
    status: 'running',
    message: '正在计算 5 项本地客观硬指标…'
  });
  const preMetrics = computePreMetrics(cleanStream.signals);
  emit({
    stage: 'pre_metrics',
    status: 'done',
    message: `硬指标计算完成（${preMetrics.total_signals} 条信号 / ${preMetrics.total_words} 有效字 / 跨度 ${preMetrics.span_days} 天）`,
    detail: preMetrics
  });

  // 3. Stratified sampling for semantic audit (keeps 100% for pre-metrics)
  emit({
    stage: 'sampling',
    status: 'running',
    message: '正在执行三段分层采样…'
  });
  const sampled = sampleSignals(cleanStream.signals);
  emit({
    stage: 'sampling',
    status: 'done',
    message: sampled.wasSampled
      ? `长文本已分层采样：${sampled.totalBefore} → ${sampled.signals.length} 条`
      : `信号量在预算内，全量进入语义审计（${sampled.signals.length} 条）`,
    detail: {
      wasSampled: sampled.wasSampled,
      segmentCounts: sampled.segmentCounts
    }
  });

  let profile: ProfilerOutput;
  let arbiter: ArbiterOutput;
  let llmClient: StructuredLlmClient | undefined;

  if (mode === 'llm') {
    llmClient =
      options.llmClient ??
      (options.llmConfig ? new OpenAICompatibleClient(options.llmConfig) : undefined);
    if (!llmClient) {
      throw new Error('LLM 模式需要提供 llmClient 或 llmConfig（baseUrl / model）');
    }

    // Stage A: Profiler
    emit({
      stage: 'profiler',
      status: 'running',
      message: '阶段 A：时位与战略省电模块识别中…'
    });
    profile = await llmClient.completeJson(
      'profiler',
      buildProfilerPrompt(sampled.signals, preMetrics),
      ProfilerOutputSchema
    );
    emit({
      stage: 'profiler',
      status: 'done',
      message: `时位判定：${profile.phase}（豁免 ${profile.strategic_autopilot_ids.length} 条）`,
      detail: {
        phase: profile.phase,
        exemptCount: profile.strategic_autopilot_ids.length
      }
    });

    // Stage B: Parallel Prosecutor & Defender
    emit({
      stage: 'adversarial_audit',
      status: 'running',
      message: '阶段 B：脚本检察官取证 ∥ 玩家辩护人举证（并行对抗中）…'
    });
    const [prosecutor, defender] = await Promise.all([
      llmClient.completeJson(
        'prosecutor',
        buildProsecutorPrompt(sampled.signals, preMetrics, profile),
        AdversarialBriefSchema
      ),
      llmClient.completeJson(
        'defender',
        buildDefenderPrompt(sampled.signals, preMetrics, profile),
        AdversarialBriefSchema
      )
    ]);
    emit({
      stage: 'adversarial_audit',
      status: 'done',
      message: `对抗取证完成（指控 ${prosecutor.findings.length} 条 / 辩护 ${defender.findings.length} 条）`,
      detail: {
        prosecutorCount: prosecutor.findings.length,
        defenderCount: defender.findings.length
      }
    });

    // Stage C: Arbiter
    emit({
      stage: 'arbiter',
      status: 'running',
      message: '阶段 C：终审裁判交叉质证与六爻打分中…'
    });
    arbiter = await llmClient.completeJson(
      'arbiter',
      buildArbiterPrompt(preMetrics, profile, prosecutor, defender),
      ArbiterOutputSchema
    );
    emit({
      stage: 'arbiter',
      status: 'done',
      message: `终审原始分已产出：[${arbiter.raw_scores.map((s) => Math.round(s)).join(', ')}]`
    });

    // Evidence Verification (with 1 targeted Arbiter retry if quotes fail verification)
    emit({
      stage: 'evidence_verify',
      status: 'running',
      message: '正在执行证据回源硬校验（防幻觉）…'
    });
    let verification = verifyEvidenceLedger(arbiter.evidence_ledger, cleanStream.signals);
    if (verification.rejected.length > 0 && verification.verified.length < 2) {
      const retryNote = verification.rejected
        .map((r) => `${r.item.signal_id}(${r.reason})`)
        .join(', ');
      arbiter = await llmClient.completeJson(
        'arbiter_retry',
        buildArbiterPrompt(preMetrics, profile, prosecutor, defender, retryNote),
        ArbiterOutputSchema
      );
      verification = verifyEvidenceLedger(arbiter.evidence_ledger, cleanStream.signals);
    }

    return finalizeReport({
      cleanStream,
      preMetrics,
      sampledCount: sampled.signals.length,
      profile,
      arbiter,
      verification,
      mode: 'llm',
      llmClient,
      scrubStatsCount: scrubResult.stats.totalReplacements,
      restoreText: options.restorePiiInReport
        ? (t: string) => scrubResult.scrubber.restoreText(t)
        : undefined,
      emit
    });
  } else {
    // Local deterministic heuristic mode (zero API key required)
    emit({
      stage: 'profiler',
      status: 'running',
      message: '本地时位与战略省电模块识别中…'
    });
    const localResult = runLocalHeuristicAudit(cleanStream, preMetrics);
    profile = localResult.profile;
    arbiter = localResult.arbiter;
    emit({
      stage: 'profiler',
      status: 'done',
      message: `时位判定：${profile.phase}（豁免 ${profile.strategic_autopilot_ids.length} 条）`
    });

    const prosecutorCount = arbiter.evidence_ledger.filter((e) => e.type === 'npc_rigid').length;
    const defenderCount = arbiter.evidence_ledger.filter((e) => e.type === 'player_agency').length;
    emit({
      stage: 'adversarial_audit',
      status: 'done',
      message: `本地对抗特征提取完成（指控 ${prosecutorCount} 条 / 辩护 ${defenderCount} 条）`
    });
    emit({
      stage: 'arbiter',
      status: 'done',
      message: `原始六爻分已产出：[${arbiter.raw_scores.join(', ')}]`
    });

    emit({
      stage: 'evidence_verify',
      status: 'running',
      message: '正在执行证据回源硬校验…'
    });
    const verification = verifyEvidenceLedger(arbiter.evidence_ledger, cleanStream.signals);

    return finalizeReport({
      cleanStream,
      preMetrics,
      sampledCount: sampled.signals.length,
      profile,
      arbiter,
      verification,
      mode: 'local',
      scrubStatsCount: scrubResult.stats.totalReplacements,
      restoreText: options.restorePiiInReport
        ? (t: string) => scrubResult.scrubber.restoreText(t)
        : undefined,
      emit
    });
  }
}

async function finalizeReport(params: {
  cleanStream: SignalStream;
  preMetrics: ReturnType<typeof computePreMetrics>;
  sampledCount: number;
  profile: ProfilerOutput;
  arbiter: ArbiterOutput;
  verification: ReturnType<typeof verifyEvidenceLedger>;
  mode: 'llm' | 'local';
  llmClient?: StructuredLlmClient;
  scrubStatsCount: number;
  restoreText?: (t: string) => string;
  emit: (event: PipelineProgressEvent) => void;
}): Promise<AuditReport> {
  const {
    cleanStream,
    preMetrics,
    sampledCount,
    profile,
    arbiter,
    verification,
    mode,
    llmClient,
    scrubStatsCount,
    restoreText,
    emit
  } = params;

  emit({
    stage: 'evidence_verify',
    status: 'done',
    message: `回源校验通过 ${verification.verified.length}/${arbiter.evidence_ledger.length} 条（丢弃 ${verification.rejected.length} 条）`,
    detail: {
      verified: verification.verified.length,
      rejected: verification.rejected.length,
      passRate: verification.passRate
    }
  });

  // Guardrails BEFORE I Ching kernel, counting verified real physical action T1 items
  emit({
    stage: 'guardrails',
    status: 'running',
    message: '正在执行 5 条代码级硬护栏校准…'
  });
  const t1EvidenceCount = countVerifiedT1Evidence(verification.verified);
  const calibrated = applyGuardrails({
    rawScores: arbiter.raw_scores,
    t1EvidenceCount,
    spanDays: preMetrics.span_days,
    totalSignals: preMetrics.total_signals,
    totalWords: preMetrics.total_words,
    phase: profile.phase
  });
  emit({
    stage: 'guardrails',
    status: 'done',
    message:
      calibrated.flags.length > 0
        ? `触发硬护栏：${calibrated.flags.join(', ')}`
        : '未触发护栏修正，原始分通过校验',
    detail: { flags: calibrated.flags, confidence: calibrated.confidence, t1EvidenceCount }
  });

  // Deterministic I Ching 64-Hexagram & 12-Archetype Kernel
  emit({
    stage: 'iching',
    status: 'running',
    message: '正在运行确定性六十四卦与 12 原型内核…'
  });
  const iching = computeIChingResult(calibrated.finalScores);
  emit({
    stage: 'iching',
    status: 'done',
    message: `定卦完成：${iching.hexagram.name}（${iching.archetype.name}）`
  });

  // Narrative polish (LLM or deterministic fallback)
  emit({
    stage: 'polish',
    status: 'running',
    message: '正在生成诊断档案与微调补丁…'
  });
  let narrative = buildDeterministicNarrative({
    archetype: iching.archetype,
    hexagram: iching.hexagram,
    targetArchetype: iching.targetArchetype,
    targetHexagram: iching.targetHexagram,
    primaryMovingYaos: iching.primaryMovingYaos,
    yaos: iching.yaos
  });

  if (mode === 'llm' && llmClient) {
    try {
      const polished = await llmClient.completeJson(
        'polisher',
        buildPolisherPrompt({
          archetype: iching.archetype,
          hexagram: iching.hexagram,
          targetArchetype: iching.targetArchetype,
          targetHexagram: iching.targetHexagram,
          primaryMovingYaos: iching.primaryMovingYaos,
          evidence: verification.verified
        }),
        PolisherOutputSchema
      );
      narrative = polished;
    } catch {
      // Gracefully keep deterministic narrative fallback
    }
  }
  emit({
    stage: 'polish',
    status: 'done',
    message: '四段式报告组装完毕'
  });

  const maybeRestore = (text: string) => (restoreText ? restoreText(text) : text);

  const evidenceLedger = verification.verified.map((item) => ({
    ...item,
    excerpt: maybeRestore(item.excerpt),
    reason: maybeRestore(item.reason)
  }));

  const report: AuditReport = {
    session_id: cleanStream.session_id,
    standard_version: STANDARD_VERSION,
    created_at: new Date().toISOString(),
    mode,
    meta: {
      span_days: preMetrics.span_days,
      total_signals: preMetrics.total_signals,
      sampled_signals: sampledCount,
      confidence: calibrated.confidence,
      phase: profile.phase,
      phase_reason: profile.phase_reason,
      strategic_autopilot_ids: profile.strategic_autopilot_ids,
      guardrails_triggered: calibrated.flags,
      evidence_pass_rate: verification.passRate,
      rejected_evidence_count: verification.rejected.length,
      pii_scrubbed_count: scrubStatsCount,
      sources_included: cleanStream.sources_included
    },
    pre_metrics: preMetrics,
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
      one_line_diagnosis: maybeRestore(narrative.one_line_diagnosis),
      summary: maybeRestore(narrative.summary),
      player_index: computePlayerIndex(calibrated.finalScores)
    },
    yaos: iching.yaos,
    raw_scores: [
      Math.round(arbiter.raw_scores[0]),
      Math.round(arbiter.raw_scores[1]),
      Math.round(arbiter.raw_scores[2]),
      Math.round(arbiter.raw_scores[3]),
      Math.round(arbiter.raw_scores[4]),
      Math.round(arbiter.raw_scores[5])
    ],
    domain_slices:
      arbiter.domain_slices.length > 0
        ? arbiter.domain_slices.map((d) => ({
            domain: d.domain,
            player_ratio: Math.min(100, Math.max(0, Math.round(d.player_ratio)))
          }))
        : [{ domain: 'general', player_ratio: computePlayerIndex(calibrated.finalScores) }],
    evidence_ledger: evidenceLedger,
    next_patch: {
      target_hexagram: {
        code: iching.targetHexagram.code,
        name: iching.targetHexagram.name
      },
      target_archetype: iching.targetArchetype.name,
      primary_moving_yaos: iching.primaryMovingYaos.map((y) => y.index),
      cool_down_action: maybeRestore(narrative.cool_down_action),
      wake_up_action: maybeRestore(narrative.wake_up_action)
    }
  };

  emit({
    stage: 'done',
    status: 'done',
    message: `审计完成：${report.archetype.name}（${report.archetype.camp}）`
  });

  return report;
}
