import {
  KEGAN_TIER_MAP,
  YAO_META,
  type ArchetypeInfo,
  type HexagramInfo,
  type InnerTier,
  type OuterTier,
  type ScoreTuple,
  type YaoIndex,
  type YaoResult,
  type YaoState
} from './schema';

export interface TrigramInfo {
  code: string;
  name: string;
  nature: string;
  innerTier: InnerTier;
  outerTier: OuterTier;
}

/**
 * 8 Trigrams keyed by 3-bit bottom-to-top code [y1, y2, y3] / [y4, y5, y6].
 */
export const TRIGRAMS: Record<string, TrigramInfo> = {
  '000': { code: '000', name: '坤', nature: '地', innerTier: 'I1', outerTier: 'O1' },
  '001': { code: '001', name: '艮', nature: '山', innerTier: 'I1', outerTier: 'O2' },
  '100': { code: '100', name: '震', nature: '雷', innerTier: 'I2', outerTier: 'O1' },
  '010': { code: '010', name: '坎', nature: '水', innerTier: 'I2', outerTier: 'O3' },
  '110': { code: '110', name: '兑', nature: '泽', innerTier: 'I2', outerTier: 'O4' },
  '101': { code: '101', name: '离', nature: '火', innerTier: 'I3', outerTier: 'O2' },
  '011': { code: '011', name: '巽', nature: '风', innerTier: 'I3', outerTier: 'O3' },
  '111': { code: '111', name: '乾', nature: '天', innerTier: 'I3', outerTier: 'O4' }
};

/**
 * Complete 64 King Wen hexagrams indexed by bottom-to-top 6-bit string:
 * bits[0..2] = lower/inner trigram (初爻→三爻)
 * bits[3..5] = upper/outer trigram (四爻→上爻)
 */
const RAW_HEXAGRAMS: ReadonlyArray<[string, number, string]> = [
  // Upper 乾 (111)
  ['111111', 1, '乾为天'],
  ['110111', 10, '天泽履'],
  ['101111', 13, '天火同人'],
  ['100111', 25, '天雷无妄'],
  ['011111', 44, '天风姤'],
  ['010111', 6, '天水讼'],
  ['001111', 33, '天山遁'],
  ['000111', 12, '天地否'],
  // Upper 兑 (110)
  ['111110', 43, '泽天夬'],
  ['110110', 58, '兑为泽'],
  ['101110', 49, '泽火革'],
  ['100110', 17, '泽雷随'],
  ['011110', 28, '泽风大过'],
  ['010110', 47, '泽水困'],
  ['001110', 31, '泽山咸'],
  ['000110', 45, '泽地萃'],
  // Upper 离 (101)
  ['111101', 14, '火天大有'],
  ['110101', 38, '火泽睽'],
  ['101101', 30, '离为火'],
  ['100101', 21, '火雷噬嗑'],
  ['011101', 50, '火风鼎'],
  ['010101', 64, '火水未济'],
  ['001101', 56, '火山旅'],
  ['000101', 35, '火地晋'],
  // Upper 震 (100)
  ['111100', 34, '雷天大壮'],
  ['110100', 54, '雷泽归妹'],
  ['101100', 55, '雷火丰'],
  ['100100', 51, '震为雷'],
  ['011100', 32, '雷风恒'],
  ['010100', 40, '雷水解'],
  ['001100', 62, '雷山小过'],
  ['000100', 16, '雷地豫'],
  // Upper 巽 (011)
  ['111011', 9, '风天小畜'],
  ['110011', 61, '风泽中孚'],
  ['101011', 37, '风火家人'],
  ['100011', 42, '风雷益'],
  ['011011', 57, '巽为风'],
  ['010011', 59, '风水涣'],
  ['001011', 53, '风山渐'],
  ['000011', 20, '风地观'],
  // Upper 坎 (010)
  ['111010', 5, '水天需'],
  ['110010', 60, '水泽节'],
  ['101010', 63, '水火既济'],
  ['100010', 3, '水雷屯'],
  ['011010', 48, '水风井'],
  ['010010', 29, '坎为水'],
  ['001010', 39, '水山蹇'],
  ['000010', 8, '水地比'],
  // Upper 艮 (001)
  ['111001', 26, '山天大畜'],
  ['110001', 41, '山泽损'],
  ['101001', 22, '山火贲'],
  ['100001', 27, '山雷颐'],
  ['011001', 18, '山风蛊'],
  ['010001', 4, '山水蒙'],
  ['001001', 52, '艮为山'],
  ['000001', 23, '山地剥'],
  // Upper 坤 (000)
  ['111000', 11, '地天泰'],
  ['110000', 19, '地泽临'],
  ['101000', 36, '地火明夷'],
  ['100000', 24, '地雷复'],
  ['011000', 46, '地风升'],
  ['010000', 7, '地水师'],
  ['001000', 15, '地山谦'],
  ['000000', 2, '坤为地']
];

