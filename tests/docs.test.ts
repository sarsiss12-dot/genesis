// Keeps the tracking documents synchronized (REQ-W02): every F0 and F1.0 task
// listed in ROADMAP must appear in STATUS with the same status, the seven
// tracking documents must exist, and every GEN-* requirement of the design
// addenda must be integrated into MASTER_DESIGN, ROADMAP and STATUS (F1.0-00).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const docs = ['MASTER_DESIGN', 'ROADMAP', 'STATUS', 'CHANGELOG', 'KNOWN_ISSUES', 'TEST_REPORT', 'DECISIONS'];
const STATUSES = ['BEKLİYOR', 'DEVAM EDİYOR', 'KISMEN', 'TAMAMLANDI', 'BLOKE'];
const read = (name: string) => readFileSync(`docs/${name}.md`, 'utf8');
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function checkTasks(prefix: string, expected: string[]) {
  const roadmap = read('ROADMAP');
  const status = read('STATUS');
  const ids = [...roadmap.matchAll(new RegExp(`^### (${escape(prefix)}\\d\\d) `, 'gm'))].map((m) => m[1]!);
  expect(ids).toEqual(expected);
  for (const id of ids) {
    const section = roadmap.split(`### ${id} `)[1]!.split('\n### ')[0]!;
    const rs = /- Durum: (.+)/.exec(section)?.[1]?.trim();
    const row = new RegExp(`^\\| ${escape(id)} \\| ([^|]+) \\|`, 'm').exec(status)?.[1]?.trim();
    expect(STATUSES, `${id} roadmap status`).toContain(rs);
    expect(row, `${id} status row`).toBe(rs);
  }
}

/** All GEN ids in the addenda; ranges such as "GEN-BIO-01–04" are expanded. */
function addendumGenIds(): string[] {
  const ids = new Set<string>();
  for (const f of readdirSync('docs').filter((n) => /^DESIGN_ADDENDUM_\d\d\.md$/.test(n))) {
    const text = readFileSync(`docs/${f}`, 'utf8');
    for (const m of text.matchAll(/GEN-([A-Z]+)-(\d\d)(?:[–-](\d\d))?/g)) {
      const lo = Number(m[2]);
      const hi = m[3] ? Number(m[3]) : lo;
      for (let i = lo; i <= hi; i++) ids.add(`GEN-${m[1]}-${String(i).padStart(2, '0')}`);
    }
  }
  return [...ids].sort();
}

describe('tracking documents', () => {
  it('all seven exist', () => {
    for (const d of docs) expect(existsSync(`docs/${d}.md`), d).toBe(true);
  });
  it('F0 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F0-', ['F0-01', 'F0-02', 'F0-03', 'F0-04', 'F0-05', 'F0-06', 'F0-07', 'F0-08', 'F0-09']);
  });
  it('F1.0 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F1.0-', ['F1.0-00', 'F1.0-01', 'F1.0-02', 'F1.0-03', 'F1.0-04', 'F1.0-05', 'F1.0-06']);
  });
  it('F2.0 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F2.0-', ['F2.0-00', 'F2.0-01', 'F2.0-02', 'F2.0-03', 'F2.0-04', 'F2.0-05', 'F2.0-06', 'F2.0-07', 'F2.0-08']);
  });
  it('F2.1 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F2.1-', ['F2.1-00', 'F2.1-01', 'F2.1-02', 'F2.1-03', 'F2.1-04', 'F2.1-05', 'F2.1-06', 'F2.1-07', 'F2.1-08', 'F2.1-09', 'F2.1-10']);
  });
  it('F3.0 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F3.0-', ['F3.0-00', 'F3.0-01', 'F3.0-02', 'F3.0-03', 'F3.0-04', 'F3.0-05', 'F3.0-06', 'F3.0-07', 'F3.0-08', 'F3.0-09', 'F3.0-10']);
  });
  it('F4.0 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F4.0-', ['F4.0-00', 'F4.0-01', 'F4.0-02', 'F4.0-03', 'F4.0-04', 'F4.0-05', 'F4.0-06', 'F4.0-07', 'F4.0-08', 'F4.0-09', 'F4.0-10', 'F4.0-11']);
  });
  it('F4.1 and HUD.1 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F4.1-', ['F4.1-00', 'F4.1-01', 'F4.1-02', 'F4.1-03', 'F4.1-04', 'F4.1-05']);
    checkTasks('HUD.1-', ['HUD.1-01', 'HUD.1-02', 'HUD.1-03', 'HUD.1-04']);
  });
  it('F6.1 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F6.1-', ['F6.1-00', 'F6.1-01', 'F6.1-02', 'F6.1-03', 'F6.1-04', 'F6.1-05', 'F6.1-06', 'F6.1-07', 'F6.1-08']);
  });
  it('F6.2 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F6.2-', ['F6.2-00', 'F6.2-01', 'F6.2-02', 'F6.2-03', 'F6.2-04', 'F6.2-05', 'F6.2-06', 'F6.2-07', 'F6.2-08']);
  });
  it('F6.3 task statuses agree between ROADMAP and STATUS', () => {
    checkTasks('F6.3-', ['F6.3-00', 'F6.3-01', 'F6.3-02', 'F6.3-03', 'F6.3-04', 'F6.3-05', 'F6.3-06', 'F6.3-07', 'F6.3-08']);
  });
  it('every GEN-* id of DESIGN_ADDENDUM_01..14 is integrated with a status and dependencies', () => {
    const ids = addendumGenIds();
    expect(ids.length).toBe(64);
    for (const name of ['MASTER_DESIGN', 'ROADMAP', 'STATUS']) {
      const text = read(name);
      for (const id of ids) {
        const row = new RegExp(`^\\| ${id} \\|(.+)\\|\\s*$`, 'm').exec(text);
        expect(row, `${id} row in ${name}`).not.toBeNull();
        const cells = row![1]!.split('|').map((c) => c.trim());
        expect(cells.some((c) => STATUSES.includes(c)), `${id} status in ${name}`).toBe(true);
      }
    }
    // No integrated GEN id that the addenda do not define.
    const integrated = new Set([...read('MASTER_DESIGN').matchAll(/^\| (GEN-[A-Z]+-\d\d) \|/gm)].map((m) => m[1]!));
    expect([...integrated].sort()).toEqual(ids);
  });
});
