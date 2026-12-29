import { createWebhookSchema, widgetsSchema } from '@liiv/shared';
import { csvCell } from '../../src/modules/account/export.service';
import { isPublicAddress, postWebhook, refusalOf } from '../../src/modules/events/webhook-sender';

describe('webhook addresses', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    '::ffff:8.8.8.8',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    '2001:db8::1',
  ])('refuses %s', (address) => expect(isPublicAddress(address)).toBe(false));

  it.each(['8.8.8.8', '172.32.0.1', '192.169.0.1', '2606:4700:4700::1111'])(
    'allows %s',
    (address) => expect(isPublicAddress(address)).toBe(true),
  );

  it.each([
    'http://example.com/',
    'https://127.0.0.1/',
    'https://2130706433/',
    'https://0x7f.1/',
    'https://[::1]:8443/',
    'https://[::ffff:7f00:1]/',
  ])('refuses %s before connecting', (url) => {
    expect(refusalOf(url, false)).not.toBeNull();
    expect(refusalOf(url, true)).toBeNull();
  });

  it('checks where a name leads when it connects', async () => {
    expect(refusalOf('https://localhost/', false)).toBeNull();
    await expect(postWebhook('https://localhost/', {}, '{}', false)).rejects.toThrow(
      'does not lead to a public server',
    );
  });

  it('accepts only web addresses without credentials', () => {
    const valid = (url: string) => createWebhookSchema.safeParse({ url, events: ['sync.failed'] });
    expect(valid('https://example.com/hook?a=1').success).toBe(true);
    for (const url of ['ftp://example.com', 'https://a:b@example.com', 'example.com', '']) {
      expect(valid(url).success).toBe(false);
    }
  });
});

describe('CSV cells', () => {
  it.each([
    ['plain', 'plain'],
    ['a,b', '"a,b"'],
    ['say "hi"\nnow', '"say ""hi""\nnow"'],
    ['=1+1', "'=1+1"],
    ['=HYPERLINK("x","y")', `"'=HYPERLINK(""x"",""y"")"`],
    ['@cmd', "'@cmd"],
    [-5, '-5'],
    [0, '0'],
    [null, ''],
    [undefined, ''],
  ])('writes %j as %j', (value, cell) => expect(csvCell(value)).toBe(cell));
});

describe('widgets', () => {
  const stat = { id: 'a', type: 'stat', category: 'SLEEP', stat: 'avgSleepMinutes' };
  it('refuses a statistic of another category, repeated IDs and too many widgets', () => {
    expect(widgetsSchema.safeParse([stat]).success).toBe(true);
    expect(widgetsSchema.safeParse([{ ...stat, stat: 'commits' }]).success).toBe(false);
    expect(widgetsSchema.safeParse([stat, stat]).success).toBe(false);
    const many = Array.from({ length: 13 }, (_, i) => ({ ...stat, id: String(i) }));
    expect(widgetsSchema.safeParse(many).success).toBe(false);
  });
});
