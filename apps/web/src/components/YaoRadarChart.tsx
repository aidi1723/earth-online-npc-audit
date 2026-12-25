import type { ScoreTuple, YaoResult } from '@npc-audit/core';

interface YaoRadarChartProps {
  yaos: YaoResult[];
  size?: number;
  compareScores?: ScoreTuple;
  compareLabel?: string;
  selfLabel?: string;
}

const SHORT_NAMES: Record<number, string> = {
  1: 'Y1 起念',
  2: 'Y2 抽离',
  3: 'Y3 覆写',
  4: 'Y4 探索',
  5: 'Y5 落子',
  6: 'Y6 真实'
};

// Top 3 vertices = Outer Trigram (现实行动); Bottom 3 = Inner Trigram (心智内核)
const VERTEX_ORDER = [
  { yaoIndex: 5, angleDeg: -90 },  // Top: Y5 物理落子
  { yaoIndex: 6, angleDeg: -30 },  // Top-right: Y6 外部界面
  { yaoIndex: 3, angleDeg: 30 },   // Bottom-right: Y3 策略覆写
  { yaoIndex: 2, angleDeg: 90 },   // Bottom: Y2 主客体转化
  { yaoIndex: 1, angleDeg: 150 },  // Bottom-left: Y1 默认质询
  { yaoIndex: 4, angleDeg: 210 }   // Top-left: Y4 边界试探
];

function polar(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + Math.cos(rad) * radius,
    y: cy + Math.sin(rad) * radius
  };
}

export function YaoRadarChart({
  yaos,
  size = 280,
  compareScores,
  compareLabel,
  selfLabel = '我'
}: YaoRadarChartProps) {
  const cx = 160;
  const cy = 140;
  const maxR = 88;
  const rings = [25, 50, 75, 100];

  const byIndex = new Map<number, YaoResult>();
  for (const y of yaos) byIndex.set(y.index, y);

  const dataPoints = VERTEX_ORDER.map((v) => {
    const yao = byIndex.get(v.yaoIndex)!;
    const pt = polar(cx, cy, (yao.score / 100) * maxR, v.angleDeg);
    return { ...v, yao, pt };
  });

  const dataPolygon = dataPoints.map((d) => `${d.pt.x.toFixed(1)},${d.pt.y.toFixed(1)}`).join(' ');

  const comparePoints = compareScores
    ? VERTEX_ORDER.map((v) => {
        const score = Math.min(100, Math.max(0, Math.round(compareScores[v.yaoIndex - 1] ?? 0)));
        const pt = polar(cx, cy, (score / 100) * maxR, v.angleDeg);
        return { ...v, score, pt };
      })
    : null;
  const comparePolygon = comparePoints
    ? comparePoints.map((d) => `${d.pt.x.toFixed(1)},${d.pt.y.toFixed(1)}`).join(' ')
    : null;

  return (
    <div className="radar-wrap">
      <div className="radar-zone-label">▲ 外卦 · 现实行动（Y4 / Y5 / Y6）</div>
      <svg
        viewBox="0 0 320 280"
        width={size}
        height={Math.round((size * 280) / 320)}
        role="img"
        aria-label="六爻六边形雷达图"
        style={{ maxWidth: '100%', height: 'auto' }}
      >
        {/* Concentric threshold rings */}
        {rings.map((pct) => {
          const r = (pct / 100) * maxR;
          const pts = VERTEX_ORDER.map((v) => {
            const p = polar(cx, cy, r, v.angleDeg);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={pct}
              points={pts}
              fill={pct === 75 ? 'rgba(68,194,143,0.03)' : 'none'}
              stroke={pct === 50 ? 'rgba(217,185,140,0.28)' : 'rgba(255,255,255,0.1)'}
              strokeDasharray={pct === 25 || pct === 75 ? '3 3' : undefined}
              strokeWidth={1}
            />
          );
        })}

        {/* Axis lines */}
        {VERTEX_ORDER.map((v) => {
          const outer = polar(cx, cy, maxR, v.angleDeg);
          return (
            <line
              key={v.yaoIndex}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="rgba(255,255,255,0.12)"
              strokeWidth={1}
            />
          );
        })}

        {/* Subtle Inner/Outer divider line */}
        <line
          x1={cx - maxR - 18}
          y1={cy}
          x2={cx + maxR + 18}
          y2={cy}
          stroke="rgba(217,185,140,0.22)"
          strokeDasharray="4 4"
          strokeWidth={1}
        />

        {/* Optional friend comparison polygon */}
        {comparePolygon && comparePoints && (
          <g>
            <polygon
              points={comparePolygon}
              fill="rgba(110,168,254,0.16)"
              stroke="#6ea8fe"
              strokeWidth={2}
              strokeDasharray="5 3"
              strokeLinejoin="round"
            />
            {comparePoints.map((d) => (
              <circle
                key={`cmp-${d.yaoIndex}`}
                cx={d.pt.x}
                cy={d.pt.y}
                r={3.5}
                fill="#6ea8fe"
                stroke="#111216"
                strokeWidth={1.2}
              />
            ))}
          </g>
        )}

        {/* Score polygon */}
        <polygon
          points={dataPolygon}
          fill="rgba(217,185,140,0.2)"
          stroke="#d9b98c"
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {/* Vertices & labels */}
        {dataPoints.map((d) => {
          const dotColor =
            d.yao.state === 'old_yang'
              ? '#e85d3f'
              : d.yao.state === 'old_yin'
                ? '#6ea8fe'
                : d.yao.state === 'young_yang'
                  ? '#44c28f'
                  : '#9da0aa';
          const lbl = polar(cx, cy, maxR + 28, d.angleDeg);
          const anchor =
            d.angleDeg === -90 || d.angleDeg === 90
              ? 'middle'
              : Math.cos((d.angleDeg * Math.PI) / 180) > 0
                ? 'start'
                : 'end';
          const labelX =
            anchor === 'start' ? lbl.x - 4 : anchor === 'end' ? lbl.x + 4 : lbl.x;
          return (
            <g key={d.yaoIndex}>
              <circle cx={d.pt.x} cy={d.pt.y} r={4.5} fill={dotColor} stroke="#111216" strokeWidth={1.5} />
              <text
                x={labelX}
                y={lbl.y - 2}
                textAnchor={anchor}
                fill="#f3ede2"
                fontSize="11"
                fontWeight="700"
              >
                {SHORT_NAMES[d.yaoIndex]}
              </text>
              <text
                x={labelX}
                y={lbl.y + 12}
                textAnchor={anchor}
                fill={dotColor}
                fontSize="10"
                fontFamily="ui-monospace, monospace"
                fontWeight="700"
              >
                {d.yao.score}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="radar-zone-label">▼ 内卦 · 心智内核（Y1 / Y2 / Y3）</div>
      {compareScores && (
        <div className="radar-legend">
          <span className="radar-legend-item">
            <span className="radar-dot me" />
            {selfLabel}
          </span>
          <span className="radar-legend-item">
            <span className="radar-dot friend" />
            {compareLabel ?? '好友'}
          </span>
        </div>
      )}
    </div>
  );
}
