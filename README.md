# 地球 Online · NPC / 玩家主体性审计系统（v3.0 融合版）

一个轻量、本地优先的「地球 Online」身份鉴定工具：彻底打通 **High Agency 高主体性体系、Robert Kegan 成人发展理论（主客体转化）、Song 人类行为可预测性时序熵 / LIWC-22 心理语言学指标、与易理六十四卦 / 12 原型状态机**。把你最近的 AI 聊天记录、工作周报、日记、社交动态或个人博客丢进来，直观照出你当下是在「跑默认脚本（NPC）」还是「亲自接管角色（玩家）」。

## 目录结构

```text
├── packages/
│   ├── core/       # 纯确定性内核（Schema、硬指标、分层采样、5条硬护栏、64卦/12原型、PII脱敏、PK编解码、Boss状态机）
│   ├── adapters/   # 数据源适配器（Markdown周报/日记、ChatGPT/Claude对话、RSS/Atom博客、社交动态CSV/JSON）
│   └── auditor/    # 对抗式审计流水线（Stage A/B/C/D Prompt、回源防幻觉校验、本地免Key引擎、4类基准样本）
└── apps/
    ├── cli/        # 命令行审计与回归基准工具
    └── web/        # 三屏单页 Web 应用（导入与脱敏预览 → 对抗过程 → 诊断档案与长图导出）
```

## 两种互补入口（共用同一套六爻 + 12 原型内核）

1. **《人类在线体检（6 关极速版）》**（Web 端一键开玩，约 2.5 分钟，**零 API / 免登录 / 纯前端**）：
   - 复用 DarkUX 暗黑协议、信息流情绪干扰、WCST 规则暗改、92% 从众盲门、动态 BART 气球 + 3 秒长按真代价、台词照妖镜 + 自评差值，直接用毫秒级手指操作填满 `Y1–Y6`。
   - 结算自带 **「自我感觉 vs 手指实录」对比条**，并可与 30 天现实日志审计叠图对比。
2. **零后端好友 PK 挑战（`#vs=`）**：
   - 任何报告都可一键生成带 URL 哈希参数的挑战链接（零服务器存储、UTF-8 昵称安全编码），好友完成 6 关体检后自动弹出 **双人主体性 PK 对照卡** 与 **双多边形六爻雷达叠图**。
3. **专属动爻 Boss 关（Phase 3 · 30 秒 AP 破壁模拟）**：
   - 直接复用 `packages/core/src/boss-battle.ts` 与 `iching-engine.ts`，根据你当前报告的主病灶生成 4 回合 AP 算力管理战；每回合实时翻转本卦卦爻，推演走向之卦。
4. **30 天现实轨迹深度审计**（Web 端或 CLI）：
   - 导入 AI 聊天记录、工作周报、日记、社交动态或博客 RSS，跑完整本地硬指标 + 对抗取证 + 硬护栏校准。

## 3 种零成本部署方式

1. **纯静态托管（10 秒上线，推荐）**：
   运行 `pnpm build`，把 `apps/web/dist/` 直接拖入 Cloudflare Pages / Vercel / Netlify / GitHub Pages（已配置相对路径 `base: './'`，零后端、零环境变量）。
2. **单文件离线版（直接双击或发给朋友）**：
   运行 `pnpm build:standalone`，生成唯一的 `apps/web/dist-standalone/earth-online.html`（CSS/JS 全内联，兼容 `file://` 离线打开，不含进阶代理入口）。
3. **本地开发**：
   运行 `pnpm dev`，打开 `http://localhost:5173`。

## 快速开始

```bash
# 1. 安装依赖
pnpm install

# 2. 跑通全部单元测试与 4 类基准回归
pnpm test

# 3. 运行 CLI 基准验证（默认免 Key 本地引擎）
pnpm cli benchmark

# 4. 用 CLI 审计你的真实文件 / 目录 / 博客 RSS
pnpm cli audit ./my-work-logs --format pretty
pnpm cli audit https://your-blog.com/rss.xml --format md --out report.md

# 5. 启动三屏 Web 应用（打开 http://localhost:5173）
pnpm dev
```

## 接入大模型（可选，BYOK / Ollama）

默认提供**免 Key 本地启发式模式**，打开即可用 4 类示例样本或你自己的文件秒级体验。

如需启用完整的 **「时位识别 → 脚本检察官 ∥ 玩家辩护人 → 终审裁判 → 报告润色」三阶段 LLM 对抗审计**：

- **Web 端**：点击右上角「引擎: 本地免 Key」切换到 OpenAI / DeepSeek / OpenRouter 或本地 Ollama（Key 仅保存在你浏览器 `localStorage`，开发代理无日志零留存）。
- **CLI 端**：复制 `.env.example` 配置环境变量，或直接传参：

```bash
pnpm cli audit ./logs --mode llm \
  --base-url http://127.0.0.1:11434/v1 \
  --model qwen2.5:14b
```

## 核心特性

1. **数据源与内核彻底解耦**：所有外部输入先归一化为 `AtomicSignal`，未来接入更多日志零改动核心。
2. **确定性硬底盘防幻觉（v3.0 Pre-Metrics）**：先算有效词量（LIWC 500 字最低信度门槛）、时序熵与主题时段熵、规律性 vs 停滞度（解耦主动省电与机械死循环）、跨期复读率、套话率(LSM) / 真实度(Authentic)、主动/被动句式比、非主线毛刺率与 AI 提问比；裁判证据强制回源核验 `signal_id` 与原话相似度；代码级硬护栏防止“精英打工人混进玩家”“零行动嘴炮党拿高分”“少于 7 天误判策略覆写”。
3. **后台 64 卦精确建模 + 前台 12 原型与 Kegan 阶层映射**：严格按文王六十四卦自下而上 6-bit 编码（`010011` 为「风水涣」，`110011` 为「风泽中孚」），将内卦归档映射至 Kegan 3 阶 / 3→4 阶 / 4–5 阶。
4. **隐私优先**：本地自动脱敏手机号、邮箱、身份证、URL、金额、公司名、`@提及` 与自定义词；支持一键导出 PNG 诊断分享卡片与 JSON 档案。
