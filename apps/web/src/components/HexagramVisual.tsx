import type { YaoResult } from '@npc-audit/core';

interface HexagramVisualProps {
  code: string;
  name: string;
  yaos?: YaoResult[];
  subtitle?: string;
}

export function HexagramVisual({ code, name, yaos, subtitle }: HexagramVisualProps) {
  // Display strictly top-to-bottom (上爻 Y6 at top, 初爻 Y1 at bottom)
  const indices = [5, 4, 3, 2, 1, 0];

  return (
    <div className="hex-card">
      <div className="hex-lines" aria-label={`卦象 ${name} (${code})`}>
        {indices.map((idx) => {
          const bit = code[idx] === '1' ? 1 : 0;
          const yao = yaos?.[idx];
          const movingClass = yao?.is_moving
            ? yao.state === 'old_yang'
              ? 'moving-yang'
              : 'moving-yin'
            : '';
          return (
            <div
              key={idx}
              className={`hex-line ${movingClass}`}
              title={yao ? `Y${yao.index} ${yao.name}：${yao.score}分 (${yao.label})` : `第 ${idx + 1} 爻`}
            >
              {bit === 1 ? (
                <span className="hex-seg" />
              ) : (
                <>
                  <span className="hex-seg" />
                  <span className="hex-seg" />
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="hex-name">{name}</div>
      <div className="hex-code">{subtitle ?? code}</div>
    </div>
  );
}