export const HEXAGRAMS: Record<string, HexagramInfo> = Object.fromEntries(
  RAW_HEXAGRAMS.map(([code, number, name]) => {
    const lower = TRIGRAMS[code.slice(0, 3)]!;
    const upper = TRIGRAMS[code.slice(3, 6)]!;
    return [
      code,
      {
        code,
        number,
        name,
        lower_trigram: lower.name,
        upper_trigram: upper.name
      }
    ];
  })
);

export function evaluateYao(index: YaoIndex, score: number): YaoResult {
  const clamped = Math.min(100, Math.max(0, Math.round(score)));
  const meta = YAO_META[index - 1]!;

  let state: YaoState;
  let bit: 0 | 1;
  let is_moving: boolean;
  let label: string;

  if (clamped <= 25) {
    state = 'old_yin';
    bit = 0;
    is_moving = true;
    label = '老阴 · 僵化病灶';
  } else if (clamped <= 50) {
    state = 'young_yin';
    bit = 0;
    is_moving = false;
    label = '少阴 · 稳定托管';
  } else if (clamped <= 75) {
    state = 'young_yang';
    bit = 1;
    is_moving = false;
    label = '少阳 · 健康接管';
  } else {
    state = 'old_yang';
    bit = 1;
    is_moving = true;
    label = '老阳 · 过载预警';
  }

  return {
    index,
    name: meta.name,
    score: clamped,
    bit,
    state,
    label,
    is_moving
  };
}

export function classifyInner([y1, y2, y3]: [0 | 1, 0 | 1, 0 | 1]): InnerTier {
  if (y1 === 0 && y2 === 0) return 'I1'; // 坤 000, 艮 001
  if (y3 === 0) return 'I2';             // 震 100, 坎 010, 兑 110
  return 'I3';                           // 离 101, 巽 011, 乾 111
}

export function classifyOuter([y4, y5, y6]: [0 | 1, 0 | 1, 0 | 1]): OuterTier {
  if (y5 === 0 && y6 === 0) return 'O1'; // 坤 000, 震 100
  if (y5 === 0 && y6 === 1) return 'O2'; // 艮 001, 离 101
  if (y5 === 1 && y4 === 0) return 'O3'; // 坎 010, 巽 011
  return 'O4';                           // 兑 110, 乾 111
}

function formatKeganStage(innerTier: InnerTier): string {
  const info = KEGAN_TIER_MAP[innerTier];
  return `${info.stage} · ${info.label}`;
}

