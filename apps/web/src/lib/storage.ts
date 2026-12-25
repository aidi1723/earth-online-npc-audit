import type { AuditReport } from '@npc-audit/core';

export interface LlmSettings {
  mode: 'local' | 'llm';
  baseUrl: string;
  apiKey: string;
  model: string;
  useProxy: boolean;
}

const SETTINGS_KEY = 'earth_online_audit_settings_v1';
const HISTORY_KEY = 'earth_online_audit_history_v1';
const MAX_HISTORY = 20;

const IS_DEV = Boolean(import.meta.env.DEV);

export const DEFAULT_LLM_SETTINGS: LlmSettings = {
  mode: 'local',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  useProxy: IS_DEV
};

export function loadSettings(): LlmSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_LLM_SETTINGS;
    const merged = { ...DEFAULT_LLM_SETTINGS, ...(JSON.parse(raw) as Partial<LlmSettings>) };
    return IS_DEV ? merged : { ...merged, useProxy: false };
  } catch {
    return DEFAULT_LLM_SETTINGS;
  }
}

export function saveSettings(settings: LlmSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export interface HistoryEntry {
  id: string;
  created_at: string;
  archetype_name: string;
  camp: string;
  hexagram_name: string;
  player_index: number;
  mode: 'llm' | 'local' | 'exam';
  report: AuditReport;
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReportToHistory(report: AuditReport): HistoryEntry[] {
  const existing = loadHistory().filter((h) => h.id !== report.session_id);
  const entry: HistoryEntry = {
    id: report.session_id,
    created_at: report.created_at,
    archetype_name: report.archetype.name,
    camp: report.archetype.camp,
    hexagram_name: report.archetype.hexagram.name,
    player_index: report.verdict.player_index,
    mode: report.mode,
    report
  };
  const next = [entry, ...existing].slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
}
