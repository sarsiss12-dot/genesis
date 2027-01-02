// Joins the UI_PART result files into e2e/results/ui-results.json (all parts, one commit, or it fails).
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const dir = new URL('./results/', import.meta.url).pathname;
const ORDER = ['core', 'pregame', 'hud', 'vehicles', 'android', 'f63', 'close', 'k1', 't11', 'k2', 'k21', 'k3', 'e1', 'e2', 'v1', 'v2', 'v3', 'l1', 'l11', 'b1', 'b2', 'yorunge', 'uza1', 'uza1b', 'uza1c', 'uza1d', 'uzanat', 'yersecb', 'yersecc', 'yersecd', 'yersece', 'astnat', 'ast', 'ast11', 'kolnat', 'kol', 'gornat', 'gor', 'yas'];
const files = readdirSync(dir).filter((f) => f.startsWith('ui-part-'));
const got = files.map((f) => JSON.parse(readFileSync(dir + f, 'utf8')));
const parts = got.flatMap((g) => g.parts).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
if (parts.join() !== ORDER.join()) throw new Error(`parts missing or repeated: ${parts.join()}`);
if (new Set(got.map((g) => g.commit)).size !== 1 || !got[0].commit) throw new Error('parts come from different commits');
const at = (g) => ORDER.indexOf(g.parts[0]);
got.sort((a, b) => at(a) - at(b));
const results = got.flatMap((g) => g.results);
const out = { when: got.map((g) => g.when).sort().at(-1), commit: got[0].commit, runs: got.map((g) => ({ parts: g.parts, when: g.when, checks: g.results.length })), chromium: got[0].chromium, results };
writeFileSync(`${dir}ui-results.json`, JSON.stringify(out, null, 2));
for (const f of files) rmSync(dir + f);
const bad = results.filter((r) => !r.ok);
console.log(`${results.length - bad.length} pass, ${bad.length} fail (${out.commit})`);
for (const r of bad) console.log(`FAIL  ${r.name}  ${r.detail}`);
process.exit(bad.length ? 1 : 0);
