import test from 'node:test';
import assert from 'node:assert/strict';
import { convert } from './converter.js';

const run = text => convert(() => text);

test('desktop conversion preserves list order and reports original source lines', async () => {
  const files = {
    'PersianBlocker.txt': [
      '[Adblock Plus 2.0]',
      '!#if ext_abp',
      '!#include PersianBlockerAds.txt',
      '!#endif',
      '##.banner'
    ].join('\n'),
    'PersianBlockerAds.txt': [
      '||ads.example^$css,3p',
      '*##.banner',
      '||tracker.example^$all',
      'news.example##+js(foo)'
    ].join('\n')
  };
  const result = await convert(name => files[name]);
  assert.equal(result.list, '||ads.example^$stylesheet,third-party\n##.banner\n||tracker.example^\n');
  assert.equal(result.report, [
    'Source\tReason\tOriginal rule',
    'PersianBlockerAds.txt:3\tpartial (resource blocking only)\t||tracker.example^$all',
    'PersianBlockerAds.txt:4\tscriptlet or HTML filtering\tnews.example##+js(foo)',
    'PersianBlocker.txt:5\tduplicate\t##.banner', ''
  ].join('\n'));
  assert.deepEqual(result.counts, { network: 2, cosmetic: 1, skipped: 1, partial: 1, duplicates: 1 });
});

test('nested desktop conditions and commented includes', async () => {
  const files = {
    'PersianBlocker.txt': '\uFEFF!#if env_mobile\r\n!#include PersianBlockerMobile.txt\r\n!#else\n!#if (!adguard && !cap_html_filtering)\n!#include PersianBlockerAds.txt\n!#endif\n!#endif\n! !#include ignored',
    'PersianBlockerAds.txt': '||ads.example^$script,3p'
  };
  const result = await convert(name => files[name]);
  assert.equal(result.list, '||ads.example^$script,third-party\n');
});

test('preserves exceptions and scopes and expands simple destination lists', async () => {
  const result = await run([
    '@@||cdn.example^$xhr,1p,from=a.example|~b.example',
    '*$image,3p,to=a.example|b.example',
    'x.example#@#.banner',
    '*##.ad',
    '##.ad'
  ].join('\n'));
  assert.equal(result.list, [
    '@@||cdn.example^$xmlhttprequest,~third-party,domain=a.example|~b.example',
    '||a.example^$image,third-party',
    '||b.example^$image,third-party',
    'x.example#@#.banner',
    '##.ad', ''
  ].join('\n'));
  assert.equal(result.counts.duplicates, 1);
});

test('skips unsupported restrictions and records partial conversions', async () => {
  const result = await run([
    '||x.example^$all', '||x.example^$xhr,method=post', 'x.example##+js(foo)',
    'x.example##div:has-text(ad)', '*$image,to=~a.example', '||example.org^$removeparam=tracking'
  ].join('\n'));
  assert.equal(result.list, '||x.example^\n');
  assert.equal(result.counts.partial, 1);
  assert.equal(result.counts.skipped, 5);
});

test('rejects unsafe or incomplete inputs', async () => {
  for (const text of ['!#include ../keys.txt', '!#include PersianBlocker.txt',
    '!#if env_mobile', '!#else', '!#endif', '! empty']) {
    await assert.rejects(run(text));
  }
});
