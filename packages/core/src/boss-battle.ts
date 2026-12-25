import {
  computeIChingResult,
  computePlayerIndexFromScores,
  DIMENSION_SHORT_NAMES,
  type IChingResult
} from './iching-engine';
import {
  type ArchetypeInfo,
  type AuditReport,
  type HexagramInfo,
  type ScoreTuple,
  type YaoIndex
} from './schema';

export type BossCardKind = 'breakthrough' | 'cooldown' | 'autopilot' | 'script_trap';

export interface BossCard {
  id: string;
  title: string;
  kind: BossCardKind;
  apDelta: number;
  scoreDeltas: Partial<Record<YaoIndex, number>>;
  description: string;
  outcomeText: string;
}

export interface BossTurn {
  turnNumber: 1 | 2 | 3 | 4;
  phaseTitle: string;
  focusYao: YaoIndex;
  bossQuote: string;
  cards: [BossCard, BossCard, BossCard];
}

export interface BossTurnLog {
  turnNumber: number;
  focusYao: YaoIndex;
  card: BossCard;
  apBefore: number;
  apAfter: number;
  beforeHexagram: HexagramInfo;
  afterHexagram: HexagramInfo;
  beforeArchetype: string;
  afterArchetype: string;
  flippedYaos: YaoIndex[];
}

export interface BossProfile {
  id: string;
  name: string;
  title: string;
  weakness: string;
  openingLine: string;
  focusYaos: YaoIndex[];
}

export type BossBattleStatus = 'playing' | 'victory' | 'partial' | 'captured';

export interface BossBattleState {
  boss: BossProfile;
  ap: number;
  maxAp: number;
  turnIndex: number;
  turns: BossTurn[];
  initialScores: ScoreTuple;
  currentScores: ScoreTuple;
  initialIChing: IChingResult;
  currentIChing: IChingResult;
  targetHexagram: HexagramInfo;
  targetArchetype: ArchetypeInfo;
  logs: BossTurnLog[];
  status: BossBattleStatus;
  verdictHeadline?: string;
  takeaway?: string;
}

interface BossSpec {
  id: string;
  name: string;
  title: string;
  weakness: string;
  openingLine: string;
  trapLabel: string;
  trapDesc: string;
  trapOutcome: string;
  fixLabel: string;
  fixDesc: string;
  fixOutcome: string;
  autopilotLabel: string;
  autopilotDesc: string;
  autopilotOutcome: string;
}