export const ARCHETYPE_MATRIX: Record<`${InnerTier}_${OuterTier}`, ArchetypeInfo> = {
  I1_O1: {
    id: 1,
    name: '深度挂机路人甲',
    camp: '纯 NPC',
    inner_tier: 'I1',
    outer_tier: 'O1',
    kegan_stage: formatKeganStage('I1'),
    tagline: '全自动待机中，主线与支线均已托管。',
    description: '起心动念与外部行动双双低熵固化，像在地球 Online 固定刷新点循环播放默认动作。先挑一件无需他人许可的小事亲手落子，比宏大口号更管用。'
  },
  I1_O2: {
    id: 2,
    name: '情绪复读旁观者',
    camp: '界面型 NPC',
    inner_tier: 'I1',
    outer_tier: 'O2',
    kegan_stage: formatKeganStage('I1'),
    tagline: '弹幕输出拉满，角色本体却停在安全区。',
    description: '表达层高频运转，但缺少真实代价的物理落子与内核自省。容易被热点情绪带节奏，复读他人观点而没有形成自己的反馈闭环。'
  },
  I1_O3: {
    id: 3,
    name: '满级精英打工人',
    camp: '高阶精英 NPC',
    inner_tier: 'I1',
    outer_tier: 'O3',
    kegan_stage: formatKeganStage('I1'),
    tagline: '任务交付效率极高，但方向盘不在你手里。',
    description: '外部执行力拉满、KPI 几乎零失误，却极少追问“谁定义了这张地图的奖励函数”。把你的高配算力拿回 10%，投向一个完全由自己立项的小实验。'
  },
  I1_O4: {
    id: 4,
    name: '盲动内卷狂',
    camp: '空心高耗能 NPC',
    inner_tier: 'I1',
    outer_tier: 'O4',
    kegan_stage: formatKeganStage('I1'),
    tagline: '手速与肝度爆表，却没抬头看过任务目的。',
    description: '同时开太多副本、疯狂追逐外部风口，自我观测与动机校准严重缺失。精力烧得很旺，但随时可能发现自己只是在高速跑别人写好的死循环。'
  },
  I2_O1: {
    id: 5,
    name: '觉醒萌芽体',
    camp: '过渡态',
    inner_tier: 'I2',
    outer_tier: 'O1',
    kegan_stage: formatKeganStage('I2'),
    tagline: '已经察觉脚本痕迹，但还没踩下油门。',
    description: '你开始听见内心自己的声音或觉察惯性盲区，但物理世界里的改变与反馈闭环尚未成形。下一周期重点是把一个念头变成可验证的最小产出。'
  },
  I2_O2: {
    id: 6,
    name: '清醒嘴炮党',
    camp: '过渡态',
    inner_tier: 'I2',
    outer_tier: 'O2',
    kegan_stage: formatKeganStage('I2'),
    tagline: '看得比谁都透彻，行动却还在加载中。',
    description: '具备不错的视角抽离与独立表达，但长期缺少真刀真枪的 T1 代价落子。小心把“看透游戏规则”当成“已经通关”。'
  },
  I2_O3: {
    id: 7,
    name: '冷眼卧底执行者',
    camp: '过渡态',
    inner_tier: 'I2',
    outer_tier: 'O3',
    kegan_stage: formatKeganStage('I2'),
    tagline: '身在日常副本，心里已开始改写通关脚本。',
    description: '你在稳住外部交付的同时保留了一定清醒度，只是策略覆写闭环还未完全稳固。继续把观察沉淀成一次真实的结构性调整。'
  },
  I2_O4: {
    id: 8,
    name: '热血试错莽夫',
    camp: '过渡态',
    inner_tier: 'I2',
    outer_tier: 'O4',
    kegan_stage: formatKeganStage('I2'),
    tagline: '敢闯敢干有灵气，但迭代沉淀跟不上探索速度。',
    description: '行动与边界试探都非常活跃，内生动力也不缺，但缺乏稳定的“踩坑 → 策略覆写”复盘机制。适当收束战线，会让战果成倍放大。'
  },
  I3_O1: {
    id: 9,
    name: '潜伏战略家',
    camp: '玩家（主动省电）',
    inner_tier: 'I3',
    outer_tier: 'O1',
    kegan_stage: formatKeganStage('I3'),
    tagline: '看似静音待机，实则在后台重写底层策略。',
    description: '你的内核清醒自驱且具备复盘覆写能力，外部的低波动很可能是主动设计的省电模块。只要别忘记在合适时机完成一次物理落子，这就是极聪明的蓄力期。'
  },
  I3_O2: {
    id: 10,
    name: '独立观察建筑师',
    camp: '玩家（设计期）',
    inner_tier: 'I3',
    outer_tier: 'O2',
    kegan_stage: formatKeganStage('I3'),
    tagline: '自带一手判断与完整蓝图，就差破土动工。',
    description: '内生动力、自我观测与策略更新都已就位，外部界面也有辨识度。当前唯一需要提防的是把设计期无限拉长——给图纸定一个硬交付日。'
  },
  I3_O3: {
    id: 11,
    name: '稳健操盘大师',
    camp: '玩家（最优平衡）',
    inner_tier: 'I3',
    outer_tier: 'O3',
    kegan_stage: formatKeganStage('I3'),
    tagline: '方向盘在自己手里，油门和刹车都很稳。',
    description: '在地球 Online 里你处于罕见的健康接管区间：内驱清醒、敢于修正、踏实落子、不被风口牵着走。保持当前节奏，偶尔允许一点小规模跨界试探。'
  },
  I3_O4: {
    id: 12,
    name: '高熵破壁先锋',
    camp: '玩家（全开地图）',
    inner_tier: 'I3',
    outer_tier: 'O4',
    kegan_stage: formatKeganStage('I3'),
    tagline: '亲自拓荒新地图，能量密度与自主度双高。',
    description: '内核高度觉醒且现实行动全面破壁落子，你正在为自己写一套全新规则。唯一要注意的是防止过载透支，给高速引擎留出散热与回血窗口。'
  }
};

