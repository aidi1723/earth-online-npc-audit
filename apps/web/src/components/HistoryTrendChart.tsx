import type { HistoryEntry } from '../lib/storage';

interface HistoryTrendChartProps {
  history: HistoryEntry[];
}

export function HistoryTrendChart({ history }: HistoryTrendChartProps) {
  if (history.length < 2) return null;

  // Chronological oldest -> newest (limit last 10)
  const items = [...history].slice(0, 10).reverse();
  const width = 460;
  const height = 96;
  const padX = 22;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = items.map((entry, idx) => {
    const x = padX + (items.length === 1 ? innerW / 2 : (idx / (items.length - 1)) * innerW);
    const y = padY + (1 - entry.player_index / 100) * innerH;
    return { x, y, entry };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const first = items[0]!.player_index;
  const last = items[items.length - 1]!.player_index;
  const diff = last - first;

  const trendLabel =
    diff >= 5 ? `觉醒上升 +${diff}% ↑` : diff <= -5 ? `惯性加深 ${diff}% ↓` : `稳态巡航 (${diff >= 0 ? `+${diff}` : diff}%)`;
  const trendColor = diff >= 5 ? 'var(--jade)' : diff <= -5 ? 'var(--vermilion)' : 'var(--gold)';

  return (
    <div className="trend-box">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
          跨期玩家属性变化（最近 {items.length} 次）
        </span>
        <span style={{ fontSize: 12, fontWeight: 700, color: trendColor, fontFamily: 'var(--font-mono)' }}>
          {trendLabel}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="96" role="img" aria-label="玩家指数演化折线图">
        <line x1={padX} y1={padY + innerH * 0.5} x2={width - padX} y2={padY + innerH * 0.5} stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
        <polyline
          fill="none"
          stroke="#d9b98c"
          strokeWidth={2.2}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polyline}
        />
        {points.map((p) => (
          <g key={p.entry.id}>
            <circle cx={p.x} cy={p.y} r={4} fill={p.entry.mode === 'exam' ? '#44c28f' : '#d9b98c'} stroke="#111216" strokeWidth={1.5} />
            <text
              x={p.x}
              y={Math.max(12, p.y - 8)}
              textAnchor="middle"
              fill="#f3ede2"
              fontSize="10"
              fontFamily="ui-monospace, monospace"
            >
              {p.entry.player_index}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
