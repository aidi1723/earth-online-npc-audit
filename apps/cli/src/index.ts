import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { AtomicSignal, AuditReport } from '@npc-audit/core';
import {
  autoParseInput,
  fetchGithubSignals,
  fetchRssBlog,
  mergeSignals
} from '@npc-audit/adapters';
import {
  BENCHMARK_CASES,
  runAuditPipeline,
  validateBenchmarkResult,
  type LlmClientConfig
} from '@npc-audit/auditor';

const SUPPORTED_EXTS = new Set(['.md', '.txt', '.json', '.csv', '.xml', '.rss', '.atom']);

function printUsage() {
  console.log(`
「地球 Online」NPC / 玩家主体性审计系统 CLI (v1.0)

用法:
  pnpm cli audit <文件|目录|RSS链接...> [选项]
  pnpm cli benchmark [选项]

选项:
  --mode <local|llm>     审计模式（默认：配置了 Key 时用 llm，否则 local 本地模式）
  --base-url <url>       OpenAI 兼容接口地址（或环境变量 LLM_BASE_URL）
  --api-key <key>        API Key（或环境变量 LLM_API_KEY）
  --model <name>         模型名称（或环境变量 LLM_MODEL）
  --format <pretty|json|md>  报告输出格式（默认：pretty）
  --out <file>           将报告写入指定文件
  --no-scrub             关闭本地 PII 敏感信息脱敏
  --help                 显示帮助信息
`);
}

function resolveModeAndConfig(values: {
  mode?: string;
  'base-url'?: string;
  'api-key'?: string;
  model?: string;
}): { mode: 'llm' | 'local'; llmConfig?: LlmClientConfig } {
  const baseUrl = values['base-url'] ?? process.env.LLM_BASE_URL;
  const apiKey = values['api-key'] ?? process.env.LLM_API_KEY;
  const model = values.model ?? process.env.LLM_MODEL;

  const requestedMode = values.mode?.toLowerCase();
  if (requestedMode === 'local') {
    return { mode: 'local' };
  }

  const hasLlmCredentials = Boolean(baseUrl && model && (apiKey || /localhost|127\.0\.0\.1/.test(baseUrl)));
  if (requestedMode === 'llm') {
    if (!baseUrl || !model) {
      throw new Error('LLM 模式需要指定 --base-url 与 --model（或设置 LLM_BASE_URL / LLM_MODEL）');
    }
    return {
      mode: 'llm',
      llmConfig: { baseUrl, apiKey, model }
    };
  }

  if (hasLlmCredentials && baseUrl && model) {
    return {
      mode: 'llm',
      llmConfig: { baseUrl, apiKey, model }
    };
  }
  return { mode: 'local' };
}

async function collectFiles(targetPath: string): Promise<string[]> {
  const full = resolve(targetPath);
  const info = await stat(full);
  if (info.isFile()) return [full];

  const entries = await readdir(full, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const childPath = join(full, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectFiles(childPath)));
    } else if (entry.isFile() && SUPPORTED_EXTS.has(extname(entry.name).toLowerCase())) {
      results.push(childPath);
    }
  }
  return results;
}

function renderBar(score: number, width = 20): string {
  const filled = Math.round((score / 100) * width);
  return '█'.repeat(filled) + '░'.repeat(Math.max(0, width - filled));
}

