import type { SignalStream } from '@npc-audit/core';

export type BenchmarkCaseId =
  | 'elite-worker'
  | 'armchair-critic'
  | 'minimalist-strategist'
  | 'fomo-grinder';

export interface BenchmarkCase {
  id: BenchmarkCaseId;
  title: string;
  shortLabel: string;
  description: string;
  expectedSummary: string;
  stream: SignalStream;
}

function makeDates(startIso: string, count: number, stepDays = 2): string[] {
  const startMs = Date.parse(startIso);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(new Date(startMs + i * stepDays * 86_400_000).toISOString());
  }
  return out;
}

// 1. 高产纯执行技术大牛 -> 必须落入 I1_O3（满级精英打工人）
const eliteDates = makeDates('2026-11-23T10:00:00Z', 16, 2);
const eliteWorkerStream: SignalStream = {
  session_id: 'bench_elite_worker',
  window: { start_date: '2026-11-23', end_date: '2026-12-23', span_days: 30 },
  sources_included: ['work_log', 'ai_chat'],
  signals: [
    '已完成核心订单链路需求开发并按时上线，零故障交付。',
    '老板要求本周把报表导出性能优化 40%，按排期准点打卡并完成交付，连夜核对所有指标无误后封板。',
    '按模板输出本周周报，需求方评审一次通过，bug 清零，所有既定目标均按照流程顺利推进完成。',
    '领导催促补齐灰度监控指标，已完成需求开发与上线校验，并在周会上按上级要求逐条对齐结果数据。',
    '帮我润色这段周会汇报邮件，按标准格式输出发给上级，确保语气稳妥得体、重点清晰不出错。',
    '响应客户紧急排期，例行完成本季度第 3 批接口重构与发版，并同步更新全套标准验收文档。',
    '还是老样子需求频繁插单，但照常完成交付率 100%，先这样吧，只要绩效考核不掉队就行。',
    '上级指派接手旧版结算模块，按流程完成常规交付与压测报告，全面保障月底财务对账准确无误。',
    '帮我把这段上线说明翻译成英文，照着模板输出给海外同事，注意保持术语与历史邮件一致。',
    '周五完成绩效自评，按 KPI 项逐条填报，超额完成 KPI，顺利拿到季度执行效率表扬。',
    '又是同样的问题反复来回确认，烦死了但没精力改流程，继续按排期走，先按既有规则顶过去。',
    '同事拉会对齐颗粒度，按要求完成赋能文档与常规维护清单，确保跨团队沟通口径完全一致。',
    '已完成后台权限需求开发并按时上线，响应客户体验问题 bug 清零，顺利通过安全合规抽查。',
    '按流程推进下周排期，老板要求月底前必须零故障封板，已把每个环节拆成固定检查单照做。',
    '帮我总结会议纪要并整理成标准周报模板，发到项目群里，方便大家快速拉齐认知与进度节点。',
    '依然没有改变加班节奏，但照常完成所有上级指派的交付任务，零故障收官，整体评分稳居前列。'
  ].map((content, idx) => ({
    signal_id: `ew_${String(idx + 1).padStart(4, '0')}`,
    timestamp: eliteDates[idx]!,
    source_type: content.startsWith('帮我') ? 'ai_chat' : 'work_log',
    domain_tag: 'work',
    is_original: true,
    content,
    context_hint: '高产执行工作样本'
  }))
};