const YIN_BOSSES: Record<YaoIndex, BossSpec> = {
  1: {
    id: 'boss_y1_yin',
    name: '红点催办官',
    title: '自主起念 · 默认脚本执政',
    weakness: '停顿 3 秒追问“这是谁定下的默认选项”',
    openingLine: '别想为什么了，大家都是这样点下一步的，照做最省心。',
    trapLabel: '秒点「同意并照做」',
    trapDesc: '0 AP · 顺手接下外部催办，零阻力完成条件反射',
    trapOutcome: '你再次把方向盘让给了红点提醒，被动惯性进一步加深。',
    fixLabel: '划掉默认选项，自拟 1 条小目标',
    fixDesc: '主动质询默认路径，先给自己开一格内生立项区',
    fixOutcome: '你第一次在无催促状态下自己点了「新建任务」。',
    autopilotLabel: '开启勿扰 2 小时',
    autopilotDesc: '把低价值杂讯静音，收回被切碎的注意力算力',
    autopilotOutcome: '噪音被隔绝，AP 回血，内核终于能听见自己的声音。'
  },
  2: {
    id: 'boss_y2_yin',
    name: '热搜情绪漩涡',
    title: '视角抽离 · 第一人称困局',
    weakness: '把情绪与头衔抽离到屏幕外当对象看',
    openingLine: '快来看大家都在骂什么！现在不跟着站队表态你就落伍了。',
    trapLabel: '立刻转发并站队吐槽',
    trapDesc: '0 AP · 零延迟接入集体情绪剧本，收获瞬间爽感',
    trapOutcome: '你被拉进第一人称情绪漩涡，彻底忘了是谁按下了触发键。',
    fixLabel: '切到上帝视角记录触发点',
    fixDesc: '写下“是什么机制在诱导我生气”，完成主客体抽离',
    fixOutcome: '情绪从你的身体里剥离成了可观察的样本，抽离感拉满。',
    autopilotLabel: '划走噪音，闭麦省电',
    autopilotDesc: '不争论、不自耗，把多余的情绪带宽留给核心回合',
    autopilotOutcome: '热度进度条归零，但你的算力条稳稳涨了一截。'
  },
  3: {
    id: 'boss_y3_yin',
    name: '旧规则复读机',
    title: '策略更新 · 惯性权重冻结',
    weakness: '报错 1 次后立刻改写旧假设，不再重复撞墙',
    openingLine: '上次失败只是运气不好，保持原样再试十遍总能行。',
    trapLabel: '按旧习惯硬刚一遍',
    trapDesc: '0 AP · 重复相同的抱怨和解法，期待奇迹发生',
    trapOutcome: '系统再次弹出 ✗，你的策略权重纹丝不动。',
    fixLabel: '写下 1 条错题覆写规则',
    fixDesc: '承认旧策略失效，把“踩坑”正式编译成新的行动条件',
    fixOutcome: '隐藏规则被你当场识破，策略栈完成一次硬核热更新！',
    autopilotLabel: '把重复琐事做成模板',
    autopilotDesc: '主动托管无决策价值的例行环节，腾出思考算力',
    autopilotOutcome: '低价值死循环被打包托管，你保存了关键迭代精力。'
  },
  4: {
    id: 'boss_y4_yin',
    name: '92% 从众守门人',
    title: '边界探索 · 安全区引力场',
    weakness: '在低成本小赌注里主动推开一扇冷门之门',
    openingLine: '92% 的人都选了 A 门，虽然回报在缩水，但至少不会丢人。',
    trapLabel: '继续跟投热门 A 门',
    trapDesc: '0 AP · 绝对合群、零社交摩擦，但收益悄悄衰减',
    trapOutcome: '你安全地随了大流，轨迹又变得高度可压缩预测。',
    fixLabel: '拿 1 份筹码试探冷门 B 门',
    fixDesc: '承受短期异类代价，采集真实分布而不是二手攻略',
    fixOutcome: '门后藏着完全不同的回报曲线，地图迷雾被撕开一角！',
    autopilotLabel: '收敛无关支线，养精蓄锐',
    autopilotDesc: '不乱跟风，保留体力等待一次高价值探索窗口',
    autopilotOutcome: '你稳住了安全区底座，AP 迅速恢复至高水位。'
  },
  5: {
    id: 'boss_y5_yin',
    name: '无限收藏幻影',
    title: '现实落子 · 零代价空想区',
    weakness: '哪怕只有 3 秒，也亲自完成一次不可撤回的落子',
    openingLine: '先收藏起来以后慢慢看吧，计划写得够漂亮就等于做完了。',
    trapLabel: '点「加入待办」后滑走',
    trapDesc: '0 AP · 获得零成本的“我已经进步了”错觉',
    trapOutcome: '收藏夹又厚了一层，现实世界却连一像素都没改变。',
    fixLabel: '长按 3 秒，发出最小成品',
    fixDesc: '跳过完美主义幻想，付出真实时间完成可验证交付',
    fixOutcome: '物理世界多了一枚由你亲手落下的棋子，行动度稳步上升！',
    autopilotLabel: '砍掉 2 个假待办回血',
    autopilotDesc: '主动承认“我根本不会做”，把背负的心理欠账清零',
    autopilotOutcome: '无效焦虑瞬间卸载，行动力算力满血归位。'
  },
  6: {
    id: 'boss_y6_yin',
    name: '标准答案喇叭',
    title: '表达真实 · 黑话复读滤镜',
    weakness: '删掉所有体面套话，只说一句带一手体感的大实话',
    openingLine: '说点高情商金句和行业黑话吧，谁在乎你真正的感受呢？',
    trapLabel: '复制一段体面正确废话',
    trapDesc: '0 AP · 社交零风险、看起来很专业，但毫无辨识度',
    trapOutcome: '大家礼貌地点了赞，却完全没听见“你”的声音。',
    fixLabel: '坦白 1 句带真实踩坑的大实话',
    fixDesc: '卸掉保护壳，用具体一手细节替代二手观点拼接',
    fixOutcome: '假台词碎了一地，你的外部界面第一次透出真实质感。',
    autopilotLabel: '暂缓公开发言，先观察沉淀',
    autopilotDesc: '不强行凑热闹输出，留出时间收集真实素材',
    autopilotOutcome: '省下虚耗的表达能量，准备憋一句真正有分量的话。'
  }
};

