import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const read=async file=>JSON.parse(await readFile(new URL(file,import.meta.url),'utf8'));
const [before,after]=await Promise.all([read('baseline/early.json'),read('early.json')]);
assert.equal(after.cases.length,before.cases.length);
const matches=[];
for (const a of after.cases) {
  const b=before.cases.find(c=>c.seed===a.seed);
  assert(b);
  assert.equal(a.steps.length,b.steps.length);
  for (const [index,step] of a.steps.entries()) {
    const prior=b.steps[index];
    for (const key of ['stage','tick','hash','commands','orders','stocks','workers','tech','mines']) assert.deepEqual(step[key],prior[key],a.seed+'/'+step.stage+'/'+key);
    matches.push({seed:a.seed,stage:step.stage,tick:step.tick,hash:step.hash});
  }
}
const rendererErrors={before:before.cases.flatMap(c=>c.errors.map(e=>({seed:c.seed,...e}))),after:after.cases.flatMap(c=>c.errors.map(e=>({seed:c.seed,...e})))};
await writeFile(new URL('compare.json',import.meta.url),JSON.stringify({before:before.revision,after:after.revision,matches,rendererErrors},null,2)+'\n');
console.log(matches.length+' exact matches; renderer errors retained in a separate field');
