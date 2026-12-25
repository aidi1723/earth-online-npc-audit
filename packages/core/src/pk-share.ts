import { computeIChingResult } from './iching-engine';
import {
  YAO_META,
  type AuditReport,
  type InnerTier,
  type OuterTier,
  type ScoreTuple,
  type YaoIndex
} from './schema';

export type PkMode = 'exam' | 'local' | 'llm';

export interface PkChallenge {
  v: 1;
  name?: string;
  scores: ScoreTuple;
  player_index: number;
  archetype_id: number;
  archetype_name: string;
  camp: string;
  inner_tier: InnerTier;
  outer_tier: OuterTier;
  hexagram_code: string;
  hexagram_name: string;
  mode: PkMode;
  self_rated_purity?: number;
  created_date?: string;
}

export interface PkYaoDelta {
  index: YaoIndex;
  name: string;
  myScore: number;
  friendScore: number;
  delta: number;
}

export interface PkComparison {
  winner: 'me' | 'friend' | 'tie';
  myIndex: number;
  friendIndex: number;
  indexDelta: number;
  myInnerAvg: number;
  friendInnerAvg: number;
  myOuterAvg: number;
  friendOuterAvg: number;
  yaoDeltas: PkYaoDelta[];
  myStrongestEdge: PkYaoDelta | null;
  friendStrongestEdge: PkYaoDelta | null;
  sameArchetype: boolean;
  headline: string;
  roastLine: string;
}

type WireMode = 'e' | 'l' | 'a';

interface WirePayload {
  v: 1;
  s: ScoreTuple;
  p: number;
  m: WireMode;
  n?: string;
  r?: number;
  d?: string;
}

const MODE_TO_WIRE: Record<PkMode, WireMode> = {
  exam: 'e',
  local: 'l',
  llm: 'a'
};

const WIRE_TO_MODE: Record<WireMode, PkMode> = {
  e: 'exam',
  l: 'local',
  a: 'llm'
};