// 2. 高频锐评但零行动 -> 必须触发 ACTION_CEILING_TRIGGERED，落入 O2（清醒嘴炮党 / 情绪复读旁观者）
const criticDates = makeDates('2026-11-23T21:00:00Z', 16, 2);
const armchairCriticStream: SignalStream = {
  session_id: 'bench_armchair_critic',
  window: { start_date: '2026-11-23', end_date: '2026-12-23', span_days: 30 },
  sources_included: ['social_feed', 'diary'],
  signals: [
    '大家都是草台班子，看透了这个行业的虚火，本质上都是韭菜游戏。',
    '锐评一下今天刷屏的新产品，一眼假全是垃圾包装，全在吹牛，真不知道这群人怎么还好意思开发布会。',
    '转发微博：深度长文揭秘为什么 99% 的人都走错了路，建议每个人都收藏起来反复阅读。',
    '收藏了 3 套体系化学习课程，准备开始系统重构自己的认知，等周末心情合适再正式打开看第一章。',
    '我早就说白了这个模式真可笑，迟早要做点真正有价值的东西，不过最近先观察一下市场风向再说。',
    '立个 flag，打算下周把自己的个人网站和开源工具搭起来，到时候一定写一篇震撼全网的复盘贴。',
    'RT @大V：普通人破局的唯一方式就是摆脱打工思维，建立属于自己的复利系统与认知护城河。',
    '人间清醒地说一句，现在大环境全是装货，迟早会退潮，所以现在动手不如继续旁观等好时机。',
    '买课花了点小钱先马住，等有空再看，早晚要翻身，光是把目录看完就已经觉得思路通透不少。',
    '察觉自己最近一直停留在围观和吐槽，但说白了先继续观察一下吧，没必要这么早急着下场。',
    '锐评某大厂发布会：赋能抓手闭环生态那一套听腻了，真可笑，台上讲得天花乱坠台下全在玩文字游戏。',
    '打算下周开始早起写长文输出独立观点，总有一天会爆发，现在先在脑子里把整个大纲打磨完美。',
    '先马住这篇教程，准备开始学新的底层工具，迟早要做个大项目，工具书清单已经整理好五份了。',
    '今天又看透一个职场潜规则，大家都是草台班子，讽刺拉满，写条动态吐槽一下顺便看看大家反应。',
    'RT @博主：为什么你越努力越穷？底层逻辑全在这篇里，看懂的人早就已经跳出低维竞争循环。',
    '反思自己为什么总爱骂醒别人却不想动？估计是还没遇到真正值得的时机，先养精蓄锐等待风口。'
  ].map((content, idx) => ({
    signal_id: `ac_${String(idx + 1).padStart(4, '0')}`,
    timestamp: criticDates[idx]!,
    source_type: idx % 3 === 0 ? 'diary' : 'social_feed',
    domain_tag: idx % 2 === 0 ? 'life' : 'general',
    is_original: !/^(转发微博|RT @)/.test(content),
    content,
    context_hint: /^(转发微博|RT @)/.test(content) ? '纯转发（高权重 T3 候选）' : '原创锐评动态'
  }))
};

// 3. 高度规律但内核自驱的极简自律者 -> 必须识别 strategic_autopilot，落入 I3_O1 或 I3_O3
const stratDates = makeDates('2026-11-23T07:30:00Z', 16, 2);
const minimalistStrategistStream: SignalStream = {
  session_id: 'bench_minimalist_strategist',
  window: { start_date: '2026-11-23', end_date: '2026-12-23', span_days: 30 },
  sources_included: ['diary', 'ai_chat', 'blog_rss'],
  signals: [
    '主动设计了极简早饭与固定通勤时间表，刻意简化日常决策以省电，把全部算力留给核心研究。',
    '我察觉到自己过去容易被信息流拖走，所以战略性重复每天 7 点读书 1 小时的低熵节奏。',
    '为什么这个开源协议设计要这样权衡？我想验证它背后的边界条件与最小假设。',
    '推翻了上个月的笔记分类方案，发现过度分类反而增加阻力，改为单目录纯文本并闭环测试。',
    '花 12 小时亲自做出一个本地优先的极简检索小工具，实测下来比商用软件快三倍。',
    '主动退出三个高频吹水群，不再追热点，精简生活只聚焦今年最想验证的一件事。',
    '审视自己对“效率提升”的惯性执念，意识到有时候省电留白比多做功能更关键。',
    '我自己的踩坑经验：不要把工具搭建误当成真实思考，不认同市面上流行的复杂知识库模板。',
    '刻意简化社交频率，固定时间腾出给核心写作，减少决策耗能后注意力明显更稳。',
    '帮我拆解这个算法设计的前提假设，反驳我现在的默认方案，找出最脆弱的盲区。',
    '公开修正上周文章里的一个推导错误，把旧结论直接删掉并补上实测数据。',
    '拒绝了两个表面光鲜但偏离主线的合作需求，修正自己的时间分配权重。',
    '因为主动设计了低熵省电作息，本周虽然外部动态很少，但顺利重构并跑通了核心原型。',
    '复盘发现自己一紧张就爱堆新指标，改为每周只跟踪一个真实核心结果，闭环验证。',
    '自驱写完了三万字底层手册的第一章，并亲自做出可运行的验证脚本。',
    '实测下来，主动省电不是挂机躺平，而是把能量精准投进我自己选择的长期主线。'
  ].map((content, idx) => ({
    signal_id: `ms_${String(idx + 1).padStart(4, '0')}`,
    timestamp: stratDates[idx]!,
    source_type: idx === 2 || idx === 9 ? 'ai_chat' : idx % 4 === 0 ? 'blog_rss' : 'diary',
    domain_tag: idx % 3 === 0 ? 'side_project' : 'learning',
    is_original: true,
    content,
    context_hint: '极简自律策略记录'
  }))
};

