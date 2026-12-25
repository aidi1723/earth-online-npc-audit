import { lazy, Suspense, useEffect, useState } from 'react';
import {
  decodePkChallenge,
  extractPkTokenFromLocation,
  type AuditReport,
  type PkChallenge,
  type SignalStream
} from '@npc-audit/core';
import type { PipelineProgressEvent } from '@npc-audit/auditor';
import { BehavioralExam } from './components/exam/BehavioralExam';
import { LandingScreen } from './components/LandingScreen';
import { ReportScreen } from './components/ReportScreen';
import { isSoundMuted, setSoundMuted } from './lib/sound';
import {
  clearHistory,
  loadHistory,
  loadSettings,
  saveReportToHistory,
  saveSettings,
  type HistoryEntry,
  type LlmSettings
} from './lib/storage';

const IS_STANDALONE = import.meta.env.VITE_STANDALONE === '1';

const ImportScreen = lazy(() =>
  import('./components/ImportScreen').then((m) => ({ default: m.ImportScreen }))
);
const PipelineScreen = lazy(() =>
  import('./components/PipelineScreen').then((m) => ({ default: m.PipelineScreen }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);

type Screen = 'landing' | 'exam' | 'report' | 'advanced_import' | 'advanced_running';

export default function App() {
  const [screen, setScreen] = useState<Screen>('landing');
  const [homeTab, setHomeTab] = useState<'exam_home' | 'audit_home'>('audit_home');
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [stream, setStream] = useState<SignalStream | null>(null);
  const [sourceLabel, setSourceLabel] = useState('');
  const [scrubPii, setScrubPii] = useState(true);
  const [customTerms, setCustomTerms] = useState('');
  const [settings, setSettings] = useState<LlmSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [events, setEvents] = useState<PipelineProgressEvent[]>([]);
  const [runError, setRunError] = useState<string | undefined>();
  const [report, setReport] = useState<AuditReport | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [friendChallenge, setFriendChallenge] = useState<PkChallenge | null>(() => {
    if (typeof window === 'undefined') return null;
    const token = extractPkTokenFromLocation(window.location);
    return token ? decodePkChallenge(token) : null;
  });

  useEffect(() => {
    const syncChallengeFromUrl = () => {
      const token = extractPkTokenFromLocation(window.location);
      setFriendChallenge(token ? decodePkChallenge(token) : null);
    };
    window.addEventListener('hashchange', syncChallengeFromUrl);
    return () => window.removeEventListener('hashchange', syncChallengeFromUrl);
  }, []);

  const handleDismissFriendChallenge = () => {
    setFriendChallenge(null);
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.has('vs')) {
        url.searchParams.delete('vs');
        changed = true;
      }
      if (url.hash && /(?:^#|&)vs=/i.test(url.hash)) {
        url.hash = '';
        changed = true;
      }
      if (changed) {
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Safe fallback for file:// standalone mode
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const handleClearHistory = () => {
    clearHistory();
    setHistory([]);
  };

  const handleSaveSettings = (next: LlmSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleStartAudit = async () => {
    if (!stream) return;
    setEvents([]);
    setRunError(undefined);
    setScreen('advanced_running');

    const customSensitiveTerms = customTerms
      .split(/[,，\n]/)
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      const { runAuditPipeline } = await import('@npc-audit/auditor');
      const effectiveMode =
        settings.mode === 'llm' && settings.baseUrl && settings.model ? 'llm' : 'local';

      const result = await runAuditPipeline(stream, {
        mode: effectiveMode,
        llmConfig:
          effectiveMode === 'llm'
            ? {
                baseUrl: settings.baseUrl,
                apiKey: settings.apiKey,
                model: settings.model,
                proxyUrl: settings.useProxy ? '/api/proxy/chat' : undefined
              }
            : undefined,
        scrubPii,
        customSensitiveTerms,
        onProgress: (ev) => {
          setEvents((prev) => [...prev, ev]);
        }
      });

      const updatedHistory = saveReportToHistory(result);
      setHistory(updatedHistory);
      setReport(result);

      setTimeout(() => setScreen('report'), 350);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExamComplete = (result: AuditReport) => {
    const updatedHistory = saveReportToHistory(result);
    setHistory(updatedHistory);
    setReport(result);
    setScreen('report');
  };

  const previousEntry = report
    ? history.find((h) => h.id !== report.session_id && h.mode === report.mode) ??
      history.find((h) => h.id !== report.session_id)
    : undefined;

  const counterpartEntry = report
    ? history.find((h) =>
        report.mode === 'exam' ? h.mode !== 'exam' : h.mode === 'exam'
      )
    : undefined;

  const isAdvancedView = screen === 'advanced_import' || screen === 'advanced_running';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand" style={{ cursor: 'pointer' }} onClick={() => setScreen('landing')}>
          <div className="brand-mark">易</div>
          <div>
            <div className="brand-title">地球 Online</div>
            <div className="brand-sub">NPC / 玩家主体性体检</div>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            className="btn btn-sm"
            onClick={handleToggleMute}
            title={muted ? '开启微音效' : '静音'}
          >
            {muted ? '🔇 静音' : '🔊 音效'}
          </button>
          {isAdvancedView && !IS_STANDALONE && (
            <button className="btn btn-sm" onClick={() => setSettingsOpen(true)}>
              {settings.mode === 'llm' ? `LLM: ${settings.model}` : '引擎: 本地免 Key'}
            </button>
          )}
          {screen !== 'landing' && (
            <button className="btn btn-sm" onClick={() => setScreen('landing')}>
              返回首页
            </button>
          )}
        </div>
      </header>

      <main>
        {screen === 'landing' && (
          <LandingScreen
            history={history}
            friendChallenge={friendChallenge}
            onDismissFriendChallenge={handleDismissFriendChallenge}
            onStartExam={() => setScreen('exam')}
            onOpenAdvanced={
              IS_STANDALONE
                ? undefined
                : () => {
                    setHomeTab('audit_home');
                    setScreen('advanced_import');
                  }
            }
            onLoadHistoryReport={(entry) => {
              setReport(entry.report);
              setScreen('report');
            }}
            onClearHistory={handleClearHistory}
          />
        )}

        {screen === 'exam' && (
          <BehavioralExam
            onComplete={handleExamComplete}
            onCancel={() => setScreen('landing')}
          />
        )}

        {screen === 'advanced_import' && !IS_STANDALONE && (
          <Suspense fallback={<div className="panel" style={{ textAlign: 'center', padding: 40 }}>加载深度审计模块…</div>}>
            <ImportScreen
              homeTab={homeTab}
              onHomeTabChange={(tab) => {
                if (tab === 'exam_home') setScreen('landing');
                else setHomeTab(tab);
              }}
              stream={stream}
              onStreamChange={(next, label) => {
                setStream(next);
                setSourceLabel(label);
              }}
              scrubPii={scrubPii}
              onScrubPiiChange={setScrubPii}
              customTerms={customTerms}
              onCustomTermsChange={setCustomTerms}
              onStartAudit={() => void handleStartAudit()}
              onStartExam={() => setScreen('exam')}
              settings={settings}
              onOpenSettings={() => setSettingsOpen(true)}
              history={history}
              onLoadHistoryReport={(entry) => {
                setReport(entry.report);
                setScreen('report');
              }}
              onClearHistory={handleClearHistory}
            />
          </Suspense>
        )}

        {screen === 'advanced_running' && !IS_STANDALONE && (
          <Suspense fallback={<div className="panel" style={{ textAlign: 'center', padding: 40 }}>加载流水线视图…</div>}>
            <PipelineScreen
              events={events}
              sourceLabel={sourceLabel}
              mode={settings.mode}
              error={runError}
              onCancel={() => setScreen('advanced_import')}
            />
          </Suspense>
        )}

        {screen === 'report' && report && (
          <ReportScreen
            report={report}
            history={history}
            previousEntry={previousEntry}
            counterpartEntry={counterpartEntry}
            friendChallenge={friendChallenge}
            onDismissFriendChallenge={handleDismissFriendChallenge}
            onStartExam={() => setScreen('exam')}
            onLoadReport={(entry) => {
              setReport(entry.report);
              setScreen('report');
            }}
            onReset={() => setScreen('landing')}
          />
        )}
      </main>

      {settingsOpen && !IS_STANDALONE && (
        <Suspense fallback={null}>
          <SettingsModal
            settings={settings}
            onSave={handleSaveSettings}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