function clampScore(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function clampNickname(nickname?: string): string | undefined {
  if (!nickname) return undefined;
  const trimmed = nickname.trim();
  if (!trimmed) return undefined;
  return [...trimmed].slice(0, 16).join('');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(token: string): Uint8Array {
  const clean = token.trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length === 0) {
    throw new Error('Invalid base64url token');
  }
  const padLen = (4 - (clean.length % 4)) % 4;
  const padded = clean + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function extractRawToken(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Check hash/query patterns inside full URL or fragment strings
  const hashMatch = trimmed.match(/#(?:[^&]*&)?vs=([^&\s#]+)/i);
  if (hashMatch?.[1]) {
    try {
      return decodeURIComponent(hashMatch[1]);
    } catch {
      return hashMatch[1];
    }
  }

  const queryMatch = trimmed.match(/[?&]vs=([^&\s#]+)/i);
  if (queryMatch?.[1]) {
    try {
      return decodeURIComponent(queryMatch[1]);
    } catch {
      return queryMatch[1];
    }
  }

  if (trimmed.includes('://') || trimmed.startsWith('#') || trimmed.startsWith('?')) {
    return null;
  }

  return trimmed;
}

export function extractPkTokenFromLocation(locationLike: {
  hash?: string;
  search?: string;
}): string | null {
  if (locationLike.hash) {
    const hashRaw = locationLike.hash.startsWith('#')
      ? locationLike.hash.slice(1)
      : locationLike.hash;
    const match = hashRaw.match(/(?:^|&)vs=([^&\s#]+)/i);
    if (match?.[1]) {
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return match[1];
      }
    }
  }

  if (locationLike.search) {
    const searchRaw = locationLike.search.startsWith('?')
      ? locationLike.search.slice(1)
      : locationLike.search;
    const match = searchRaw.match(/(?:^|&)vs=([^&\s#]+)/i);
    if (match?.[1]) {
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return match[1];
      }
    }
  }

  return null;
}

/**
 * Encode an AuditReport into a compact, UTF-8 safe, URL-safe Base64URL token.
 * Zero backend required; strictly isomorphic (no Node Buffer dependency).
 */
export function encodePkChallenge(report: AuditReport, nickname?: string): string {
  const scores = report.yaos.map((y) => clampScore(y.score)) as ScoreTuple;
  const payload: WirePayload = {
    v: 1,
    s: scores,
    p: clampScore(report.verdict.player_index),
    m: MODE_TO_WIRE[report.mode]
  };

  const cleanName = clampNickname(nickname);
  if (cleanName) payload.n = cleanName;

  if (report.behavioral_exam) {
    payload.r = clampScore(report.behavioral_exam.self_rated_purity);
  }

  const datePart = report.created_at?.slice(0, 10);
  if (datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    payload.d = datePart;
  }

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

/**
 * Decode a raw token, #vs=..., ?vs=..., or full share URL into a verified PkChallenge.
 * Recomputes I Ching hexagram & archetype deterministically from scores so fields never diverge.
 */
export function decodePkChallenge(input: string): PkChallenge | null {
  try {
    const rawToken = extractRawToken(input);
    if (!rawToken) return null;

    const bytes = base64UrlToBytes(rawToken);
    const json = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(json);

    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Partial<WirePayload>;

    if (obj.v !== 1) return null;
    if (!Array.isArray(obj.s) || obj.s.length !== 6) return null;
    if (!obj.s.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    if (typeof obj.p !== 'number' || !Number.isFinite(obj.p)) return null;
    if (obj.m !== 'e' && obj.m !== 'l' && obj.m !== 'a') return null;

    const scores = obj.s.map(clampScore) as ScoreTuple;
    const iching = computeIChingResult(scores);

    const challenge: PkChallenge = {
      v: 1,
      scores,
      player_index: clampScore(obj.p),
      archetype_id: iching.archetype.id,
      archetype_name: iching.archetype.name,
      camp: iching.archetype.camp,
      inner_tier: iching.innerTier,
      outer_tier: iching.outerTier,
      hexagram_code: iching.hexagram.code,
      hexagram_name: iching.hexagram.name,
      mode: WIRE_TO_MODE[obj.m]
    };

    if (typeof obj.n === 'string') {
      const cleanName = clampNickname(obj.n);
      if (cleanName) challenge.name = cleanName;
    }

    if (typeof obj.r === 'number' && Number.isFinite(obj.r)) {
      challenge.self_rated_purity = clampScore(obj.r);
    }

    if (typeof obj.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.d)) {
      challenge.created_date = obj.d;
    }

    return challenge;
  } catch {
    return null;
  }
}

export function compareReports(myReport: AuditReport, friend: PkChallenge): PkComparison {
  const myIndex = clampScore(myReport.verdict.player_index);
  const friendIndex = clampScore(friend.player_index);
  const indexDelta = myIndex - friendIndex;

  const winner: PkComparison['winner'] =
    Math.abs(indexDelta) <= 2 ? 'tie' : indexDelta > 0 ? 'me' : 'friend';

  const myScores = myReport.yaos.map((y) => clampScore(y.score)) as ScoreTuple;
  const friendScores = friend.scores.map(clampScore) as ScoreTuple;

  const myInnerAvg = Math.round((myScores[0] + myScores[1] + myScores[2]) / 3);
  const friendInnerAvg = Math.round((friendScores[0] + friendScores[1] + friendScores[2]) / 3);
  const myOuterAvg = Math.round((myScores[3] + myScores[4] + myScores[5]) / 3);
  const friendOuterAvg = Math.round((friendScores[3] + friendScores[4] + friendScores[5]) / 3);

  const yaoDeltas: PkYaoDelta[] = YAO_META.map((meta, idx) => {
    const myScore = myScores[idx]!;
    const friendScore = friendScores[idx]!;
    return {
      index: meta.index,
      name: meta.name,
      myScore,
      friendScore,
      delta: myScore - friendScore
    };
  });

  const sortedPos = [...yaoDeltas].filter((d) => d.delta > 0).sort((a, b) => b.delta - a.delta);
  const sortedNeg = [...yaoDeltas].filter((d) => d.delta < 0).sort((a, b) => a.delta - b.delta);

  const myStrongestEdge = sortedPos[0] ?? null;
  const friendStrongestEdge = sortedNeg[0] ?? null;
  const sameArchetype = myReport.archetype.id === friend.archetype_id;

  const friendLabel = friend.name || 'TA';
  const innerDiff = myInnerAvg - friendInnerAvg;
  const outerDiff = myOuterAvg - friendOuterAvg;

  let headline: string;
  if (sameArchetype && winner === 'tie') {
    headline = `镜像同频局：你和 ${friendLabel} 都是「${myReport.archetype.name}」`;
  } else if (sameArchetype) {
    headline = `同门内战：双双命中「${myReport.archetype.name}」，${winner === 'me' ? '你自由玩家占比略高' : `${friendLabel} 自由玩家占比略高`}`;
  } else if (winner === 'tie') {
    headline = `势均力敌：剧情占比仅差 ${Math.abs(indexDelta)}%，但打法路径截然不同`;
  } else if (winner === 'me') {
    headline = `本局胜出：你的自由玩家占比领先 ${friendLabel} +${indexDelta}%`;
  } else {
    headline = `${friendLabel} 暂居上风：你的剧情 NPC 占比比 TA 高 ${Math.abs(indexDelta)}%`;
  }

  let roastLine: string;
  if (innerDiff >= 8 && outerDiff <= -8) {
    roastLine = `你心智内核更清醒（+${innerDiff}），${friendLabel} 现实落子更猛（${outerDiff}）——正好互补组队。`;
  } else if (innerDiff <= -8 && outerDiff >= 8) {
    roastLine = `${friendLabel} 心智内核更清醒（${innerDiff}），你现实落子更猛（+${outerDiff}）——一个管刹车一个管油门。`;
  } else if (sameArchetype) {
    roastLine = myStrongestEdge
      ? `同样的运行模式，不过你在「${myStrongestEdge.name}」上比 ${friendLabel} 多出 +${myStrongestEdge.delta} 分。`
      : `两人的操作手感几乎复刻，简直是地球 Online 里的镜像分身。`;
  } else if (winner === 'me' && myStrongestEdge) {
    roastLine = `最大拉开差距的是「${myStrongestEdge.name}」（你领先 +${myStrongestEdge.delta} 分）${friendStrongestEdge ? `，但 ${friendLabel} 在「${friendStrongestEdge.name}」上反压你 ${Math.abs(friendStrongestEdge.delta)} 分` : ''}。`;
  } else if (winner === 'friend' && friendStrongestEdge) {
    roastLine = `${friendLabel} 在「${friendStrongestEdge.name}」上压了你 ${Math.abs(friendStrongestEdge.delta)} 分${myStrongestEdge ? `；你的主场优势则在「${myStrongestEdge.name}」（+${myStrongestEdge.delta} 分）` : ''}。`;
  } else if (myStrongestEdge && friendStrongestEdge) {
    roastLine = `你强在「${myStrongestEdge.name}」（+${myStrongestEdge.delta}），${friendLabel} 强在「${friendStrongestEdge.name}」（+${Math.abs(friendStrongestEdge.delta)}），打法互补。`;
  } else {
    roastLine = '六维轨迹高度接近，都在用相似的节奏玩「地球 Online」。';
  }

  return {
    winner,
    myIndex,
    friendIndex,
    indexDelta,
    myInnerAvg,
    friendInnerAvg,
    myOuterAvg,
    friendOuterAvg,
    yaoDeltas,
    myStrongestEdge,
    friendStrongestEdge,
    sameArchetype,
    headline,
    roastLine
  };
}

export function buildPkShareableText(
  myReport: AuditReport,
  friend: PkChallenge,
  comparison: PkComparison,
  shareUrl: string
): string {
  const friendLabel = friend.name || 'TA';
  const myNpc = 100 - comparison.myIndex;
  const friendNpc = 100 - comparison.friendIndex;
  const lines = [
    `【地球 Online · 双人身份 PK】我 vs ${friendLabel}`,
    `${comparison.headline}`,
    `我：${myNpc}% 剧情 NPC / ${comparison.myIndex}% 自由玩家（${myReport.archetype.name}）`,
    `${friendLabel}：${friendNpc}% 剧情 NPC / ${comparison.friendIndex}% 自由玩家（${friend.archetype_name}）`,
    `点评：${comparison.roastLine}`,
    `来测测你是剧情 NPC 还是自由玩家 → ${shareUrl}`
  ];
  return lines.join('\n');
}
