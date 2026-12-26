import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { convert } from './converter.js';

const repo = 'PersianBlocker/PersianBlocker';

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error(url + ' returned HTTP ' + response.status);
  return response.text();
}

async function main() {
  const { values: { source, out, ref, help } } = parseArgs({ options: {
    source: { type: 'string' }, ref: { type: 'string' },
    out: { type: 'string', default: 'dist' }, help: { type: 'boolean' }
  } });
  if (help) {
    console.log('node cli.js [--source DIRECTORY | --ref COMMIT_SHA] [--out DIRECTORY]');
    return;
  }
  if (source && ref) throw Error('Choose either --source or --ref');
  let read;
  let revision;
  if (source) {
    read = name => readFile(join(source, name), 'utf8');
  } else {
    revision = ref ?? JSON.parse(await download('https://api.github.com/repos/' + repo + '/commits/HEAD')).sha;
    if (!/^[a-f0-9]{40}$/i.test(revision)) throw Error('Expected a full Git commit SHA');
    console.log('Reading ' + repo + ' at ' + revision);
    read = name => download('https://raw.githubusercontent.com/' + repo + '/' + revision + '/' + name);
  }
  const { list, report, counts } = await convert(read);
  const license = await read('LICENSE');
  const summary = { repository: repo, revision: revision ?? 'local', ...counts };
  await mkdir(out, { recursive: true });
  for (const [file, text] of Object.entries({
    'PersianBlocker-AdBlock.txt': list, 'conversion.tsv': report,
    'summary.json': JSON.stringify(summary, null, 2) + '\n', LICENSE: license
  })) await writeFile(join(out, file), text);
  console.log(out, summary);
}

main().catch(error => {
  console.error(error.message, error.cause?.message ?? '');
  process.exitCode = 1;
});