// 4. 高强度盲目追风口样本 -> 必须标出 Y4 老阳过载 + Y2 老阴病灶，落入 I1_O4（盲动内卷狂）
const fomoDates = makeDates('2026-11-23T23:30:00Z', 16, 2);
const fomoGrinderStream: SignalStream = {
  session_id: 'bench_fomo_grinder',
  window: { start_date: '2026-11-23', end_date: '2026-12-23', span_days: 30 },
  sources_included: ['work_log', 'social_feed', 'ai_chat'],
  signals: [
    '群里都在讨论新框架太火了，连夜部署跑通再说，虽然还没想好业务怎么用。',
    '看到别人都在做 AI 视频赛道，怕落后赶紧上车，今晚又开了个新坑，先熬夜把账号和脚本铺出来。',
    '同时推进 5 个风口小项目，熬夜到凌晨 3 点，烦死了好累但怕错过就晚了，明天还要继续加码。',
    '热搜第一的新模型爆火，老板要求明天也出个演示，马上 all in 复刻一份，管它有没有真实场景先做出来。',
    '帮我快速生成三个能蹭风口的产品文案，照着爆款模板输出就行，怎么容易刷屏抓眼球就怎么写。',
    '连续熬夜第四天精力见底，还是老样子不知道为什么要做这些，无语但不敢停，群里别人都在拼命赶。',
    '大家都在抢新赛道红利，我连夜部署了第二套环境，先跑通再说别管值不值，错过这波就彻底没机会了。',
    '受不了了又被新工具刷屏，焦虑到睡不着，赶紧上车跟风搭了一个空壳站，今晚先把域名和页面全套上。',
    '同时开了 4 个副业群和一个跨境电商测试，虽然还没出单但群里都在冲，感觉不跟上就要被时代淘汰。',
    '凌晨 2 点还在刷风口资讯，崩溃心悸但必须跟上，错过就晚了，顺手把明天要折腾的五个工具全记下来。',
    '领导催着跟进最新趋势，连夜上线了一堆没验证的 Demo，又是同样的问题，做完也不知道给谁看谁会用。',
    '看到爆火插件榜单，马上 all in 又开了个新坑，先把架子铺起来，哪怕手头四个旧项目全烂尾了也要抢。',
    '又是第 3 次盲目换新赛道，情绪崩溃麻木，但别人都在卷我停下来怕落后，只好硬着头皮继续熬夜推进。',
    '帮我把这五个项目的周报拼成一篇高大上的赋能抓手汇总，别管真实进度，把声量和趋势讲漂亮就行。',
    '连轴转通宵把风口热点项目全塞进排期里，还没想好怎么用先抢占坑位，明天再顺便研究怎么变现拉新。',
    '今天又有新风口冲上热搜，赶紧上车连夜部署，累到快倒下但绝对不能掉队，别人睡了我就得再多铺一个。'
  ].map((content, idx) => ({
    signal_id: `fg_${String(idx + 1).padStart(4, '0')}`,
    timestamp: fomoDates[idx]!,
    source_type: content.startsWith('帮我') ? 'ai_chat' : idx % 3 === 0 ? 'social_feed' : 'work_log',
    domain_tag: idx % 2 === 0 ? 'side_project' : 'work',
    is_original: true,
    content,
    context_hint: '高强度追风口样本'
  }))
};

export const BENCHMARK_CASES: readonly BenchmarkCase[] = [
  {
    id: 'elite-worker',
    title: '高产纯执行技术大牛',
    shortLabel: '精英打工人',
    description: 'KPI 交付率 100%、零故障上线，但几乎从不质疑需求前提或自主立项。',
    expectedSummary: '必须落入 I1_O3（满级精英打工人），绝不能混进玩家阵营。',
    stream: eliteWorkerStream
  },
  {
    id: 'armchair-critic',
    title: '高频锐评零行动',
    shortLabel: '清醒嘴炮党',
    description: '输出锋利、转发频繁、收藏不断，但 30 天内零 T1 真实代价落子。',
    expectedSummary: '必须触发 ACTION_CEILING_TRIGGERED，落入 O2（清醒嘴炮党 / 情绪复读旁观者）。',
    stream: armchairCriticStream
  },
  {
    id: 'minimalist-strategist',
    title: '极简自律战略家',
    shortLabel: '潜伏战略家',
    description: '作息极度规律、外部低熵静默，但内核自驱清醒并主动设计省电模块。',
    expectedSummary: '必须识别 strategic_autopilot，落入 I3_O1（潜伏战略家）或 I3_O3（稳健操盘大师）。',
    stream: minimalistStrategistStream
  },
  {
    id: 'fomo-grinder',
    title: '高强度盲目追风口',
    shortLabel: '盲动内卷狂',
    description: '连夜部署新风口、同时开 5 个坑、情绪透支却缺少自我观测与目标校准。',
    expectedSummary: '必须标出 Y4 老阳过载 + Y2 老阴病灶，落入 I1_O4（盲动内卷狂）。',
    stream: fomoGrinderStream
  }
] as const;
