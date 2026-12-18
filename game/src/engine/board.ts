import type { GroupDef, GroupId, SpaceDef, SpaceKind } from './types';

// Board and industry data, copied from the design spec.
// 36 spaces, nine per side, clockwise from the bottom-right corner.

export const START_CASH = 1500;
export const WAGE = 200;
export const BAIL = 50;
export const SALES_TAX = 100;
export const CARBON_BASE = 50;
export const CARBON_PER_PLANT = 10;
export const MIN_BID = 10;
export const MORTGAGE_RATE = 0.5;
export const UNMORTGAGE_RATE = 0.55;
export const NETWORK_RENT = [25, 50, 100, 200];
export const UTILITY_MULT = [5, 12];
export const UTILITY_DIVIDEND = 15;
export const NETWORK_DIVIDEND = 5; // × n²
/** Rent multiplier by plant level 0–5. Marginal rent rises to plant 3, then falls. */
export const CAP_MULT = [1, 3, 8, 18, 24, 30];
/** Market-dividend capacity factor by plant level 0–5 (diminishing returns). */
export const CAP_DIV = [1, 1.8, 2.5, 3.1, 3.6, 4.0];
/** Dividend scale K in c × K × (π − 1) × Q(π) × capDiv. */
export const DIVIDEND_K = 3;
/** Maintenance per plant, as a share of plant cost, paid at payday. */
export const MAINTENANCE_RATE = 0.1;
export const MAX_LEVEL = 5;

type Row = [name: string, kind: SpaceKind, group?: GroupId, price?: number, rent?: number];

const ROWS: Row[] = [
  ['Opening Bell', 'start'],
  ['Taco Truck', 'property', 'street', 60, 4],
  ['Policy Desk', 'policy'],
  ['Noodle Cart', 'property', 'street', 60, 6],
  ['Sales Tax', 'salesTax'],
  ['Freight Rail', 'network', undefined, 200],
  ['Bean Bar', 'property', 'coffee', 100, 6],
  ['Espresso Lab', 'property', 'coffee', 100, 6],
  ['Bakery Loft', 'property', 'coffee', 120, 8],
  ['Antitrust Court', 'court'],
  ['Corner Grocer', 'property', 'fresh', 140, 10],
  ['Power Grid', 'utility', undefined, 150],
  ['Farmers Market', 'property', 'fresh', 140, 10],
  ['MegaMart', 'property', 'fresh', 160, 12],
  ['Fiber Network', 'network', undefined, 200],
  ['Walk-in Clinic', 'property', 'health', 180, 14],
  ['Pharmacy', 'property', 'health', 180, 14],
  ['BioLab', 'property', 'health', 200, 16],
  ['Public Park', 'park'],
  ['Arcade', 'property', 'fun', 220, 18],
  ['Market Shock', 'shock'],
  ['Cinema', 'property', 'fun', 220, 18],
  ['Concert Arena', 'property', 'fun', 240, 20],
  ['Cargo Port', 'network', undefined, 200],
  ['App Studio', 'property', 'tech', 260, 22],
  ['Chip Fab', 'property', 'tech', 260, 22],
  ['Cloud Campus', 'property', 'tech', 280, 24],
  ['Regulator Raid', 'raid'],
  ['Watch Atelier', 'property', 'luxury', 300, 26],
  ['Water Authority', 'utility', undefined, 150],
  ['Yacht Club', 'property', 'luxury', 320, 28],
  ['Market Shock', 'shock'],
  ['Air Hub', 'network', undefined, 200],
  ['Penthouse Tower', 'property', 'luxury', 350, 35],
  ['Carbon Tax', 'carbonTax'],
  ['Policy Desk', 'policy'],
];

export const SPACES: SpaceDef[] = ROWS.map(([name, kind, group, price, rent], index) => {
  const s: SpaceDef = { index, name, kind };
  if (group) s.group = group;
  if (price !== undefined) s.price = price;
  if (rent !== undefined) s.rent = rent;
  return s;
});

export const BOARD_SIZE = SPACES.length;
export const COURT_INDEX = 9;

const membersOf = (g: GroupId) => SPACES.filter((s) => s.group === g).map((s) => s.index);

const group = (
  id: GroupId,
  name: string,
  color: string,
  plantCost: number,
  piM: number,
  good: GroupDef['good'],
  story: string,
  polluting = false,
): GroupDef => ({
  id,
  name,
  color,
  plantCost,
  piM,
  piMax: Math.round((2 * piM - 1) * 100) / 100,
  members: membersOf(id),
  good,
  story,
  polluting,
});

export const GROUPS: Record<GroupId, GroupDef> = {
  street: group('street', 'Street Eats', '#e9893a', 50, 1.35, 'inferior', 'Lots of substitutes, and demand rises when incomes fall.'),
  coffee: group('coffee', 'Coffee Row', '#b07a4a', 50, 1.5, 'habit', 'A habit good: unit-elastic at the competitive price.'),
  fresh: group('fresh', 'Fresh Market', '#7cc74a', 100, 1.8, 'necessity', 'Groceries are a necessity, so demand is inelastic.'),
  health: group('health', 'Health Hub', '#3fc7c0', 100, 2.1, 'essential', 'Few substitutes for medicine: the most inelastic market.'),
  fun: group('fun', 'Fun District', '#e24fa0', 150, 1.4, 'discretionary', 'Discretionary spending with strong complements.'),
  tech: group('tech', 'Tech Park', '#4f7cff', 150, 1.7, 'lock-in', 'Switching costs lock customers in; the fab pollutes.', true),
  luxury: group('luxury', 'Luxury Row', '#d9b45a', 200, 1.25, 'luxury', 'Luxury goods: very elastic, and demand swings with income.'),
};

export const GROUP_IDS = Object.keys(GROUPS) as GroupId[];
export const NETWORKS = SPACES.filter((s) => s.kind === 'network').map((s) => s.index);
export const UTILITIES = SPACES.filter((s) => s.kind === 'utility').map((s) => s.index);
export const OWNABLE = SPACES.filter((s) => s.price !== undefined).map((s) => s.index);

export const isOwnable = (i: number) => SPACES[i]?.price !== undefined;
