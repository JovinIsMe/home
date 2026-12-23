import { cp, rm } from 'node:fs/promises';
import { basename } from 'node:path';

const source = new URL('../public/', import.meta.url);
const output = new URL('../build/', import.meta.url);

await rm(output, { recursive: true, force: true });
await cp(source, output, {
  recursive: true,
  filter: path => !basename(path).startsWith('.') || basename(path) === '.nojekyll',
});
