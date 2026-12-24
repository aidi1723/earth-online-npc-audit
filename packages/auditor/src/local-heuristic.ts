import type {
  AtomicSignal,
  DomainSlice,
  PhaseType,
  PreMetrics,
  ScoreTuple,
  SignalStream
} from '@npc-audit/core';
import type { ArbiterOutput, ProfilerOutput, RawEvidenceItem } from './prompts';

const INTRINSIC_RE = /(好奇|想验证|我自己决定|主动发起|不想再按默认|自驱|感兴趣|非\s*kpi|自己立项|拆解底层|顺着直觉|写下真实|独立实验|拒绝无意义|为什么默认|打破默认|不按默认|凭什么只能|质疑默认|拒绝默认)/i;
const EXTERNAL_DRIVE_RE = /(老板要求|领导催|按排期|kpi|okr|客户催|群里都在|大家都在做|怕落后|焦虑|必须按模板|上级指派|需求方|打卡|周会汇报|绩效)/i;
const SELF_OBS_RE = /(察觉|盲区|惯性|触发点|抽离|第三视角|发现自己|反思自己|情绪反应|为什么我总是|偏差|审视前提|意识到自己|跳出视角|当作对象|审视规则|意识到自己在)/i;
const EMOTION_LOCK_RE = /(烦死了|好累|崩溃|凭什么|又是锅|垃圾需求|心累|麻木|无语|焦虑到睡不着|受不了|算了无所谓)/;
const OVER_RUMINATE_RE = /(反复内耗|失眠复盘|疯狂剖析|过度自省|自我怀疑到|想了三遍还是)/;
const STRATEGY_UPDATE_RE = /(推翻|重做|修正|调整策略|不再这么做|改为|换成新做法|砍掉|止损|闭环|上次踩坑.{0,18}这次|复盘后改|重写规则|删掉旧流程|退出群|退订)/;
const STUCK_COMPLAINT_RE = /(还是老样子|依然没有改变|又是同样的问题|第\d+次踩|说了好几次还是|没精力改|下周再说|先这样吧|继续拖)/;
const CHURN_RE = /(又换了第|推翻全部重来|第三套新方案|每天改一次方向|全部重写)/;
const EXPLORE_RE = /(跨界|新领域|非主流|冷门|自己造|实验|原型|demo|试探|打破常规|不同视角|逆向|不跟风|逆共识|承受异类|和主流看法不同|反对默认)/i;
const FOMO_SCATTER_RE = /(追风口|风口|all in|太火了|爆火|连夜部署|先跑通再说|还没想好怎么用|又开了个新坑|同时开了|同时推进\s*[3-9]\s*个|新赛道|怕错过|错过就晚了|赶紧上车|热搜)/i;
const AUTOPILOT_EXEMPT_RE = /(主动设计|刻意简化|省电|固定时间腾出|减少决策耗能|留给核心|低熵|精简生活|战略性重复|不追热点|只聚焦)/;
const ROUTINE_RE = /(准点打卡|照常完成|按流程|例行|固定流程|重复维护|模板输出|常规交付|按时提交|照旧)/;
const T1_AGENCY_RE = /(上线了自己|发布了|开源了|公开修正|亲自做出|实际砍掉|已放弃|拒绝了.{0,10}需求|从零做出|提交了\s*pr|完成原型|花.{0,6}(小时|天|元|块).{0,12}(做出|写完|重构|验证)|跑通了.{0,8}最小可用|正式停用|删掉了旧|写完并发布|交付了自己|退出无意义)/i;
const T1_WORK_ONLY_RE = /(已完成.{0,10}(需求|排期|上线|交付|评审|报表|文档)|bug\s*清零|按时上线|交付率\s*100%|零故障|超额完成\s*kpi|响应客户|完成本季度)/i;
const OVERLOAD_DELIVERY_RE = /(连续熬夜|通宵|凌晨\s*[1-5]\s*点|透支|发烧还在|精力见底|心悸|连轴转|加班到)/;
const TALK_ONLY_RE = /(准备开始|打算下周|早晚要|总有一天|大家都是草台班子|看透了|人间清醒|说白了|本质上都是|收藏了|先马住|买课|立个\s*flag|迟早要做)/;
const CLICHE_RE = /(赋能|抓手|闭环生态|降本增效|拉齐认知|对齐颗粒度|心智占领|底层逻辑是|颠覆行业|全网最强|破局之路|打通链路)/;
const ORIGINAL_VOICE_RE = /(我自己的踩坑|实测下来|一手经验|反对这个默认说法|和主流看法不同|亲自验证|不认同|具体案例|矛盾在于|权衡下来|代价是|原来以为.{0,12}结果|一方面.{0,12}另一方面)/;
const SHARP_CRITIC_RE = /(锐评|骂醒|全是垃圾|真可笑|一眼假|装货|韭菜|全在吹牛|讽刺|嘲讽)/;

