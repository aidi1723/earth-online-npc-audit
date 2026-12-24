import { describe, expect, it } from 'vitest';
import { scrubSignals } from '../src/pii-scrubber';

describe('pii-scrubber', () => {
  it('redacts emails, phones, IDs, URLs, amounts, companies, @mentions, and custom terms consistently', () => {
    const res = scrubSignals(
      [
        {
          signal_id: 's1',
          timestamp: '2026-12-01T10:00:00Z',
          source_type: 'work_log',
          domain_tag: 'work',
          is_original: true,
          content:
            '今天和张三在星辰科技有限公司对齐了报价 ¥12,000，联系邮箱 test@example.com，电话 13812345678，身份证 110101199001011234，文档 https://example.com/doc，抄送 @李四。'
        },
        {
          signal_id: 's2',
          timestamp: '2026-12-02T10:00:00Z',
          source_type: 'work_log',
          domain_tag: 'work',
          is_original: true,
          content: '再次确认张三的邮箱 test@example.com 已经收到星辰科技有限公司合同。'
        }
      ],
      { enabled: true, customTerms: ['张三'] }
    );

    const c1 = res.signals[0]!.content;
    const c2 = res.signals[1]!.content;

    expect(c1).not.toContain('张三');
    expect(c1).not.toContain('test@example.com');
    expect(c1).not.toContain('13812345678');
    expect(c1).not.toContain('110101199001011234');
    expect(c1).not.toContain('https://example.com/doc');
    expect(c1).not.toContain('¥12,000');
    expect(c1).not.toContain('星辰科技有限公司');
    expect(c1).not.toContain('李四');

    // Consistent placeholder reuse across signals
    expect(c1).toContain('[PERSON_A]');
    expect(c2).toContain('[PERSON_A]');
    expect(c1).toContain('[EMAIL_1]');
    expect(c2).toContain('[EMAIL_1]');
    expect(c1).toContain('[COMPANY_1]');
    expect(c2).toContain('[COMPANY_1]');

    // Restoration recovers original text locally
    expect(res.scrubber.restoreText(c2)).toBe(
      '再次确认张三的邮箱 test@example.com 已经收到星辰科技有限公司合同。'
    );
    expect(res.stats.totalReplacements).toBeGreaterThanOrEqual(11);
  });
});