const YANG_BOSSES: Record<YaoIndex, BossSpec> = {
  1: {
    id: 'boss_y1_yang',
    name: '狂躁灵感风暴',
    title: '自主起念 · 冲动过载预警',
    weakness: '把新念头丢进 48 小时冷却池，只留 1 个主线',
    openingLine: '又想到三个超酷的新点子！现在就全部立项，睡什么觉！',
    trapLabel: '再来 3 个并发新坑',
    trapDesc: '0 AP · 肾上腺素飙升，瞬间拉满所有野心槽',
    trapOutcome: '并发线程爆满，真正重要的主线被冲得七零八落。',
    fixLabel: '把多余冲动锁进冷却清单',
    fixDesc: '只保留 1 条最核心的主线立项，其余延期冷静',
    fixOutcome: '引擎噪音骤降，冲动线程回落至清醒掌控区。',
    autopilotLabel: '主动静音灵感提醒',
    autopilotDesc: '给大脑强制降频，把注意力留给收口而非继续发散',
    autopilotOutcome: '冲动潮水退去，你重新拿回了节制与节奏感。'
  },
  2: {
    id: 'boss_y2_yang',
    name: '无限反刍镜宫',
    title: '视角抽离 · 过度内省陷阱',
    weakness: '关掉脑内复盘录像机，用一次外部小行动破局',
    openingLine: '再深挖五层动机吧，你刚才那个选择是不是潜意识在逃避？',
    trapLabel: '继续通宵自我剖析',
    trapDesc: '0 AP · 把自己放进显微镜里反复切片审判',
    trapOutcome: '思考越来越精密，但你彻底动弹不得，内耗拉满。',
    fixLabel: '合上日记，设定复盘硬止损',
    fixDesc: '承认“看清 70% 就够行动了”，退出无限内耗循环',
    fixOutcome: '镜宫咔嚓裂开，过度反刍回归稳健觉察。',
    autopilotLabel: '切换为纯体力小休息',
    autopilotDesc: '不分析、不评判，散步 10 分钟强行切断思考死循环',
    autopilotOutcome: '脑内 CPU 温度直线下降，算力回升至健康水位。'
  },
  3: {
    id: 'boss_y3_yang',
    name: '推翻狂魔幽灵',
    title: '策略更新 · 高频震荡过载',
    weakness: '给当前方案签一份“至少跑完 7 天不改架构”契约',
    openingLine: '这套流程虽然刚跑顺，但我总觉得还能重写得更优雅！',
    trapLabel: '全盘推翻，从零重构',
    trapDesc: '0 AP · 享受重启带来的新鲜掌控感，清零历史沉淀',
    trapOutcome: '你再次回到原点，刚刚积攒的复利瞬间归零。',
    fixLabel: '锁定版本，先跑完本周期',
    fixDesc: '克制反复折腾的冲动，让有效策略先沉淀出真实结果',
    fixOutcome: '震荡曲线瞬间平稳，策略进入健康沉淀区！',
    autopilotLabel: '启用「够用就好」托管模式',
    autopilotDesc: '把非核心细节锁死不再调优，把精力省给关键决策',
    autopilotOutcome: '你停止了无效打磨，系统进入丝滑省电巡航。'
  },
  4: {
    id: 'boss_y4_yang',
    name: '风口散射雷达',
    title: '边界探索 · 盲动失焦过载',
    weakness: '一口气砍掉 2 条无产出支线，把算力压回单点',
    openingLine: '那个新赛道也起飞了！别管手头的事了，快去全占一份！',
    trapLabel: '再开 1 个热门新副本',
    trapDesc: '0 AP · 假装全图通吃，实则稀释掉所有单点胜率',
    trapOutcome: '你的精力被摊成薄薄一张纸，每条线都只在及格边缘打转。',
    fixLabel: '当场叫停 2 个无产出新坑',
    fixDesc: '接受错过部分热点的代价，把散射探索收束为精准破壁',
    fixOutcome: '雷达噪点大幅清除，盲动过载降回精准探索！',
    autopilotLabel: '开启「拒绝风口」省电阀',
    autopilotDesc: '把外部流行信号延后 7 天再看，只吃真实有价值的',
    autopilotOutcome: '算力立刻腾出一大块，核心战线清晰得发光。'
  },
  5: {
    id: 'boss_y5_yang',
    name: '燃尽透支引擎',
    title: '现实落子 · 燃尽透支预警',
    weakness: '在气球爆炸前果断落袋，为自己保留明天还能打的体力',
    openingLine: '红灯都闪了怎么能停？再加最后一把码，大不了炸了重来！',
    trapLabel: '顶着红灯继续极限加码',
    trapDesc: '0 AP · 透支未来两周的睡眠和热情换取一次高风险冲击',
    trapOutcome: '仪表盘刺耳尖叫，你离彻底燃尽只差最后一根稻草。',
    fixLabel: '果断落袋收口，强制下线回血',
    fixDesc: '把已完成成果安全存盘，用可持续节奏替代透支冲刺',
    fixOutcome: '引擎平稳降温，战果全额落袋，进入可持续掌控区！',
    autopilotLabel: '把常规维护降级为低能耗',
    autopilotDesc: '暂时只保底线交付，把超额精力全数回充进 AP 槽',
    autopilotOutcome: '生理预警解除，明天你依然是一名清醒满电的玩家。'
  },
  6: {
    id: 'boss_y6_yang',
    name: '毒舌锐评扩音器',
    title: '表达真实 · 能耗失衡预警',
    weakness: '闭麦 24 小时，把 1 次犀利吐槽换成 1 次真实交付',
    openingLine: '他们全都没看懂！快再发三条万字锐评教整个世界做人！',
    trapLabel: '火力全开连发长文锐评',
    trapDesc: '0 AP · 观点锋利度爆表，但现实行动分寸未进',
    trapOutcome: '表达能耗远超行动产出，你变成了高消耗的扩音器。',
    fixLabel: '收起扩音器，转入闭门实干',
    fixDesc: '用真实作品替你说话，让表达力度与现实行动重新匹配',
    fixOutcome: '噪音归于沉静，你的每一次发声重新有了千钧分量。',
    autopilotLabel: '主动进入潜水省电模式',
    autopilotDesc: '跳过无意义的线上争辩，回收全部社交情绪算力',
    autopilotOutcome: '扩音器断电，AP 大幅回血，心境格外清爽。'
  }
};