function formatPrettyReport(report: AuditReport): string {
  const lines: string[] = [];
  const divider = '═'.repeat(62);
  lines.push(divider);
  lines.push(
    `「地球 Online」身份鉴定档案 (${report.standard_version ?? 'v3.0'} 融合版)  |  模式: ${report.mode === 'exam' ? '6 关行为体检' : report.mode === 'llm' ? 'LLM 对抗审计' : '本地演示模式'}`
  );
  lines.push(divider);
  lines.push(
    `原型诊断: ${report.archetype.name}  [${report.archetype.camp}]  (${report.archetype.inner_tier}_${report.archetype.outer_tier})`
  );
  lines.push(`Kegan 阶层: ${report.archetype.kegan_stage}`);
  lines.push(
    `本卦象义: ${report.archetype.hexagram.name} (${report.archetype.hexagram.code})  →  之卦: ${report.next_patch.target_hexagram.name} (${report.next_patch.target_archetype})`
  );
  lines.push(
    `玩家指数: ${report.verdict.player_index}/100  |  置信度: ${report.meta.confidence}  |  时位: ${report.meta.phase}`
  );
  lines.push(`一句话判词: ${report.verdict.one_line_diagnosis}`);
  lines.push(`现状解读: ${report.verdict.summary}`);
  lines.push('');
  lines.push('── 六爻状态（自初爻而上） ──');
  for (const y of [...report.yaos].reverse()) {
    const lineGlyph = y.bit === 1 ? '━━━' : '━ ━';
    const flag = y.is_moving ? ' [动爻]' : '';
    lines.push(
      `  Y${y.index} ${y.name}  ${lineGlyph}  ${renderBar(y.score, 18)}  ${String(y.score).padStart(3)}分  ${y.label}${flag}`
    );
  }
  lines.push('');
  lines.push('── 本地客观硬指标（v3.0 Pre-Metrics） ──');
  lines.push(
    `  信号总数: ${report.pre_metrics.total_signals} | 有效词量: ${report.pre_metrics.total_words}字 | 跨度: ${report.pre_metrics.span_days}天`
  );
  lines.push(
    `  时序熵: ${report.pre_metrics.time_entropy} | 主题时段熵: ${report.pre_metrics.topic_time_entropy} | 规律性: ${Math.round(report.pre_metrics.regularity_index * 100)}% | 停滞度: ${Math.round(report.pre_metrics.stationarity_index * 100)}%`
  );
  lines.push(
    `  复读率: ${Math.round(report.pre_metrics.lexical_repetition_rate * 100)}% | 套话率(LSM): ${Math.round(report.pre_metrics.cliche_lsm_rate * 100)}% | 真实度(Auth): ${Math.round(report.pre_metrics.authentic_detail_rate * 100)}% | 主动比: ${Math.round(report.pre_metrics.active_passive_ratio * 100)}% | 非主线毛刺率: ${Math.round(report.pre_metrics.off_map_glitch_ratio * 100)}% | AI提问比: ${report.pre_metrics.question_to_command_ratio ?? 'N/A'}`
  );
  if (report.meta.guardrails_triggered.length > 0) {
    lines.push(`  触发护栏: ${report.meta.guardrails_triggered.join(', ')}`);
  }
  if (report.evidence_ledger.length > 0) {
    lines.push('');
    lines.push(`── 回源铁证账本（通过率 ${Math.round(report.meta.evidence_pass_rate * 100)}%）──`);
    for (const ev of report.evidence_ledger.slice(0, 6)) {
      const side = ev.type === 'player_agency' ? '玩家举证' : 'NPC指控';
      lines.push(`  [${ev.tier} · ${side} · Y${ev.yao_index}] ${ev.signal_id} (${ev.timestamp})`);
      lines.push(`    "${ev.excerpt}"`);
      lines.push(`    → ${ev.reason}`);
    }
  }
  lines.push('');
  lines.push('── 下一周期微调补丁 ──');
  lines.push(`  降温动作: ${report.next_patch.cool_down_action}`);
  lines.push(`  唤醒动作: ${report.next_patch.wake_up_action}`);
  lines.push(divider);
  return lines.join('\n');
}

function formatMarkdownReport(report: AuditReport): string {
  const yaoRows = report.yaos
    .map(
      (y) =>
        `| Y${y.index} ${y.name} | ${y.score} | ${y.label} | ${y.is_moving ? '是' : '否'} |`
    )
    .join('\n');
  const evRows = report.evidence_ledger
    .map(
      (e) =>
        `- **[${e.tier} · ${e.type === 'player_agency' ? '玩家' : 'NPC'} · Y${e.yao_index}]** \`${e.signal_id}\` (${e.timestamp})：「${e.excerpt}」—— ${e.reason}`
    )
    .join('\n');
  return `# 「地球 Online」主体性审计档案（${report.standard_version ?? 'v3.0'} 融合版）

- **原型**：${report.archetype.name}（${report.archetype.camp}，\`${report.archetype.inner_tier}_${report.archetype.outer_tier}\`）
- **Kegan 阶层**：${report.archetype.kegan_stage}
- **本卦 → 之卦**：${report.archetype.hexagram.name}（\`${report.archetype.hexagram.code}\`） → ${report.next_patch.target_hexagram.name}（${report.next_patch.target_archetype}）
- **玩家指数**：${report.verdict.player_index}/100　|　**置信度**：${report.meta.confidence}　|　**模式**：${report.mode}
- **硬指标摘要**：有效词量 ${report.pre_metrics.total_words} 字｜规律性 ${Math.round(report.pre_metrics.regularity_index * 100)}%｜停滞度 ${Math.round(report.pre_metrics.stationarity_index * 100)}%｜套话率 ${Math.round(report.pre_metrics.cliche_lsm_rate * 100)}%｜真实度 ${Math.round(report.pre_metrics.authentic_detail_rate * 100)}%｜主动比 ${Math.round(report.pre_metrics.active_passive_ratio * 100)}%｜非主线毛刺率 ${Math.round(report.pre_metrics.off_map_glitch_ratio * 100)}%
- **触发护栏**：${report.meta.guardrails_triggered.join(', ') || '无'}

> ${report.verdict.one_line_diagnosis}

${report.verdict.summary}

## 六爻评分

| 爻位 | 分数 | 四象状态 | 动爻 |
| --- | --- | --- | --- |
${yaoRows}

## 回源铁证账本

${evRows || '_暂无证据条目_'}

## 下一周期微调补丁

- **降温动作**：${report.next_patch.cool_down_action}
- **唤醒动作**：${report.next_patch.wake_up_action}
`;
}

