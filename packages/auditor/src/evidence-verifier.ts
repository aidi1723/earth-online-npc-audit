import type { AtomicSignal, EvidenceItem } from '@npc-audit/core';
import type { RawEvidenceItem } from './prompts';

export interface RejectedEvidence {
  item: RawEvidenceItem;
  reason: 'signal_id_not_found' | 'excerpt_mismatch';
  similarity?: number;
}

export interface EvidenceVerificationResult {
  verified: EvidenceItem[];
  rejected: RejectedEvidence[];
  passRate: number;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

function charBigrams(text: string): Map<string, number> {
  const map = new Map<string, number>();
  if (text.length < 2) {
    if (text.length === 1) map.set(text, 1);
    return map;
  }
  for (let i = 0; i < text.length - 1; i++) {
    const bg = text.slice(i, i + 2);
    map.set(bg, (map.get(bg) ?? 0) + 1);
  }
  return map;
}

/**
 * Compute containment-oriented similarity between quoted excerpt and source signal:
 * exact substring -> 1.0; otherwise bigram overlap relative to excerpt length.
 */
export function computeExcerptSimilarity(excerpt: string, sourceContent: string): number {
  const normExcerpt = normalizeForMatch(excerpt);
  const normSource = normalizeForMatch(sourceContent);

  if (!normExcerpt || !normSource) return 0;
  if (normSource.includes(normExcerpt)) return 1;

  // Bigram recall / containment (tolerates minor omission like "...")
  const excerptBigrams = charBigrams(normExcerpt);
  const sourceBigrams = charBigrams(normSource);

  let matched = 0;
  let total = 0;
  for (const [bg, count] of excerptBigrams.entries()) {
    total += count;
    matched += Math.min(count, sourceBigrams.get(bg) ?? 0);
  }

  return total === 0 ? 0 : matched / total;
}

export const DEFAULT_EXCERPT_THRESHOLD = 0.72;

/**
 * Anti-hallucination hard verification: drop any quote with nonexistent signal_id
 * or tampered excerpt text below the similarity threshold.
 */
export function verifyEvidenceLedger(
  evidence: RawEvidenceItem[],
  signals: AtomicSignal[],
  threshold = DEFAULT_EXCERPT_THRESHOLD
): EvidenceVerificationResult {
  const signalMap = new Map<string, AtomicSignal>();
  for (const sig of signals) {
    signalMap.set(sig.signal_id, sig);
  }

  const verified: EvidenceItem[] = [];
  const rejected: RejectedEvidence[] = [];

  for (const item of evidence) {
    const sig = signalMap.get(item.signal_id);
    if (!sig) {
      rejected.push({ item, reason: 'signal_id_not_found' });
      continue;
    }

    const sim = computeExcerptSimilarity(item.excerpt, sig.content);
    if (sim < threshold) {
      rejected.push({ item, reason: 'excerpt_mismatch', similarity: sim });
      continue;
    }

    verified.push({
      yao_index: item.yao_index,
      type: item.type,
      tier: item.tier,
      signal_id: sig.signal_id,
      timestamp: sig.timestamp.slice(0, 10),
      excerpt: item.excerpt.trim(),
      reason: item.reason.trim()
    });
  }

  const total = evidence.length;
  const passRate = total === 0 ? 1 : Math.round((verified.length / total) * 1000) / 1000;

  return { verified, rejected, passRate };
}

/**
 * Count unique verified T1 evidence items representing real physical action/cost
 * (both player_agency and npc_rigid execution facts like shipped KPI releases or
 * overnight deployments), while T2/T3 opinions and plans never bypass Guardrail 1.
 */
export function countVerifiedT1Evidence(verified: EvidenceItem[]): number {
  const uniqueSignals = new Set<string>();
  for (const item of verified) {
    if (item.tier === 'T1') {
      uniqueSignals.add(item.signal_id);
    }
  }
  return uniqueSignals.size;
}
