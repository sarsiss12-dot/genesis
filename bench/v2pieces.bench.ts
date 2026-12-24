/**
 * ARAÇ-TASARIM-2, 3: does placing pieces by hand pay more than it costs? (1) Figures and bill of a template with extra tanks,
 * sensors, shields and with ornaments up to the budget. (2) Five vehicles of the plain template against five of the fullest
 * design, ready plant (declared set-up; nothing else is given), 40 days: hours, people, ore, refined, lowest stock.
 * env: OUT (Markdown).
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { reconcileAll } from '../src/sim/economy';
import { VALUE } from '../src/sim/processes';
import { techPath } from '../src/sim/finals';
import { validateCommand } from '../src/sim/commands';
import { designStats, facilities, newBook, spawnSector, template } from '../src/sim/vehicles';
import { PIECE_MAX, pieceTroubles } from '../src/sim/pieces';
import { rawBill, roleScore } from '../src/sim/design';
import { add, type Sheet } from '../src/app/designEdit';
import type { DesignPiece, Material, MaterialMap, VehicleClass, VehicleStyle } from '../src/sim/types';

const val = (m: MaterialMap) => (Object.entries(m) as [Material, number][]).reduce((a, [k, v]) => a + (VALUE[k] ?? 1) * v, 0);
function pieces(cls: VehicleClass, style: VehicleStyle, list: string[]): DesignPiece[] {
  let s: Sheet = { cls, role: 'scout', parts: template(cls, 'scout', style), mats: {}, place: null, forms: null, pieces: [], tpl: null };
  // The first free place, tried from the belly up and from the tail forward.
  const bad = (q: Sheet) => pieceTroubles({ parts: q.parts, pieces: q.pieces }, (x) => x).length;
  for (const id of list) {
    let next: Sheet | null = null;
    for (const y of [-200, 500, 1100]) for (let x = -420; x <= 420 && !next; x += 70) {
      const r = add(s, id, { x, y });
      if (r && !bad(r.sheet)) next = r.sheet;
    }
    if (!next) throw new Error(`no room for ${id}`);
    s = next;
  }
  return s.pieces;
}
it('pieces', () => {
  const out = ['| Araç | Ek parça | Hız | Menzil km | Görüş | Kütle t | Dayanım % | Rol % | Göreli maliyet | Maliyet % | Rol / maliyet % | Ham madde (0,1 t) |', '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|'];
  const CASES: [VehicleClass, VehicleStyle, [string, string[]][]][] = [
    ['land', 'mechanical', [['—', []], ['1 depo', ['m_tank_s']], ['3 depo', Array(3).fill('m_tank_s')], ['1 kamera', ['m_camera']], ['2 kamera', ['m_camera', 'm_camera']], ['2 kalkan', ['m_thermal', 'm_thermal']], ['24 süs', Array(24).fill('d_plate')], ['3 depo + 2 kamera + 2 kalkan + 17 süs', ['m_tank_s', 'm_tank_s', 'm_tank_s', 'm_camera', 'm_camera', 'm_thermal', 'm_thermal', ...Array(17).fill('d_fin')]]]],
    ['land', 'biological', [['—', []], ['3 kese', Array(3).fill('b_fat')], ['2 göz', ['b_eyes', 'b_eyes']], ['2 kalın deri', ['b_thick', 'b_thick']]]],
    ['sub', 'mechanical', [['—', []], ['3 depo', Array(3).fill('m_tank_s')], ['2 sonar', ['m_sonar', 'm_sonar']]]],
  ];
  let full: DesignPiece[] = [];
  for (const [cls, style, rows] of CASES) {
    const parts = template(cls, 'scout', style);
    const zero = designStats({ parts, style });
    for (const [name, list] of rows) {
      const p = pieces(cls, style, list);
      if (list.length === PIECE_MAX && list.includes('m_camera')) full = p;
      const f = designStats({ parts, style, ...(p.length ? { pieces: p } : {}) });
      const role = roleScore(f, 'scout', cls, 290) / roleScore(zero, 'scout', cls, 290);
      const cost = val(f.cost) / val(zero.cost);
      out.push(`| ${cls} ${style} | ${name} | ${f.speedKmh} | ${f.rangeKm} | ${f.sight} | ${f.massT} | ${Math.round(f.strength / 10)} | ${Math.round(role * 100)} | ${val(f.cost)} | ${Math.round(cost * 100)} | ${Math.round((role / cost) * 100)} | ${Object.entries(rawBill(f.cost)).map(([m, v]) => `${m} ${v}`).join(', ')} |`);
    }
  }
  out.push('', '## Beş araç, hazır tesis (hazırlanmış sahne), 40 gün', '', '| Başlangıç | Tasarım | İlk / 5. araç (saat) | Reddedilen emir | Nüfus | Çıkarılan t | Eksi stok | Yapısal alaşım, en düşük t |', '|---|---|---|---:|---:|---:|---:|---:|');
  for (const pop of [3000, 50_000, 500_000]) for (const [name, ps] of [['araç yok', null], ['standart', []], ['24 ek parça', full]] as [string, DesignPiece[] | null][]) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'e21', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: pop });
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
    st.vehicles ??= newBook('mechanical');
    st.research!.done = [...new Set([...st.research!.done, ...techPath(st, ['C_VEHICLES', 'B_GEOLOGY', 'B_MATERIALS'])])].sort();
    const home = body.sectors.find((q) => q.owner === st.id && (q.buildings.storage ?? 0) > 0 && spawnSector(body, 'land', q.index) !== null)!;
    home.buildings.refinery = (home.buildings.refinery ?? 0) + 1;
    if (!facilities(body, st.id, 'mechanical', 'land').length) home.buildings.workshop = (home.buildings.workshop ?? 0) + 1;
    reconcileAll(s.state);
    s.run(1);
    const send = (cmd: Parameters<Session['submit']>[0]['cmd']) => {
      const ok = validateCommand(s.state, { issuer: st.id, cmd }).ok && s.submit({ issuer: st.id, cmd }).ok;
      if (ok) s.run(1);
      return ok;
    };
    if (ps && !send({ type: 'vehicle', op: 'design', name: 'A', cls: 'land', role: 'scout', parts: template('land', 'scout', 'mechanical'), ...(ps.length ? { pieces: ps } : {}) })) throw new Error(`design ${name}: ${JSON.stringify(validateCommand(s.state, { issuer: st.id, cmd: { type: 'vehicle', op: 'design', name: 'A', cls: 'land', role: 'scout', parts: template('land', 'scout', 'mechanical'), pieces: ps } }))}`);
    const n = () => s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id).length;
    let [first, last, refused, low, minus] = [-1, -1, 0, Infinity, 0];
    for (let h = 0; h < 960; h++) {
      if (ps && h % 6 === 0 && n() + (col.vehicleOrders?.length ?? 0) < 5 && !send({ type: 'vehicle', op: 'produce', bodyId: body.id, bp: st.vehicles.blueprints[0]!.id })) refused++;
      s.run(60);
      low = Math.min(low, col.stock.steel ?? 0);
      if (Object.values(col.stock).some((v) => v < 0)) minus++;
      if (first < 0 && n() > 0) first = h + 1;
      if (last < 0 && n() >= 5) last = h + 1;
    }
    out.push(`| ${pop} | ${name} | ${ps ? `${first} / ${last}` : '—'} | ${refused} | ${body.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0)} | ${Math.round((col.gross?.mined ?? 0) as number)} | ${minus} | ${low} |`);
  }
  writeFileSync(process.env.OUT!, out.join('\n') + '\n');
}, 600_000);
