/**
 * UZAY-ARAÇ-1 B: the modules a spacecraft is made of (DEC-0130). They are parts of the same catalogue, slots and pieces the
 * local vehicles are drawn from; only the class 'space' takes them. Their figures are in the units flight is computed in:
 * kg, N, km/s, W, Wh, m². They are game figures, tuned by the launch and transfer benches, and may move with balance.
 *
 * Two families. Machines: metal and electronics from the workshop, light engines with a fast exhaust, asleep they need
 * nothing but a trickle. Grown craft: biomass and few minerals from the biolab, propellant grown from the same biomass;
 * they carry a little more weight, push a little slower, stand a rough start better, and they eat all the way.
 */
import type { PartDef } from './vehicles';
import type { Box } from './designCore';
import type { Material, MaterialMap, MountSpot, VehicleSlot, VehicleStyle } from './types';

export interface SpaceFig {
  /** Dry weight (kg). */
  kg: number;
  /** Hull: heaviest start its frame stands (kg), hardest pull (m/s²), frontal area with drag (m²), room for people. */
  ratedKg?: number;
  maxG?: number;
  areaM2?: number;
  sealed?: true;
  /** Engine: thrust at the start and in space (N), exhaust speed (km/s), what it burns. */
  liftN?: number;
  thrustN?: number;
  exhaustKms?: number;
  burns?: Material;
  /** Propellant (kg) and cargo room (kg). */
  propKg?: number;
  cargoKg?: number;
  /** Battery (Wh), cells at one Sun and one Earth distance (W), a source that needs no light (W). */
  wh?: number;
  sunW?: number;
  coreW?: number;
  /** What it draws awake (W). */
  useW?: number;
  /** Shield against the heat of an entry, open parachute (m²), heaviest landing its legs stand (kg), and where: ground, liquid. */
  shield?: true;
  chuteM2?: number;
  legsKg?: number;
  floats?: true;
  /** People it keeps, and days of stores for them; a grown craft without people eats from the same stores. */
  crew?: number;
  days?: number;
  /** A take-off belly: propellant with its own lift engine; it is let go once the craft is in orbit. */
  boost?: true;
  /** ASTEROİT-1: hold on a small body (N); drill (kg of rock an hour at full power, sorted aboard; W); ground scanner (W). */
  anchorN?: number;
  drill?: { kgH: number; useW: number };
  scanW?: number;
  /** KOLONİ-1: passengers it carries beside a flight crew (they stay where they are set down), and a settlement or outpost packed for set-up. */
  seats?: number;
  camp?: CampFig;
}
/** KOLONİ-1 (DEC-0151): what a packed settlement kit becomes once people or its robots have set it up. Watts, watt-hours, tonnes, persons. */
export interface CampFig {
  /** Ground temperature (K) and air pressure (mbar) it stands. */
  lo: number;
  hi: number;
  mbar: number;
  kind: 'home' | 'post';
  /** People it keeps alive under a closed roof (0: none). */
  beds: number;
  /** What it draws to run at all, and for each person inside. */
  baseW: number;
  perW: number;
  /** Cells at one Sun and one Earth distance, and battery. */
  sunW: number;
  wh: number;
  /** Tonnes that can lie in its yard, and days of food and liquid its larder holds for full beds. */
  roomT: number;
  larderD: number;
  /** Share (permille) of the liquid used that it wins back, and of the food it grows itself. */
  loop: number;
  garden: number;
  /** Workers its robots stand for on a building site and with a load (they draw HANDS_W together). */
  hands: number;
  /** Hours of work to set it up. */
  work: number;
  drill?: { kgH: number; useW: number };
  /** Its own robots do the work: it runs without people. */
  auto?: true;
}

const S = (id: string, slot: VehicleSlot, style: VehicleStyle, name: string, cost: MaterialMap, work: number, sp: SpaceFig, extra: Partial<PartDef> = {}): PartDef =>
  ({ id, version: 1, slot, style, classes: ['space'], name, massT: 0, cost, work, variants: 1, sp, ...extra });
const M = 'mechanical' as const;
const B = 'biological' as const;

