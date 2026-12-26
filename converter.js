import { RuleParser } from '@adguard/agtree';
import { parse } from 'css-tree';

function desktop(node) {
  if (node.type === 'Parenthesis') return desktop(node.expression);
  if (node.type === 'Variable') {
    // Desktop AdBlock has none of the uBO, AdGuard or mobile flags.
    return node.name === 'ext_abp';
  }
  switch (node.operator) {
    case '!': return !desktop(node.left);
    case '&&': return desktop(node.left) && desktop(node.right);
    case '||': return desktop(node.left) || desktop(node.right);
    default: throw Error('Unsupported condition');
  }
}

async function* expand(read, name = 'PersianBlocker.txt', parents = []) {
  if (!/^PersianBlocker[\w-]*\.txt$/.test(name) || parents.includes(name)) {
    throw Error('Invalid or circular include: ' + name);
  }
  const lines = (await read(name)).split(/\r?\n/);
  const stack = [];
  let active = true;
  for (const [i, raw] of lines.entries()) {
    const line = raw.trim();
    const source = name + ':' + (i + 1);
    if (line.startsWith('!#if ')) {
      stack.push({ active, otherwise: false });
      active = active && desktop(RuleParser.parse(line).params);
    } else if (line === '!#else') {
      const frame = stack.at(-1);
      if (!frame || frame.otherwise) throw Error(source + ' unexpected else');
      frame.otherwise = true;
      active = frame.active && !active;
    } else if (line === '!#endif') {
      if (!stack.length) throw Error(source + ' unexpected endif');
      active = stack.pop().active;
    } else if (line.startsWith('!#include ')) {
      if (active) yield* expand(read, line.slice(10).trim(), [...parents, name]);
    } else if (line.startsWith('!#')) {
      throw Error(source + ' unknown directive ' + line);
    } else if (active && line && !line.startsWith('!') && !line.startsWith('[')) {
      yield { source, line };
    }
  }
  if (stack.length) throw Error(name + ' missing endif');
}

const aliases = new Map(Object.entries({
  '1p': '~third-party', '3p': 'third-party', xhr: 'xmlhttprequest',
  css: 'stylesheet', frame: 'subdocument', beacon: 'ping', from: 'domain'
}));
const supported = new Set('third-party image script stylesheet subdocument xmlhttprequest media font ping websocket popup'.split(' '));
const host = /^(?:[a-z0-9_-]+\.)*[a-z0-9_-]+$/i;

function network(line) {
  const rule = RuleParser.parse(line);
  if (rule.type !== 'NetworkRule') return { reason: 'unsupported syntax' };
  const pattern = rule.pattern.value;
  const modifiers = rule.modifiers?.children ?? [];
  if (!rule.exception && pattern && modifiers.length === 1 && line.endsWith('$all')) {
    return { filters: [pattern], reason: 'partial (resource blocking only)' };
  }
  let patterns = [pattern];
  const options = [];
  for (const mod of modifiers) {
    const name = mod.name.value;
    const key = aliases.get(name) ?? name;
    const value = mod.value?.value;
    if (key === 'to' && pattern === '*' && !mod.exception && value &&
        value.split('|').every(domain => host.test(domain)) && patterns[0] === '*') {
      patterns = value.split('|').map(domain => '||' + domain + '^');
    } else if (key === 'domain' && !mod.exception && value &&
               value.split('|').every(domain => host.test(domain.replace(/^~/, '')))) {
      options.push('domain=' + value);
    } else if (supported.has(key.replace(/^~/, '')) && !mod.value) {
      options.push(mod.exception ? (key.startsWith('~') ? key.slice(1) : '~' + key) : key);
    } else {
      return { reason: name };
    }
  }
  const suffix = options.length ? '$' + options.join(',') : '';
  return { filters: patterns.map(p => (rule.exception ? '@@' : '') + p + suffix) };
}

function translate(line) {
  const match = /^([^#]*)(#@?#)(.*)$/.exec(line);
  if (!match) return network(line);
  const [, domains, separator, css] = match;
  if (/^(\+js\(|\^)/.test(css)) return { reason: 'scriptlet or HTML filtering' };
  if (/:(?!has\(|not\(|is\(|where\(|nth-[a-z-]+\()[\w-]+\(/.test(css)) {
    return { reason: 'extended selector or action' };
  }
  if (domains && domains !== '*' && !domains.split(',').every(d => host.test(d.replace(/^~/, '')))) {
    return { reason: 'unsupported domain' };
  }
  parse(css, { context: 'selectorList' });
  return { filters: [(domains === '*' ? '' : domains) + separator + css] };
}

export async function convert(read) {
  const unique = new Set();
  const report = ['Source\tReason\tOriginal rule'];
  const counts = { network: 0, cosmetic: 0, skipped: 0, partial: 0, duplicates: 0 };
  for await (const { source, line } of expand(read)) {
    const log = reason => report.push([source, reason, line.replaceAll('\t', ' ')].join('\t'));
    let result;
    try {
      result = translate(line);
      for (const filter of result.filters ?? []) {
        const ast = RuleParser.parse(filter);
        if (!['Common', 'AdblockPlus'].includes(ast.syntax) ||
            !['NetworkRule', 'ElementHidingRule'].includes(ast.type)) {
          result = { reason: 'unsupported output syntax' };
          break;
        }
      }
    } catch (error) {
      if (!(error instanceof SyntaxError) && error.name !== 'AdblockSyntaxError') throw error;
      result = { reason: 'invalid syntax' };
    }
    if (result.reason) {
      log(result.reason);
      counts[result.filters ? 'partial' : 'skipped']++;
    }
    for (const filter of result.filters ?? []) {
      if (unique.has(filter)) {
        counts.duplicates++;
        log('duplicate');
      } else {
        unique.add(filter);
        counts[/#@?#/.test(filter) ? 'cosmetic' : 'network']++;
      }
    }
  }
  if (!unique.size) throw Error('No usable rules found');
  const list = ['[Adblock Plus 2.0]', ...unique].join('\n') + '\n';
  return { list, report: report.join('\n') + '\n', counts };
}
