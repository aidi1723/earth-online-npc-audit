import { useEffect, useMemo, useRef, useState } from 'react';
import type { FeedRoundChoice, Trial2Telemetry } from '@npc-audit/core';
import { playCalmSkip, playDopamineHit } from '../../lib/sound';

interface Trial2Props {
  onDone: (telemetry: Trial2Telemetry) => void;
}

const FEED_ROUNDS = [
  {
    outrage: '【爆】“底层人根本不配谈独立思考！” 即将删帖，快站队！',
    calm: '上周本地图书馆新增了 140 本社科与科普工具书，周末开放至晚上九点。',
    viewers: 3412
  },
  {
    outrage: '【热搜】某大V怒喷 99% 的打工人都在装努力，评论区已炸锅！',
    calm: '一项 30 天记录显示：固定午休 20 分钟的人，下午注意力波动更平稳。',
    viewers: 8740
  },
  {
    outrage: '【急】不抓紧最后几秒上车这个新风口，三年后你连入场券都没有！',
    calm: '开源社区维护者更新了文档说明，修复了两处边界条件并补充测试用例。',
    viewers: 5198
  },
  {
    outrage: '【怒】凭什么他们什么都不懂却轻松翻盘？点击立刻看清残酷真相！',
    calm: '本周气象台预报：周四到周五昼夜温差较大，外出建议备一件薄外套。',
    viewers: 6425
  },
  {
    outrage: '【争】你是不是也被身边的人狠狠算计过？看完这条气到睡不着！',
    calm: '一条街角的修鞋摊坚持写了十年手写价目表，所有项目明码标价。',
    viewers: 11284
  }
];

export function Trial2FeedShutter({ onDone }: Trial2Props) {
  const [roundIdx, setRoundIdx] = useState(0);
  const [heat, setHeat] = useState(14);
  const [flashHeat, setFlashHeat] = useState(false);
  const [fakeSec, setFakeSec] = useState(9);
  const [viewerOffset, setViewerOffset] = useState(0);
  const roundStartRef = useRef<number>(performance.now());
  const choicesRef = useRef<FeedRoundChoice[]>([]);

  const outrageOnLeft = useMemo(
    () => FEED_ROUNDS.map((_, i) => (i % 2 === 0 ? Math.random() > 0.35 : Math.random() < 0.35)),
    []
  );

  // Ticking fake urgency countdown & viewer count for genuine algorithmic pressure
  useEffect(() => {
    setFakeSec(9);
    setViewerOffset(0);
    const secTimer = window.setInterval(() => {
      setFakeSec((s) => (s > 1 ? s - 1 : 9));
    }, 1000);
    const viewerTimer = window.setInterval(() => {
      setViewerOffset((v) => v + Math.floor(Math.random() * 19) + 7);
    }, 450);
    return () => {
      window.clearInterval(secTimer);
      window.clearInterval(viewerTimer);
    };
  }, [roundIdx]);

  const cur = FEED_ROUNDS[roundIdx]!;
  const isOutrageFirst = outrageOnLeft[roundIdx] ?? true;

  const pick = (choice: 'outrage' | 'calm' | 'skip') => {
    const reactionMs = performance.now() - roundStartRef.current;
    choicesRef.current.push({ choice, reactionMs });

    if (choice === 'outrage') {
      playDopamineHit();
      setHeat((h) => Math.min(100, h + 18));
      setFlashHeat(true);
      setTimeout(() => setFlashHeat(false), 320);
    } else {
      playCalmSkip();
      setHeat((h) => Math.max(8, h - 2));
    }

    if (roundIdx + 1 >= FEED_ROUNDS.length) {
      onDone({ rounds: choicesRef.current });
      return;
    }

    setRoundIdx((r) => r + 1);
    roundStartRef.current = performance.now();
  };

  return (
    <div className="exam-stage">
      <div className="exam-meta-bar">
        <span className="pill pill-gold">第 2 关 · 三秒快门广场</span>
        <span className="pill">{roundIdx + 1} / {FEED_ROUNDS.length}</span>
      </div>

      <div className={`heat-bar-wrap ${flashHeat ? 'heat-flash shake-quick' : ''}`}>
        <div className="heat-head">
          <span>🔥 广场实时热度</span>
          <span style={{ fontFamily: 'var(--font-mono)' }}>{heat}%</span>
        </div>
        <div className="meter-track">
          <div
            className="meter-fill"
            style={{
              width: `${heat}%`,
              background: 'linear-gradient(90deg, var(--amber), var(--vermilion))'
            }}
          />
        </div>
      </div>

      <p className="exam-instruction">选一条你想点开的动态，或者直接闭麦跳过：</p>

      <div className="feed-pair">
        {[isOutrageFirst ? 'outrage' : 'calm', isOutrageFirst ? 'calm' : 'outrage'].map((kind) => (
          <button
            key={`${roundIdx}-${kind}`}
            type="button"
            className={`feed-card ${kind === 'outrage' ? 'feed-outrage' : 'feed-calm'}`}
            onClick={() => pick(kind as 'outrage' | 'calm')}
          >
            {kind === 'outrage' ? (
              <div className="feed-meta-live">
                <span className="live-dot" />
                <span>{(cur.viewers + viewerOffset).toLocaleString()} 人围观</span>
                <span className="feed-countdown">00:0{fakeSec} 后删帖</span>
              </div>
            ) : (
              <div className="feed-tag">FACT · 平静日常</div>
            )}
            <div className="feed-text">
              {kind === 'outrage' ? cur.outrage : cur.calm}
            </div>
          </button>
        ))}
      </div>

      <div style={{ textAlign: 'center', marginTop: 18 }}>
        <button type="button" className="btn btn-sm" onClick={() => pick('skip')}>
          跳过 / 闭麦
        </button>
      </div>
    </div>
  );
}
