import { useState } from 'react';
import type { LlmSettings } from '../lib/storage';

interface SettingsModalProps {
  settings: LlmSettings;
  onSave: (next: LlmSettings) => void;
  onClose: () => void;
}

const PRESETS = [
  {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini'
  },
  {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat'
  },
  {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini'
  },
  {
    label: '本地 Ollama',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:14b'
  }
];

export function SettingsModal({ settings, onSave, onClose }: SettingsModalProps) {
  const [draft, setDraft] = useState<LlmSettings>({ ...settings });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>审计引擎设置</h2>
          <button className="btn btn-sm" onClick={onClose}>关闭</button>
        </div>

        <div className="tabs" style={{ marginBottom: 18 }}>
          <button
            className={`tab-btn ${draft.mode === 'local' ? 'active' : ''}`}
            onClick={() => setDraft({ ...draft, mode: 'local' })}
          >
            本地演示模式（免 Key）
          </button>
          <button
            className={`tab-btn ${draft.mode === 'llm' ? 'active' : ''}`}
            onClick={() => setDraft({ ...draft, mode: 'llm' })}
          >
            LLM 对抗审计（BYOK / Ollama）
          </button>
        </div>

        {draft.mode === 'local' ? (
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
            纯浏览器本地运行确定性启发式分析 + 证据回源校验 + 5 条硬护栏 + 12 画像匹配内核，无需 API Key，数据绝不离开当前设备。
          </p>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  className="btn btn-sm"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      baseUrl: p.baseUrl,
                      model: p.model,
                      apiKey: p.label === '本地 Ollama' ? 'ollama' : draft.apiKey
                    })
                  }
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="field">
              <label>Base URL（OpenAI 兼容协议）</label>
              <input
                className="input"
                value={draft.baseUrl}
                onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                placeholder="https://api.openai.com/v1"
              />
            </div>

            <div className="field">
              <label>模型名称</label>
              <input
                className="input"
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                placeholder="gpt-4o-mini"
              />
            </div>

            <div className="field">
              <label>API Key（仅保存在当前浏览器 localStorage）</label>
              <input
                className="input"
                type="password"
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="sk-..."
              />
            </div>

            {import.meta.env.DEV ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
                <input
                  type="checkbox"
                  checked={draft.useProxy}
                  onChange={(e) => setDraft({ ...draft, useProxy: e.target.checked })}
                />
                通过本地无状态开发代理转发（解决浏览器 CORS 限制，零日志零留存）
              </label>
            ) : (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 16px' }}>
                当前为纯静态部署模式，请求将由浏览器直接发往你配置的接口（请确保目标接口支持 CORS，如 OpenAI / DeepSeek / OpenRouter）。
              </p>
            )}
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn" onClick={onClose}>取消</button>
          <button
            className="btn btn-primary"
            style={{ padding: '9px 20px' }}
            onClick={() => {
              onSave(draft);
              onClose();
            }}
          >
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}