export interface IChingResult {
  yaos: YaoResult[];
  bits: [0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1];
  hexagram: HexagramInfo;
  innerTier: InnerTier;
  outerTier: OuterTier;
  archetype: ArchetypeInfo;
  movingYaos: YaoResult[];
  primaryMovingYaos: YaoResult[];
  targetHexagram: HexagramInfo;
  targetArchetype: ArchetypeInfo;
}

export function lookupHexagram(code: string): HexagramInfo {
  const hex = HEXAGRAMS[code];
  if (!hex) {
    throw new Error(`Invalid hexagram bit code: ${code}`);
  }
  return hex;
}

/**
 * Pick at most 2 most extreme moving yaos when there are >3 moving yaos:
 * prefer lowest old_yin + highest old_yang; otherwise the 2 most extreme scores.
 */
export function selectPrimaryMovingYaos(movingYaos: YaoResult[]): YaoResult[] {
  if (movingYaos.length <= 3) return movingYaos;

  const oldYins = movingYaos
    .filter((y) => y.state === 'old_yin')
    .sort((a, b) => a.score - b.score || a.index - b.index);
  const oldYangs = movingYaos
    .filter((y) => y.state === 'old_yang')
    .sort((a, b) => b.score - a.score || a.index - b.index);

  if (oldYins.length > 0 && oldYangs.length > 0) {
    return [oldYins[0]!, oldYangs[0]!].sort((a, b) => a.index - b.index);
  }

  if (oldYins.length > 0) {
    return oldYins.slice(0, 2).sort((a, b) => a.index - b.index);
  }

  return oldYangs.slice(0, 2).sort((a, b) => a.index - b.index);
}

