import { useState } from 'react';
import type { AuditReport } from '@npc-audit/core';
import { buildShareableText, downloadShareCardPng } from '../lib/export-card';

interface ShareCardModalProps {
  report: AuditReport;
  imageDataUrl: string;
  onClose: () => void;
}

export function ShareCardModal({ report, imageDataUrl, onClose }: ShareCardModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = buildShareableText(report);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal share-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>高清战报卡片（2x Retina）</h2>
          <button type="button" className="btn btn-sm" onClick={onClose}>关闭</button>
        </div>

        <div className="share-preview-scroll">
          <img
            src={imageDataUrl}
            alt={`${report.archetype.name} 身份审计长图`}
            className="share-preview-img"
          />
        </div>

        <p style={{ margin: '10px 0 14px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
          📱 微信 / 手机端可直接长按上方图片保存到相册；电脑端点击下方按钮下载 PNG。
        </p>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '9px 20px' }}
            onClick={() => downloadShareCardPng(report, imageDataUrl)}
          >
            下载高清长图 (PNG)
          </button>
          <button type="button" className="btn" onClick={() => void handleCopy()}>
            {copied ? '✓ 已复制战报' : '复制战绩文案'}
          </button>
        </div>
      </div>
    </div>
  );
}