const STATIC_BOSS: BossSpec = {
  id: 'boss_static_comfort',
  name: '温水舒适区守门人',
  title: '全稳态 · 微妙平衡考验',
  weakness: '用低能耗主动托管守住基本盘，并在弱项上推进一次小跃迁',
  openingLine: '你现在挺稳的，没有警报也没必要再折腾了吧？就这样维持到通关？',
  trapLabel: '彻底放松，放弃小校准',
  trapDesc: '0 AP · 沉浸在“已经挺好”的温水里，允许微小僵化悄然滋生',
  trapOutcome: '原本平衡的曲线开始下滑，差点从稳态滑出僵化预警。',
  fixLabel: '挑最弱维度做一次微幅破壁',
  fixDesc: '不盲目折腾，只在最短板上精准投入，把均线再抬高一档',
  fixOutcome: '整体状态在稳定中透出锋芒，掌控度再上新台阶！',
  autopilotLabel: '巩固主动省电模块',
  autopilotDesc: '确认哪些低价值琐事继续托管，稳稳给主力槽回充 AP',
  autopilotOutcome: '舒适区变成了你的蓄力基地，而不是吞噬热情的温水。'
};

function clampScore(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function getBossSpec(yao: YaoIndex, isOverload: boolean, isStatic: boolean): BossSpec {
  if (isStatic) return STATIC_BOSS;
  return isOverload ? YANG_BOSSES[yao] : YIN_BOSSES[yao];
}

function computeHarmonyScore(iching: IChingResult): number {
  let total = 0;
  for (const y of iching.yaos) {
    if (y.state === 'young_yang') {
      total += 32;
    } else if (y.state === 'young_yin') {
      total += 16;
    } else if (y.state === 'old_yang') {
      total += 4;
    } else {
      total += 0;
    }
    // Bonus for proximity to golden sweet spot (62)
    total += Math.max(0, 12 - Math.round(Math.abs(y.score - 62) / 5));
  }
  return total;
}

function pickSecondaryYao(
  primaryYao: YaoIndex,
  iching: IChingResult
): YaoIndex {
  const secondMoving = iching.primaryMovingYaos[1]?.index;
  if (secondMoving && secondMoving !== primaryYao) return secondMoving;

  const others = iching.yaos
    .filter((y) => y.index !== primaryYao)
    .sort((a, b) => {
      // Prioritize moving yaos first, then lowest score
      if (a.is_moving !== b.is_moving) return a.is_moving ? -1 : 1;
      return a.score - b.score || a.index - b.index;
    });
  return others[0]!.index;
}

function computeFixDelta(score: number): number {
  if (score <= 25) return Math.max(30, 60 - score); // jump firmly into young_yang (~60)
  if (score <= 50) return Math.max(14, 62 - score); // lift gently into young_yang
  if (score > 75) return -Math.max(20, score - 63); // cool firmly down into young_yang (~63)
  return Math.max(6, 66 - score); // polish within young_yang
}

function computeTrapDelta(score: number): number {
  return score > 75 ? 14 : -14;
}

function pickStabilizerYao(excludeA: YaoIndex, excludeB: YaoIndex): YaoIndex {
  const order: YaoIndex[] = [5, 3, 2, 1, 6, 4];
  return order.find((idx) => idx !== excludeA && idx !== excludeB) ?? 5;
}

/**
 * Generate a personalized 4-turn AP-management Boss Battle directly from any AuditReport.
 * Reuses computeIChingResult() every turn so the live hexagram flips in real time.
 */
export function createBossBattle(report: AuditReport): BossBattleState {
  const initialScores = report.yaos.map((y) => clampScore(y.score)) as ScoreTuple;
  const initialIChing = computeIChingResult(initialScores);
  const isStatic = initialIChing.movingYaos.length === 0;

  const primaryYao: YaoIndex = isStatic
    ? [...initialIChing.yaos].sort((a, b) => a.score - b.score || a.index - b.index)[0]!.index
    : initialIChing.primaryMovingYaos[0]!.index;
  const primaryScore = initialScores[primaryYao - 1]!;
  const primaryIsOverload = primaryScore > 75;

  const secondaryYao = pickSecondaryYao(primaryYao, initialIChing);
  const secondaryScore = initialScores[secondaryYao - 1]!;
  const secondaryIsOverload = secondaryScore > 75;

  const primarySpec = getBossSpec(primaryYao, primaryIsOverload, isStatic);
  const secondarySpec = getBossSpec(secondaryYao, secondaryIsOverload, isStatic);
  const stabilizerYao = pickStabilizerYao(primaryYao, secondaryYao);

  const primaryFixKind: BossCardKind = primaryIsOverload ? 'cooldown' : 'breakthrough';
  const secondaryFixKind: BossCardKind = secondaryIsOverload ? 'cooldown' : 'breakthrough';

  const primaryFixDelta = computeFixDelta(primaryScore);
  const secondaryFixDelta = computeFixDelta(secondaryScore);

  // Split primary adjustment across Turn 1 and Turn 3 so both turns feel meaningful
  const t1FixDelta = Math.round(primaryFixDelta * 0.55);
  const t3FixDelta = Math.round(primaryFixDelta * 0.65);

  const t1TrapDelta = computeTrapDelta(primaryScore);
  const t2TrapDelta = computeTrapDelta(secondaryScore);
  const t3TrapDelta = computeTrapDelta(primaryScore);
  const t4TrapDelta = primaryIsOverload ? 12 : -14;

  const primaryName = DIMENSION_SHORT_NAMES[primaryYao];
  const secondaryName = DIMENSION_SHORT_NAMES[secondaryYao];
  const stabilizerName = DIMENSION_SHORT_NAMES[stabilizerYao];

  const turns: BossTurn[] = [
    {
      turnNumber: 1,
      phaseTitle: `第 1 回合 · 开局施压（${primaryName}）`,
      focusYao: primaryYao,
      bossQuote: `「${primarySpec.openingLine}」`,
      cards: [
        {
          id: 't1_fix',
          title: primarySpec.fixLabel,
          kind: primaryFixKind,
          apDelta: -4,
          scoreDeltas: { [primaryYao]: t1FixDelta },
          description: `${primarySpec.fixDesc}（${primaryName} ${t1FixDelta >= 0 ? `+${t1FixDelta}` : t1FixDelta}）`,
          outcomeText: primarySpec.fixOutcome
        },
        {
          id: 't1_auto',
          title: primarySpec.autopilotLabel,
          kind: 'autopilot',
          apDelta: 3,
          scoreDeltas: { [stabilizerYao]: 4 },
          description: `${primarySpec.autopilotDesc}（回充 +3 AP）`,
          outcomeText: primarySpec.autopilotOutcome
        },
        {
          id: 't1_trap',
          title: primarySpec.trapLabel,
          kind: 'script_trap',
          apDelta: 0,
          scoreDeltas: { [primaryYao]: t1TrapDelta },
          description: `${primarySpec.trapDesc}（${primaryName} ${t1TrapDelta >= 0 ? `+${t1TrapDelta}` : t1TrapDelta}）`,
          outcomeText: primarySpec.trapOutcome
        }
      ]
    },
    {
      turnNumber: 2,
      phaseTitle: `第 2 回合 · 干扰诱惑（${secondaryName}）`,
      focusYao: secondaryYao,
      bossQuote: `「${secondarySpec.openingLine}」`,
      cards: [
        {
          id: 't2_fix',
          title: secondarySpec.fixLabel,
          kind: secondaryFixKind,
          apDelta: -3,
          scoreDeltas: { [secondaryYao]: secondaryFixDelta },
          description: `${secondarySpec.fixDesc}（${secondaryName} ${secondaryFixDelta >= 0 ? `+${secondaryFixDelta}` : secondaryFixDelta}）`,
          outcomeText: secondarySpec.fixOutcome
        },
        {
          id: 't2_auto',
          title: secondarySpec.autopilotLabel,
          kind: 'autopilot',
          apDelta: 3,
          scoreDeltas: { 1: initialScores[0] > 75 ? -4 : 6 },
          description: `${secondarySpec.autopilotDesc}（回充 +3 AP，护住内核）`,
          outcomeText: secondarySpec.autopilotOutcome
        },
        {
          id: 't2_trap',
          title: secondarySpec.trapLabel,
          kind: 'script_trap',
          apDelta: 0,
          scoreDeltas: { [secondaryYao]: t2TrapDelta },
          description: `${secondarySpec.trapDesc}（${secondaryName} ${t2TrapDelta >= 0 ? `+${t2TrapDelta}` : t2TrapDelta}）`,
          outcomeText: secondarySpec.trapOutcome
        }
      ]
    },
    {
      turnNumber: 3,
      phaseTitle: `第 3 回合 · 核心痛点决战（${primaryName}）`,
      focusYao: primaryYao,
      bossQuote: `「你以为刚才挡住一次就算赢了？现在真正的账单和焦虑一起到了！」`,
      cards: [
        {
          id: 't3_fix',
          title: primaryIsOverload ? '强力降温收口令' : '破壁覆写致命一击',
          kind: primaryFixKind,
          apDelta: -4,
          scoreDeltas: {
            [primaryYao]: t3FixDelta,
            [stabilizerYao]: initialScores[stabilizerYao - 1]! > 75 ? -8 : 10
          },
          description: primaryIsOverload
            ? `果断砍掉过载源，把「${primaryName}」压回清醒掌控区（${t3FixDelta}）并稳住「${stabilizerName}」`
            : `集中全部清醒算力拉升「${primaryName}」（+${t3FixDelta}），同步联动加固「${stabilizerName}」`,
          outcomeText: '这一击正中 Boss 软肋，你的剧情 NPC 占比肉眼可见地下降了一大截！'
        },
        {
          id: 't3_auto',
          title: '跳过假紧急，战术回血',
          kind: 'autopilot',
          apDelta: 3,
          scoreDeltas: { [primaryYao]: primaryIsOverload ? -6 : 6 },
          description: `识别出 80% 催促都是假警报，回充 +3 AP 并微调「${primaryName}」`,
          outcomeText: '你没有被最后通牒吓慌，稳稳攒足了决胜算力。'
        },
        {
          id: 't3_trap',
          title: '被最后通牒彻底接管',
          kind: 'script_trap',
          apDelta: 0,
          scoreDeltas: { [primaryYao]: t3TrapDelta },
          description: `放弃自主权，原样照搬旧脚本（${primaryName} ${t3TrapDelta >= 0 ? `+${t3TrapDelta}` : t3TrapDelta}）`,
          outcomeText: '防线失守，Boss 趁机把你的旧惯性又锁死了一层。'
        }
      ]
    },
    {
      turnNumber: 4,
      phaseTitle: '第 4 回合 · 终局落子与定型',
      focusYao: secondaryYao,
      bossQuote: '「最后一关了：收手保命，还是再被默认脚本拖回原地？」',
      cards: [
        {
          id: 't4_fix',
          title: isStatic ? '轻推短板，完成平衡进阶' : '固化新习惯，锁定目标画像',
          kind: secondaryFixKind,
          apDelta: -3,
          scoreDeltas: {
            [secondaryYao]: Math.round(secondaryFixDelta * 0.5),
            5: initialScores[4] > 75 ? -10 : 8,
            3: initialScores[2] > 75 ? -8 : 8
          },
          description: '用最后一份关键算力完成闭环落子，稳固策略更新与现实行动',
          outcomeText: '新规则被正式写入你的运行态，本局模拟定格！'
        },
        {
          id: 't4_auto',
          title: '稳健省电收官',
          kind: 'autopilot',
          apDelta: 2,
          scoreDeltas: {
            [primaryYao]: primaryIsOverload ? -6 : 6,
            [secondaryYao]: secondaryIsOverload ? -4 : 6
          },
          description: '保留体力、小幅调校两处关键维度，安全下线（+2 AP）',
          outcomeText: '你没有榨干最后一滴精力，而是以可持续姿态优雅收尾。'
        },
        {
          id: 't4_trap',
          title: '最后一刻滑回惯性',
          kind: 'script_trap',
          apDelta: 0,
          scoreDeltas: { 5: t4TrapDelta, [primaryYao]: t1TrapDelta },
          description: `放弃收尾校准，把最后一步交回默认模式（现实落子 ${t4TrapDelta >= 0 ? `+${t4TrapDelta}` : t4TrapDelta}）`,
          outcomeText: '功亏一篑，你差点就能把目标画像收入囊中了。'
        }
      ]
    }
  ];

  const focusYaos: YaoIndex[] =
    primaryYao === secondaryYao ? [primaryYao] : [primaryYao, secondaryYao];

  return {
    boss: {
      id: primarySpec.id,
      name: primarySpec.name,
      title: primarySpec.title,
      weakness: primarySpec.weakness,
      openingLine: primarySpec.openingLine,
      focusYaos
    },
    ap: 10,
    maxAp: 10,
    turnIndex: 0,
    turns,
    initialScores,
    currentScores: [...initialScores] as ScoreTuple,
    initialIChing,
    currentIChing: initialIChing,
    targetHexagram: initialIChing.targetHexagram,
    targetArchetype: initialIChing.targetArchetype,
    logs: [],
    status: 'playing'
  };
}

/**
 * Apply one chosen card immutably, updating AP, scores, live hexagram, and battle outcome.
 */
export function applyBossTurn(state: BossBattleState, cardId: string): BossBattleState {
  if (state.status !== 'playing') {
    throw new Error('Boss battle is already finished.');
  }

  const turn = state.turns[state.turnIndex];
  if (!turn) {
    throw new Error(`Invalid turn index: ${state.turnIndex}`);
  }

  const card = turn.cards.find((c) => c.id === cardId);
  if (!card) {
    throw new Error(`Unknown card id: ${cardId}`);
  }

  const rawNextAp = state.ap + card.apDelta;
  if (rawNextAp < 0) {
    throw new Error(`Insufficient AP: need ${Math.abs(card.apDelta)}, have ${state.ap}`);
  }
  const nextAp = Math.min(state.maxAp, rawNextAp);

  const nextScores = [...state.currentScores] as ScoreTuple;
  for (const [key, delta] of Object.entries(card.scoreDeltas)) {
    const idx = Number(key) - 1;
    if (idx >= 0 && idx < 6 && typeof delta === 'number') {
      nextScores[idx] = clampScore(nextScores[idx]! + delta);
    }
  }

  const nextIChing = computeIChingResult(nextScores);
  const flippedYaos: YaoIndex[] = [];
  for (let i = 0; i < 6; i++) {
    const prevYao = state.currentIChing.yaos[i]!;
    const currYao = nextIChing.yaos[i]!;
    if (prevYao.bit !== currYao.bit || prevYao.is_moving !== currYao.is_moving) {
      flippedYaos.push((i + 1) as YaoIndex);
    }
  }

  const logEntry: BossTurnLog = {
    turnNumber: turn.turnNumber,
    focusYao: turn.focusYao,
    card,
    apBefore: state.ap,
    apAfter: nextAp,
    beforeHexagram: state.currentIChing.hexagram,
    afterHexagram: nextIChing.hexagram,
    beforeArchetype: state.currentIChing.archetype.name,
    afterArchetype: nextIChing.archetype.name,
    flippedYaos
  };

  const nextLogs = [...state.logs, logEntry];
  const nextTurnIndex = state.turnIndex + 1;

  if (nextTurnIndex < state.turns.length) {
    return {
      ...state,
      ap: nextAp,
      turnIndex: nextTurnIndex,
      currentScores: nextScores,
      currentIChing: nextIChing,
      logs: nextLogs
    };
  }

  // Final evaluation after Turn 4
  const initialHarmony = computeHarmonyScore(state.initialIChing);
  const finalHarmony = computeHarmonyScore(nextIChing);
  const initialMovingCount = state.initialIChing.movingYaos.length;
  const finalMovingCount = nextIChing.movingYaos.length;
  const trapsPicked = nextLogs.filter((l) => l.card.kind === 'script_trap').length;

  const reachedTarget =
    nextIChing.hexagram.code === state.targetHexagram.code ||
    nextIChing.archetype.id === state.targetArchetype.id;

  const clearedPrimaryMoving =
    initialMovingCount > 0 &&
    state.initialIChing.primaryMovingYaos.every(
      (py) => !nextIChing.yaos[py.index - 1]!.is_moving
    ) &&
    finalMovingCount < initialMovingCount;

  const staticMastery =
    initialMovingCount === 0 &&
    finalMovingCount === 0 &&
    finalHarmony > initialHarmony &&
    trapsPicked === 0;

  let status: BossBattleStatus;
  let verdictHeadline: string;
  let takeaway: string;

  const startNpc = 100 - computePlayerIndexFromScores(state.initialScores);
  const endPlayer = computePlayerIndexFromScores(nextScores);
  const endNpc = 100 - endPlayer;

  if (reachedTarget || clearedPrimaryMoving || staticMastery) {
    status = 'victory';
    verdictHeadline = `破壁成功！你击败了「${state.boss.name}」`;
    takeaway = `剧情 NPC 占比从 ${startNpc}% 压降至 ${endNpc}%（自由玩家 ${endPlayer}%），画像升级为「${nextIChing.archetype.name}」，剩余 ${nextAp}/${state.maxAp} AP。关键不是永远硬刚，而是把算力留给最关键的痛点。`;
  } else if (finalHarmony > initialHarmony || finalMovingCount < initialMovingCount) {
    status = 'partial';
    verdictHeadline = `半程突破：痛点已松动，但「${state.boss.name}」仍留有残影`;
    takeaway = `你的剧情 NPC 占比已从 ${startNpc}% 调整为 ${endNpc}%（均衡度 ${initialHarmony} → ${finalHarmony}），但还没彻底锁定目标画像。下次试着在前两回合先用 1 张省电卡回血 AP，再集中火力打掉主痛点。`;
  } else {
    status = 'captured';
    verdictHeadline = `脚本接管：「${state.boss.name}」再次锁住了你的默认轨道`;
    takeaway = `过度顺从 0 AP 的默认选项虽然当下省力，却会让剧情 NPC 占比不降反升（${startNpc}% → ${endNpc}%）。重新开局，试试在现实里也能用的「战略省电 + 关键落子」组合。`;
  }

  return {
    ...state,
    ap: nextAp,
    turnIndex: nextTurnIndex,
    currentScores: nextScores,
    currentIChing: nextIChing,
    logs: nextLogs,
    status,
    verdictHeadline,
    takeaway
  };
}
