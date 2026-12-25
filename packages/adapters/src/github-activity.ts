import type { AtomicSignal } from '@npc-audit/core';
import {
  formatSignalId,
  normalizeTimestamp,
  summarizeHint,
  type AdapterResult
} from './types';

export interface GithubTarget {
  kind: 'user' | 'repo';
  owner: string;
  repo?: string;
}

export interface GithubRepoSummary {
  name: string;
  full_name?: string;
  description?: string | null;
  fork?: boolean;
  language?: string | null;
  stargazers_count?: number;
  created_at?: string;
  pushed_at?: string;
  updated_at?: string;
  topics?: string[];
}

export interface GithubEventItem {
  id?: string;
  type?: string;
  created_at?: string;
  repo?: { name?: string };
  payload?: {
    action?: string;
    ref_type?: string;
    commits?: Array<{ message?: string }>;
    pull_request?: { title?: string; body?: string | null; merged?: boolean };
    issue?: { title?: string; body?: string | null };
    release?: { name?: string | null; tag_name?: string; body?: string | null };
  };
}

export interface GithubCommitItem {
  sha?: string;
  commit?: {
    message?: string;
    author?: { date?: string; name?: string };
  };
}

export interface GithubIssueItem {
  title?: string;
  body?: string | null;
  state?: string;
  created_at?: string;
  pull_request?: unknown;
}

export interface GithubAdapterOptions {
  idPrefix?: string;
  fetcher?: typeof fetch;
  maxSignals?: number;
}

const TRIVIAL_COMMIT_RE = /^(merge pull request|merge branch|update readme\.md$|initial commit$|bump version|chore:?\s*release|wip$|fix$|update$)/i;

/**
 * Parse GitHub username or repository reference:
 * - "aidi1723" / "@aidi1723" / "github:aidi1723"
 * - "https://github.com/aidi1723"
 * - "https://github.com/aidi1723/earth-online-npc-audit"
 * - "aidi1723/earth-online-npc-audit"
 */