async function runAuditCommand(positionals: string[], values: Record<string, string | boolean | undefined>) {
  if (positionals.length === 0) {
    throw new Error('请至少提供一个输入文件、目录或 RSS URL。');
  }

  const { mode, llmConfig } = resolveModeAndConfig({
    mode: values.mode as string | undefined,
    'base-url': values['base-url'] as string | undefined,
    'api-key': values['api-key'] as string | undefined,
    model: values.model as string | undefined
  });

  const signalGroups: AtomicSignal[][] = [];
  for (const input of positionals) {
    if (/^https?:\/\/(www\.)?github\.com\//i.test(input) || /^github:/i.test(input)) {
      console.error(`[adapter] 正在拉取 GitHub 公开轨迹: ${input}`);
      const res = await fetchGithubSignals(input);
      signalGroups.push(res.signals);
      console.error(`[adapter] GitHub 提取 ${res.signals.length} 条信号`);
    } else if (/^https?:\/\//i.test(input)) {
      console.error(`[adapter] 正在抓取 RSS: ${input}`);
      const res = await fetchRssBlog(input);
      signalGroups.push(res.signals);
      console.error(`[adapter] RSS 提取 ${res.signals.length} 条信号`);
    } else {
      const files = await collectFiles(input);
      for (const file of files) {
        const content = await readFile(file, 'utf8');
        const parsed = autoParseInput({ filename: file, content });
        signalGroups.push(parsed.signals);
        console.error(`[adapter] ${file} -> ${parsed.detectedAdapter} (${parsed.signals.length} 条)`);
      }
    }
  }

  const stream = mergeSignals(signalGroups);
  if (stream.signals.length === 0) {
    throw new Error('未从输入中提取到有效信号，请检查文件格式或内容。');
  }

  const report = await runAuditPipeline(stream, {
    mode,
    llmConfig,
    scrubPii: !values['no-scrub'],
    onProgress: (ev) => {
      if (ev.status === 'done') {
        console.error(`[${ev.stage}] ${ev.message}`);
      }
    }
  });

  const format = String(values.format ?? 'pretty').toLowerCase();
  const output =
    format === 'json'
      ? JSON.stringify(report, null, 2)
      : format === 'md'
        ? formatMarkdownReport(report)
        : formatPrettyReport(report);

  if (values.out && typeof values.out === 'string') {
    await writeFile(resolve(values.out), output, 'utf8');
    console.error(`[cli] 报告已写入 ${resolve(values.out)}`);
  } else {
    console.log(output);
  }
}

async function runBenchmarkCommand(values: Record<string, string | boolean | undefined>) {
  const { mode, llmConfig } = resolveModeAndConfig({
    mode: values.mode as string | undefined,
    'base-url': values['base-url'] as string | undefined,
    'api-key': values['api-key'] as string | undefined,
    model: values.model as string | undefined
  });

  console.log(`\n运行 4 类标准基准回归测试（模式: ${mode === 'llm' ? 'LLM 对抗审计' : '本地启发式引擎'}）\n`);
  let passedCount = 0;

  for (const bench of BENCHMARK_CASES) {
    const report = await runAuditPipeline(bench.stream, {
      mode,
      llmConfig,
      scrubPii: true
    });
    const validation = validateBenchmarkResult(bench.id, report);
    if (validation.passed) passedCount++;

    const status = validation.passed ? 'PASS' : 'FAIL';
    const tierKey = `${report.archetype.inner_tier}_${report.archetype.outer_tier}`;
    console.log(
      `[${status}] ${bench.title} (${bench.id})\n` +
        `       结果: ${tierKey} ${report.archetype.name} | 本卦: ${report.archetype.hexagram.name} | 护栏: ${report.meta.guardrails_triggered.join(',') || '无'} | 省电豁免: ${report.meta.strategic_autopilot_ids.length}条`
    );
    if (!validation.passed) {
      for (const reason of validation.reasons) {
        console.log(`       ✗ ${reason}`);
      }
    }
  }

  console.log(`\n总结: ${passedCount}/${BENCHMARK_CASES.length} 通过\n`);
  if (passedCount !== BENCHMARK_CASES.length) {
    process.exitCode = 1;
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      mode: { type: 'string' },
      'base-url': { type: 'string' },
      'api-key': { type: 'string' },
      model: { type: 'string' },
      format: { type: 'string' },
      out: { type: 'string' },
      'no-scrub': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }
    }
  });

  const command = positionals[0];
  if (values.help || !command) {
    printUsage();
    return;
  }

  if (command === 'audit') {
    await runAuditCommand(positionals.slice(1), values);
  } else if (command === 'benchmark') {
    await runBenchmarkCommand(values);
  } else {
    throw new Error(`未知子命令: ${command}。支持 audit / benchmark。`);
  }
}

main().catch((err) => {
  console.error(`[错误] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
