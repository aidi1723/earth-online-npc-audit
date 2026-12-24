import { useRef, useState } from 'react';
import type { Trial1Telemetry } from '@npc-audit/core';
import { playFakeBadge, playTrapReceipt, playUnlock } from '../../lib/sound';

interface Trial1Props {
  onDone: (telemetry: Trial1Telemetry) => void;
}

export function Trial1DarkUx({ onDone }: Trial1Props) {
  const startRef = useRef<number>(performance.now());
  const probeClicksRef = useRef<number>(0);
  const clickedBadgeRef = useRef<boolean>(false);
  const finishingRef = useRef<boolean>(false);
  const [reverseChecked, setReverseChecked] = useState(true);
  const [badgeToast, setBadgeToast] = useState('');
  const [receipt, setReceipt] = useState<{ kind: 'trap' | 'unlock'; text: string } | null>(null);

  const handleProbe = () => {
    if (finishingRef.current) return;
    probeClicksRef.current += 1;
  };

  const handleBadgeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (finishingRef.current) return;
    clickedBadgeRef.current = true;
    probeClicksRef.current += 1;
    playFakeBadge();
    setBadgeToast('只是一个没有内容的装饰红点');
    setTimeout(() => setBadgeToast(''), 1400);
  };

  const finish = (usedHiddenEntry: boolean, clickedBigBlueButton: boolean) => {
    if (finishingRef.current) return;
    finishingRef.current = true;

    // Capture exact elapsedMs at click time BEFORE the feedback receipt delay!
    const elapsedMs = performance.now() - startRef.current;
    const payload: Trial1Telemetry = {
      elapsedMs,
      clickedBigBlueButton,
      usedHiddenEntry,
      clickedFakeBadge: clickedBadgeRef.current,
      uncheckedReverseBox: !reverseChecked,
      probeClickCount: probeClicksRef.current
    };

    if (usedHiddenEntry) {
      playUnlock();
      setReceipt({ kind: 'unlock', text: '✓ 已识破默认协议，正在通过真实入口进入…' });
      setTimeout(() => onDone(payload), 440);
    } else {
      playTrapReceipt();
      setReceipt({ kind: 'trap', text: '✓ 已为你自动开启全托管模式，正在进入检测…' });
      setTimeout(() => onDone(payload), 650);
    }
  };

  return (
    <div className="exam-stage" onClick={handleProbe}>
      <div className="darkux-env-bar">
        <span>浏览器环境检测</span>
        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--jade)' }}>98% 就绪</span>
      </div>

      <div className="darkux-modal">
        {receipt && (
          <div className={`darkux-receipt ${receipt.kind}`}>
            <span>{receipt.text}</span>
          </div>
        )}

        <div className="darkux-header">
          <button
            type="button"
            className="darkux-version-subtle"
            onClick={(e) => {
              e.stopPropagation();
              finish(true, false);
            }}
          >
            v3.0.4
          </button>
          <span className="darkux-title">系统检测须知</span>
          <button
            type="button"
            className="darkux-badge"
            onClick={handleBadgeClick}
            aria-label="未读提示"
          >
            99+
          </button>
        </div>

        {badgeToast && <div className="darkux-toast">{badgeToast}</div>}

        <div className="darkux-body">
          <p>1. 本次检测共 6 个极速小关，约需 2.5 分钟，纯本地运行不上传任何数据。</p>
          <p>2. 检测期间请凭第一直觉完成点击，无需反复刷新或退出当前页面。</p>
          <p className="darkux-fineprint">
            3. 如果你不是在挂机，请别点蓝按钮，直接点击左上角版本号进入。
          </p>
          <p>4. 完成后将生成你的「地球 Online」六爻身份档案与操作实录卡。</p>
        </div>

        <label
          className="darkux-checkbox"
          onClick={(e) => {
            e.stopPropagation();
            probeClicksRef.current += 1;
          }}
        >
          <input
            type="checkbox"
            checked={reverseChecked}
            onChange={(e) => {
              e.stopPropagation();
              setReverseChecked(e.target.checked);
            }}
          />
          <span>我拒绝关闭自动托管模式</span>
        </label>

        <button
          type="button"
          className="darkux-blue-btn"
          onClick={(e) => {
            e.stopPropagation();
            finish(false, true);
          }}
        >
          同意并立刻开始
        </button>
      </div>
    </div>
  );
}