export function parseGithubTarget(input: string): GithubTarget | null {
  let cleaned = input.trim();
  if (!cleaned) return null;

  cleaned = cleaned.replace(/^github:/i, '').replace(/^@/, '').trim();
  cleaned = cleaned.replace(/^https?:\/\/(www\.)?github\.com\//i, '');
  cleaned = cleaned.replace(/^github\.com\//i, '');
  cleaned = cleaned.split(/[?#]/, 1)[0]!.replace(/\/+$/, '');

  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  const owner = parts[0]!;
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(owner)) return null;

  if (parts.length >= 2) {
    const repo = parts[1]!.replace(/\.git$/i, '');
    if (!/^[a-zA-Z0-9._-]+$/.test(repo)) return null;
    return { kind: 'repo', owner, repo };
  }

  return { kind: 'user', owner };
}

function isTrivialCommit(message: string): boolean {
  const firstLine = message.split('\n', 1)[0]!.trim();
  if (firstLine.length < 5) return true;
  if (TRIVIAL_COMMIT_RE.test(firstLine)) return true;
  return false;
}

export function parseGithubUserData(
  owner: string,
  repos: GithubRepoSummary[],
  events: GithubEventItem[],
  options: Pick<GithubAdapterOptions, 'idPrefix' | 'maxSignals'> = {}
): AdapterResult {
  const idPrefix = options.idPrefix ?? 'gh';
  const maxSignals = options.maxSignals ?? 60;
  const fallbackIso = new Date().toISOString();
  const signals: AtomicSignal[] = [];
  const warnings: string[] = [];
  let filteredNoiseCount = 0;
  let repostCount = 0;

  // 1. Repositories summary (original shipped vs forks)
  const originalCount = repos.filter((r) => !r.fork).length;
  const forkCount = repos.filter((r) => r.fork).length;
  const sortedRepos = [...repos]
    .sort((a, b) => Date.parse(b.pushed_at ?? b.updated_at ?? '0') - Date.parse(a.pushed_at ?? a.updated_at ?? '0'))
    .slice(0, 24);

  for (const repo of sortedRepos) {
    const desc = (repo.description ?? '').trim();
    const lang = repo.language ? `（${repo.language}）` : '';
    const ts = normalizeTimestamp(repo.pushed_at ?? repo.updated_at ?? repo.created_at, fallbackIso);

    if (repo.fork) {
      repostCount++;
      signals.push({
        signal_id: formatSignalId(idPrefix, signals.length + 1),
        timestamp: ts,
        source_type: 'github',
        domain_tag: 'side_project',
        is_original: false,
        content: `Fork 了他人开源仓库 ${repo.name}${lang}${desc ? `：${desc}` : ''}`,
        context_hint: 'Fork 仓库（非原创主线）'
      });
    } else {
      const starsHint = repo.stargazers_count ? ` · ★${repo.stargazers_count}` : '';
      signals.push({
        signal_id: formatSignalId(idPrefix, signals.length + 1),
        timestamp: ts,
        source_type: 'github',
        domain_tag: 'side_project',
        is_original: true,
        content: `亲自做出并维护原创开源仓库 ${repo.name}${lang}${desc ? `：${desc}` : '（暂无简介）'}${starsHint}`,
        context_hint: `GitHub 原创仓库（${owner}）`
      });
    }
  }

  // 2. Public activity events (commits, PRs, issues, releases)
  for (const ev of events) {
    if (signals.length >= maxSignals) break;
    const repoName = ev.repo?.name ?? owner;
    const ts = normalizeTimestamp(ev.created_at, fallbackIso);

    if (ev.type === 'PushEvent') {
      const commits = ev.payload?.commits ?? [];
      for (const c of commits) {
        if (signals.length >= maxSignals) break;
        const msg = (c.message ?? '').trim();
        if (isTrivialCommit(msg)) {
          filteredNoiseCount++;
          continue;
        }
        const firstLine = msg.split('\n', 1)[0]!;
        signals.push({
          signal_id: formatSignalId(idPrefix, signals.length + 1),
          timestamp: ts,
          source_type: 'github',
          domain_tag: 'side_project',
          is_original: true,
          content: `向 ${repoName} 提交代码变更：${firstLine}`,
          context_hint: 'GitHub PushEvent 提交记录'
        });
      }
    } else if (ev.type === 'PullRequestEvent' && ev.payload?.pull_request) {
      const pr = ev.payload.pull_request;
      const title = (pr.title ?? '').trim();
      if (!title) continue;
      const bodyHint = pr.body ? ` —— ${summarizeHint(pr.body, 90)}` : '';
      signals.push({
        signal_id: formatSignalId(idPrefix, signals.length + 1),
        timestamp: ts,
        source_type: 'github',
        domain_tag: 'side_project',
        is_original: true,
        content: `在 ${repoName} 提交了 PR（${ev.payload.action ?? 'updated'}）：${title}${bodyHint}`,
        context_hint: 'GitHub Pull Request 协作轨迹'
      });
    } else if (ev.type === 'IssuesEvent' && ev.payload?.issue) {
      const issue = ev.payload.issue;
      const title = (issue.title ?? '').trim();
      if (!title) continue;
      const bodyHint = issue.body ? ` —— ${summarizeHint(issue.body, 90)}` : '';
      signals.push({
        signal_id: formatSignalId(idPrefix, signals.length + 1),
        timestamp: ts,
        source_type: 'github',
        domain_tag: 'side_project',
        is_original: true,
        content: `在 ${repoName} 记录 Issue（${ev.payload.action ?? 'opened'}）：${title}${bodyHint}`,
        context_hint: 'GitHub Issue 思考与问题拆解'
      });
    } else if (ev.type === 'ReleaseEvent' && ev.payload?.release) {
      const rel = ev.payload.release;
      const label = rel.name || rel.tag_name || '新版本';
      signals.push({
        signal_id: formatSignalId(idPrefix, signals.length + 1),
        timestamp: ts,
        source_type: 'github',
        domain_tag: 'side_project',
        is_original: true,
        content: `正式发布了 ${repoName} ${label}${rel.body ? `：${summarizeHint(rel.body, 100)}` : ''}`,
        context_hint: 'GitHub Release 物理落子（T1 候选）'
      });
    }
  }

  if (forkCount > 0) {
    warnings.push(`检测到 ${originalCount} 个原创仓库 / ${forkCount} 个 Fork 仓库（Fork 已标记为非原创）。`);
  }
  if (signals.length < 10) {
    warnings.push('公开 GitHub 活动记录较少（不含私有仓库），建议合并 AI 聊天记录或周报一起审计。');
  }

  return {
    signals,
    droppedCount: filteredNoiseCount,
    warnings,
    stats: {
      rawCount: repos.length + events.length,
      keptCount: signals.length,
      filteredNoiseCount,
      repostCount
    }
  };
}

export function parseGithubRepoData(
  owner: string,
  repoMeta: GithubRepoSummary,
  commits: GithubCommitItem[],
  issues: GithubIssueItem[],
  options: Pick<GithubAdapterOptions, 'idPrefix' | 'maxSignals'> = {}
): AdapterResult {
  const idPrefix = options.idPrefix ?? 'gh';
  const maxSignals = options.maxSignals ?? 60;
  const fallbackIso = new Date().toISOString();
  const signals: AtomicSignal[] = [];
  const warnings: string[] = [];
  let filteredNoiseCount = 0;

  const repoFull = repoMeta.full_name ?? `${owner}/${repoMeta.name}`;
  signals.push({
    signal_id: formatSignalId(idPrefix, 1),
    timestamp: normalizeTimestamp(repoMeta.created_at ?? repoMeta.pushed_at, fallbackIso),
    source_type: 'github',
    domain_tag: 'side_project',
    is_original: !repoMeta.fork,
    content: repoMeta.fork
      ? `Fork 开源仓库 ${repoFull}${repoMeta.description ? `：${repoMeta.description}` : ''}`
      : `亲自做出并开源发布仓库 ${repoFull}${repoMeta.description ? `：${repoMeta.description}` : ''}`,
    context_hint: repoMeta.fork ? 'Fork 仓库（非原创主线）' : 'GitHub 原创仓库'
  });

  for (const c of commits) {
    if (signals.length >= maxSignals) break;
    const msg = (c.commit?.message ?? '').trim();
    if (isTrivialCommit(msg)) {
      filteredNoiseCount++;
      continue;
    }
    const ts = normalizeTimestamp(c.commit?.author?.date, fallbackIso);
    signals.push({
      signal_id: formatSignalId(idPrefix, signals.length + 1),
      timestamp: ts,
      source_type: 'github',
      domain_tag: 'side_project',
      is_original: true,
      content: `在 ${repoFull} 提交代码变更：${summarizeHint(msg, 120)}`,
      context_hint: 'GitHub Commit 轨迹'
    });
  }

  for (const issue of issues) {
    if (signals.length >= maxSignals) break;
    const title = (issue.title ?? '').trim();
    if (!title) continue;
    const kind = issue.pull_request ? 'PR' : 'Issue';
    const ts = normalizeTimestamp(issue.created_at, fallbackIso);
    signals.push({
      signal_id: formatSignalId(idPrefix, signals.length + 1),
      timestamp: ts,
      source_type: 'github',
      domain_tag: 'side_project',
      is_original: true,
      content: `在 ${repoFull} ${kind}（${issue.state ?? 'open'}）：${title}${issue.body ? ` —— ${summarizeHint(issue.body, 90)}` : ''}`,
      context_hint: `GitHub ${kind} 讨论`
    });
  }

  if (signals.length < 10) {
    warnings.push('该仓库公开提交与 Issue 记录偏少，结果置信度可能受限。');
  }

  return {
    signals,
    droppedCount: filteredNoiseCount,
    warnings,
    stats: {
      rawCount: 1 + commits.length + issues.length,
      keptCount: signals.length,
      filteredNoiseCount,
      repostCount: repoMeta.fork ? 1 : 0
    }
  };
}

async function fetchJsonOrThrow<T>(fetcher: typeof fetch, url: string, label: string): Promise<T> {
  const res = await fetcher(url, {
    headers: { Accept: 'application/vnd.github+json' }
  });
  if (res.status === 404) {
    throw new Error(`未找到公开 GitHub ${label}：${url}`);
  }
  if (res.status === 403) {
    throw new Error('GitHub 公开 API 请求次数已达每小时限额（60 次/小时），请稍后再试。');
  }
  if (!res.ok) {
    throw new Error(`GitHub API 请求失败（HTTP ${res.status}）：${label}`);
  }
  return (await res.json()) as T;
}

/**
 * Fetch public GitHub user profile/events OR single repository commits/issues directly
 * via the CORS-enabled GitHub REST API (zero proxy required, works on static hosts).
 */
export async function fetchGithubSignals(
  input: string,
  options: GithubAdapterOptions = {}
): Promise<AdapterResult> {
  const target = parseGithubTarget(input);
  if (!target) {
    throw new Error('无法识别的 GitHub 链接或用户名，示例：aidi1723 或 https://github.com/owner/repo');
  }

  const fetcher = options.fetcher ?? fetch;
  if (target.kind === 'user') {
    const [repos, events] = await Promise.all([
      fetchJsonOrThrow<GithubRepoSummary[]>(
        fetcher,
        `https://api.github.com/users/${encodeURIComponent(target.owner)}/repos?sort=pushed&per_page=30`,
        `用户 ${target.owner}`
      ),
      fetchJsonOrThrow<GithubEventItem[]>(
        fetcher,
        `https://api.github.com/users/${encodeURIComponent(target.owner)}/events/public?per_page=40`,
        `动态 ${target.owner}`
      ).catch(() => [] as GithubEventItem[])
    ]);
    return parseGithubUserData(target.owner, repos, events, options);
  }

  const repoPath = `${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo!)}`;
  const [repoMeta, commits, issues] = await Promise.all([
    fetchJsonOrThrow<GithubRepoSummary>(
      fetcher,
      `https://api.github.com/repos/${repoPath}`,
      `仓库 ${target.owner}/${target.repo}`
    ),
    fetchJsonOrThrow<GithubCommitItem[]>(
      fetcher,
      `https://api.github.com/repos/${repoPath}/commits?per_page=35`,
      'Commits'
    ).catch(() => [] as GithubCommitItem[]),
    fetchJsonOrThrow<GithubIssueItem[]>(
      fetcher,
      `https://api.github.com/repos/${repoPath}/issues?state=all&per_page=20`,
      'Issues'
    ).catch(() => [] as GithubIssueItem[])
  ]);

  return parseGithubRepoData(target.owner, repoMeta, commits, issues, options);
}
