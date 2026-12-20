// Keeps the tracking documents synchronized (REQ-W02): every F0 task listed in
// ROADMAP must appear in STATUS with the same status, and the seven tracking
// documents must exist.
import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const docs = ['MASTER_DESIGN', 'ROADMAP', 'STATUS', 'CHANGELOG', 'KNOWN_ISSUES', 'TEST_REPORT', 'DECISIONS'];
const STATUSES = ['BEKLİYOR', 'DEVAM EDİYOR', 'KISMEN', 'TAMAMLANDI', 'BLOKE'];

describe('tracking documents', () => {
  it('all seven exist', () => {
    for (const d of docs) expect(existsSync(`docs/${d}.md`), d).toBe(true);
  });
  it('F0 task statuses agree between ROADMAP and STATUS', () => {
    const roadmap = readFileSync('docs/ROADMAP.md', 'utf8');
    const status = readFileSync('docs/STATUS.md', 'utf8');
    const ids = [...roadmap.matchAll(/^### (F0-\d\d) /gm)].map((m) => m[1]!);
    expect(ids).toEqual(['F0-01', 'F0-02', 'F0-03', 'F0-04', 'F0-05', 'F0-06', 'F0-07', 'F0-08', 'F0-09']);
    for (const id of ids) {
      const section = roadmap.split(`### ${id} `)[1]!.split('\n### ')[0]!;
      const rs = /- Durum: (.+)/.exec(section)?.[1]?.trim();
      const row = new RegExp(`^\\| ${id} \\| ([^|]+) \\|`, 'm').exec(status)?.[1]?.trim();
      expect(STATUSES, `${id} roadmap status`).toContain(rs);
      expect(row, `${id} status row`).toBe(rs);
    }
  });
});
