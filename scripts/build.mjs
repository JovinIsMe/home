import { createHash } from 'node:crypto';
import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

const source = new URL('../public/', import.meta.url);
const output = new URL('../build/', import.meta.url);

await rm(output, { recursive: true, force: true });
await cp(source, output, {
  recursive: true,
  filter: path => !basename(path).startsWith('.') || basename(path) === '.nojekyll',
});

// GitHub Pages lets browsers keep every file for ten minutes, each on its own
// clock. A version in the address of each script and stylesheet stops a page
// from mixing old ones with new ones, so nobody has to clear a cache.
const versions = new Map();
async function version(file) {
  if (!versions.has(file.href)) {
    versions.set(file.href, createHash('sha256').update(await readFile(file)).digest('hex').slice(0, 10));
  }
  return versions.get(file.href);
}
for (const name of await readdir(output, { recursive: true })) {
  if (!name.endsWith('.html')) continue;
  const page = new URL(name, output);
  let html = await readFile(page, 'utf8');
  for (const [, path] of html.matchAll(/(?:src|href)="(\.[^"?#]+\.(?:js|css))"/g)) {
    html = html.replaceAll('"' + path + '"', '"' + path + '?v=' + await version(new URL(path, page)) + '"');
  }
  await writeFile(page, html);
}
