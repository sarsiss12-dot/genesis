// Post-build: give the service worker cache a unique name per build so that
// clients pick up new assets. Run automatically by `npm run build`.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const files = (await readdir(new URL('assets/', dist))).sort();
const stamp = createHash('sha256').update(files.join('|')).digest('hex').slice(0, 12);
const swUrl = new URL('sw.js', dist);
const sw = await readFile(swUrl, 'utf8');
await writeFile(swUrl, sw.replace("'genesis-shell-dev'", `'genesis-shell-${stamp}'`));
console.log(`sw.js cache stamped: genesis-shell-${stamp}`);