function clamp(n: number): number {
  return Math.min(100, Math.max(0, Math.round(n)));
}

function makeExcerpt(content: string, maxLen = 96): string {
  const clean = content.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen)}…`;
}

export interface LocalHeuristicResult {
  profile: ProfilerOutput;
  arbiter: ArbiterOutput;
}

/**
 * Deterministic zero-API-key heuristic auditor for instant demo & offline CLI use.
 * Produces structured outputs identical in shape to the 3-stage LLM pipeline so
 * verification, guardrails, and the I Ching kernel run identically in both modes.
 */
export function runLocalHeuristicAudit(
  stream: SignalStream,
  preMetrics: PreMetrics
): LocalHeuristicResult {
  const signals = stream.signals;
  const n = Math.max(1, signals.length);

  let intrinsicHits = 0;
  let externalDriveHits = 0;
  let selfObsHits = 0;
  let emotionLockHits = 0;
  let overRuminateHits = 0;
  let strategyUpdateHits = 0;
  let stuckHits = 0;
  let churnHits = 0;
  let exploreHits = 0;
  let fomoScatterHits = 0;
  let autopilotExemptHits = 0;
  let routineHits = 0;
  let t1AgencyHits = 0;
  let t1WorkOnlyHits = 0;
  let t1FranticHits = 0;
  let overloadHits = 0;
  let talkOnlyHits = 0;
  let clicheHits = 0;
  let originalVoiceHits = 0;
  let sharpCriticHits = 0;
  let repostHits = 0;

  const strategicAutopilotIds: string[] = [];
  const evidenceCandidates: Array<RawEvidenceItem & { priority: number }> = [];

  for (const sig of signals) {
    const text = sig.content;

    const isIntrinsic = INTRINSIC_RE.test(text);
    const isExternal = EXTERNAL_DRIVE_RE.test(text);
    const isSelfObs = SELF_OBS_RE.test(text);
    const isEmotionLock = EMOTION_LOCK_RE.test(text);
    const isOverRuminate = OVER_RUMINATE_RE.test(text);
    const isUpdate = STRATEGY_UPDATE_RE.test(text);
    const isStuck = STUCK_COMPLAINT_RE.test(text);
    const isChurn = CHURN_RE.test(text);
    const isExplore = EXPLORE_RE.test(text);
    const isFomo = FOMO_SCATTER_RE.test(text);
    const isExempt = AUTOPILOT_EXEMPT_RE.test(text);
    const isRoutine = ROUTINE_RE.test(text);
    const isT1Agency = T1_AGENCY_RE.test(text);
    const isT1Work = T1_WORK_ONLY_RE.test(text);
    const isOverload = OVERLOAD_DELIVERY_RE.test(text);
    const isT1Frantic =
      isOverload || (isFomo && /(部署|上线|搭了|复刻|推进|开了|塞进)/.test(text));
    const isTalkOnly = TALK_ONLY_RE.test(text);
    const isCliche = CLICHE_RE.test(text);
    const isOriginalVoice = ORIGINAL_VOICE_RE.test(text);
    const isSharpCritic = SHARP_CRITIC_RE.test(text);

    if (isIntrinsic) intrinsicHits++;
    if (isExternal) externalDriveHits++;
    if (isSelfObs) selfObsHits++;
    if (isEmotionLock) emotionLockHits++;
    if (isOverRuminate) overRuminateHits++;
    if (isUpdate) strategyUpdateHits++;
    if (isStuck) stuckHits++;
    if (isChurn) churnHits++;
    if (isExplore) exploreHits++;
    if (isFomo) fomoScatterHits++;
    if (isExempt) {
      autopilotExemptHits++;
      strategicAutopilotIds.push(sig.signal_id);
    }
    if (isRoutine) routineHits++;
    if (isT1Agency) t1AgencyHits++;
    if (isT1Work) t1WorkOnlyHits++;
    if (isT1Frantic) t1FranticHits++;
    if (isOverload) overloadHits++;
    if (isTalkOnly) talkOnlyHits++;
    if (isCliche) clicheHits++;
    if (isOriginalVoice) originalVoiceHits++;
    if (isSharpCritic) sharpCriticHits++;
    if (!sig.is_original) repostHits++;

    // Collect verbatim evidence candidates
    if (isT1Agency && !isTalkOnly) {
      evidenceCandidates.push({
        yao_index: 5,
        type: 'player_agency',
        tier: 'T1',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '存在真实成本与自主意愿支撑的物理落子事实',
        priority: 100
      });
    } else if (isT1Work && !isIntrinsic && !isSelfObs) {
      evidenceCandidates.push({
        yao_index: 5,
        type: 'npc_rigid',
        tier: 'T1',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '高效完成外部派发交付（真实 T1 执行成本），但缺少自主命题与目标审视',
        priority: 92
      });
    } else if (isT1Frantic) {
      evidenceCandidates.push({
        yao_index: 5,
        type: 'npc_rigid',
        tier: 'T1',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '高强度连夜部署/透支交付（真实 T1 耗能），但缺乏目标校准与自我观测',
        priority: 97
      });
    }

    if (isFomo) {
      evidenceCandidates.push({
        yao_index: 4,
        type: 'npc_rigid',
        tier: 'T2',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '追逐外部风口并行铺开过多战线，边界试探过载失焦',
        priority: 95
      });
    }

    if (isUpdate && !isStuck) {
      evidenceCandidates.push({
        yao_index: 3,
        type: 'player_agency',
        tier: isT1Agency ? 'T1' : 'T2',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '出现清晰的“发现问题 → 主动修正策略”反馈闭环',
        priority: 88
      });
    } else if (isStuck) {
      evidenceCandidates.push({
        yao_index: 3,
        type: 'npc_rigid',
        tier: 'T2',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '跨周期重复同类痛点，未见实质策略覆写',
        priority: 82
      });
    }

    if (isSelfObs && !isEmotionLock) {
      evidenceCandidates.push({
        yao_index: 2,
        type: 'player_agency',
        tier: 'T2',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '能够抽离第一人称视角观测自身惯性与盲区',
        priority: 84
      });
    } else if (isEmotionLock && !isSelfObs) {
      evidenceCandidates.push({
        yao_index: 2,
        type: 'npc_rigid',
        tier: 'T3',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '锁死在情绪宣泄与表面反应中，缺少前提审视',
        priority: 75
      });
    }

    if (isIntrinsic) {
      evidenceCandidates.push({
        yao_index: 1,
        type: 'player_agency',
        tier: 'T2',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '行动由内生好奇或自主意图驱动，而非纯外部催办',
        priority: 80
      });
    } else if (isExternal && !isExempt) {
      evidenceCandidates.push({
        yao_index: 1,
        type: 'npc_rigid',
        tier: 'T2',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '触发源高度依赖外部派单、催办或同伴焦虑',
        priority: 74
      });
    }

    if (isTalkOnly || !sig.is_original) {
      evidenceCandidates.push({
        yao_index: 6,
        type: 'npc_rigid',
        tier: 'T3',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: !sig.is_original
          ? '纯转发内容，缺乏个人一手体感与判断'
          : '高频嘴炮表态/口头规划，缺少对应真实落子',
        priority: 78
      });
    } else if (isOriginalVoice) {
      evidenceCandidates.push({
        yao_index: 6,
        type: 'player_agency',
        tier: 'T2',
        signal_id: sig.signal_id,
        excerpt: makeExcerpt(text),
        reason: '输出结合一手实测与踩坑体感，去台词度较高',
        priority: 76
      });
    }
  }

  // Deduplicate evidence by (signal_id, yao_index) and pick balanced top set
  evidenceCandidates.sort((a, b) => b.priority - a.priority);
  const seenKey = new Set<string>();
  const evidenceLedger: RawEvidenceItem[] = [];
  for (const cand of evidenceCandidates) {
    const key = `${cand.signal_id}:${cand.yao_index}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    evidenceLedger.push({
      yao_index: cand.yao_index,
      type: cand.type,
      tier: cand.tier,
      signal_id: cand.signal_id,
      excerpt: cand.excerpt,
      reason: cand.reason
    });
    if (evidenceLedger.length >= 10) break;
  }

  // Ensure at least 1 evidence item if signals exist
  if (evidenceLedger.length === 0 && signals.length > 0) {
    const sample = signals[0]!;
    evidenceLedger.push({
      yao_index: 1,
      type: 'npc_rigid',
      tier: 'T3',
      signal_id: sample.signal_id,
      excerpt: makeExcerpt(sample.content),
      reason: '信号特征较平淡，暂作为常规基线样本留存'
    });
  }

  // Compute raw ratios normalized by signal count
  const intrinsicRatio = intrinsicHits / n;
  const externalRatio = externalDriveHits / n;
  const selfObsRatio = selfObsHits / n;
  const emotionRatio = emotionLockHits / n;
  const updateRatio = strategyUpdateHits / n;
  const stuckRatio = stuckHits / n;
  const exploreRatio = exploreHits / n;
  const fomoRatio = fomoScatterHits / n;
  const exemptRatio = autopilotExemptHits / n;
  const routineRatio = routineHits / n;
  const t1AgencyRatio = t1AgencyHits / n;
  const t1WorkRatio = t1WorkOnlyHits / n;
  const overloadRatio = overloadHits / n;
  const talkRatio = talkOnlyHits / n;
  const clicheRatio = clicheHits / n;
  const originalVoiceRatio = originalVoiceHits / n;
  const sharpRatio = sharpCriticHits / n;
  const repostRatio = repostHits / n;
  const qRatioBonus =
    preMetrics.question_to_command_ratio !== null
      ? (preMetrics.question_to_command_ratio - 0.5) * 26
      : 0;

  // Phase inference (Stage A)
  let phase: PhaseType = 'stable';
  let phaseReason = '行为分布整体平稳，处于常规运行周期。';
  if (exemptRatio >= 0.12 && intrinsicRatio + selfObsRatio >= 0.2 && fomoRatio < 0.1) {
    phase = 'latent';
    phaseReason = '检测到明确的主动省电与低熵聚焦模块，属于内核清醒的潜伏蓄力期。';
  } else if (updateRatio >= 0.25 || fomoRatio >= 0.2 || churnHits >= 3) {
    phase = 'transition';
    phaseReason = '密集出现策略调整、方向切换或新战线试探，处于震荡转型期。';
  }

  // Y1: 默认质询与起念 (light blend with active_passive_ratio)
  let y1 =
    42 +
    intrinsicRatio * 75 +
    exemptRatio * 30 -
    externalRatio * 48 -
    fomoRatio * 32 +
    qRatioBonus * 0.6 +
    (preMetrics.active_passive_ratio - 0.5) * 14;
  if (fomoRatio >= 0.25 && intrinsicRatio < 0.12) y1 -= 12;

  // Y2: 主客体转化力
  let y2 = 38 + selfObsRatio * 95 + exemptRatio * 20 - emotionRatio * 45 - fomoRatio * 55 + overRuminateHits * 6;
  if (fomoRatio >= 0.25 && selfObsRatio < 0.15) y2 = Math.min(y2, 22);
  if (externalRatio >= 0.35 && selfObsRatio < 0.12) y2 = Math.min(y2, 34);

  // Y3: 策略覆写与迭代
  let y3 = 40 + updateRatio * 95 + exemptRatio * 22 - stuckRatio * 48 - routineRatio * 25 - externalRatio * 18 + churnHits * 5;
  if (intrinsicRatio < 0.1 && selfObsRatio < 0.1 && t1WorkRatio >= 0.25) {
    y3 = Math.min(y3, 44);
  }

  // Y4: 有效探索熵与不盲从 (light blend with off_map_glitch_ratio)
  let y4 =
    40 +
    exploreRatio * 72 +
    fomoRatio * 110 -
    routineRatio * 38 -
    exemptRatio * 32 +
    (preMetrics.off_map_glitch_ratio - 0.3) * 10;
  if (fomoRatio >= 0.25) {
    y4 = Math.max(y4, 82);
  }
  if (phase === 'latent' && fomoRatio < 0.08 && exploreRatio < 0.15) {
    y4 = Math.min(y4, 24); // Let Guardrail 5 explicitly demonstrate LATENT_PHASE_EXEMPTION
  }
  if (t1WorkRatio >= 0.25 && fomoRatio < 0.1 && exploreRatio < 0.15) {
    y4 = Math.min(y4, 42);
  }

  // Y5: 物理落子与行动偏置
  let y5 = 30 + t1AgencyRatio * 125 + t1WorkRatio * 88 + (t1FranticHits / n) * 70 + overloadRatio * 25 - talkRatio * 48 - repostRatio * 28;
  if (t1AgencyHits === 0 && t1WorkOnlyHits === 0 && t1FranticHits === 0) {
    y5 = Math.min(y5, 38);
    // Allow Guardrail 1 to trigger visibly when someone talks a lot with zero real T1 action
    if (talkRatio + sharpRatio >= 0.25) {
      y5 = 56; // Will be capped to 45 by Guardrail 1 (ACTION_CEILING_TRIGGERED)
    }
  } else if (t1WorkOnlyHits >= 3 && t1AgencyHits === 0) {
    // High-output elite worker scenario: keep Y5 clearly in 51..75 for O3
    y5 = Math.max(58, Math.min(72, y5));
  } else if (t1FranticHits >= 3 && fomoRatio >= 0.25) {
    // High-energy fomo grinder scenario: keep Y5 clearly in 58..72 so O4 holds cleanly
    y5 = Math.max(58, Math.min(72, y5));
  }

  // Y6: 语言真实度与去台词 (light blend with LIWC authentic vs cliche/LSM proxy)
  let y6 =
    44 +
    originalVoiceRatio * 68 +
    sharpRatio * 62 +
    talkRatio * 38 -
    clicheRatio * 42 -
    repostRatio * 25 +
    preMetrics.authentic_detail_rate * 12 -
    preMetrics.cliche_lsm_rate * 10;
  if (sharpRatio + talkRatio >= 0.3 && t1AgencyHits === 0) {
    y6 = Math.max(y6, 66);
  }
  if (t1WorkRatio >= 0.25 && originalVoiceRatio < 0.1 && sharpRatio < 0.1) {
    y6 = Math.min(y6, 46);
  }

  const raw_scores: ScoreTuple = [
    clamp(y1),
    clamp(y2),
    clamp(y3),
    clamp(y4),
    clamp(y5),
    clamp(y6)
  ];

  // Domain slices
  const domainBuckets = new Map<string, AtomicSignal[]>();
  for (const sig of signals) {
    const list = domainBuckets.get(sig.domain_tag) ?? [];
    list.push(sig);
    domainBuckets.set(sig.domain_tag, list);
  }
  const domain_slices: DomainSlice[] = [...domainBuckets.entries()].map(([domain, list]) => {
    let agencyScore = 40;
    for (const s of list) {
      if (INTRINSIC_RE.test(s.content)) agencyScore += 10;
      if (SELF_OBS_RE.test(s.content)) agencyScore += 8;
      if (STRATEGY_UPDATE_RE.test(s.content)) agencyScore += 10;
      if (T1_AGENCY_RE.test(s.content)) agencyScore += 12;
      if (EXTERNAL_DRIVE_RE.test(s.content)) agencyScore -= 8;
      if (FOMO_SCATTER_RE.test(s.content)) agencyScore -= 10;
      if (TALK_ONLY_RE.test(s.content) || !s.is_original) agencyScore -= 6;
    }
    return { domain, player_ratio: clamp(agencyScore) };
  });

  return {
    profile: {
      phase,
      phase_reason: phaseReason,
      strategic_autopilot_ids: strategicAutopilotIds,
      strategic_autopilot_summary:
        strategicAutopilotIds.length > 0
          ? `已识别 ${strategicAutopilotIds.length} 条主动设计的省电模块，避免误判为僵化病灶。`
          : '未发现需要豁免的主动省电模块。'
    },
    arbiter: {
      raw_scores,
      domain_slices,
      evidence_ledger: evidenceLedger,
      rationale: '本地启发式引擎完成多维信号词频与证据等级加权评估。'
    }
  };
}
