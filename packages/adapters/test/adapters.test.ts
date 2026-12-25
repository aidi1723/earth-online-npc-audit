import { describe, expect, it } from 'vitest';
import {
  autoParseInput,
  fetchGithubSignals,
  parseAiChatExport,
  parseGithubTarget,
  parseMarkdownLog,
  parseRssXml,
  parseSocialFeed
} from '../src/index';

describe('adapters', () => {
  it('parses markdown work log by date headings and keeps pitfall markers', () => {
    const md = `
# 2026-12-01
完成了核心接口重构，踩坑了并发锁问题，未完成灰度验证。

## 2026-12-05
复盘发现上周方案假设有误，决定推翻重做。
`;
    const res = parseMarkdownLog(md);
    expect(res.signals).toHaveLength(2);
    expect(res.signals[0]!.timestamp.startsWith('2026-12-01')).toBe(true);
    expect(res.signals[0]!.context_hint).toContain('踩坑');
    expect(res.signals[1]!.timestamp.startsWith('2026-12-05')).toBe(true);
  });

  it('parses ChatGPT conversations.json keeping only user turns and filtering noise', () => {
    const chatgptJson = JSON.stringify([
      {
        title: '架构设计',
        mapping: {
          n1: {
            message: {
              author: { role: 'user' },
              create_time: 1764576000,
              content: { parts: ['好的'] }
            }
          },
          n2: {
            message: {
              author: { role: 'user' },
              create_time: 1764576100,
              content: { parts: ['我不想再用默认模板了，帮我检查六爻拆解的边界条件'] }
            }
          },
          n3: {
            message: {
              author: { role: 'assistant' },
              create_time: 1764576120,
              content: { parts: ['建议从四个阈值边界入手检查：0、25、50、75、100。'] }
            }
          }
        }
      }
    ]);
    const res = parseAiChatExport(chatgptJson);
    expect(res.signals).toHaveLength(1);
    expect(res.stats.filteredNoiseCount).toBe(1);
    expect(res.signals[0]!.context_hint).toContain('AI回复摘要');
  });

  it('parses Claude export JSON and Markdown transcript', () => {
    const claudeJson = JSON.stringify([
      {
        name: '策略复盘',
        chat_messages: [
          { sender: 'human', text: '帮我反驳我现在的副业立项假设，看看盲区在哪里', created_at: '2026-12-03T12:00:00Z' },
          { sender: 'assistant', text: '第一个风险是你低估了冷启动周期。', created_at: '2026-12-03T12:01:00Z' }
        ]
      }
    ]);
    const claudeRes = parseAiChatExport(claudeJson);
    expect(claudeRes.signals).toHaveLength(1);
    expect(claudeRes.signals[0]!.source_type).toBe('ai_chat');

    const mdChat = `User (2026-12-04T10:00:00Z): 为什么大多数工具都喜欢让人填复杂表单？\nAssistant: 因为产品经理追求收集完备数据。`;
    const mdRes = parseAiChatExport(mdChat);
    expect(mdRes.signals).toHaveLength(1);
  });

  it('parses RSS 2.0 and Atom XML, strips HTML/code, and skips reposts', () => {
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title>关于本地优先工具的踩坑复盘</title>
    <pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate>
    <description><![CDATA[<p>我实测发现纯本地架构能显著降低用户隐私阻力。</p><pre><code>const x = 1;</code></pre>]]></description>
  </item>
  <item>
    <title>[转] 行业年度总结大全</title>
    <pubDate>Wed, 09 Dec 2026 10:00:00 GMT</pubDate>
    <description>转载内容</description>
  </item>
</channel></rss>`;
    const res = parseRssXml(rss);
    expect(res.signals).toHaveLength(1);
    expect(res.stats.repostCount).toBe(1);
    expect(res.signals[0]!.content).not.toContain('const x = 1');

    const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>独立开发思考</title><published>2026-12-10T08:00:00Z</published><content>我认为小而美的工具应该优先解决一个具体痛点，而不是追逐风口。</content></entry></feed>`;
    const atomRes = parseRssXml(atom);
    expect(atomRes.signals).toHaveLength(1);
  });

  it('parses social feed CSV and tags reposts as non-original T3 candidates', () => {
    const csv = `date,content,is_repost
2026-12-01,"RT @某大V: 大家都应该早起",true
2026-12-02,"我自己的踩坑总结：先上线最小版本再迭代",false`;
    const res = parseSocialFeed(csv);
    expect(res.signals).toHaveLength(2);
    expect(res.signals[0]!.is_original).toBe(false);
    expect(res.signals[0]!.context_hint).toContain('T3');
    expect(res.signals[1]!.is_original).toBe(true);
  });

  it('auto-detects adapter via autoParseInput', () => {
    const parsed = autoParseInput({
      filename: 'weekly.md',
      content: '# 2026-12-01\n今天完成了新的核心模块测试并踩坑记录。'
    });
    expect(parsed.detectedAdapter).toBe('markdown_log');
    expect(parsed.stream.signals).toHaveLength(1);
  });

  it('parses GitHub targets and fetches user repos/events with mock fetcher', async () => {
    expect(parseGithubTarget('aidi1723')).toEqual({ kind: 'user', owner: 'aidi1723' });
    expect(parseGithubTarget('https://github.com/aidi1723/earth-online-npc-audit/')).toEqual({
      kind: 'repo',
      owner: 'aidi1723',
      repo: 'earth-online-npc-audit'
    });
    expect(parseGithubTarget('github:@aidi1723')).toEqual({ kind: 'user', owner: 'aidi1723' });
    expect(parseGithubTarget('not a valid user!')).toBeNull();

    const mockFetcher: typeof fetch = async (url) => {
      const u = String(url);
      if (u.includes('/repos?')) {
        return new Response(
          JSON.stringify([
            {
              name: 'earth-online',
              description: '主线独立项目',
              fork: false,
              language: 'TypeScript',
              stargazers_count: 12,
              pushed_at: '2026-12-24T03:00:00Z'
            },
            {
              name: 'awesome-list',
              description: '收藏转发',
              fork: true,
              pushed_at: '2026-12-20T03:00:00Z'
            }
          ]),
          { status: 200 }
        );
      }
      if (u.includes('/events/public')) {
        return new Response(
          JSON.stringify([
            {
              type: 'PushEvent',
              created_at: '2026-12-24T04:00:00Z',
              repo: { name: 'aidi1723/earth-online' },
              payload: {
                commits: [
                  { message: 'Merge pull request #1 from main' },
                  { message: 'feat: add deterministic WCST rule switching calibration' }
                ]
              }
            }
          ]),
          { status: 200 }
        );
      }
      return new Response('not found', { status: 404 });
    };

    const res = await fetchGithubSignals('https://github.com/aidi1723', { fetcher: mockFetcher });
    expect(res.signals).toHaveLength(3);
    expect(res.signals[0]!.source_type).toBe('github');
    expect(res.signals[0]!.is_original).toBe(true);
    expect(res.signals[1]!.is_original).toBe(false);
    expect(res.stats.repostCount).toBe(1);
    expect(res.stats.filteredNoiseCount).toBe(1);

    await expect(
      fetchGithubSignals('ghost-user', { fetcher: async () => new Response('', { status: 404 }) })
    ).rejects.toThrow('未找到公开 GitHub');
  });
});
