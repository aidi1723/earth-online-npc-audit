import { describe, expect, it } from 'vitest';
import { applyGuardrails } from '../src/guardrails';

describe('guardrails', () => {
  it('triggers Guardrail 1 (ACTION_CEILING_TRIGGERED) when T1 count is 0 and Y5 > 45', () => {
    const res = applyGuardrails({
      rawScores: [60, 60, 55, 55, 78, 70],
      t1EvidenceCount: 0,
      spanDays: 30,
      totalSignals: 30,
      phase: 'stable'
    });
    expect(res.finalScores[4]).toBe(45);
    expect(res.flags).toContain('ACTION_CEILING_TRIGGERED');
    expect(res.confidence).toBe('high');
  });

  it('triggers Guardrail 2 (ELITE_NPC_INTERCEPT) when Y1<40 and Y2<40 and Y3>50', () => {
    const res = applyGuardrails({
      rawScores: [30, 35, 72, 40, 65, 45],
      t1EvidenceCount: 2,
      spanDays: 30,
      totalSignals: 30,
      phase: 'stable'
    });
    expect(res.finalScores[2]).toBe(50);
    expect(res.flags).toContain('ELITE_NPC_INTERCEPT');
  });

  it('triggers Guardrail 3 (SPAN_TOO_SHORT_Y3_DISABLED) when spanDays < 7', () => {
    const res = applyGuardrails({
      rawScores: [65, 65, 80, 60, 70, 60],
      t1EvidenceCount: 3,
      spanDays: 4.5,
      totalSignals: 30,
      phase: 'stable'
    });
    expect(res.finalScores[2]).toBe(45);
    expect(res.confidence).toBe('low');
    expect(res.flags).toContain('SPAN_TOO_SHORT_Y3_DISABLED');
  });

  it('triggers Guardrail 4 (LOW_SAMPLE_SIZE / medium confidence)', () => {
    const low = applyGuardrails({
      rawScores: [60, 60, 60, 60, 60, 60],
      t1EvidenceCount: 2,
      spanDays: 30,
      totalSignals: 8,
      phase: 'stable'
    });
    expect(low.confidence).toBe('low');
    expect(low.flags).toContain('LOW_SAMPLE_SIZE');

    const med = applyGuardrails({
      rawScores: [60, 60, 60, 60, 60, 60],
      t1EvidenceCount: 2,
      spanDays: 30,
      totalSignals: 15,
      totalWords: 600,
      phase: 'stable'
    });
    expect(med.confidence).toBe('medium');
    expect(med.flags).not.toContain('LOW_SAMPLE_SIZE');
    expect(med.flags).not.toContain('LOW_WORD_COUNT');

    const shortWords = applyGuardrails({
      rawScores: [60, 60, 60, 60, 60, 60],
      t1EvidenceCount: 2,
      spanDays: 30,
      totalSignals: 15,
      totalWords: 320,
      phase: 'stable'
    });
    expect(shortWords.confidence).toBe('low');
    expect(shortWords.flags).toContain('LOW_WORD_COUNT');
  });

  it('triggers Guardrail 5 (LATENT_PHASE_EXEMPTION) for clear inner kernel in latent phase', () => {
    const res = applyGuardrails({
      rawScores: [72, 68, 65, 18, 60, 52],
      t1EvidenceCount: 2,
      spanDays: 30,
      totalSignals: 30,
      phase: 'latent'
    });
    expect(res.finalScores[3]).toBe(35);
    expect(res.flags).toContain('LATENT_PHASE_EXEMPTION');
  });

  it('clamps out-of-range raw scores into integers 0..100', () => {
    const res = applyGuardrails({
      rawScores: [-10, 120.7, 50.4, 25.5, 45, 99.9],
      t1EvidenceCount: 1,
      spanDays: 20,
      totalSignals: 30,
      phase: 'stable'
    });
    expect(res.finalScores).toEqual([0, 100, 50, 26, 45, 100]);
  });
});