export function computeIChingResult(scores: ScoreTuple): IChingResult {
  const yaos = scores.map((score, i) => evaluateYao((i + 1) as YaoIndex, score));
  const bits = yaos.map((y) => y.bit) as [0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1];
  const code = bits.join('');
  const hexagram = lookupHexagram(code);

  const innerTier = classifyInner([bits[0], bits[1], bits[2]]);
  const outerTier = classifyOuter([bits[3], bits[4], bits[5]]);
  const archetype = ARCHETYPE_MATRIX[`${innerTier}_${outerTier}`];

  const movingYaos = yaos.filter((y) => y.is_moving);
  const primaryMovingYaos = selectPrimaryMovingYaos(movingYaos);

  const targetBits = yaos.map((y) => (y.is_moving ? (y.bit === 0 ? 1 : 0) : y.bit)) as [
    0 | 1,
    0 | 1,
    0 | 1,
    0 | 1,
    0 | 1,
    0 | 1
  ];
  const targetCode = targetBits.join('');
  const targetHexagram = lookupHexagram(targetCode);
  const targetInner = classifyInner([targetBits[0], targetBits[1], targetBits[2]]);
  const targetOuter = classifyOuter([targetBits[3], targetBits[4], targetBits[5]]);
  const targetArchetype = ARCHETYPE_MATRIX[`${targetInner}_${targetOuter}`];

  return {
    yaos,
    bits,
    hexagram,
    innerTier,
    outerTier,
    archetype,
    movingYaos,
    primaryMovingYaos,
    targetHexagram,
    targetArchetype
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// User-Facing Plain-Language Labels & NPC% / Player% Split Calculation
// (Keeps I Ching hexagrams purely as the hidden deterministic backend engine)
// ─────────────────────────────────────────────────────────────────────────────

export const DIMENSION_SHORT_NAMES: Record<YaoIndex, string> = {
  1: '自主起念',
  2: '视角抽离',
  3: '策略更新',
  4: '边界探索',
  5: '现实落子',
  6: '表达真实'
};

export const DIMENSION_STATE_LABELS: Record<YaoState, string> = {
  old_yin: '僵化预警',
  young_yin: '惯性托管',
  young_yang: '清醒掌控',
  old_yang: '过载预警'
};

const PLAYER_INDEX_WEIGHTS: readonly [number, number, number, number, number, number] = [
  0.22, 0.22, 0.2, 0.1, 0.18, 0.08
];

/**
 * Map a raw 0–100 dimension score into its effective agency contribution.
 * Healthy player zone (51–75) climbs smoothly to 96; overload (>75) is penalized
 * downward so burnout / FOMO / overthinking never falsely inflates Player %.
 */
export function computeEffectiveYaoAgency(score: number): number {
  const s = Math.min(100, Math.max(0, Math.round(score)));
  if (s <= 50) return s;
  if (s <= 75) return 50 + ((s - 50) / 25) * 46;
  return Math.max(38, 96 - (s - 75) * 2.2);
}

/**
 * Compute overall Player % (0–100) from the 6 dimension scores using the
 * overload-penalizing sweet-spot curve. Inner mindset dimensions are weighted
 * slightly higher so high-output scripted workers stay clearly identifiable.
 */
export function computePlayerIndexFromScores(scores: ScoreTuple): number {
  let total = 0;
  for (let i = 0; i < 6; i++) {
    total += computeEffectiveYaoAgency(scores[i]!) * PLAYER_INDEX_WEIGHTS[i]!;
  }
  return Math.min(100, Math.max(0, Math.round(total)));
}

export interface NpcPlayerSplit {
  playerPercent: number;
  npcPercent: number;
  verdictLabel: string;
  verdictSub: string;
  dominantSide: 'npc' | 'balanced' | 'player';
}

export function getNpcPlayerSplit(playerIndex: number): NpcPlayerSplit {
  const playerPercent = Math.min(100, Math.max(0, Math.round(playerIndex)));
  const npcPercent = 100 - playerPercent;

  if (npcPercent >= 70) {
    return {
      playerPercent,
      npcPercent,
      verdictLabel: '新手村感叹号',
      verdictSub: '头顶感叹号循环发任务中，默认脚本托管比例偏高',
      dominantSide: 'npc'
    };
  }
  if (npcPercent >= 56) {
    return {
      playerPercent,
      npcPercent,
      verdictLabel: '固定剧情 NPC',
      verdictSub: '多数时间按既定剧情走位，偶尔出现脱离台本的动作',
      dominantSide: 'npc'
    };
  }
  if (npcPercent >= 45) {
    return {
      playerPercent,
      npcPercent,
      verdictLabel: '半觉醒角色',
      verdictSub: '一半在演固定剧情、一半开始自己探图，正处觉醒边缘',
      dominantSide: 'balanced'
    };
  }
  if (npcPercent >= 30) {
    return {
      playerPercent,
      npcPercent,
      verdictLabel: '支线冒险者',
      verdictSub: '已经离开新手村主干道，能主动接管大部分选择与行动',
      dominantSide: 'player'
    };
  }
  return {
    playerPercent,
    npcPercent,
    verdictLabel: '开放世界高玩',
    verdictSub: '彻底脱离固定台本且节奏克制，稳稳掌控自己的地图',
    dominantSide: 'player'
  };
}
