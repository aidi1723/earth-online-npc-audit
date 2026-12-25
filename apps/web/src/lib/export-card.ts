import {
  DIMENSION_SHORT_NAMES,
  getNpcPlayerSplit,
  type AuditReport
} from '@npc-audit/core';

export const PUBLIC_DEMO_URL = 'https://aidi1723.github.io/earth-online-npc-audit/';

/**
 * Build a shareable zero-backend Friend PK URL using URL hash (#vs=...).
 * On file:// (standalone offline HTML), falls back to the hosted public URL.
 */
export function buildPkChallengeUrl(token: string): string {
  const safeToken = encodeURIComponent(token);
  if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
    return `${window.location.origin}${window.location.pathname}#vs=${safeToken}`;
  }
  return `${PUBLIC_DEMO_URL}#vs=${safeToken}`;
}

/**
 * Generate a punchy, share-ready plain-text summary for WeChat / Moments / Jike.
 * Leads directly with NPC% vs Player% and zero mystical terminology.
 */
export function buildShareableText(report: AuditReport): string {
  const split = getNpcPlayerSplit(report.verdict.player_index);
  const lines: string[] = [];
  lines.push(
    `【地球 Online · 身份鉴定】剧情 NPC（发任务中）${split.npcPercent}% ｜ 自由玩家 ${split.playerPercent}%（${split.verdictLabel}）`
  );
  lines.push(`身份画像：${report.archetype.name}（${report.archetype.camp}）`);
  if (report.behavioral_exam) {
    const crit = report.behavioral_exam.overconfidence_crit ? ' ⚡高反差暴击' : '';
    lines.push(
      `自评纯度 ${report.behavioral_exam.self_rated_purity}% vs 手指实录 ${report.behavioral_exam.objective_avg}%（误差 ${report.behavioral_exam.calibration_gap >= 0 ? `+${report.behavioral_exam.calibration_gap}` : report.behavioral_exam.calibration_gap}%）${crit}`
    );
  }
  const topQuotes = report.evidence_ledger.slice(0, 2);
  for (const ev of topQuotes) {
    const short = ev.excerpt.length > 42 ? `${ev.excerpt.slice(0, 42)}…` : ev.excerpt;
    lines.push(`· [${DIMENSION_SHORT_NAMES[ev.yao_index]}] ${short}`);
  }
  lines.push(`下一阶段进化方向 → ${report.next_patch.target_archetype}`);
  lines.push(`测测你是剧情 NPC 还是自由玩家 → ${PUBLIC_DEMO_URL}`);
  return lines.join('\n');
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const chars = [...text];
  const lines: string[] = [];
  let line = '';

  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
      if (lines.length >= maxLines) break;
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCanvasRadar(
  ctx: CanvasRenderingContext2D,
  report: AuditReport,
  cx: number,
  cy: number,
  maxR: number,
  sans: string
) {
  const order = [
    { yaoIndex: 5 as const, angleDeg: -90, label: '落子' },
    { yaoIndex: 6 as const, angleDeg: -30, label: '真实' },
    { yaoIndex: 3 as const, angleDeg: 30, label: '更新' },
    { yaoIndex: 2 as const, angleDeg: 90, label: '抽离' },
    { yaoIndex: 1 as const, angleDeg: 150, label: '起念' },
    { yaoIndex: 4 as const, angleDeg: 210, label: '探索' }
  ];
  const polar = (r: number, deg: number) => ({
    x: cx + Math.cos((deg * Math.PI) / 180) * r,
    y: cy + Math.sin((deg * Math.PI) / 180) * r
  });

  // Threshold rings
  for (const pct of [25, 50, 75, 100]) {
    const r = (pct / 100) * maxR;
    ctx.beginPath();
    order.forEach((v, i) => {
      const p = polar(r, v.angleDeg);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.strokeStyle = pct === 50 ? 'rgba(217,185,140,0.34)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Axis lines
  for (const v of order) {
    const p = polar(maxR, v.angleDeg);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(p.x, p.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.stroke();
  }

  // Data polygon
  const pts = order.map((v) => {
    const yao = report.yaos[v.yaoIndex - 1]!;
    return { ...v, yao, p: polar((yao.score / 100) * maxR, v.angleDeg) };
  });
  ctx.beginPath();
  pts.forEach((item, i) => {
    if (i === 0) ctx.moveTo(item.p.x, item.p.y);
    else ctx.lineTo(item.p.x, item.p.y);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(217,185,140,0.24)';
  ctx.fill();
  ctx.strokeStyle = '#d9b98c';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Vertex dots & short labels
  for (const item of pts) {
    const color =
      item.yao.state === 'old_yang'
        ? '#e85d3f'
        : item.yao.state === 'old_yin'
          ? '#6ea8fe'
          : item.yao.state === 'young_yang'
            ? '#44c28f'
            : '#9da0aa';
    ctx.beginPath();
    ctx.arc(item.p.x, item.p.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    const lbl = polar(maxR + 24, item.angleDeg);
    ctx.fillStyle = '#e5ded2';
    ctx.font = `600 13px ${sans}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${item.label} ${item.yao.score}`, lbl.x, lbl.y + 4);
  }
  ctx.textAlign = 'left';
}

/**
 * Pure HTML5 Canvas generator producing a crisp 2x Retina DPI, dynamic-height shareable
 * diagnostic PNG data URL leading directly with NPC% vs Player% (zero mystical graphics).
 */
export function renderShareCardDataUrl(report: AuditReport): string {
  const width = 900;
  const dpr = 2;
  const split = getNpcPlayerSplit(report.verdict.player_index);
  const hasExam = Boolean(report.behavioral_exam);
  const topEvidence = report.evidence_ledger.slice(0, 3);
  const sans = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
  const mono = 'ui-monospace, SFMono-Regular, Menlo, monospace';

  const scratch = document.createElement('canvas').getContext('2d');
  const measureLines = (text: string, font: string, maxW: number, maxL: number) => {
    if (!scratch) return [text];
    scratch.font = font;
    return wrapText(scratch, text, maxW, maxL);
  };

  const diagLines = measureLines(report.verdict.one_line_diagnosis, `500 24px ${sans}`, 500, 2);
  const evBlocks = topEvidence.map((ev) => ({
    ev,
    lines: measureLines(`“${ev.excerpt}”`, `500 18px ${sans}`, width - 208, 2)
  }));
  const coolLines = measureLines(`降温动作：${report.next_patch.cool_down_action}`, `600 18px ${sans}`, width - 196, 2);
  const wakeLines = measureLines(`唤醒动作：${report.next_patch.wake_up_action}`, `600 18px ${sans}`, width - 196, 2);

  const evidenceSectionH =
    evBlocks.length > 0
      ? 64 + evBlocks.reduce((sum, b) => sum + 46 + b.lines.length * 26 + 14, 0)
      : 90;
  const coolBoxH = 28 + coolLines.length * 26;
  const wakeBoxH = 28 + wakeLines.length * 26;
  const totalHeight =
    436 +
    (hasExam ? 138 : 112) +
    318 +
    evidenceSectionH +
    46 +
    coolBoxH +
    14 +
    wakeBoxH +
    124;

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = totalHeight * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(dpr, dpr);

  // Background
  const bg = ctx.createLinearGradient(0, 0, width, totalHeight);
  bg.addColorStop(0, '#111216');
  bg.addColorStop(1, '#19161a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, totalHeight);

  // Outer border
  ctx.strokeStyle = 'rgba(232, 214, 181, 0.22)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 34, 34, width - 68, totalHeight - 68, 24);
  ctx.stroke();

  // Header
  ctx.fillStyle = '#d9b98c';
  ctx.font = `700 22px ${sans}`;
  ctx.fillText('地球 Online · NPC / 玩家身份鉴定', 74, 96);

  ctx.fillStyle = 'rgba(245, 240, 232, 0.55)';
  ctx.font = `500 17px ${mono}`;
  const modeLabel =
    report.mode === 'exam'
      ? '6-TRIAL TEST'
      : report.mode === 'llm'
        ? 'DEEP AUDIT'
        : 'LOCAL ANALYSIS';
  ctx.textAlign = 'right';
  ctx.fillText(`${report.created_at.slice(0, 10)} · ${modeLabel}`, width - 74, 96);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(74, 120);
  ctx.lineTo(width - 74, 120);
  ctx.stroke();

  // Verdict badge
  const verdictColor =
    split.dominantSide === 'player'
      ? '#44c28f'
      : split.dominantSide === 'balanced'
        ? '#e8b35a'
        : '#e85d3f';
  ctx.fillStyle = verdictColor;
  drawRoundedRect(ctx, 74, 156, 176, 40, 20);
  ctx.fill();
  ctx.fillStyle = '#111216';
  ctx.font = `800 19px ${sans}`;
  ctx.textAlign = 'center';
  ctx.fillText(split.verdictLabel, 74 + 88, 183);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#9da0aa';
  ctx.font = `600 18px ${sans}`;
  ctx.fillText(report.archetype.camp, 268, 182);

  // Archetype Name & Diagnosis
  ctx.fillStyle = '#f5f0e8';
  ctx.font = `800 54px ${sans}`;
  ctx.fillText(report.archetype.name, 74, 268);

  ctx.fillStyle = '#d9b98c';
  ctx.font = `500 24px ${sans}`;
  diagLines.forEach((l, i) => ctx.fillText(l, 74, 320 + i * 34));

  // Right Emblem Card: Direct Giant NPC% Number
  const emblemX = width - 278;
  const emblemY = 156;
  const emblemW = 204;
  const emblemH = 196;
  ctx.fillStyle = 'rgba(232, 93, 63, 0.1)';
  drawRoundedRect(ctx, emblemX, emblemY, emblemW, emblemH, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 93, 63, 0.42)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, emblemX, emblemY, emblemW, emblemH, 20);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(245, 240, 232, 0.78)';
  ctx.font = `700 15px ${sans}`;
  ctx.fillText('剧情 NPC（发任务中）', emblemX + emblemW / 2, emblemY + 42);

  ctx.fillStyle = '#ff7b5f';
  ctx.font = `800 64px ${mono}`;
  ctx.fillText(`${split.npcPercent}%`, emblemX + emblemW / 2, emblemY + 122);

  ctx.fillStyle = '#44c28f';
  ctx.font = `700 18px ${sans}`;
  ctx.fillText(`自由玩家 ${split.playerPercent}%`, emblemX + emblemW / 2, emblemY + 168);
  ctx.textAlign = 'left';

  // Two-Sided Tug-of-War Bar + Optional Contrast Box
  let cursorY = 422;
  const indexBoxH = hasExam ? 124 : 98;
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  drawRoundedRect(ctx, 74, cursorY, width - 148, indexBoxH, 16);
  ctx.fill();

  ctx.fillStyle = '#ff8b72';
  ctx.font = `800 20px ${sans}`;
  ctx.fillText(`剧情 NPC ${split.npcPercent}%`, 102, cursorY + 38);

  ctx.fillStyle = '#6fe0b2';
  ctx.font = `800 20px ${sans}`;
  ctx.textAlign = 'right';
  ctx.fillText(`自由玩家 ${split.playerPercent}%`, width - 102, cursorY + 38);
  ctx.textAlign = 'left';

  const barLeft = 102;
  const barWidth = width - 204;
  const barY = cursorY + 52;
  const barH = 18;
  const npcW = Math.max(0, (split.npcPercent / 100) * barWidth);

  ctx.fillStyle = '#e85d3f';
  drawRoundedRect(ctx, barLeft, barY, barWidth, barH, 9);
  ctx.fill();
  ctx.save();
  drawRoundedRect(ctx, barLeft, barY, barWidth, barH, 9);
  ctx.clip();
  ctx.fillStyle = '#44c28f';
  ctx.fillRect(barLeft + npcW, barY, barWidth - npcW, barH);
  ctx.fillStyle = 'rgba(15, 16, 20, 0.7)';
  ctx.fillRect(barLeft + barWidth / 2 - 1, barY, 2, barH);
  ctx.restore();

  if (report.behavioral_exam) {
    const crit = report.behavioral_exam.overconfidence_crit ? '  ⚡ 高反差暴击' : '';
    ctx.fillStyle = report.behavioral_exam.overconfidence_crit ? '#ff9c88' : '#d9b98c';
    ctx.font = `700 17px ${sans}`;
    ctx.fillText(
      `你的自评 ${report.behavioral_exam.self_rated_purity}%  vs  前 5 关手指实录 ${report.behavioral_exam.objective_avg}%（误差 ${report.behavioral_exam.calibration_gap >= 0 ? `+${report.behavioral_exam.calibration_gap}` : report.behavioral_exam.calibration_gap}%）${crit}`,
      102,
      cursorY + 100
    );
  }
  cursorY += indexBoxH + 22;

  // Radar + 6-Dimension Bars Section
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  drawRoundedRect(ctx, 74, cursorY, width - 148, 296, 16);
  ctx.fill();

  drawCanvasRadar(ctx, report, 232, cursorY + 150, 86, sans);

  report.yaos.forEach((y, idx) => {
    const rowY = cursorY + 34 + idx * 42;
    ctx.fillStyle = 'rgba(245,240,232,0.88)';
    ctx.font = `600 16px ${sans}`;
    ctx.fillText(DIMENSION_SHORT_NAMES[y.index], 412, rowY + 15);

    const barX = 508;
    const barW = 208;
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    drawRoundedRect(ctx, barX, rowY + 3, barW, 13, 6);
    ctx.fill();

    const barColor =
      y.state === 'old_yang'
        ? '#e85d3f'
        : y.state === 'old_yin'
          ? '#6ea8fe'
          : y.state === 'young_yang'
            ? '#44c28f'
            : '#8c93a3';
    ctx.fillStyle = barColor;
    drawRoundedRect(ctx, barX, rowY + 3, Math.max(8, (y.score / 100) * barW), 13, 6);
    ctx.fill();

    ctx.fillStyle = '#f5f0e8';
    ctx.font = `700 16px ${mono}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${y.score}`, barX + barW + 40, rowY + 15);
    ctx.textAlign = 'left';

    if (y.is_moving) {
      ctx.fillStyle = barColor;
      ctx.font = `700 13px ${sans}`;
      ctx.fillText(y.state === 'old_yang' ? '过载' : '僵化', barX + barW + 50, rowY + 14);
    }
  });
  cursorY += 318;

  // Top 3 Evidence / Finger-Capture Timeline
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  drawRoundedRect(ctx, 74, cursorY, width - 148, evidenceSectionH, 16);
  ctx.fill();

  ctx.fillStyle = '#d9b98c';
  ctx.font = `700 19px ${sans}`;
  ctx.fillText(
    hasExam ? '手指抓包实录（Top 3 铁证）' : '核心回源证据（Top 3）',
    102,
    cursorY + 38
  );

  let evY = cursorY + 62;
  if (evBlocks.length === 0) {
    ctx.fillStyle = '#9da0aa';
    ctx.font = `500 17px ${sans}`;
    ctx.fillText('暂无证据条目', 102, evY + 10);
  } else {
    for (const block of evBlocks) {
      const ev = block.ev;
      const sideColor = ev.type === 'player_agency' ? '#44c28f' : '#e85d3f';
      const sideLabel = ev.type === 'player_agency' ? '玩家操作' : '剧情惯性';
      ctx.fillStyle = sideColor;
      ctx.font = `700 15px ${sans}`;
      ctx.fillText(`[${sideLabel} · ${DIMENSION_SHORT_NAMES[ev.yao_index]}] ${ev.timestamp}`, 102, evY + 14);

      ctx.fillStyle = '#f3ede2';
      ctx.font = `500 18px ${sans}`;
      block.lines.forEach((l, li) => ctx.fillText(l, 102, evY + 42 + li * 26));
      evY += 46 + block.lines.length * 26 + 14;
    }
  }
  cursorY += evidenceSectionH + 22;

  // Next Patch
  ctx.fillStyle = '#f5f0e8';
  ctx.font = `700 22px ${sans}`;
  ctx.fillText(
    `下一阶段进化方向 → ${report.next_patch.target_archetype}`,
    74,
    cursorY + 18
  );
  cursorY += 36;

  ctx.fillStyle = 'rgba(232,93,63,0.16)';
  drawRoundedRect(ctx, 74, cursorY, width - 148, coolBoxH, 12);
  ctx.fill();
  ctx.fillStyle = '#f6b19f';
  ctx.font = `600 18px ${sans}`;
  coolLines.forEach((l, i) => ctx.fillText(l, 98, cursorY + 28 + i * 26));
  cursorY += coolBoxH + 14;

  ctx.fillStyle = 'rgba(68,194,143,0.16)';
  drawRoundedRect(ctx, 74, cursorY, width - 148, wakeBoxH, 12);
  ctx.fill();
  ctx.fillStyle = '#9be8c8';
  ctx.font = `600 18px ${sans}`;
  wakeLines.forEach((l, i) => ctx.fillText(l, 98, cursorY + 28 + i * 26));
  cursorY += wakeBoxH + 34;

  // Footer with public share link
  ctx.fillStyle = 'rgba(245,240,232,0.46)';
  ctx.font = `500 15px ${sans}`;
  ctx.textAlign = 'center';
  ctx.fillText('地球 Online · 本地优先 NPC / 玩家身份测试', width / 2, cursorY + 10);
  ctx.fillStyle = 'rgba(217,185,140,0.72)';
  ctx.font = `500 14px ${mono}`;
  ctx.fillText(PUBLIC_DEMO_URL, width / 2, cursorY + 34);

  return canvas.toDataURL('image/png');
}

export function downloadShareCardPng(report: AuditReport, existingDataUrl?: string) {
  const url = existingDataUrl ?? renderShareCardDataUrl(report);
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.download = `earth-online-${report.archetype.name}-${report.created_at.slice(0, 10)}.png`;
  a.click();
}