export const SPACE_PARTS: readonly PartDef[] = [
  S('s_frame', 'hull', M, 'Kafes gövde', { steel: 2, components: 1 }, 300, { kg: 900, ratedKg: 130_000, maxG: 60, areaM2: 2 }),
  S('s_truss', 'hull', M, 'Güçlendirilmiş kafes gövde', { steel: 4, components: 1 }, 440, { kg: 1250, ratedKg: 280_000, maxG: 90, areaM2: 2.6 }, { tech: 'C_ORBIT' }),
  S('s_sealed', 'hull', M, 'Basınçlı gövde', { steel: 5, components: 2 }, 620, { kg: 1900, ratedKg: 260_000, maxG: 45, areaM2: 4, sealed: true }),
  S('s_tough', 'hull', M, 'Darbeye dayanıklı kapsül', { steel: 5, refractory: 2, components: 1 }, 420, { kg: 1400, ratedKg: 90_000, maxG: 900, areaM2: 0.35 }, { tech: 'B_REFINING' }),
  S('s_engine', 'drive', M, 'Kimyasal roket', { steel: 1, components: 2 }, 320, { kg: 700, liftN: 2_600_000, thrustN: 100_000, exhaustKms: 5, burns: 'fuel' }),
  S('s_engine_l', 'drive', M, 'Büyük kimyasal roket', { highAlloy: 2, components: 4 }, 620, { kg: 1500, liftN: 5_600_000, thrustN: 220_000, exhaustKms: 5.1, burns: 'fuel' }, { tech: 'B_ALLOYS' }),
  S('s_kick', 'drive', M, 'Yörünge motoru', { steel: 1, components: 1 }, 180, { kg: 170, liftN: 0, thrustN: 130_000, exhaustKms: 5.1, burns: 'fuel' }),
  S('s_cells', 'power', M, 'Batarya', { components: 1, wire: 1 }, 80, { kg: 120, wh: 8000 }),
  S('s_bank', 'power', M, 'Büyük batarya bankası', { components: 3, wire: 2 }, 190, { kg: 440, wh: 32_000 }, { tech: 'C_ORBIT' }),
  S('s_solar', 'power', M, 'Güneş kanadı + batarya', { components: 2, wire: 1 }, 160, { kg: 170, wh: 5000, sunW: 600 }, { tech: 'B_SOLAR' }),
  S('s_solar_d', 'power', M, 'Yarı iletken kanat + yoğun batarya', { semiconductor: 1, cell: 1, components: 1 }, 200, { kg: 150, wh: 14_000, sunW: 1300 }, { tech: 'B_PHOTOVOLTAIC' }),
  S('s_core', 'power', M, 'Isı kaynaklı üreteç', { nuclearFuel: 1, components: 2, highAlloy: 1 }, 260, { kg: 420, wh: 6000, coreW: 900 }, { tech: 'B_RARE' }),
  S('s_tank_s', 'tank', M, 'Kapsül deposu (12 t)', { steel: 1 }, 60, { kg: 250, propKg: 12_000 }),
  S('s_tank', 'tank', M, 'İtici deposu (40 t)', { steel: 1 }, 100, { kg: 700, propKg: 40_000 }),
  S('s_tank_l', 'tank', M, 'Büyük itici deposu (100 t)', { steel: 2, components: 1 }, 200, { kg: 1600, propKg: 100_000 }),
  S('s_bay', 'tank', M, 'Yük bölmesi (6 t)', { steel: 1 }, 90, { kg: 450, cargoKg: 6000 }),
  S('s_eye', 'sensor', M, 'Kumanda, kamera ve radyo', { components: 1 }, 70, { kg: 60, useW: 4 }, { sight: 0 }),
  S('s_scope', 'sensor', M, 'Uzay teleskobu ve uzun radyo', { components: 2, ceramic: 1 }, 140, { kg: 220, useW: 24 }, { sight: 1, tech: 'C_OPTICS' }),
  S('s_shield', 'protect', M, 'Giriş ısı kalkanı', { refractory: 1 }, 120, { kg: 480, shield: true }, { tech: 'B_REFINING' }),
  S('s_plate', 'protect', M, 'Yalıtım ve ısı kalkanı (metal)', { steel: 1 }, 100, { kg: 900, shield: true }),
  S('s_chute', 'protect', M, 'Paraşüt', { components: 1 }, 60, { kg: 160, chuteM2: 1400 }, { extra: true }),
  S('s_legs', 'drive', M, 'İniş ayakları', { steel: 1 }, 80, { kg: 260, legsKg: 60_000 }, { extra: true }),
  S('s_floats', 'drive', M, 'İniş dubaları', { steel: 1 }, 80, { kg: 320, legsKg: 40_000, floats: true }, { extra: true }),
  S('s_stage', 'tank', M, 'Kalkış kademesi (100 t, yörüngede kopar)', { steel: 3, components: 1 }, 520, { kg: 2400, propKg: 100_000, liftN: 2_800_000, exhaustKms: 5, boost: true }, { extra: true, tech: 'C_ORBIT' }),
  S('s_stage_l', 'tank', M, 'Büyük kalkış kademesi (160 t, yörüngede kopar)', { steel: 5, components: 2 }, 780, { kg: 3800, propKg: 160_000, liftN: 4_600_000, exhaustKms: 5, boost: true }, { extra: true, tech: 'C_ORBIT' }),
  S('s_anchor', 'drive', M, 'Asteroit kıskacı', { steel: 1, components: 1 }, 90, { kg: 150, anchorN: 60_000 }, { extra: true, tech: 'C_ASTEROID' }),
  S('s_scan', 'sensor', M, 'Zemin tarayıcı ve numune kolu', { components: 2 }, 120, { kg: 110, scanW: 180 }, { extra: true, tech: 'C_ASTEROID' }),
  S('s_drill', 'sensor', M, 'Asteroit matkabı ve ayırıcı', { steel: 1, components: 2 }, 260, { kg: 380, drill: { kgH: 420, useW: 500 } }, { extra: true, tech: 'C_ASTEROID' }),
  S('s_cabin', 'life', M, 'Mürettebat kabini (2 kişi)', { steel: 2, components: 2 }, 360, { kg: 1500, crew: 2, days: 40, useW: 420 }, { tech: 'A_EXOBIO' }),
  // KOLONİ-1: what it takes to move people. The heavy stage exists because the lighter ones set down 4–6 t on a moon (bench/koloni1).
  S('s_ark', 'hull', M, 'Yerleşim gemisi gövdesi', { steel: 7, components: 3 }, 820, { kg: 2700, ratedKg: 720_000, maxG: 45, areaM2: 4.6, sealed: true }, { tech: 'A_EXOBIO' }),
  S('s_stage_h', 'tank', M, 'Ağır kalkış kademesi (460 t, yörüngede kopar)', { steel: 13, components: 4 }, 1700, { kg: 9600, propKg: 460_000, liftN: 13_500_000, exhaustKms: 5, boost: true }, { extra: true, tech: 'C_ORBIT' }),
  S('s_berth', 'life', M, 'Yolcu bölmesi (8 kişi)', { steel: 3, components: 2 }, 420, { kg: 1900, seats: 8, days: 200, useW: 480 }, { tech: 'A_EXOBIO' }),
  S('s_array', 'power', M, 'Büyük güneş dizisi + batarya (gezegenler arası)', { components: 5, wire: 3 }, 380, { kg: 430, wh: 12_000, sunW: 2600 }, { tech: 'B_SOLAR' }),
  S('s_homekit', 'tank', M, 'Yerleşim kiti (8 kişilik kapalı konut)', { steel: 4, components: 4, wire: 1 }, 900, { kg: 2900, camp: { lo: 120, hi: 420, mbar: 5000, kind: 'home', beds: 8, baseW: 300, perW: 100, sunW: 9600, wh: 48_000, roomT: 80, larderD: 200, loop: 850, garden: 200, hands: 30, work: 900, drill: { kgH: 420, useW: 500 } } }, { extra: true, tech: 'A_EXOBIO' }),
  S('s_postkit', 'tank', M, 'İnsansız karakol kiti (matkap, robot kol, sergi)', { steel: 3, components: 4, wire: 1 }, 700, { kg: 2300, camp: { lo: 60, hi: 520, mbar: 20_000, kind: 'post', beds: 0, baseW: 120, perW: 0, sunW: 2400, wh: 14_000, roomT: 60, larderD: 0, loop: 0, garden: 0, hands: 20, work: 240, drill: { kgH: 420, useW: 500 }, auto: true } }, { extra: true, tech: 'C_ASTEROID' }),

  S('o_shell', 'hull', B, 'Canlı kabuk gövde', { biomass: 4, silicate: 1 }, 380, { kg: 1050, ratedKg: 130_000, maxG: 160, areaM2: 2.2 }),
  S('o_rib', 'hull', B, 'Kaburgalı kabuk gövde', { biomass: 7, silicate: 2 }, 540, { kg: 1450, ratedKg: 280_000, maxG: 90, areaM2: 2.9 }, { tech: 'C_ORBIT' }),
  S('o_womb', 'hull', B, 'Basınçlı manto gövde', { biomass: 9, carbon: 2 }, 760, { kg: 2200, ratedKg: 260_000, maxG: 70, areaM2: 4.4, sealed: true }),
  S('o_spore', 'hull', B, 'Spor kapsülü', { biomass: 2, silicate: 2 }, 260, { kg: 700, ratedKg: 60_000, maxG: 1200, areaM2: 0.3 }, { tech: 'A_BIOMASS' }),
  S('o_jet', 'drive', B, 'Metabolik jet', { biomass: 3, silicate: 1 }, 360, { kg: 820, liftN: 2_800_000, thrustN: 90_000, exhaustKms: 4.7, burns: 'biomass' }),
  S('o_jet_l', 'drive', B, 'Çoklu metabolik jet', { biomass: 7, composite: 1 }, 720, { kg: 1750, liftN: 6_000_000, thrustN: 200_000, exhaustKms: 4.8, burns: 'biomass' }, { tech: 'B_MATERIALS' }),
  S('o_siphon', 'drive', B, 'Yörünge sifonu', { biomass: 2 }, 200, { kg: 200, liftN: 0, thrustN: 120_000, exhaustKms: 4.8, burns: 'biomass' }),
  S('o_fat', 'power', B, 'Elektrik organı', { biomass: 2 }, 90, { kg: 160, wh: 9000 }),
  S('o_fat_l', 'power', B, 'Büyük elektrik organı', { biomass: 6, carbon: 1 }, 230, { kg: 560, wh: 36_000 }, { tech: 'C_ORBIT' }),
  S('o_leaf', 'power', B, 'Yaprak yelken', { biomass: 3 }, 180, { kg: 190, wh: 6000, sunW: 380 }, { tech: 'A_BIOMASS' }),
  S('o_chemo', 'power', B, 'Kemosentez bezi', { biomass: 4, nuclearFuel: 1 }, 260, { kg: 460, wh: 7000, coreW: 700 }, { tech: 'B_RARE' }),
  S('o_sac_s', 'tank', B, 'Kapsül kesesi (12 t)', { biomass: 1 }, 70, { kg: 280, propKg: 12_000 }),
  S('o_sac', 'tank', B, 'İtici kesesi (40 t)', { biomass: 3 }, 120, { kg: 780, propKg: 40_000 }),
  S('o_sac_l', 'tank', B, 'Büyük itici kesesi (100 t)', { biomass: 6, carbon: 1 }, 240, { kg: 1750, propKg: 100_000 }),
  S('o_stage', 'tank', B, 'Kalkış karnı (100 t, yörüngede kopar)', { biomass: 9, silicate: 1, carbon: 1 }, 600, { kg: 2620, propKg: 100_000, liftN: 2_800_000, exhaustKms: 4.7, boost: true }, { extra: true, tech: 'A_BIOMASS' }),
  S('o_stage_l', 'tank', B, 'Büyük kalkış karnı (160 t, yörüngede kopar)', { biomass: 14, silicate: 2, carbon: 1 }, 900, { kg: 4100, propKg: 160_000, liftN: 4_600_000, exhaustKms: 4.7, boost: true }, { extra: true, tech: 'A_BIOMASS' }),
  S('o_pouch', 'tank', B, 'Yük kesesi (5 t)', { biomass: 2 }, 100, { kg: 420, cargoKg: 5000 }),
  S('o_eyes', 'sensor', B, 'Sinir düğümü ve gözler', { biomass: 1, components: 1 }, 80, { kg: 80, useW: 3 }, { sight: 0 }),
  S('o_keen', 'sensor', B, 'Kristal dev göz', { biomass: 2, ceramic: 1 }, 150, { kg: 240, useW: 16 }, { sight: 1, tech: 'C_OPTICS' }),
  S('o_char', 'protect', B, 'Kömürleşen deri', { biomass: 3, carbon: 1 }, 120, { kg: 720, shield: true }),
  S('o_veil', 'protect', B, 'Süzülme zarı', { biomass: 2 }, 70, { kg: 170, chuteM2: 1500 }, { extra: true }),
  S('o_limbs', 'drive', B, 'İniş uzuvları', { biomass: 2 }, 90, { kg: 300, legsKg: 60_000 }, { extra: true }),
  S('o_bladder', 'drive', B, 'Yüzme kesesi', { biomass: 2 }, 90, { kg: 300, legsKg: 45_000, floats: true }, { extra: true }),
  S('o_grip', 'drive', B, 'Tutunma kökü', { biomass: 2 }, 100, { kg: 170, anchorN: 50_000 }, { extra: true, tech: 'C_ASTEROID' }),
  S('o_feel', 'sensor', B, 'Yankı duyargası ve numune iğnesi', { biomass: 1, components: 1 }, 130, { kg: 130, scanW: 120 }, { extra: true, tech: 'C_ASTEROID' }),
  S('o_borer', 'sensor', B, 'Asitli kemirgen kök ve süzgeç', { biomass: 3, silicate: 1 }, 290, { kg: 430, drill: { kgH: 340, useW: 330 } }, { extra: true, tech: 'C_ASTEROID' }),
  S('o_gut', 'life', B, 'Kapalı besin döngüsü', { biomass: 2 }, 120, { kg: 300, days: 150 }),
  // KOLONİ-1.1: what the loop lives on is weighed (9,6 kg a day); the tendon throws 12 t in all, so its spore takes stores for a shorter life.
  S('o_gut_s', 'life', B, 'Küçük besin kesesi (60 gün)', { biomass: 1 }, 70, { kg: 130, days: 60 }),
  S('o_nest', 'life', B, 'Mürettebat yuvası (2 kişi)', { biomass: 5, carbon: 1 }, 420, { kg: 1700, crew: 2, days: 45, useW: 260 }, { tech: 'A_EXOBIO' }),
  S('o_ark', 'hull', B, 'Göç gövdesi', { biomass: 12, carbon: 3 }, 980, { kg: 3000, ratedKg: 760_000, maxG: 60, areaM2: 5, sealed: true }, { tech: 'A_EXOBIO' }),
  S('o_stage_h', 'tank', B, 'Ağır kalkış karnı (480 t, yörüngede kopar)', { biomass: 38, silicate: 5, carbon: 3 }, 2000, { kg: 11_000, propKg: 480_000, liftN: 14_000_000, exhaustKms: 4.7, boost: true }, { extra: true, tech: 'A_BIOMASS' }),
  S('o_brood', 'life', B, 'Yolcu yuvası (8 kişi)', { biomass: 7, carbon: 1 }, 480, { kg: 2000, seats: 8, days: 200, useW: 300 }, { tech: 'A_EXOBIO' }),
  S('o_frond', 'power', B, 'Dev yaprak yelken (gezegenler arası)', { biomass: 7, carbon: 1 }, 430, { kg: 460, wh: 12_000, sunW: 1700 }, { tech: 'A_BIOMASS' }),
  S('o_seedkit', 'tank', B, 'Habitat tohumu (8 kişilik kapalı yuva)', { biomass: 8, carbon: 2, components: 1 }, 1050, { kg: 1900, camp: { lo: 150, hi: 400, mbar: 3000, kind: 'home', beds: 8, baseW: 160, perW: 70, sunW: 6200, wh: 32_000, roomT: 80, larderD: 200, loop: 800, garden: 450, hands: 20, work: 1400, drill: { kgH: 340, useW: 330 } } }, { extra: true, tech: 'A_EXOBIO' }),
  S('o_rootkit', 'tank', B, 'Kendi başına kök salan karakol tohumu', { biomass: 7, silicate: 1, components: 1 }, 820, { kg: 1500, camp: { lo: 100, hi: 450, mbar: 10_000, kind: 'post', beds: 0, baseW: 70, perW: 0, sunW: 1500, wh: 12_000, roomT: 45, larderD: 0, loop: 0, garden: 0, hands: 12, work: 420, drill: { kgH: 340, useW: 330 }, auto: true } }, { extra: true, tech: 'C_ASTEROID' }),
];

