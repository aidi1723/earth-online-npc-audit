import type { AuditReport } from '@npc-audit/core';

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
 */
export function buildShareableText(report: AuditReport): string {
  const lines: string[] = [];
  lines.push(
    `【地球 Online · 身份鉴定】${report.archetype.name}（${report.archetype.camp}）`
  );
  lines.push(
    `本卦：${report.archetype.hexagram.name}（${report.archetype.hexagram.code}） | 玩家指数：${report.verdict.player_index}/100 | ${report.archetype.kegan_stage.split(' · ')[0]}`
  );
  if (report.behavioral_exam) {
    const crit = report.behavioral_exam.overconfidence_crit ? ' ⚡高反差暴击' : '';
    lines.push(
      `自评纯度 ${report.behavioral_exam.self_rated_purity}% vs 手指实录 ${report.behavioral_exam.objective_avg}%（误差 ${report.behavioral_exam.calibration_gap >= 0 ? `+${report.behavioral_exam.calibration_gap}` : report.behavioral_exam.calibration_gap}%）${crit}`
    );
  }
  const topQuotes = report.evidence_ledger.slice(0, 2);
  for (const ev of topQuotes) {
    const short = ev.excerpt.length > 42 ? `${ev.excerpt.slice(0, 42)}…` : ev.excerpt;
    lines.push(`· [${ev.signal_id}] ${short}`);
  }
  lines.push(`演化目标 → ${report.next_patch.target_hexagram.name} · ${report.next_patch.target_archetype}`);
  lines.push(`测测你是 NPC 还是玩家 → ${PUBLIC_DEMO_URL}`);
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
    { yaoIndex: 5, angleDeg: -90, label: 'Y5 落子' },
    { yaoIndex: 6, angleDeg: -30, label: 'Y6 真实' },
    { yaoIndex: 3, angleDeg: 30, label: 'Y3 覆写' },
    { yaoIndex: 2, angleDeg: 90, label: 'Y2 抽离' },
    { yaoIndex: 1, angleDeg: 150, label: 'Y1 起念' },
    { yaoIndex: 4, angleDeg: 210, label: 'Y4 探索' }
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
 * diagnostic PNG data URL with native Hexagon Radar chart & zero text clipping.
 */
export function renderShareCardDataUrl(report: AuditReport): string {
  const width = 900;
  const dpr = 2;
  const hasExam = Boolean(report.behavioral_exam);
  const topEvidence = report.evidence_ledger.slice(0, 3);
  const sans = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
  const mono = 'ui-monospace, SFMono-Regular, Menlo, monospace';

  // Measure dynamic text height via scratch canvas first
  const scratch = document.createElement('canvas').getContext('2d');
  const measureLines = (text: string, font: string, maxW: number, maxL: number) => {
    if (!scratch) return [text];
    scratch.font = font;
    return wrapText(scratch, text, maxW, maxL);
  };

  const diagLines = measureLines(report.verdict.one_line_diagnosis, `500 25px ${sans}`, 520, 2);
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
    (hasExam ? 132 : 108) +
    318 + // radar + 6-yao section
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
  ctx.fillText(`地球 Online · 身份审计档案 (${report.standard_version ?? 'v3.0'})`, 74, 96);

  ctx.fillStyle = 'rgba(245, 240, 232, 0.55)';
  ctx.font = `500 17px ${mono}`;
  const modeLabel =
    report.mode === 'exam'
      ? '6-TRIAL EXAM'
      : report.mode === 'llm'
        ? 'LLM ADVERSARIAL'
        : 'LOCAL HEURISTIC';
  ctx.textAlign = 'right';
  ctx.fillText(`${report.created_at.slice(0, 10)} · ${modeLabel}`, width - 74, 96);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(74, 120);
  ctx.lineTo(width - 74, 120);
  ctx.stroke();

  // Camp badge & Kegan stage
  const isPlayer = report.archetype.camp.includes('玩家');
  const campColor = isPlayer ? '#44c28f' : report.archetype.camp.includes('过渡') ? '#e8b35a' : '#e05a47';
  ctx.fillStyle = campColor;
  drawRoundedRect(ctx, 74, 156, 206, 40, 20);
  ctx.fill();
  ctx.fillStyle = '#111216';
  ctx.font = `700 19px ${sans}`;
  ctx.textAlign = 'center';
  ctx.fillText(report.archetype.camp, 74 + 103, 183);
  ctx.textAlign = 'left';

  if (report.archetype.kegan_stage) {
    ctx.fillStyle = '#d9b98c';
    ctx.font = `600 17px ${sans}`;
    ctx.fillText(report.archetype.kegan_stage.split(' · ')[0]!, 298, 182);
  }

  // Archetype Name & Diagnosis
  ctx.fillStyle = '#f5f0e8';
  ctx.font = `800 58px ${sans}`;
  ctx.fillText(report.archetype.name, 74, 272);

  ctx.fillStyle = '#d9b98c';
  ctx.font = `500 25px ${sans}`;
  diagLines.forEach((l, i) => ctx.fillText(l, 74, 324 + i * 36));

  // Hexagram top-right
  const hexX = width - 246;
  const hexY = 166;
  const lineW = 164;
  const lineH = 14;
  const lineGap = 14;
  [...report.yaos].reverse().forEach((y, idx) => {
    const yy = hexY + idx * (lineH + lineGap);
    ctx.fillStyle =
      y.state === 'old_yang'
        ? '#e85d3f'
        : y.state === 'old_yin'
          ? '#6ea8fe'
          : y.bit === 1
            ? '#f5f0e8'
            : 'rgba(245, 240, 232, 0.72)';
    if (y.bit === 1) {
      drawRoundedRect(ctx, hexX, yy, lineW, lineH, 4);
      ctx.fill();
    } else {
      const seg = (lineW - 26) / 2;
      drawRoundedRect(ctx, hexX, yy, seg, lineH, 4);
      ctx.fill();
      drawRoundedRect(ctx, hexX + seg + 26, yy, seg, lineH, 4);
      ctx.fill();
    }
  });
  ctx.fillStyle = '#f5f0e8';
  ctx.font = `700 21px ${sans}`;
  ctx.textAlign = 'center';
  ctx.fillText(
    `${report.archetype.hexagram.name} (${report.archetype.hexagram.code})`,
    hexX + lineW / 2,
    hexY + 6 * (lineH + lineGap) + 26
  );
  ctx.textAlign = 'left';

  // Player Index & Contrast Box
  let cursorY = 422;
  const indexBoxH = hasExam ? 118 : 94;
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  drawRoundedRect(ctx, 74, cursorY, width - 148, indexBoxH, 16);
  ctx.fill();

  ctx.fillStyle = 'rgba(245,240,232,0.7)';
  ctx.font = `600 18px ${sans}`;
  ctx.fillText('玩家主体性指数', 102, cursorY + 36);
  ctx.fillStyle = campColor;
  ctx.font = `800 38px ${mono}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${report.verdict.player_index} / 100`, width - 102, cursorY + 46);
  ctx.textAlign = 'left';

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  drawRoundedRect(ctx, 102, cursorY + 56, 460, 12, 6);
  ctx.fill();
  ctx.fillStyle = campColor;
  drawRoundedRect(ctx, 102, cursorY + 56, Math.max(12, (report.verdict.player_index / 100) * 460), 12, 6);
  ctx.fill();

  if (report.behavioral_exam) {
    const crit = report.behavioral_exam.overconfidence_crit ? '  ⚡ 高反差暴击' : '';
    ctx.fillStyle = report.behavioral_exam.overconfidence_crit ? '#ff9c88' : '#d9b98c';
    ctx.font = `700 17px ${sans}`;
    ctx.fillText(
      `你的自评 ${report.behavioral_exam.self_rated_purity}%  vs  前 5 关手指实录 ${report.behavioral_exam.objective_avg}%（误差 ${report.behavioral_exam.calibration_gap >= 0 ? `+${report.behavioral_exam.calibration_gap}` : report.behavioral_exam.calibration_gap}%）${crit}`,
      102,
      cursorY + 96
    );
  }
  cursorY += indexBoxH + 22;

  // Radar + 6-Yao Bars Section
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  drawRoundedRect(ctx, 74, cursorY, width - 148, 296, 16);
  ctx.fill();

  drawCanvasRadar(ctx, report, 232, cursorY + 150, 86, sans);

  report.yaos.forEach((y, idx) => {
    const rowY = cursorY + 34 + idx * 42;
    ctx.fillStyle = 'rgba(245,240,232,0.88)';
    ctx.font = `600 16px ${sans}`;
    ctx.fillText(`Y${y.index} ${y.name.slice(0, 4)}`, 408, rowY + 15);

    const barX = 516;
    const barW = 200;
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
    ctx.fillText(`${y.score}`, barX + barW + 42, rowY + 15);
    ctx.textAlign = 'left';

    if (y.is_moving) {
      ctx.fillStyle = barColor;
      ctx.font = `700 13px ${sans}`;
      ctx.fillText(y.state === 'old_yang' ? '动·阳' : '动·阴', barX + barW + 52, rowY + 14);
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
    hasExam ? '手指抓包实录（Top 3 铁证）' : '核心回源铁证（Top 3）',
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
      ctx.fillStyle = sideColor;
      ctx.font = `700 15px ${mono}`;
      ctx.fillText(`[${ev.tier} · Y${ev.yao_index} · ${ev.signal_id}] ${ev.timestamp}`, 102, evY + 14);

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
    `之卦演化目标 → ${report.next_patch.target_hexagram.name} · ${report.next_patch.target_archetype}`,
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
  ctx.fillText('地球 Online · 本地优先主体性体检（v3.0 融合版）', width / 2, cursorY + 10);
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
