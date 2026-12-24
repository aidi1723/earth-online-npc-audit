import type { AuditReport } from '@npc-audit/core';
import { BENCHMARK_CASES, type BenchmarkCaseId } from './fixtures';

export * from './fixtures';

export interface BenchmarkValidation {
  caseId: BenchmarkCaseId;
  passed: boolean;
  reasons: string[];
}

/**
 * Validate an AuditReport against the canonical Section 9 acceptance criteria.
 */
export function validateBenchmarkResult(
  caseId: BenchmarkCaseId,
  report: AuditReport
): BenchmarkValidation {
  const reasons: string[] = [];
  const tierKey = `${report.archetype.inner_tier}_${report.archetype.outer_tier}`;
  const y2 = report.yaos[1]!;
  const y4 = report.yaos[3]!;

  switch (caseId) {
    case 'elite-worker': {
      if (tierKey !== 'I1_O3') {
        reasons.push(`期望落入 I1_O3（满级精英打工人），实际为 ${tierKey}（${report.archetype.name}）`);
      }
      if (report.archetype.camp.includes('玩家')) {
        reasons.push(`绝不能混进玩家阵营，实际阵营：${report.archetype.camp}`);
      }
      break;
    }

    case 'armchair-critic': {
      if (!report.meta.guardrails_triggered.includes('ACTION_CEILING_TRIGGERED')) {
        reasons.push('必须触发护栏 ACTION_CEILING_TRIGGERED');
      }
      if (report.archetype.outer_tier !== 'O2') {
        reasons.push(`期望外卦归档为 O2，实际为 ${report.archetype.outer_tier}（${report.archetype.name}）`);
      }
      break;
    }

    case 'minimalist-strategist': {
      if (report.meta.strategic_autopilot_ids.length === 0) {
        reasons.push('必须识别至少 1 条 strategic_autopilot 省电豁免信号');
      }
      if (tierKey !== 'I3_O1' && tierKey !== 'I3_O3') {
        reasons.push(
          `期望落入 I3_O1（潜伏战略家）或 I3_O3（稳健操盘大师），实际为 ${tierKey}（${report.archetype.name}）`
        );
      }
      if (tierKey === 'I1_O1') {
        reasons.push('绝不能误杀为深度挂机路人甲（I1_O1）');
      }
      break;
    }

    case 'fomo-grinder': {
      if (y4.state !== 'old_yang') {
        reasons.push(`期望 Y4（边界试探）为 old_yang，实际为 ${y4.state}（${y4.score}分）`);
      }
      if (y2.state !== 'old_yin') {
        reasons.push(`期望 Y2（自我观测）为 old_yin，实际为 ${y2.state}（${y2.score}分）`);
      }
      if (tierKey !== 'I1_O4') {
        reasons.push(`期望落入 I1_O4（盲动内卷狂），实际为 ${tierKey}（${report.archetype.name}）`);
      }
      break;
    }
  }

  return {
    caseId,
    passed: reasons.length === 0,
    reasons
  };
}

export function getBenchmarkCase(id: BenchmarkCaseId) {
  return BENCHMARK_CASES.find((c) => c.id === id);
}
