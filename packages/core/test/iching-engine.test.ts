import { describe, expect, it } from 'vitest';
import {
  ARCHETYPE_MATRIX,
  classifyInner,
  classifyOuter,
  computeEffectiveYaoAgency,
  computeIChingResult,
  computePlayerIndexFromScores,
  DIMENSION_SHORT_NAMES,
  DIMENSION_STATE_LABELS,
  evaluateYao,
  getNpcPlayerSplit,
  HEXAGRAMS,
  TRIGRAMS
} from '../src/iching-engine';
import { CORE_AXIOMS, KEGAN_TIER_MAP, STANDARD_VERSION, YAO_META } from '../src/schema';

describe('iching-engine', () => {
  it('defines all 8 trigrams and all 64 unique King Wen hexagrams', () => {
    expect(Object.keys(TRIGRAMS)).toHaveLength(8);
    expect(Object.keys(HEXAGRAMS)).toHaveLength(64);

    const numbers = new Set(Object.values(HEXAGRAMS).map((h) => h.number));
    const names = new Set(Object.values(HEXAGRAMS).map((h) => h.name));
    expect(numbers.size).toBe(64);
    expect(names.size).toBe(64);

    // Check critical canonical encodings (bottom-to-top)
    expect(HEXAGRAMS['111111']?.name).toBe('乾为天');
    expect(HEXAGRAMS['000000']?.name).toBe('坤为地');
    expect(HEXAGRAMS['000111']?.name).toBe('天地否');
    expect(HEXAGRAMS['111000']?.name).toBe('地天泰');
    expect(HEXAGRAMS['010011']?.name).toBe('风水涣');
    expect(HEXAGRAMS['110011']?.name).toBe('风泽中孚');
    expect(HEXAGRAMS['010101']?.name).toBe('火水未济');
    expect(HEXAGRAMS['101010']?.name).toBe('水火既济');
  });

  it('evaluates four-state thresholds accurately including exact boundaries', () => {
    expect(evaluateYao(1, 0)).toMatchObject({ state: 'old_yin', bit: 0, is_moving: true });
    expect(evaluateYao(1, 25)).toMatchObject({ state: 'old_yin', bit: 0, is_moving: true });
    expect(evaluateYao(1, 26)).toMatchObject({ state: 'young_yin', bit: 0, is_moving: false });
    expect(evaluateYao(1, 50)).toMatchObject({ state: 'young_yin', bit: 0, is_moving: false });
    expect(evaluateYao(1, 51)).toMatchObject({ state: 'young_yang', bit: 1, is_moving: false });
    expect(evaluateYao(1, 75)).toMatchObject({ state: 'young_yang', bit: 1, is_moving: false });
    expect(evaluateYao(1, 76)).toMatchObject({ state: 'old_yang', bit: 1, is_moving: true });
    expect(evaluateYao(1, 100)).toMatchObject({ state: 'old_yang', bit: 1, is_moving: true });
  });

  it('maps all 8 inner/outer trigrams to the exact 12 archetypes', () => {
    expect(Object.keys(ARCHETYPE_MATRIX)).toHaveLength(12);
    expect(classifyInner([0, 0, 0])).toBe('I1');
    expect(classifyInner([0, 0, 1])).toBe('I1');
    expect(classifyInner([1, 0, 0])).toBe('I2');
    expect(classifyInner([0, 1, 0])).toBe('I2');
    expect(classifyInner([1, 1, 0])).toBe('I2');
    expect(classifyInner([1, 0, 1])).toBe('I3');
    expect(classifyInner([0, 1, 1])).toBe('I3');
    expect(classifyInner([1, 1, 1])).toBe('I3');

    expect(classifyOuter([0, 0, 0])).toBe('O1');
    expect(classifyOuter([1, 0, 0])).toBe('O1');
    expect(classifyOuter([0, 0, 1])).toBe('O2');
    expect(classifyOuter([1, 0, 1])).toBe('O2');
    expect(classifyOuter([0, 1, 0])).toBe('O3');
    expect(classifyOuter([0, 1, 1])).toBe('O3');
    expect(classifyOuter([1, 1, 0])).toBe('O4');
    expect(classifyOuter([1, 1, 1])).toBe('O4');
  });

  it('computes Zhi Gua by flipping moving yaos (matching handbook Section 7 example)', () => {
    // [32, 19, 41, 86, 68, 59] -> bits 000111 (天地否, I1_O4 盲动内卷狂)
    // moving: Y2 (19 old_yin -> 1) and Y4 (86 old_yang -> 0) -> target 010011 (风水涣, I2_O3 冷眼卧底执行者)
    const res = computeIChingResult([32, 19, 41, 86, 68, 59]);
    expect(res.hexagram.code).toBe('000111');
    expect(res.hexagram.name).toBe('天地否');
    expect(res.archetype.name).toBe('盲动内卷狂');
    expect(res.movingYaos.map((y) => y.index)).toEqual([2, 4]);
    expect(res.primaryMovingYaos.map((y) => y.index)).toEqual([2, 4]);
    expect(res.targetHexagram.code).toBe('010011');
    expect(res.targetHexagram.name).toBe('风水涣');
    expect(res.targetArchetype.name).toBe('冷眼卧底执行者');
  });

  it('handles 0 moving yaos cleanly (static hexagram)', () => {
    const res = computeIChingResult([60, 62, 65, 45, 68, 40]);
    expect(res.movingYaos).toEqual([]);
    expect(res.primaryMovingYaos).toEqual([]);
    expect(res.targetHexagram.code).toBe(res.hexagram.code);
    expect(res.targetArchetype.id).toBe(res.archetype.id);
    expect(res.archetype.name).toBe('稳健操盘大师');
  });

  it('limits primaryMovingYaos to 2 extreme yaos when >3 moving yaos exist', () => {
    // 5 moving yaos: Y1(5 old_yin), Y2(20 old_yin), Y3(80 old_yang), Y4(95 old_yang), Y5(85 old_yang)
    const res = computeIChingResult([5, 20, 80, 95, 85, 55]);
    expect(res.movingYaos).toHaveLength(5);
    expect(res.primaryMovingYaos.map((y) => y.index)).toEqual([1, 4]);
    // Zhi Gua still flips ALL 5 moving bits: 001111 -> 110001
    expect(res.targetHexagram.code).toBe('110001');
  });

  it('exposes v3.0 core axioms, Yao scientific anchors, and Kegan stage mappings', () => {
    expect(STANDARD_VERSION).toBe('v3.0');
    expect(CORE_AXIOMS).toHaveLength(5);
    expect(YAO_META).toHaveLength(6);
    for (const meta of YAO_META) {
      expect(meta.frameworkAnchor.length).toBeGreaterThan(8);
    }
    expect(ARCHETYPE_MATRIX.I1_O3.kegan_stage).toContain(KEGAN_TIER_MAP.I1.stage);
    expect(ARCHETYPE_MATRIX.I2_O2.kegan_stage).toContain(KEGAN_TIER_MAP.I2.stage);
    expect(ARCHETYPE_MATRIX.I3_O3.kegan_stage).toContain(KEGAN_TIER_MAP.I3.stage);
  });

  it('computes overload-penalizing Player% / NPC% split accurately', () => {
    expect(Object.keys(DIMENSION_SHORT_NAMES)).toHaveLength(6);
    expect(Object.keys(DIMENSION_STATE_LABELS)).toHaveLength(4);

    // Sweet spot (51..75) climbs high, overload (>75) drops instead of inflating
    const healthy = computeEffectiveYaoAgency(68);
    const extremeOverload = computeEffectiveYaoAgency(92);
    expect(healthy).toBeGreaterThan(80);
    expect(extremeOverload).toBeLessThan(healthy);

    // Healthy player gets high Player % / low NPC %
    const awakePlayer = computePlayerIndexFromScores([68, 66, 70, 62, 68, 65]);
    const awakeSplit = getNpcPlayerSplit(awakePlayer);
    expect(awakeSplit.playerPercent).toBeGreaterThanOrEqual(75);
    expect(awakeSplit.npcPercent).toBe(100 - awakeSplit.playerPercent);
    expect(awakeSplit.dominantSide).toBe('player');

    // Pure NPC gets high NPC %
    const pureNpc = computePlayerIndexFromScores([12, 18, 20, 15, 10, 32]);
    const npcSplit = getNpcPlayerSplit(pureNpc);
    expect(npcSplit.npcPercent).toBeGreaterThanOrEqual(75);
    expect(npcSplit.verdictLabel).toBe('新手村感叹号');

    // Burnout / overload report stays lower than healthy balanced player
    const burnoutPlayer = computePlayerIndexFromScores([92, 92, 90, 95, 92, 88]);
    expect(burnoutPlayer).toBeLessThan(awakePlayer);
  });
});