/** Where a further module may be fixed (pieces.ts reads it into its own table). */
export const SPACE_WORK: Readonly<Record<string, { slot: 'tank' | 'sensor' | 'protect' | 'drive' | 'power'; on: readonly MountSpot[] }>> = Object.fromEntries(
  ([
    [['s_tank_s', 's_tank', 's_tank_l', 'o_sac_s', 'o_sac', 'o_sac_l', 'o_stage', 's_stage', 'o_stage_l', 's_stage_l', 'o_stage_h', 's_stage_h'], 'tank', ['belly', 'top', 'side']],
    [['s_bay', 'o_pouch', 's_homekit', 's_postkit', 'o_seedkit', 'o_rootkit'], 'tank', ['top', 'belly', 'side']],
    [['s_eye', 's_scope', 'o_eyes', 'o_keen'], 'sensor', ['top', 'nose']],
    [['s_chute', 'o_veil'], 'protect', ['top', 'nose']],
    [['s_shield', 's_plate', 'o_char'], 'protect', ['nose']],
    [['s_legs', 's_floats', 'o_limbs', 'o_bladder'], 'drive', ['tail']],
    [['s_anchor', 'o_grip'], 'drive', ['belly', 'tail']],
    [['s_scan', 'o_feel', 's_drill', 'o_borer'], 'sensor', ['belly', 'nose']],
    [['s_cells', 's_bank', 's_solar', 's_solar_d', 's_array', 's_core', 'o_fat', 'o_fat_l', 'o_leaf', 'o_frond', 'o_chemo'], 'power', ['side', 'top']],
  ] as const).flatMap(([ids, slot, on]) => ids.map((id) => [id, { slot, on }])),
);
/** Natural mount and size of a module (permille of the body, x forward, y up); null: built into the body. */
export function spaceMount(part: string | undefined): Box | null {
  switch (part) {
    case 's_tank_s':
    case 'o_sac_s':
      return { x: -150, y: -90, w: 300, h: 200 };
    case 's_tank':
    case 'o_sac':
      return { x: -130, y: -140, w: 440, h: 300 };
    case 's_tank_l':
    case 'o_sac_l':
    case 'o_stage':
    case 's_stage':
    case 'o_stage_l':
    case 's_stage_l':
    case 'o_stage_h':
    case 's_stage_h':
      return { x: -110, y: -190, w: 600, h: 400 };
    case 's_bay':
    case 'o_pouch':
    case 's_homekit':
    case 's_postkit':
    case 'o_seedkit':
    case 'o_rootkit':
      return { x: -200, y: 1000, w: 300, h: 360 };
    case 's_eye':
    case 'o_eyes':
      return { x: 290, y: 930, w: 110, h: 260 };
    case 's_scope':
    case 'o_keen':
      return { x: 290, y: 990, w: 170, h: 380 };
    case 's_shield':
    case 's_plate':
    case 'o_char':
      return { x: 530, y: 400, w: 70, h: 900 };
    case 's_chute':
    case 'o_veil':
      return { x: 120, y: 900, w: 130, h: 200 };
    case 's_legs':
    case 's_floats':
    case 'o_limbs':
    case 'o_bladder':
      return { x: -560, y: 400, w: 130, h: 1500 };
    case 's_anchor':
    case 'o_grip':
      return { x: -330, y: -90, w: 130, h: 280 };
    case 's_scan':
    case 'o_feel':
      return { x: 230, y: -60, w: 90, h: 220 };
    case 's_drill':
    case 'o_borer':
      return { x: 330, y: -90, w: 120, h: 380 };
    case 's_bank':
    case 'o_fat_l':
      return { x: 60, y: 400, w: 170, h: 420 };
    case 's_cells':
    case 's_core':
    case 'o_fat':
    case 'o_chemo':
      return { x: 60, y: 400, w: 140, h: 240 };
    case 's_array':
    case 'o_frond':
      return { x: 40, y: 400, w: 330, h: 900 };
    case 's_solar':
    case 's_solar_d':
    case 'o_leaf':
      return { x: 60, y: 400, w: 210, h: 700 };
    default:
      return null;
  }
}
/** Upper and lower edge of a spacecraft's body along it. */
export function spaceSkin(hull: string | undefined, u: number): { lo: number; hi: number } | null {
  if (!hull || !SPACE_HULLS.has(hull)) return null;
  // A cylinder that closes over its front fifth.
  const k = u > 300 ? Math.round(1000 * Math.sqrt(Math.max(0, 1 - ((u - 300) / 210) ** 2))) : 1000;
  return { lo: Math.round(400 - (400 * k) / 1000), hi: Math.round(400 + (400 * k) / 1000) };
}
const SPACE_HULLS: ReadonlySet<string> = new Set(SPACE_PARTS.filter((p) => p.slot === 'hull').map((p) => p.id));
