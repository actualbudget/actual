import { MAX_SAFE_NUMBER } from '@actual-app/core/shared/util';
import type {
  MonteCarloAllocationPreset,
  MonteCarloContributionMeta,
  MonteCarloIncomeStreamMeta,
  MonteCarloInvestmentPhaseMeta,
  MonteCarloInvestmentTransition,
  MonteCarloLumpSumMeta,
  MonteCarloPotMeta,
  MonteCarloReturnModel,
  MonteCarloSpendingPhaseMeta,
  MonteCarloTaxBandMeta,
  MonteCarloTaxModel,
  MonteCarloWidget,
  MonteCarloWithdrawalRuleMeta,
  MonteCarloWithdrawalRuleType,
  MonteCarloWithdrawalStrategy,
} from '@actual-app/core/types/models';
import type { TFunction } from 'i18next';

import { HISTORICAL_ANNUAL_RETURNS } from './monteCarloHistoricalReturns';
import type { HistoricalAnnualReturn } from './monteCarloHistoricalReturns';

// Illustrative nominal annual return assumptions for the allocation presets.
// These are deliberately easy to tweak; they only auto-fill the mean/stdDev
// inputs in the UI - the simulation itself reads just the numeric values.
export const ALLOCATION_PRESETS: Record<
  Exclude<MonteCarloAllocationPreset, 'custom' | 'custom-mix'>,
  { mean: number; stdDev: number }
> = {
  'equity-100': { mean: 0.07, stdDev: 0.15 },
  'equity-80': { mean: 0.065, stdDev: 0.12 },
  'equity-60': { mean: 0.06, stdDev: 0.1 },
  'equity-40': { mean: 0.05, stdDev: 0.075 },
  cash: { mean: 0.03, stdDev: 0.015 },
};

/** Relative shares of each asset class in a pot's portfolio */
export type MonteCarloAssetWeights = {
  stocks: number;
  bonds: number;
  cash: number;
};

// Asset mix behind each preset, used by the historical return models to
// blend the stocks/bonds/cash series into a single yearly return per pot
const PRESET_ASSET_WEIGHTS: Record<
  Exclude<MonteCarloAllocationPreset, 'custom' | 'custom-mix'>,
  MonteCarloAssetWeights
> = {
  'equity-100': { stocks: 1, bonds: 0, cash: 0 },
  'equity-80': { stocks: 0.8, bonds: 0.2, cash: 0 },
  'equity-60': { stocks: 0.6, bonds: 0.4, cash: 0 },
  'equity-40': { stocks: 0.4, bonds: 0.6, cash: 0 },
  cash: { stocks: 0, bonds: 0, cash: 1 },
};

/**
 * The asset mix that drives a pot's returns under the historical models:
 * the preset's fixed mix, or the pot's own shares for 'custom-mix'.
 * Null when the pot has no usable mix - 'custom' pots, or a custom mix
 * whose shares don't total 100% - and falls back to normal draws from
 * its manual return/volatility.
 */
export function getPotAssetWeights(
  pot: Pick<
    MonteCarloPot,
    | 'allocationPreset'
    | 'allocationStocks'
    | 'allocationBonds'
    | 'allocationCash'
  >,
): MonteCarloAssetWeights | null {
  if (pot.allocationPreset === 'custom') {
    return null;
  }
  if (pot.allocationPreset === 'custom-mix') {
    const sanitize = (share: number) =>
      Number.isFinite(share) && share > 0 ? share : 0;
    const stocks = sanitize(pot.allocationStocks);
    const bonds = sanitize(pot.allocationBonds);
    const cash = sanitize(pot.allocationCash);
    const total = stocks + bonds + cash;
    // Only a complete mix is usable; the tolerance absorbs float dust
    // like 0.7 + 0.3 = 0.9999999999999999
    if (Math.abs(total - 1) >= 1e-9) {
      return null;
    }
    // Divide the dust out so the returned weights sum to exactly 1
    return { stocks: stocks / total, bonds: bonds / total, cash: cash / total };
  }
  return PRESET_ASSET_WEIGHTS[pot.allocationPreset];
}

const historicalPresetStatsCache = new Map<
  Exclude<MonteCarloAllocationPreset, 'custom' | 'custom-mix'>,
  { mean: number; stdDev: number }
>();

/**
 * The measured mean and volatility (sample standard deviation) of an
 * asset mix's blended historical series - what a pot with that mix
 * actually experiences under the historical return models. The
 * `history` parameter exists for tests.
 */
export function getHistoricalMixStats(
  weights: MonteCarloAssetWeights,
  history: HistoricalAnnualReturn[] = HISTORICAL_ANNUAL_RETURNS,
): { mean: number; stdDev: number } {
  const blended = history.map(
    year =>
      weights.stocks * year.stocks +
      weights.bonds * year.bonds +
      weights.cash * year.cash,
  );
  const mean = blended.reduce((sum, value) => sum + value, 0) / blended.length;
  const variance =
    blended.length > 1
      ? blended.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
        (blended.length - 1)
      : 0;
  return { mean, stdDev: Math.sqrt(variance) };
}

/**
 * `getHistoricalMixStats` for a preset's fixed mix; calls with the
 * default dataset are cached.
 */
export function getHistoricalPresetStats(
  preset: Exclude<MonteCarloAllocationPreset, 'custom' | 'custom-mix'>,
  history: HistoricalAnnualReturn[] = HISTORICAL_ANNUAL_RETURNS,
): { mean: number; stdDev: number } {
  const isDefaultHistory = history === HISTORICAL_ANNUAL_RETURNS;
  if (isDefaultHistory) {
    const cached = historicalPresetStatsCache.get(preset);
    if (cached != null) {
      return cached;
    }
  }

  const stats = getHistoricalMixStats(PRESET_ASSET_WEIGHTS[preset], history);
  if (isDefaultHistory) {
    historicalPresetStatsCache.set(preset, stats);
  }
  return stats;
}

/**
 * The sum of a custom mix's shares as entered (invalid or negative shares
 * count as 0), for the editor's "must total 100%" check
 */
export function getMixShareTotal(
  fields: Pick<
    MonteCarloInvestmentFields,
    'allocationStocks' | 'allocationBonds' | 'allocationCash'
  >,
): number {
  const sanitize = (share: number) =>
    Number.isFinite(share) && share > 0 ? share : 0;
  return (
    sanitize(fields.allocationStocks) +
    sanitize(fields.allocationBonds) +
    sanitize(fields.allocationCash)
  );
}

/** True for a custom mix whose shares don't total 100% (float dust allowed) */
export function isMixIncomplete(
  fields: Pick<
    MonteCarloInvestmentFields,
    | 'allocationPreset'
    | 'allocationStocks'
    | 'allocationBonds'
    | 'allocationCash'
  >,
): boolean {
  return (
    fields.allocationPreset === 'custom-mix' &&
    Math.abs(getMixShareTotal(fields) - 1) >= 1e-9
  );
}

/**
 * The field changes the editor applies when an allocation is picked: a
 * preset fills in its illustrative return and volatility, a custom mix is
 * seeded with the shares of the mix being left, and Custom keeps the
 * typed numbers
 */
export function getAllocationChange(
  preset: MonteCarloAllocationPreset,
  current: MonteCarloInvestmentFields,
): Partial<MonteCarloInvestmentFields> {
  if (preset === 'custom') {
    return { allocationPreset: preset };
  }
  if (preset === 'custom-mix') {
    const presetWeights =
      current.allocationPreset !== 'custom-mix'
        ? getPotAssetWeights(current)
        : null;
    return {
      allocationPreset: preset,
      ...(presetWeights != null && {
        allocationStocks: presetWeights.stocks,
        allocationBonds: presetWeights.bonds,
        allocationCash: presetWeights.cash,
      }),
    };
  }
  return {
    allocationPreset: preset,
    expectedReturnMean: ALLOCATION_PRESETS[preset].mean,
    returnStdDev: ALLOCATION_PRESETS[preset].stdDev,
  };
}

/** What a pot is invested in, and what it costs, in one simulated year */
export type MonteCarloPotInvestment = {
  /** Asset mix for the historical models; null = normal draws */
  weights: MonteCarloAssetWeights | null;
  mean: number;
  stdDev: number;
  feeRate: number;
  feeFixed: number;
  feeAdjusts: boolean;
};

function getInvestment(
  fields: MonteCarloInvestmentFields,
): MonteCarloPotInvestment {
  return {
    weights: getPotAssetWeights(fields),
    mean: fields.expectedReturnMean,
    stdDev: Math.max(0, fields.returnStdDev),
    feeRate: clamp(fields.annualFeeRate ?? 0, 0, MAX_ANNUAL_FEE_RATE),
    feeFixed: clamp(fields.annualFeeFixed ?? 0, 0, MAX_AMOUNT),
    feeAdjusts: fields.feeAdjustsWithInflation ?? false,
  };
}

function lerp(from: number, to: number, fraction: number) {
  return from + (to - from) * fraction;
}

// A straight-line blend between two investments. The mix only glides
// when both ends have one; a glide to or from a hand-typed pot falls back
// to normal draws around the blended return and volatility
function lerpInvestment(
  from: MonteCarloPotInvestment,
  to: MonteCarloPotInvestment,
  fraction: number,
): MonteCarloPotInvestment {
  return {
    weights:
      from.weights != null && to.weights != null
        ? {
            stocks: lerp(from.weights.stocks, to.weights.stocks, fraction),
            bonds: lerp(from.weights.bonds, to.weights.bonds, fraction),
            cash: lerp(from.weights.cash, to.weights.cash, fraction),
          }
        : null,
    mean: lerp(from.mean, to.mean, fraction),
    stdDev: lerp(from.stdDev, to.stdDev, fraction),
    feeRate: lerp(from.feeRate, to.feeRate, fraction),
    feeFixed: lerp(from.feeFixed, to.feeFixed, fraction),
    feeAdjusts: from.feeAdjusts,
  };
}

/**
 * The pot's investment phases that still lie ahead, sorted by age.
 * Phases already reached (from-age at or below the current age) are not
 * ahead; the latest of them is the pot's starting point instead
 */
export function resolveInvestmentPhases(
  pot: Pick<MonteCarloPot, 'investmentPhases'>,
  currentAge: number,
): MonteCarloInvestmentPhase[] {
  return pot.investmentPhases
    .filter(
      phase => Number.isFinite(phase.fromAge) && phase.fromAge > currentAge,
    )
    .sort((phaseA, phaseB) => phaseA.fromAge - phaseB.fromAge);
}

/**
 * What a pot is invested in at a given age. The pot's own fields apply
 * from the current age (or the latest phase the user has already passed),
 * each later phase takes over at its from-age, and a 'gradual' phase is
 * approached in a straight line from the previous phase's start age so it
 * is fully in place at its own from-age. The engine builds its per-year
 * tables from this and the run detail reads it directly, so the two
 * can't disagree
 */
export function getPotInvestmentAtAge(
  pot: MonteCarloPot,
  currentAge: number,
  age: number,
): MonteCarloPotInvestment {
  const reached = pot.investmentPhases
    .filter(
      phase => Number.isFinite(phase.fromAge) && phase.fromAge <= currentAge,
    )
    .sort((phaseA, phaseB) => phaseA.fromAge - phaseB.fromAge);
  const base: MonteCarloInvestmentFields =
    reached.length > 0 ? reached[reached.length - 1] : pot;
  const phases = resolveInvestmentPhases(pot, currentAge);

  let activeIndex = -1;
  for (let index = 0; index < phases.length; index++) {
    if (phases[index].fromAge <= age) {
      activeIndex = index;
    } else {
      break;
    }
  }
  const active = getInvestment(activeIndex < 0 ? base : phases[activeIndex]);
  const activeStart =
    activeIndex < 0 ? currentAge : phases[activeIndex].fromAge;
  const next = phases[activeIndex + 1];
  if (
    next == null ||
    next.transition !== 'gradual' ||
    next.fromAge <= activeStart
  ) {
    return active;
  }
  const fraction = clamp(
    (age - activeStart) / (next.fromAge - activeStart),
    0,
    1,
  );
  return lerpInvestment(active, getInvestment(next), fraction);
}

/**
 * Money inputs above this are clamped (1e14 minor units = 1 trillion major
 * units); keeps even heavily compounded results within the range the
 * app's formatter accepts
 */
export const MAX_AMOUNT = 100_000_000_000_000;

/**
 * Whether an amount is floating-point noise rather than money. The same
 * configured figures reach a comparison by different arithmetic routes -
 * inflated, taxed, split across pots - and can disagree in their last
 * bits, so income that covers the year's spending to the penny can come
 * out a ten-billionth of a cent short. Anything within a millionth of a
 * minor unit (or a trillionth of the amount it is measured against, for
 * very large plans) counts as nothing
 */
function isNegligibleAmount(amount: number, scale: number) {
  return amount <= Math.max(1e-6, scale * 1e-12);
}

/**
 * The largest integer amount loot-core's safeNumber will format (tighter
 * than MAX_SAFE_INTEGER so display division stays exact). Chart axes must
 * clamp synthesized tick values to this before formatting.
 */
export const MAX_FORMATTABLE_AMOUNT = MAX_SAFE_NUMBER;

export const MIN_SIMULATION_COUNT = 1000;
export const MAX_SIMULATION_COUNT = 10000;
// The block bootstrap model's average run of consecutive historical years.
// 10 gives each year a 90% chance of continuing to the next, a common
// choice for annual market data; 1 never continues (the shuffled model)
export const MIN_HISTORICAL_BLOCK_LENGTH = 1;
export const MAX_HISTORICAL_BLOCK_LENGTH = 30;
export const DEFAULT_HISTORICAL_BLOCK_LENGTH = 10;
export const MIN_HORIZON_YEARS = 1;
export const MAX_HORIZON_YEARS = 100;

// Upper bounds shared by the engine's input clamps and the UI's inputs,
// so validation and simulation can't drift apart
export const MAX_WITHDRAWAL_TAX_RATE = 0.75;
export const MAX_TAX_BAND_RATE = 0.99;
export const MAX_ANNUAL_FEE_RATE = 0.1;

// Fixed PRNG seed so identical inputs always produce identical results -
// keeps the headline numbers stable across re-renders and tests exact.
const DEFAULT_SIMULATION_SEED = 1234;

/** One phase of the planned spending path */
export type MonteCarloSpendingPhase = {
  id: string;
  name: string;
  /** Age the phase begins (inclusive); null = starts immediately */
  fromAge: number | null;
  /** Yearly spending in minor units, in today's money */
  annualWithdrawal: number;
};

export function createMonteCarloSpendingPhase(
  id: string,
  fromAge: number | null = null,
): MonteCarloSpendingPhase {
  return {
    id,
    name: '',
    fromAge,
    annualWithdrawal: 2_000_000, // 20,000.00 in minor units
  };
}

/**
 * Phases ordered by starting age (no-age phase first) - the order the
 * engine resolves them in, shared with the UI so they can't disagree
 */
export function sortMonteCarloSpendingPhases(
  phases: MonteCarloSpendingPhase[],
): MonteCarloSpendingPhase[] {
  return [...phases].sort(
    (phaseA, phaseB) =>
      (phaseA.fromAge ?? -Infinity) - (phaseB.fromAge ?? -Infinity),
  );
}

/**
 * The phases the engine actually runs: sorted by starting age, with a
 * default phase standing in when none are configured. Resolve once and
 * pass the result to getActiveSpendingPhase.
 */
export function resolveSpendingPhases(
  phases: MonteCarloSpendingPhase[],
): MonteCarloSpendingPhase[] {
  return phases.length
    ? sortMonteCarloSpendingPhases(phases)
    : [createMonteCarloSpendingPhase('phase-1')];
}

/**
 * The phase active at the given age from a resolved (sorted) list: the
 * last phase that has started, or the earliest phase before any has.
 * The engine's planned-spending schedule and the cashflow chart's phase
 * attribution both resolve through here so they can't disagree.
 */
export function getActiveSpendingPhase(
  resolvedPhases: MonteCarloSpendingPhase[],
  age: number,
): MonteCarloSpendingPhase {
  let active = resolvedPhases[0];
  for (const phase of resolvedPhases) {
    if (phase.fromAge == null || phase.fromAge <= age) {
      active = phase;
    } else {
      break;
    }
  }
  return active;
}

/** One recurring yearly contribution into a pot over an age window */
export type MonteCarloContribution = {
  id: string;
  name: string;
  /** The pot the contribution is paid into */
  potId: string;
  /** Age the contribution starts (inclusive); null = starts now */
  fromAge: number | null;
  /** Age the contribution stops (inclusive); null = end of plan */
  toAge: number | null;
  /** Yearly amount in minor units, in today's money */
  annualAmount: number;
  /** Whether the amount rises with inflation */
  adjustsWithInflation: boolean;
  /**
   * Income stream the contribution is paid out of - capped at what that
   * stream pays in the year; null = money from outside the plan
   */
  sourceIncomeStreamId: string | null;
  /**
   * Whether an income-sourced contribution comes out of the stream's
   * gross before its tax is worked out (salary sacrifice)
   */
  beforeTax: boolean;
};

export function createMonteCarloContribution(
  id: string,
  potId: string,
): MonteCarloContribution {
  return {
    id,
    name: '',
    potId,
    fromAge: null,
    toAge: null,
    annualAmount: 1_000_000, // 10,000.00 in minor units
    adjustsWithInflation: true,
    sourceIncomeStreamId: null,
    beforeTax: false,
  };
}

/**
 * One recurring yearly income received without drawing on the pots
 * (state pension, annuity, rental, part-time work) over an age window.
 * Net of its tax it pays for the year's spending first; the pots fund
 * the rest.
 */
export type MonteCarloIncomeStream = {
  id: string;
  name: string;
  /** Age the income starts (inclusive); null = starts now */
  fromAge: number | null;
  /** Age the income stops (inclusive); null = end of plan */
  toAge: number | null;
  /** Yearly gross amount in minor units, in today's money */
  annualAmount: number;
  /** Whether the amount rises with inflation */
  adjustsWithInflation: boolean;
  /** Flat tax model: effective tax rate on the income (decimal fraction) */
  taxRate: number;
  /** Bands tax model: share of the income that counts as taxable */
  taxableFraction: number;
};

export function createMonteCarloIncomeStream(
  id: string,
): MonteCarloIncomeStream {
  return {
    id,
    name: '',
    fromAge: null,
    toAge: null,
    annualAmount: 1_000_000, // 10,000.00 in minor units
    adjustsWithInflation: true,
    taxRate: 0,
    taxableFraction: 1,
  };
}

/**
 * One single withdrawal taken at an age on top of that year's spending -
 * a house deposit, a car, a pension's tax-free lump sum. The amount is
 * what you receive, net of tax, and the lump sum carries its own tax
 * treatment rather than the pot's, so a tax-free slice of a taxable
 * pension can be modelled. It is extra money the year must deliver: the
 * withdrawal rules and the minimum spending floor never touch it.
 */
export type MonteCarloLumpSum = {
  id: string;
  name: string;
  /** Age the money is taken; the year is age - currentAge + 1 */
  age: number;
  /** Net amount received in minor units, in today's money */
  amount: number;
  /** Whether the amount rises with inflation */
  adjustsWithInflation: boolean;
  /**
   * Pot drawn first (if accessible that year); the rest, or all of it
   * with null, follows the withdrawal order
   */
  sourcePotId: string | null;
  /** Flat tax model: effective tax rate on the lump sum (decimal fraction) */
  taxRate: number;
  /** Bands tax model: share of the lump sum that counts as taxable */
  taxableFraction: number;
};

export function createMonteCarloLumpSum(
  id: string,
  age: number,
): MonteCarloLumpSum {
  return {
    id,
    name: '',
    age,
    amount: 1_000_000, // 10,000.00 in minor units
    adjustsWithInflation: true,
    sourcePotId: null,
    // Untaxed until the user says otherwise: the one-offs people reach
    // for first (pension tax-free cash, ISA money, savings) carry no tax
    taxRate: 0,
    taxableFraction: 0,
  };
}

/** One invested pot with its own balance and return assumptions */
/** The fields that describe what a pot is invested in and what it costs */
export type MonteCarloInvestmentFields = Pick<
  MonteCarloPot,
  | 'allocationPreset'
  | 'allocationStocks'
  | 'allocationBonds'
  | 'allocationCash'
  | 'expectedReturnMean'
  | 'returnStdDev'
  | 'annualFeeFixed'
  | 'feeAdjustsWithInflation'
  | 'annualFeeRate'
>;

/**
 * A change to a pot's investment from a given age. The pot's own
 * investment fields apply until its first phase begins; see
 * getPotInvestmentAtAge for how phases and gradual transitions resolve
 */
export type MonteCarloInvestmentPhase = MonteCarloInvestmentFields & {
  id: string;
  /** Age the phase takes effect (inclusive) */
  fromAge: number;
  transition: MonteCarloInvestmentTransition;
};

export type MonteCarloPot = {
  id: string;
  name: string;
  startingBalance: number; // integer minor units (cents)
  allocationPreset: MonteCarloAllocationPreset;
  /**
   * Asset shares for the 'custom-mix' allocation, as decimal fractions.
   * Relative shares - normalized to sum to 1 by getPotAssetWeights
   */
  allocationStocks: number;
  allocationBonds: number;
  allocationCash: number;
  expectedReturnMean: number; // decimal fraction
  returnStdDev: number; // decimal fraction
  /** Age from which the pot can fund withdrawals; null = immediately */
  accessAge: number | null;
  /**
   * Account whose live balance supplies the starting balance (resolved by
   * the UI before the simulation runs); null = manually entered balance
   */
  accountId: string | null;
  /** Flat tax model: effective tax rate on withdrawals (decimal fraction) */
  withdrawalTaxRate: number;
  /** Bands tax model: share of a withdrawal counted as taxable income */
  taxableFraction: number;
  /** Fixed yearly fee in minor units, today's money */
  annualFeeFixed: number;
  /** Whether the fixed fee rises with inflation */
  feeAdjustsWithInflation: boolean;
  /** Yearly fee as a fraction of the end-of-year balance */
  annualFeeRate: number;
  /**
   * The plan's surplus pot: income beyond the plan's spending is saved
   * into it each year, and it is drawn on before any other pot. At most one pot
   * is flagged; none = unspent money leaves the plan.
   */
  isSurplus: boolean;
  /** Later changes to the pot's investment, by age (any order) */
  investmentPhases: MonteCarloInvestmentPhase[];
};

function pickInvestmentFields(
  source: MonteCarloInvestmentFields,
): MonteCarloInvestmentFields {
  return {
    allocationPreset: source.allocationPreset,
    allocationStocks: source.allocationStocks,
    allocationBonds: source.allocationBonds,
    allocationCash: source.allocationCash,
    expectedReturnMean: source.expectedReturnMean,
    returnStdDev: source.returnStdDev,
    annualFeeFixed: source.annualFeeFixed,
    feeAdjustsWithInflation: source.feeAdjustsWithInflation,
    annualFeeRate: source.annualFeeRate,
  };
}

/**
 * A new phase that starts as a copy of `source` (the pot, or the phase
 * before it), so the user only changes what differs
 */
export function createMonteCarloInvestmentPhase(
  id: string,
  source: MonteCarloInvestmentFields,
  fromAge: number,
): MonteCarloInvestmentPhase {
  return {
    ...pickInvestmentFields(source),
    id,
    fromAge,
    transition: 'at-once',
  };
}

export function createMonteCarloPot(id: string): MonteCarloPot {
  return {
    id,
    name: '',
    startingBalance: 50_000_000, // 500,000.00 in minor units
    allocationPreset: 'equity-60',
    allocationStocks: PRESET_ASSET_WEIGHTS['equity-60'].stocks,
    allocationBonds: PRESET_ASSET_WEIGHTS['equity-60'].bonds,
    allocationCash: PRESET_ASSET_WEIGHTS['equity-60'].cash,
    expectedReturnMean: ALLOCATION_PRESETS['equity-60'].mean,
    returnStdDev: ALLOCATION_PRESETS['equity-60'].stdDev,
    accessAge: null,
    accountId: null,
    withdrawalTaxRate: 0,
    taxableFraction: 1,
    annualFeeFixed: 0,
    feeAdjustsWithInflation: false,
    annualFeeRate: 0,
    isSurplus: false,
    investmentPhases: [],
  };
}

/**
 * The pot that keeps a plan's unspent money: a cash pot starting empty,
 * immediately accessible, untaxed and fee-free
 */
export function createMonteCarloSurplusPot(id: string): MonteCarloPot {
  return {
    ...createMonteCarloPot(id),
    startingBalance: 0,
    allocationPreset: 'cash',
    allocationStocks: PRESET_ASSET_WEIGHTS.cash.stocks,
    allocationBonds: PRESET_ASSET_WEIGHTS.cash.bonds,
    allocationCash: PRESET_ASSET_WEIGHTS.cash.cash,
    expectedReturnMean: ALLOCATION_PRESETS.cash.mean,
    returnStdDev: ALLOCATION_PRESETS.cash.stdDev,
    // Already-taxed money: nothing to tax on the way out under either model
    withdrawalTaxRate: 0,
    taxableFraction: 0,
    isSurplus: true,
    investmentPhases: [],
  };
}

/**
 * How a pot is referred to in the UI: its name, or a fallback - "Surplus
 * cash" for the surplus pot, otherwise "Pot N" numbered among the
 * ordinary pots so the surplus pot doesn't shift the numbering
 */
export function getMonteCarloPotLabel(
  pots: MonteCarloPot[],
  potIndex: number,
  translate: TFunction,
): string {
  const pot = pots[potIndex];
  if (pot.name) {
    return pot.name;
  }
  if (pot.isSurplus) {
    return translate('Surplus cash');
  }
  const ordinal = pots
    .slice(0, potIndex + 1)
    .filter(other => !other.isSurplus).length;
  return translate('Pot {{number}}', { number: ordinal });
}

/** Label for the surplus pot, whether or not the plan currently has one */
export function getMonteCarloSurplusPotLabel(
  pots: MonteCarloPot[],
  translate: TFunction,
): string {
  const surplusPotIndex = pots.findIndex(pot => pot.isSurplus);
  return surplusPotIndex >= 0
    ? getMonteCarloPotLabel(pots, surplusPotIndex, translate)
    : translate('Surplus cash');
}

/** One tax band: annual taxable income from `from` upward taxed at `rate` */
export type MonteCarloTaxBand = {
  id: string;
  /** Threshold in minor units, in today's money */
  from: number;
  /** Decimal fraction (0.2 = 20%) */
  rate: number;
};

export function createMonteCarloTaxBand(
  id: string,
  from = 0,
): MonteCarloTaxBand {
  return { id, from, rate: 0 };
}

/**
 * The full set of simulation settings the user can configure. Stored in the
 * widget meta; new configuration options (withdrawal rules, fees, ...) should
 * be added here so the configuration UI and the engine stay in sync.
 */
/** Fully-populated withdrawal rule settings; `type` picks the active rule */
export type MonteCarloWithdrawalRuleConfig =
  Required<MonteCarloWithdrawalRuleMeta>;

export const WITHDRAWAL_RULE_DEFAULTS: MonteCarloWithdrawalRuleConfig = {
  type: 'none',
  // Guardrails (Guyton-Klinger's canonical 20% bands with 10% adjustments)
  prosperityTriggerPct: 0.2,
  prosperityIncreasePct: 0.1,
  preservationTriggerPct: 0.2,
  preservationCutPct: 0.1,
  // Ratcheting (Kitces)
  balanceThresholdMultiple: 1.5,
  consecutiveYears: 3,
  ratchetIncreasePct: 0.05,
  // Floor & ceiling (Bengen)
  floorPct: 0.15,
  ceilingPct: 0.2,
  // Boundaries
  upperRateThreshold: 0.06,
  upperCutPct: 0.1,
  lowerRateThreshold: 0.04,
  lowerIncreasePct: 0.05,
};

export type MonteCarloConfig = {
  pots: MonteCarloPot[];
  /** How the annual withdrawal is taken across pots */
  withdrawalStrategy: MonteCarloWithdrawalStrategy;
  /**
   * How yearly returns are generated: random normal draws, random samples
   * of historical years, random blocks of consecutive historical years,
   * or replays of actual historical sequences
   */
  returnModel: MonteCarloReturnModel;
  /**
   * Block bootstrap model only: the average number of consecutive
   * historical years in a block before jumping to a new random year
   */
  historicalBlockLength: number;
  /** Dynamic withdrawal adjustment rule applied at the start of each year */
  withdrawalRule: MonteCarloWithdrawalRuleConfig;
  /** Minimum yearly spending in minor units (today's money); 0 = no floor */
  minimumSpending: number;
  /** The planned spending path; each phase runs until the next one starts */
  spendingPhases: MonteCarloSpendingPhase[];
  /** Recurring yearly contributions paid into pots */
  contributions: MonteCarloContribution[];
  /** Recurring yearly income that pays for spending before the pots */
  incomeStreams: MonteCarloIncomeStream[];
  /** Single withdrawals taken at an age on top of the spending */
  lumpSums: MonteCarloLumpSum[];
  /** Mean yearly inflation as a decimal fraction; null = flat withdrawals */
  inflationMean: number | null;
  /** Yearly inflation volatility as a decimal fraction; 0 = fixed rate */
  inflationStdDev: number;
  /** How withdrawals are taxed: flat rate per pot, or progressive bands */
  taxModel: MonteCarloTaxModel;
  /** Bands model: progressive bands over annual taxable income */
  taxBands: MonteCarloTaxBand[];
  currentAge: number;
  /** Age the pot must last to; the horizon is targetAge - currentAge */
  targetAge: number;
  simulationCount: number;
};

export const MONTE_CARLO_DEFAULTS: MonteCarloConfig = {
  pots: [
    createMonteCarloSurplusPot('surplus-pot'),
    createMonteCarloPot('pot-1'),
  ],
  withdrawalStrategy: 'proportional',
  returnModel: 'normal',
  withdrawalRule: WITHDRAWAL_RULE_DEFAULTS,
  minimumSpending: 0,
  spendingPhases: [createMonteCarloSpendingPhase('phase-1')],
  contributions: [],
  incomeStreams: [],
  lumpSums: [],
  inflationMean: 0.025,
  inflationStdDev: 0.02,
  taxModel: 'flat',
  taxBands: [createMonteCarloTaxBand('band-1')],
  currentAge: 60,
  targetAge: 90,
  simulationCount: 5000,
  historicalBlockLength: DEFAULT_HISTORICAL_BLOCK_LENGTH,
};

/** Simulated years, derived from the configured ages */
export function getMonteCarloHorizonYears(
  config: Pick<MonteCarloConfig, 'currentAge' | 'targetAge'>,
): number {
  return clamp(
    Math.round(config.targetAge - config.currentAge),
    MIN_HORIZON_YEARS,
    MAX_HORIZON_YEARS,
  );
}

// --- Loading a saved plan ---------------------------------------------
// The widget meta is a stable format: a budget syncs it between devices
// that may run different app versions, so a plan can arrive holding
// settings and values this version has never heard of, or hand-edited
// ones of the wrong type. Every field is read defensively - a missing,
// mistyped or unknown value becomes the default (or null where null is a
// setting of its own), never an error and never a value the engine was
// not written for.

/**
 * The values a saved choice may hold. Objects rather than arrays so that
 * a value added to the union without a loader entry is a type error
 */
const RETURN_MODELS: Record<MonteCarloReturnModel, true> = {
  normal: true,
  'historical-bootstrap': true,
  'historical-block-bootstrap': true,
  'historical-sequence': true,
};
const WITHDRAWAL_STRATEGIES: Record<MonteCarloWithdrawalStrategy, true> = {
  proportional: true,
  sequential: true,
  'best-performer': true,
  'target-mix': true,
};
const WITHDRAWAL_RULE_TYPES: Record<MonteCarloWithdrawalRuleType, true> = {
  none: true,
  guardrails: true,
  ratcheting: true,
  'floor-ceiling': true,
  boundaries: true,
};
const TAX_MODELS: Record<MonteCarloTaxModel, true> = {
  flat: true,
  bands: true,
};
const ALLOCATION_PRESET_OPTIONS: Record<MonteCarloAllocationPreset, true> = {
  'equity-100': true,
  'equity-80': true,
  'equity-60': true,
  'equity-40': true,
  cash: true,
  'custom-mix': true,
  custom: true,
};
const INVESTMENT_TRANSITIONS: Record<MonteCarloInvestmentTransition, true> = {
  'at-once': true,
  gradual: true,
};

function isSavedOption<Option extends string>(
  options: Record<Option, true>,
  value: unknown,
): value is Option {
  return typeof value === 'string' && Object.hasOwn(options, value);
}

function savedOption<Option extends string>(
  value: unknown,
  options: Record<Option, true>,
  fallback: Option,
): Option {
  return isSavedOption(options, value) ? value : fallback;
}

function savedNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** For settings where null means "not set": anything else unusable is null too */
function savedNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function savedBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function savedText(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function savedTextOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function savedList<Item>(value: Item[] | undefined): Item[] {
  return Array.isArray(value) ? value : [];
}

/** An item's saved id, or a numbered one when it has none */
function savedId(value: unknown, prefix: string, index: number): string {
  return savedText(value, '') || `${prefix}-${index + 1}`;
}

function hasStartAge(
  phaseMeta: MonteCarloInvestmentPhaseMeta,
): phaseMeta is MonteCarloInvestmentPhaseMeta & { fromAge: number } {
  return Number.isFinite(phaseMeta.fromAge);
}

function investmentPhaseFromMeta(
  phaseMeta: MonteCarloInvestmentPhaseMeta & { fromAge: number },
  pot: MonteCarloInvestmentFields,
  index: number,
): MonteCarloInvestmentPhase {
  // Missing fields fall back to the pot's own settings, so a phase that
  // only changes the allocation keeps the pot's fees
  return {
    id: savedId(phaseMeta.id, 'phase', index),
    fromAge: phaseMeta.fromAge,
    transition: savedOption(
      phaseMeta.transition,
      INVESTMENT_TRANSITIONS,
      'at-once',
    ),
    allocationPreset: savedOption(
      phaseMeta.allocationPreset,
      ALLOCATION_PRESET_OPTIONS,
      pot.allocationPreset,
    ),
    allocationStocks: savedNumber(
      phaseMeta.allocationStocks,
      pot.allocationStocks,
    ),
    allocationBonds: savedNumber(
      phaseMeta.allocationBonds,
      pot.allocationBonds,
    ),
    allocationCash: savedNumber(phaseMeta.allocationCash, pot.allocationCash),
    expectedReturnMean: savedNumber(
      phaseMeta.expectedReturnMean,
      pot.expectedReturnMean,
    ),
    returnStdDev: savedNumber(phaseMeta.returnStdDev, pot.returnStdDev),
    annualFeeFixed: savedNumber(phaseMeta.annualFeeFixed, pot.annualFeeFixed),
    feeAdjustsWithInflation: savedBoolean(
      phaseMeta.feeAdjustsWithInflation,
      pot.feeAdjustsWithInflation,
    ),
    annualFeeRate: savedNumber(phaseMeta.annualFeeRate, pot.annualFeeRate),
  };
}

function potFromMeta(potMeta: MonteCarloPotMeta, index: number): MonteCarloPot {
  const defaults = createMonteCarloPot(savedId(potMeta.id, 'pot', index));
  const pot: MonteCarloPot = {
    ...defaults,
    name: savedText(potMeta.name, defaults.name),
    startingBalance: savedNumber(
      potMeta.startingBalance,
      defaults.startingBalance,
    ),
    allocationPreset: savedOption(
      potMeta.allocationPreset,
      ALLOCATION_PRESET_OPTIONS,
      defaults.allocationPreset,
    ),
    allocationStocks: savedNumber(
      potMeta.allocationStocks,
      defaults.allocationStocks,
    ),
    allocationBonds: savedNumber(
      potMeta.allocationBonds,
      defaults.allocationBonds,
    ),
    allocationCash: savedNumber(
      potMeta.allocationCash,
      defaults.allocationCash,
    ),
    expectedReturnMean: savedNumber(
      potMeta.expectedReturnMean,
      defaults.expectedReturnMean,
    ),
    returnStdDev: savedNumber(potMeta.returnStdDev, defaults.returnStdDev),
    accessAge: savedNumberOrNull(potMeta.accessAge),
    accountId: savedTextOrNull(potMeta.accountId),
    withdrawalTaxRate: savedNumber(
      potMeta.withdrawalTaxRate,
      defaults.withdrawalTaxRate,
    ),
    taxableFraction: savedNumber(
      potMeta.taxableFraction,
      defaults.taxableFraction,
    ),
    annualFeeFixed: savedNumber(
      potMeta.annualFeeFixed,
      defaults.annualFeeFixed,
    ),
    feeAdjustsWithInflation: savedBoolean(
      potMeta.feeAdjustsWithInflation,
      defaults.feeAdjustsWithInflation,
    ),
    annualFeeRate: savedNumber(potMeta.annualFeeRate, defaults.annualFeeRate),
    isSurplus: savedBoolean(potMeta.isSurplus, defaults.isSurplus),
  };
  return {
    ...pot,
    // A phase without a start age can't be placed, so it is dropped rather
    // than treated as already reached, which would override the pot's own
    // settings
    investmentPhases: savedList(potMeta.investmentPhases)
      .filter(hasStartAge)
      .map((phaseMeta, phaseIndex) =>
        investmentPhaseFromMeta(phaseMeta, pot, phaseIndex),
      ),
  };
}

function withdrawalRuleFromMeta(
  ruleMeta: MonteCarloWithdrawalRuleMeta | undefined,
): MonteCarloWithdrawalRuleConfig {
  // Field by field rather than spread, so a setting this version doesn't
  // know stays out of the config and a mistyped one takes its default
  const defaults = WITHDRAWAL_RULE_DEFAULTS;
  return {
    type: savedOption(ruleMeta?.type, WITHDRAWAL_RULE_TYPES, defaults.type),
    prosperityTriggerPct: savedNumber(
      ruleMeta?.prosperityTriggerPct,
      defaults.prosperityTriggerPct,
    ),
    prosperityIncreasePct: savedNumber(
      ruleMeta?.prosperityIncreasePct,
      defaults.prosperityIncreasePct,
    ),
    preservationTriggerPct: savedNumber(
      ruleMeta?.preservationTriggerPct,
      defaults.preservationTriggerPct,
    ),
    preservationCutPct: savedNumber(
      ruleMeta?.preservationCutPct,
      defaults.preservationCutPct,
    ),
    balanceThresholdMultiple: savedNumber(
      ruleMeta?.balanceThresholdMultiple,
      defaults.balanceThresholdMultiple,
    ),
    consecutiveYears: savedNumber(
      ruleMeta?.consecutiveYears,
      defaults.consecutiveYears,
    ),
    ratchetIncreasePct: savedNumber(
      ruleMeta?.ratchetIncreasePct,
      defaults.ratchetIncreasePct,
    ),
    floorPct: savedNumber(ruleMeta?.floorPct, defaults.floorPct),
    ceilingPct: savedNumber(ruleMeta?.ceilingPct, defaults.ceilingPct),
    upperRateThreshold: savedNumber(
      ruleMeta?.upperRateThreshold,
      defaults.upperRateThreshold,
    ),
    upperCutPct: savedNumber(ruleMeta?.upperCutPct, defaults.upperCutPct),
    lowerRateThreshold: savedNumber(
      ruleMeta?.lowerRateThreshold,
      defaults.lowerRateThreshold,
    ),
    lowerIncreasePct: savedNumber(
      ruleMeta?.lowerIncreasePct,
      defaults.lowerIncreasePct,
    ),
  };
}

function taxBandFromMeta(
  bandMeta: MonteCarloTaxBandMeta,
  index: number,
): MonteCarloTaxBand {
  const defaults = createMonteCarloTaxBand(savedId(bandMeta.id, 'band', index));
  return {
    ...defaults,
    from: savedNumber(bandMeta.from, defaults.from),
    rate: savedNumber(bandMeta.rate, defaults.rate),
  };
}

function spendingPhaseFromMeta(
  phaseMeta: MonteCarloSpendingPhaseMeta,
  index: number,
): MonteCarloSpendingPhase {
  const defaults = createMonteCarloSpendingPhase(
    savedId(phaseMeta.id, 'phase', index),
  );
  return {
    ...defaults,
    name: savedText(phaseMeta.name, defaults.name),
    fromAge: savedNumberOrNull(phaseMeta.fromAge),
    annualWithdrawal: savedNumber(
      phaseMeta.annualWithdrawal,
      defaults.annualWithdrawal,
    ),
  };
}

function contributionFromMeta(
  contributionMeta: MonteCarloContributionMeta,
  index: number,
): MonteCarloContribution {
  const defaults = createMonteCarloContribution(
    savedId(contributionMeta.id, 'contribution', index),
    savedText(contributionMeta.potId, ''),
  );
  return {
    ...defaults,
    name: savedText(contributionMeta.name, defaults.name),
    fromAge: savedNumberOrNull(contributionMeta.fromAge),
    toAge: savedNumberOrNull(contributionMeta.toAge),
    annualAmount: savedNumber(
      contributionMeta.annualAmount,
      defaults.annualAmount,
    ),
    adjustsWithInflation: savedBoolean(
      contributionMeta.adjustsWithInflation,
      defaults.adjustsWithInflation,
    ),
    sourceIncomeStreamId: savedTextOrNull(
      contributionMeta.sourceIncomeStreamId,
    ),
    beforeTax: savedBoolean(contributionMeta.beforeTax, defaults.beforeTax),
  };
}

function incomeStreamFromMeta(
  incomeStreamMeta: MonteCarloIncomeStreamMeta,
  index: number,
): MonteCarloIncomeStream {
  const defaults = createMonteCarloIncomeStream(
    savedId(incomeStreamMeta.id, 'income', index),
  );
  return {
    ...defaults,
    name: savedText(incomeStreamMeta.name, defaults.name),
    fromAge: savedNumberOrNull(incomeStreamMeta.fromAge),
    toAge: savedNumberOrNull(incomeStreamMeta.toAge),
    annualAmount: savedNumber(
      incomeStreamMeta.annualAmount,
      defaults.annualAmount,
    ),
    adjustsWithInflation: savedBoolean(
      incomeStreamMeta.adjustsWithInflation,
      defaults.adjustsWithInflation,
    ),
    taxRate: savedNumber(incomeStreamMeta.taxRate, defaults.taxRate),
    taxableFraction: savedNumber(
      incomeStreamMeta.taxableFraction,
      defaults.taxableFraction,
    ),
  };
}

function hasLumpSumAge(
  lumpSumMeta: MonteCarloLumpSumMeta,
): lumpSumMeta is MonteCarloLumpSumMeta & { age: number } {
  return Number.isFinite(lumpSumMeta.age);
}

function lumpSumFromMeta(
  lumpSumMeta: MonteCarloLumpSumMeta & { age: number },
  index: number,
): MonteCarloLumpSum {
  const defaults = createMonteCarloLumpSum(
    savedId(lumpSumMeta.id, 'lump-sum', index),
    lumpSumMeta.age,
  );
  return {
    ...defaults,
    name: savedText(lumpSumMeta.name, defaults.name),
    amount: savedNumber(lumpSumMeta.amount, defaults.amount),
    adjustsWithInflation: savedBoolean(
      lumpSumMeta.adjustsWithInflation,
      defaults.adjustsWithInflation,
    ),
    sourcePotId: savedTextOrNull(lumpSumMeta.sourcePotId),
    taxRate: savedNumber(lumpSumMeta.taxRate, defaults.taxRate),
    taxableFraction: savedNumber(
      lumpSumMeta.taxableFraction,
      defaults.taxableFraction,
    ),
  };
}

export function monteCarloConfigFromMeta(
  meta: MonteCarloWidget['meta'] | undefined,
): MonteCarloConfig {
  const defaults = MONTE_CARLO_DEFAULTS;
  const pots = savedList(meta?.pots);
  const spendingPhases = savedList(meta?.spendingPhases);
  const taxBands = savedList(meta?.taxBands);
  return {
    pots: pots.length ? pots.map(potFromMeta) : defaults.pots,
    withdrawalStrategy: savedOption(
      meta?.withdrawalStrategy,
      WITHDRAWAL_STRATEGIES,
      defaults.withdrawalStrategy,
    ),
    returnModel: savedOption(
      meta?.returnModel,
      RETURN_MODELS,
      defaults.returnModel,
    ),
    withdrawalRule: withdrawalRuleFromMeta(meta?.withdrawalRule),
    minimumSpending: savedNumber(
      meta?.minimumSpending,
      defaults.minimumSpending,
    ),
    spendingPhases: spendingPhases.length
      ? spendingPhases.map(spendingPhaseFromMeta)
      : [createMonteCarloSpendingPhase('phase-1')],
    contributions: savedList(meta?.contributions).map(contributionFromMeta),
    incomeStreams: savedList(meta?.incomeStreams).map(incomeStreamFromMeta),
    // A lump sum without an age has no year to land in, so it is dropped
    // rather than guessed
    lumpSums: savedList(meta?.lumpSums)
      .filter(hasLumpSumAge)
      .map(lumpSumFromMeta),
    // Null is a setting of its own (flat withdrawals), so only a missing
    // or unusable value takes the default
    inflationMean:
      meta?.inflationMean === null
        ? null
        : (savedNumberOrNull(meta?.inflationMean) ?? defaults.inflationMean),
    inflationStdDev: savedNumber(
      meta?.inflationStdDev,
      defaults.inflationStdDev,
    ),
    taxModel: savedOption(meta?.taxModel, TAX_MODELS, defaults.taxModel),
    taxBands: taxBands.length
      ? taxBands.map(taxBandFromMeta)
      : [createMonteCarloTaxBand('band-1')],
    currentAge: savedNumber(meta?.currentAge, defaults.currentAge),
    targetAge: savedNumber(meta?.targetAge, defaults.targetAge),
    simulationCount: savedNumber(
      meta?.simulationCount,
      defaults.simulationCount,
    ),
    historicalBlockLength: savedNumber(
      meta?.historicalBlockLength,
      defaults.historicalBlockLength,
    ),
  };
}

// The engine mostly thinks in years; callers derive horizonYears from the
// configured ages via getMonteCarloHorizonYears. currentAge is still needed
// to know when each pot's access age is reached.
export type MonteCarloParams = Omit<MonteCarloConfig, 'targetAge'> & {
  horizonYears: number;
  seed?: number;
  /** Override the bundled historical dataset (used in tests) */
  historicalReturns?: HistoricalAnnualReturn[];
  /**
   * Sim index to capture year-by-year detail for. Because runs are seeded,
   * re-running with the same params reproduces any run exactly.
   */
  captureRunDetail?: number;
  /**
   * Convert all monetary outputs to today's money by discounting with the
   * configured inflation rate. Success rates and depletion timing are
   * unaffected - this only changes how balances and withdrawals read.
   */
  deflateToTodaysMoney?: boolean;
};

/** How the active withdrawal rule arrived at a captured year's amount */
export type MonteCarloRuleExplanation =
  | {
      /** Floor & ceiling's first spending year: planned amount taken
       * as-is, and the rule's rate is set here */
      kind: 'anchor';
      /** planned / accessible wealth, as a decimal fraction */
      rate: number;
    }
  | {
      kind: 'floor-ceiling';
      /** The anchored withdrawal rate, as a decimal fraction */
      rate: number;
      /** rate x accessible balance before clamping, in minor units */
      unclamped: number;
      /** The floor bound for the year, in minor units */
      floor: number;
      /** The ceiling bound for the year, in minor units */
      ceiling: number;
      /** Which bound won the clamp */
      applied: 'floor' | 'ceiling' | 'rate';
    }
  | {
      kind: 'factor';
      rule: 'guardrails' | 'ratcheting' | 'boundaries';
      /** The running adjustment factor after this year's decision */
      factor: number;
      /** The factor before it - what a cut or raise moved spending from */
      previousFactor: number;
      /** The year's planned spending, in minor units (display-deflated) */
      planned: number;
      /** planned x factor - the rule's result before any minimum floor */
      adjusted: number;
      /** What this year's evaluation did to the factor */
      action: 'cut' | 'raise' | 'none';
      /** This year's withdrawal rate (guardrails and boundaries) */
      currentRate?: number;
      /** The planned-path reference rate (guardrails) */
      referenceRate?: number;
      /** Ratcheting only: consecutive above-threshold years so far */
      ratchetStreak?: number;
    };

/** One simulated year of a single captured run, values in minor units */
export type MonteCarloRunDetailRow = {
  year: number;
  /** Total balance at the start of the year, before the withdrawal */
  startBalance: number;
  /** Amount actually withdrawn (the accessible remainder on failure) */
  withdrawal: number;
  /**
   * The year's planned net spending: the phase schedule, inflated, after
   * the withdrawal rule's adjustment and the minimum spending floor, but
   * before affordability capping
   */
  plannedSpending: number;
  /**
   * The money that actually reached spending: net income put towards it
   * plus the withdrawal net of tax. Below plannedSpending on a shortfall
   * year, equal to it otherwise
   */
  spent: number;
  /** Investment gain/loss applied after the withdrawal */
  growth: number;
  endBalance: number;
  /** End-of-year balance per pot, in the order the pots are configured */
  potBalances: number[];
  /** Start-of-year balance per pot, before contributions and the
   * withdrawal, same order */
  potStartBalances: number[];
  /** The year's realized inflation rate as a decimal fraction; null when
   * inflation is disabled */
  inflation: number | null;
  /** Gross income received this year, across every stream */
  income: number;
  /**
   * Gross income from each configured stream, in the order the streams
   * are configured (zero outside its age window)
   */
  incomeAmounts: number[];
  /** Tax paid on this year's income (0 with no tax model) */
  incomeTax: number;
  /**
   * Net income left after sourced contributions and the year's planned
   * spending (0 when the income was fully used). Saved into the surplus
   * pot when the plan has one, otherwise it leaves the plan
   */
  unspentIncome: number;
  /**
   * Unspent income saved into the surplus pot this year. Part of the
   * balance chain: start + contributions + surplusSaved - withdrawal -
   * lumpSumWithdrawal + growth - fees = end. 0 without a surplus pot
   */
  surplusSaved: number;
  /** Contributions paid in at the start of this year */
  contributions: number;
  /** Contribution each pot received at the start of the year, same order */
  potContributions: number[];
  /**
   * Deposit each configured contribution made this year, in the order the
   * contributions are configured (zero outside its age window)
   */
  contributionAmounts: number[];
  /** How much of this year's withdrawal each pot funded (gross), same order */
  potWithdrawals: number[];
  /**
   * Tax attributed to each pot's withdrawal: exact under the flat model,
   * prorated by taxable-income share under the bands model
   */
  potTaxes: number[];
  /**
   * The slice of each pot's withdrawal assessed for tax: taxable fraction
   * of the take under the bands model, the whole take under a nonzero
   * flat rate, 0 with no tax
   */
  potTaxables: number[];
  /** Tax paid out of this year's gross withdrawal (0 with no tax model) */
  taxPaid: number;
  /**
   * Gross taken for the year's one-off withdrawals, on top of the
   * withdrawal above (0 when none fell in this year). Part of the balance
   * chain: start + contributions + surplusSaved - withdrawal -
   * lumpSumWithdrawal + growth - fees = end
   */
  lumpSumWithdrawal: number;
  /** Tax paid out of that gross */
  lumpSumTax: number;
  /**
   * The net amount each configured lump sum called for this year, in the
   * order the lump sums are configured (zero outside its year). On a
   * failure year this is what was asked for, not what was delivered
   */
  lumpSumAmounts: number[];
  /** How much of the one-off gross each pot funded, same order as pots */
  potLumpSums: number[];
  /** Management fees charged at the end of this year */
  feesPaid: number;
  /** Fee each pot was charged at the end of the year, same order as pots */
  potFees: number[];
  /**
   * The return each pot actually experienced that year, as a decimal
   * fraction; null when the pot had no balance or the plan failed
   */
  potReturns: Array<number | null>;
  /**
   * How the active withdrawal rule set this year's amount; absent when
   * no rule ran (no rule configured, a zero-spend year, or before the
   * first spending year). Amounts are deflated like the row's totals.
   */
  ruleExplanation?: MonteCarloRuleExplanation;
  /** True when the minimum spending floor lifted this year's plan */
  minimumApplied?: boolean;
  /**
   * Set on a failure year when money remained in pots that hadn't reached
   * their access age - the plan failed despite this locked balance
   */
  inaccessibleBalance?: number;
  /**
   * A synthetic year after the plan ran out: nothing was withdrawn or
   * earned, and plannedSpending records what the plan still called for
   * (at the failure year's price level - inflation stops being realized
   * once the run is depleted). The cashflow chart plots these; the run
   * detail table hides them.
   */
  afterDepletion?: boolean;
};

export type MonteCarloPercentileBand = {
  /** 0 = starting point, 1..horizonYears = end of that year */
  year: number;
  p5: number;
  p10: number;
  p25: number;
  p30: number;
  p50: number;
  p70: number;
  p75: number;
  p90: number;
};

export type MonteCarloResult = {
  /** Fraction (0..1) of simulations that survived the full horizon */
  successRate: number;
  percentileBands: MonteCarloPercentileBand[];
  /** One entry per year 1..horizonYears; count of sims depleted in that year */
  depletionHistogram: Array<{ year: number; count: number }>;
  /** Cumulative depletion probability, indexed by year (0..horizonYears) */
  depletionProbabilityByYear: number[];
  /** Median ending balance across all simulations, in minor units */
  medianEndingBalance: number;
  /**
   * Median across simulations of the total amount actually withdrawn over
   * the horizon, in minor units - shows the income cost of withdrawal rules
   */
  medianTotalWithdrawn: number;
  /** Median depletion year among failed simulations, or null if none failed */
  medianDepletionYear: number | null;
  earliestDepletionYear: number | null;
  latestDepletionYear: number | null;
  /**
   * Balance path (year 0..horizonYears, minor units) of the single unluckiest
   * simulation: the one that ran out of money earliest, or the one with the
   * lowest ending balance if none ran out.
   */
  worstRunPath: number[];
  /** Final balance of every simulation, in minor units */
  endingBalances: Float64Array;
  /** Depletion year per simulation; -1 = survived the full horizon */
  depletionYearBySimulation: Int32Array;
  /** Total amount withdrawn over the horizon per simulation */
  totalWithdrawnBySimulation: Float64Array;
  /** Year-by-year rows for the simulation requested via captureRunDetail */
  runDetail?: MonteCarloRunDetailRow[];
  simulationCount: number;
  horizonYears: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

// Small deterministic PRNG (mulberry32) - no dependencies needed.
function mulberry32(seed: number) {
  let state = seed >>> 0;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// Standard normal draw via the Box-Muller transform.
function makeNormalSampler(random: () => number) {
  return function nextNormal() {
    // Avoid log(0) by shifting the first uniform draw into (0, 1]
    const uniform1 = 1 - random();
    const uniform2 = random();
    return (
      Math.sqrt(-2 * Math.log(uniform1)) * Math.cos(2 * Math.PI * uniform2)
    );
  };
}

function percentileOfSorted(sorted: Float64Array, percentile: number) {
  const position = (sorted.length - 1) * percentile;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) {
    return sorted[lower];
  }
  const weight = position - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

/**
 * Every simulation index ranked worst-first: by ending balance, using the
 * depletion year to order the failed runs (which all end at zero) among
 * themselves. Shared by the runs table and the cashflow scenario picker so
 * percentile jumps land on the same runs.
 */
export function rankSimulationsWorstFirst(
  endingBalances: Float64Array,
  depletionYearBySimulation: Int32Array,
): number[] {
  const rankedIndices = Array.from(
    { length: endingBalances.length },
    (_, index) => index,
  );
  rankedIndices.sort((runA, runB) => {
    const balanceDiff = endingBalances[runA] - endingBalances[runB];
    if (balanceDiff !== 0) {
      return balanceDiff;
    }
    // Survivors (-1) rank after any depleted run; explicit branches so
    // two survivors compare as a tie instead of Infinity - Infinity
    const runADepletionYear = depletionYearBySimulation[runA];
    const runBDepletionYear = depletionYearBySimulation[runB];
    const runASurvived = runADepletionYear === -1;
    const runBSurvived = runBDepletionYear === -1;
    if (runASurvived && runBSurvived) {
      return 0;
    }
    if (runASurvived) {
      return 1;
    }
    if (runBSurvived) {
      return -1;
    }
    return runADepletionYear - runBDepletionYear;
  });
  return rankedIndices;
}

/**
 * Runs the drawdown simulation with i.i.d. normal annual returns.
 *
 * Each year, in each simulation: the withdrawal is taken at the start of the
 * year across the pots that have reached their access age (proportionally to
 * their balances, or draining pots in order); if the accessible pots can't
 * cover it the simulation is marked depleted for that year (balances clamped
 * to 0 for the rest of the path), even if locked pots still hold money;
 * otherwise each pot gets its own randomly drawn return for the year. When an
 * inflation rate is set, next year's withdrawal grows by it. Returns are
 * nominal - inflation only grows withdrawals, so it is never double-counted.
 * Pot returns are drawn independently (no cross-pot correlation).
 */
export function runMonteCarloSimulation(
  params: MonteCarloParams,
): MonteCarloResult {
  // The surplus pot's semantics are fixed - empty to start, cash,
  // immediately accessible, untaxed, fee-free - whatever the stored meta
  // says, so it can only ever hold what the plan didn't spend
  const pots = (
    params.pots.length > 0 ? params.pots : MONTE_CARLO_DEFAULTS.pots
  ).map(pot =>
    pot.isSurplus
      ? { ...createMonteCarloSurplusPot(pot.id), name: pot.name }
      : pot,
  );
  const potCount = pots.length;
  const potStartBalances = pots.map(pot =>
    clamp(pot.startingBalance, 0, MAX_AMOUNT),
  );
  const isSequential = params.withdrawalStrategy === 'sequential';
  const isBestPerformer = params.withdrawalStrategy === 'best-performer';
  const isTargetMix = params.withdrawalStrategy === 'target-mix';
  // Best-performer order: each pot's return from the previous simulated
  // year, and a reusable index buffer for the per-year drain order
  const previousReturns = new Float64Array(potCount);
  const drainOrder = pots.map((_, index) => index);
  // Target-mix order: each pot's target weight is its share of the
  // starting balances; this holds each pot's ideal post-withdrawal balance
  const potIdealBalances = new Float64Array(potCount);
  // Per-pot gross takes for the year being processed (scratch buffer)
  const potTakes = new Float64Array(potCount);

  // First simulation year (1-based) in which each pot can fund withdrawals.
  // The year-y withdrawal happens at age currentAge + (y - 1).
  const potAccessFromYear = pots.map(pot =>
    pot.accessAge == null
      ? 1
      : Math.max(1, Math.round(pot.accessAge - params.currentAge) + 1),
  );

  // --- Tax --------------------------------------------------------------
  // Spending is a net-of-tax requirement; withdrawals are gross. The flat
  // model taxes each pot's take at its own effective rate; the bands model
  // taxes the year's combined taxable income progressively.
  const taxModel: MonteCarloTaxModel = params.taxModel ?? 'flat';
  const potTaxRates = pots.map(pot =>
    clamp(pot.withdrawalTaxRate ?? 0, 0, MAX_WITHDRAWAL_TAX_RATE),
  );
  const potTaxableFractions = pots.map(pot =>
    clamp(pot.taxableFraction ?? 1, 0, 1),
  );
  // Bands sorted ascending, with a guaranteed 0-threshold first band so
  // income below the first user threshold is untaxed
  const taxBands = (params.taxBands ?? [])
    .map(band => ({
      from: clamp(band.from, 0, MAX_AMOUNT),
      rate: clamp(band.rate, 0, MAX_TAX_BAND_RATE),
    }))
    .sort((bandA, bandB) => bandA.from - bandB.from);
  if (taxBands.length === 0 || taxBands[0].from > 0) {
    taxBands.unshift({ from: 0, rate: 0 });
  }
  const hasBandTax = taxBands.some(band => band.rate > 0);
  // Whether a group of flows (pots, income streams, lump sums) can owe
  // tax: under the bands model some band must charge and some flow be
  // taxable; under the flat model some flow needs a rate
  function hasAnyTax(rates: number[], taxableFractions: number[]) {
    return taxModel === 'bands'
      ? hasBandTax && taxableFractions.some(fraction => fraction > 0)
      : rates.some(rate => rate > 0);
  }
  const hasTax = hasAnyTax(potTaxRates, potTaxableFractions);

  // Income streams are taxed the same two ways as pots. Under the bands
  // model their taxable income fills the lower bands first, so the year's
  // pot withdrawals are taxed at the marginal rate above it.
  const incomeStreams = params.incomeStreams;
  const incomeCount = incomeStreams.length;
  const incomeTaxRates = incomeStreams.map(incomeStream =>
    clamp(incomeStream.taxRate, 0, MAX_WITHDRAWAL_TAX_RATE),
  );
  const incomeTaxableFractions = incomeStreams.map(incomeStream =>
    clamp(incomeStream.taxableFraction, 0, 1),
  );
  const hasIncomeTax = hasAnyTax(incomeTaxRates, incomeTaxableFractions);

  // Worst-case share of a gross withdrawal lost to tax; used to skip the
  // per-year shortfall precheck when capacity is comfortably sufficient
  const maxTaxRate =
    taxModel === 'bands'
      ? Math.max(0, ...taxBands.map(band => band.rate))
      : Math.max(0, ...potTaxRates);
  const minNetFactor = 1 - maxTaxRate;

  // Progressive tax on an annual taxable income, in today's money
  function bandTax(taxableIncome: number) {
    let tax = 0;
    for (let bandIndex = 0; bandIndex < taxBands.length; bandIndex++) {
      if (taxableIncome <= taxBands[bandIndex].from) {
        break;
      }
      const upper =
        bandIndex + 1 < taxBands.length
          ? taxBands[bandIndex + 1].from
          : Infinity;
      tax +=
        taxBands[bandIndex].rate *
        (Math.min(taxableIncome, upper) - taxBands[bandIndex].from);
    }
    return tax;
  }

  // Band tax on a nominal taxable slice taken on top of `taxableBase`
  // (nominal taxable income already in the bands this year). Band
  // thresholds are in today's money, so both are deflated by the replay's
  // inflation path before banding (thresholds effectively rise with
  // inflation) and the tax is reinflated
  function bandTaxOnSlice(
    taxableSlice: number,
    taxableBase: number,
    cumulativeInflationNow: number,
  ) {
    const baseToday = taxableBase / cumulativeInflationNow;
    return (
      (bandTax(baseToday + taxableSlice / cumulativeInflationNow) -
        bandTax(baseToday)) *
      cumulativeInflationNow
    );
  }

  // Solves the gross that delivers `net` after tax: g = net + tax(g).
  // Tax is piecewise linear in g with marginal rates < 1, so this fixed
  // point converges geometrically
  function solveGross(net: number, taxForGross: (gross: number) => number) {
    let gross = net;
    for (let iteration = 0; iteration < 40; iteration++) {
      const next = net + taxForGross(gross);
      if (Math.abs(next - gross) <= 1e-7 * Math.max(1, next)) {
        return next;
      }
      gross = next;
    }
    return gross;
  }

  // Tax due on the takes currently in potTakes. Under the bands model the
  // year's income has already used up the lower bands, so the takes are
  // taxed as the slice above it.
  function taxForTakes(
    cumulativeInflationNow: number,
    taxableIncomeBase: number,
  ) {
    if (!hasTax) {
      return 0;
    }
    if (taxModel === 'flat') {
      let tax = 0;
      for (let potIndex = 0; potIndex < potCount; potIndex++) {
        tax += potTakes[potIndex] * potTaxRates[potIndex];
      }
      return tax;
    }
    let taxable = 0;
    for (let potIndex = 0; potIndex < potCount; potIndex++) {
      taxable += potTakes[potIndex] * potTaxableFractions[potIndex];
    }
    return bandTaxOnSlice(taxable, taxableIncomeBase, cumulativeInflationNow);
  }

  // The slice of each pot's take (currently in potTakes) that was assessed
  // for tax: the taxable fraction under the bands model, or the whole take
  // under a nonzero flat rate. Used only for the captured run's drill-in.
  function captureTaxables(into: number[]) {
    for (let potIndex = 0; potIndex < potCount; potIndex++) {
      into[potIndex] =
        taxModel === 'bands'
          ? potTakes[potIndex] * potTaxableFractions[potIndex]
          : potTaxRates[potIndex] > 0
            ? potTakes[potIndex]
            : 0;
    }
  }

  // Attribute a year's tax to pots for the drill-in: exact per pot under
  // the flat model; under the bands model (where tax is computed on pooled
  // income) prorated by each pot's share of the taxable income
  function attributeTaxToPots(totalTax: number, into: number[]) {
    if (totalTax <= 0) {
      return;
    }
    if (taxModel === 'flat') {
      for (let potIndex = 0; potIndex < potCount; potIndex++) {
        into[potIndex] = potTakes[potIndex] * potTaxRates[potIndex];
      }
      return;
    }
    let taxableTotal = 0;
    for (let potIndex = 0; potIndex < potCount; potIndex++) {
      taxableTotal += potTakes[potIndex] * potTaxableFractions[potIndex];
    }
    if (taxableTotal <= 0) {
      return;
    }
    for (let potIndex = 0; potIndex < potCount; potIndex++) {
      into[potIndex] =
        totalTax *
        ((potTakes[potIndex] * potTaxableFractions[potIndex]) / taxableTotal);
    }
  }

  // The plan's surplus pot, if it has one: unspent money is saved into it
  // and it is drawn on before any other pot
  const surplusPotIndex = pots.findIndex(pot => pot.isSurplus);

  // Whether the withdrawal strategy may draw on a pot this year: it has
  // unlocked, and it isn't the surplus pot (which is always drawn first,
  // ahead of every strategy)
  function canDrain(potIndex: number, year: number) {
    return year >= potAccessFromYear[potIndex] && potIndex !== surplusPotIndex;
  }

  // Split a gross withdrawal across pots, without mutating balances;
  // writes each pot's take into potTakes. The surplus pot goes first,
  // then the configured strategy splits the rest across the other pots.
  function computeTakes(
    grossTotal: number,
    year: number,
    accessibleTotal: number,
  ) {
    potTakes.fill(0);
    if (grossTotal <= 0 || accessibleTotal <= 0) {
      return;
    }
    let remainingGross = grossTotal;
    let remainingAccessible = accessibleTotal;
    if (surplusPotIndex !== -1 && year >= potAccessFromYear[surplusPotIndex]) {
      const take = Math.min(potBalances[surplusPotIndex], remainingGross);
      potTakes[surplusPotIndex] = take;
      remainingGross -= take;
      remainingAccessible -= potBalances[surplusPotIndex];
    }
    if (remainingGross > 0 && remainingAccessible > 0) {
      splitAcrossPots(remainingGross, year, remainingAccessible);
    }
  }

  // The configured strategy's split of a gross amount across the pots it
  // may draw on. Mirrors the strategies' semantics exactly (same
  // arithmetic as the pre-tax split).
  function splitAcrossPots(
    grossTotal: number,
    year: number,
    accessibleTotal: number,
  ) {
    if (isSequential || isBestPerformer) {
      if (isBestPerformer) {
        // Drain the pot with the highest return last year first; ties
        // (and year 1, with no returns yet) fall back to the listed
        // order via the stable sort
        for (let potIndex = 0; potIndex < potCount; potIndex++) {
          drainOrder[potIndex] = potIndex;
        }
        drainOrder.sort(
          (potA, potB) => previousReturns[potB] - previousReturns[potA],
        );
      }
      let remaining = grossTotal;
      for (
        let orderIndex = 0;
        orderIndex < potCount && remaining > 0;
        orderIndex++
      ) {
        const potIndex = isBestPerformer ? drainOrder[orderIndex] : orderIndex;
        if (!canDrain(potIndex, year)) {
          continue;
        }
        const take = Math.min(potBalances[potIndex], remaining);
        potTakes[potIndex] = take;
        remaining -= take;
      }
    } else if (isTargetMix) {
      // Withdraw so the accessible pots move back toward their target mix
      // (weights = shares of the starting balances, renormalized over
      // whichever pots are unlocked this year): each pot ideally ends at
      // its target share of the post-withdrawal total, so the withdrawal
      // comes from overweight pots, most overweight first
      let targetAccessible = 0;
      for (let potIndex = 0; potIndex < potCount; potIndex++) {
        if (canDrain(potIndex, year)) {
          targetAccessible += potStartBalances[potIndex];
        }
      }
      const remainingTotal = accessibleTotal - grossTotal;
      for (let potIndex = 0; potIndex < potCount; potIndex++) {
        drainOrder[potIndex] = potIndex;
        potIdealBalances[potIndex] =
          canDrain(potIndex, year) && targetAccessible > 0
            ? (potStartBalances[potIndex] / targetAccessible) * remainingTotal
            : 0;
      }
      drainOrder.sort(
        (potA, potB) =>
          potBalances[potB] -
          potIdealBalances[potB] -
          (potBalances[potA] - potIdealBalances[potA]),
      );
      let remaining = grossTotal;
      for (
        let orderIndex = 0;
        orderIndex < potCount && remaining > 0;
        orderIndex++
      ) {
        const potIndex = drainOrder[orderIndex];
        if (!canDrain(potIndex, year)) {
          continue;
        }
        const excess = potBalances[potIndex] - potIdealBalances[potIndex];
        if (excess <= 0) {
          continue;
        }
        const take = Math.min(remaining, potBalances[potIndex], excess);
        potTakes[potIndex] = take;
        remaining -= take;
      }
      // Float-drift safety net: drain any accessible pot for whatever
      // tiny residue the excess passes left behind
      for (let potIndex = 0; potIndex < potCount && remaining > 0; potIndex++) {
        if (!canDrain(potIndex, year)) {
          continue;
        }
        const take = Math.min(
          potBalances[potIndex] - potTakes[potIndex],
          remaining,
        );
        potTakes[potIndex] += take;
        remaining -= take;
      }
    } else {
      // Proportional split across the pots in play; the last of them
      // takes the remainder so the total drops by exactly the withdrawal
      // (no float drift)
      let lastDrainableIndex = -1;
      for (let potIndex = 0; potIndex < potCount; potIndex++) {
        if (canDrain(potIndex, year)) {
          lastDrainableIndex = potIndex;
        }
      }
      let remaining = grossTotal;
      for (let potIndex = 0; potIndex < lastDrainableIndex; potIndex++) {
        if (!canDrain(potIndex, year)) {
          continue;
        }
        const take = grossTotal * (potBalances[potIndex] / accessibleTotal);
        potTakes[potIndex] = take;
        remaining -= take;
      }
      if (lastDrainableIndex >= 0) {
        potTakes[lastDrainableIndex] = remaining;
      }
    }
  }

  const returnModel = params.returnModel;
  const history = params.historicalReturns?.length
    ? params.historicalReturns
    : HISTORICAL_ANNUAL_RETURNS;
  const historyCount = history.length;

  const inflationMean = params.inflationMean;
  const inflationStdDev =
    inflationMean != null ? Math.max(0, params.inflationStdDev) : 0;
  const horizonYears = clamp(
    Math.round(params.horizonYears),
    MIN_HORIZON_YEARS,
    MAX_HORIZON_YEARS,
  );

  // --- Investment by year ------------------------------------------------
  // What each pot is invested in, and what it costs, in every simulated
  // year - the pot's own settings until its investment phases take over
  // (see getPotInvestmentAtAge). Historical models blend each year's real
  // returns by that year's asset mix; pots without a mix that year
  // ('custom', an incomplete custom mix, or a glide to or from one) draw
  // normally around that year's mean and volatility.
  const potWeightsByYear: Array<Array<MonteCarloAssetWeights | null>> = [];
  const potMeanByYear: Float64Array[] = [];
  const potStdDevByYear: Float64Array[] = [];
  const potFeeRateByYear: Float64Array[] = [];
  const potFeeFixedByYear: Float64Array[] = [];
  const potFeeAdjustsByYear: Uint8Array[] = [];
  // Whether any pot's return comes from a normal draw in that year (the
  // whole normal model, plus mix-less pots in historical modes); the
  // shared market shock is only drawn in such years
  const hasNormalDrawPotByYear = new Uint8Array(horizonYears + 1);
  let hasFees = false;
  for (let potIndex = 0; potIndex < potCount; potIndex++) {
    const weights: Array<MonteCarloAssetWeights | null> = new Array(
      horizonYears + 1,
    ).fill(null);
    const means = new Float64Array(horizonYears + 1);
    const stdDevs = new Float64Array(horizonYears + 1);
    const feeRates = new Float64Array(horizonYears + 1);
    const feeFixeds = new Float64Array(horizonYears + 1);
    const feeAdjusts = new Uint8Array(horizonYears + 1);
    for (let year = 1; year <= horizonYears; year++) {
      const investment = getPotInvestmentAtAge(
        pots[potIndex],
        params.currentAge,
        params.currentAge + year - 1,
      );
      weights[year] = returnModel === 'normal' ? null : investment.weights;
      if (weights[year] == null) {
        hasNormalDrawPotByYear[year] = 1;
      }
      means[year] = investment.mean;
      stdDevs[year] = investment.stdDev;
      feeRates[year] = investment.feeRate;
      feeFixeds[year] = investment.feeFixed;
      feeAdjusts[year] = investment.feeAdjusts ? 1 : 0;
      if (investment.feeRate > 0 || investment.feeFixed > 0) {
        hasFees = true;
      }
    }
    potWeightsByYear.push(weights);
    potMeanByYear.push(means);
    potStdDevByYear.push(stdDevs);
    potFeeRateByYear.push(feeRates);
    potFeeFixedByYear.push(feeFixeds);
    potFeeAdjustsByYear.push(feeAdjusts);
  }

  // The planned spending path in today's money: the active phase's amount
  // for every year. Inflation is applied per simulation, since each replay
  // draws its own inflation path when volatility is set.
  const spendingPhases = resolveSpendingPhases(params.spendingPhases);
  const plannedTodayByYear = new Float64Array(horizonYears + 1);
  for (let year = 1; year <= horizonYears; year++) {
    const age = params.currentAge + year - 1;
    plannedTodayByYear[year] = clamp(
      getActiveSpendingPhase(spendingPhases, age).annualWithdrawal,
      0,
      MAX_AMOUNT,
    );
  }

  // Scheduled amounts per year in today's money - split into an
  // inflation-adjusted and a flat portion so a year's amount is
  // flat + adjusted × cumulativeInflation. Deterministic and shared by
  // every replay. One array per year for contributions (indexed by
  // configured contribution) and for income streams (indexed by stream).
  function scheduleByYear(
    items: Array<{
      fromAge: number | null;
      toAge: number | null;
      annualAmount: number;
      adjustsWithInflation: boolean;
    }>,
  ) {
    const flatByYear: Float64Array[] = [];
    const adjustedByYear: Float64Array[] = [];
    for (let year = 0; year <= horizonYears; year++) {
      flatByYear.push(new Float64Array(items.length));
      adjustedByYear.push(new Float64Array(items.length));
    }
    items.forEach((item, itemIndex) => {
      const amount = clamp(item.annualAmount, 0, MAX_AMOUNT);
      for (let year = 1; year <= horizonYears; year++) {
        const age = params.currentAge + year - 1;
        if (item.fromAge != null && age < item.fromAge) {
          continue;
        }
        if (item.toAge != null && age > item.toAge) {
          continue;
        }
        const target = item.adjustsWithInflation ? adjustedByYear : flatByYear;
        target[year][itemIndex] = amount;
      }
    });
    return { flatByYear, adjustedByYear };
  }

  // Contributions into unknown pots (e.g. a pot that was deleted) or out
  // of unknown income streams are ignored
  const contributionCount = params.contributions.length;
  const contributionPotIndex = params.contributions.map(contribution =>
    pots.findIndex(pot => pot.id === contribution.potId),
  );
  const contributionSourceIndex = params.contributions.map(contribution =>
    contribution.sourceIncomeStreamId == null
      ? -1
      : incomeStreams.findIndex(
          incomeStream => incomeStream.id === contribution.sourceIncomeStreamId,
        ),
  );
  const contributionBeforeTax = params.contributions.map(
    contribution => contribution.beforeTax,
  );
  const contributionSchedule = scheduleByYear(
    params.contributions.map((contribution, contributionIndex) =>
      contributionPotIndex[contributionIndex] === -1 ||
      (contribution.sourceIncomeStreamId != null &&
        contributionSourceIndex[contributionIndex] === -1)
        ? { ...contribution, annualAmount: 0 }
        : contribution,
    ),
  );
  const hasContributions = contributionSchedule.flatByYear.some(
    (flat, year) =>
      flat.some(amount => amount > 0) ||
      contributionSchedule.adjustedByYear[year].some(amount => amount > 0),
  );
  const incomeSchedule = scheduleByYear(incomeStreams);

  // --- One-off withdrawals ----------------------------------------------
  // Settled each year before the regular withdrawal: the chosen pot first,
  // then the withdrawal order, grossed up for the lump sum's own tax
  // treatment. A lump sum is extra money the year must deliver - the
  // rules, the floor and the planned spending never see it.
  const lumpSums = params.lumpSums ?? [];
  const lumpSumCount = lumpSums.length;
  // Unknown pots (e.g. a deleted one) fall back to the withdrawal order
  const lumpSumSourcePotIndex = lumpSums.map(lumpSum =>
    lumpSum.sourcePotId == null
      ? -1
      : pots.findIndex(pot => pot.id === lumpSum.sourcePotId),
  );
  const lumpSumTaxRates = lumpSums.map(lumpSum =>
    clamp(lumpSum.taxRate, 0, MAX_WITHDRAWAL_TAX_RATE),
  );
  const lumpSumTaxableFractions = lumpSums.map(lumpSum =>
    clamp(lumpSum.taxableFraction, 0, 1),
  );
  const hasLumpSumTax = hasAnyTax(lumpSumTaxRates, lumpSumTaxableFractions);
  // A lump sum is a one-year window; the age is rounded like access ages
  // so a typed fraction still lands on a year
  const lumpSumSchedule = scheduleByYear(
    lumpSums.map(lumpSum => ({
      fromAge: Math.round(lumpSum.age),
      toAge: Math.round(lumpSum.age),
      annualAmount: lumpSum.amount,
      adjustsWithInflation: lumpSum.adjustsWithInflation,
    })),
  );
  const hasLumpSumByYear = lumpSumSchedule.flatByYear.map(
    (flat, year) =>
      flat.some(amount => amount > 0) ||
      lumpSumSchedule.adjustedByYear[year].some(amount => amount > 0),
  );
  const hasLumpSums = hasLumpSumByYear.some(Boolean);
  // Scratch: the year's requested net per lump sum, and the gross each
  // pot funded of the year's lump sums
  const yearLumpSumNets = new Float64Array(lumpSumCount);
  const lumpSumTakes = new Float64Array(potCount);

  // Fills yearLumpSumNets for the year at the given price level and
  // returns the total net requested
  function settleLumpSumNets(year: number, cumulativeInflationNow: number) {
    const flat = lumpSumSchedule.flatByYear[year];
    const adjusted = lumpSumSchedule.adjustedByYear[year];
    let totalNet = 0;
    for (let lumpSumIndex = 0; lumpSumIndex < lumpSumCount; lumpSumIndex++) {
      const net =
        flat[lumpSumIndex] + adjusted[lumpSumIndex] * cumulativeInflationNow;
      yearLumpSumNets[lumpSumIndex] = net;
      totalNet += net;
    }
    return totalNet;
  }

  // Tax on a lump sum's gross taken on top of `taxableBase` (nominal
  // taxable income already in the bands this year), under the lump sum's
  // own tax setting rather than any pot's
  function taxOnLumpSumGross(
    gross: number,
    lumpSumIndex: number,
    cumulativeInflationNow: number,
    taxableBase: number,
  ) {
    if (!hasLumpSumTax) {
      return 0;
    }
    if (taxModel === 'flat') {
      return gross * lumpSumTaxRates[lumpSumIndex];
    }
    const taxableFraction = lumpSumTaxableFractions[lumpSumIndex];
    if (taxableFraction <= 0) {
      return 0;
    }
    return bandTaxOnSlice(
      gross * taxableFraction,
      taxableBase,
      cumulativeInflationNow,
    );
  }

  // The gross that delivers `net` for this lump sum: closed form under the
  // flat model, the same fixed point as the regular withdrawal under bands
  function grossUpLumpSum(
    net: number,
    lumpSumIndex: number,
    cumulativeInflationNow: number,
    taxableBase: number,
  ) {
    if (!hasLumpSumTax) {
      return net;
    }
    if (taxModel === 'flat') {
      return net / (1 - lumpSumTaxRates[lumpSumIndex]);
    }
    return solveGross(net, gross =>
      taxOnLumpSumGross(
        gross,
        lumpSumIndex,
        cumulativeInflationNow,
        taxableBase,
      ),
    );
  }

  // Takes `gross` out of the pots for a lump sum: the chosen pot first
  // (only when it can be drained this year - unlocked and not the surplus
  // pot), the rest by the normal order over what is left. Deducts from
  // potBalances as it goes and accumulates into lumpSumTakes.
  // `accessibleRemaining` is what every accessible pot holds at the time
  // of the call. Leaves potTakes clobbered; every later use recomputes it
  function allocateLumpSumTakes(
    gross: number,
    year: number,
    sourcePotIndex: number,
    accessibleRemaining: number,
  ) {
    let remaining = gross;
    let remainingAccessible = accessibleRemaining;
    if (sourcePotIndex !== -1 && canDrain(sourcePotIndex, year)) {
      const take = Math.min(potBalances[sourcePotIndex], remaining);
      potBalances[sourcePotIndex] -= take;
      lumpSumTakes[sourcePotIndex] += take;
      remaining -= take;
      remainingAccessible -= take;
    }
    if (remaining > 0 && remainingAccessible > 0) {
      computeTakes(remaining, year, remainingAccessible);
      for (let potIndex = 0; potIndex < potCount; potIndex++) {
        potBalances[potIndex] -= potTakes[potIndex];
        lumpSumTakes[potIndex] += potTakes[potIndex];
      }
    }
  }

  // Scratch space for settleYearFlows: the year's realized amount per
  // contribution and gross income per stream (reused across every
  // simulated year to avoid allocating in the hot loop)
  const yearContributionAmounts = new Float64Array(contributionCount);
  const yearIncomeGross = new Float64Array(incomeCount);
  const yearIncomeRemaining = new Float64Array(incomeCount);

  /**
   * Settles a year's income and contributions at the given price level,
   * filling yearContributionAmounts and yearIncomeGross:
   * 1. each stream's gross for the year;
   * 2. before-tax contributions come out of their stream's gross
   *    (capped at it) - salary sacrifice;
   * 3. each stream is taxed on what's left;
   * 4. after-tax contributions come out of their stream's net (capped);
   * 5. what remains of the income is spendable.
   * Contributions from outside the plan are paid in full. Sourced
   * contributions are settled in configured order when several draw on
   * one stream.
   */
  function settleYearFlows(
    year: number,
    cumulativeInflationNow: number,
    withContributions: boolean,
  ) {
    const flatIncome = incomeSchedule.flatByYear[year];
    const adjustedIncome = incomeSchedule.adjustedByYear[year];
    let grossIncome = 0;
    for (let incomeIndex = 0; incomeIndex < incomeCount; incomeIndex++) {
      const gross =
        flatIncome[incomeIndex] +
        adjustedIncome[incomeIndex] * cumulativeInflationNow;
      yearIncomeGross[incomeIndex] = gross;
      yearIncomeRemaining[incomeIndex] = gross;
      grossIncome += gross;
    }

    const flatContributions = contributionSchedule.flatByYear[year];
    const adjustedContributions = contributionSchedule.adjustedByYear[year];
    yearContributionAmounts.fill(0);
    if (withContributions) {
      for (
        let contributionIndex = 0;
        contributionIndex < contributionCount;
        contributionIndex++
      ) {
        const scheduled =
          flatContributions[contributionIndex] +
          adjustedContributions[contributionIndex] * cumulativeInflationNow;
        const sourceIndex = contributionSourceIndex[contributionIndex];
        if (sourceIndex === -1) {
          yearContributionAmounts[contributionIndex] = scheduled;
        } else if (contributionBeforeTax[contributionIndex]) {
          const amount = Math.min(scheduled, yearIncomeRemaining[sourceIndex]);
          yearIncomeRemaining[sourceIndex] -= amount;
          yearContributionAmounts[contributionIndex] = amount;
        }
      }
    }

    // Tax each stream on its gross after before-tax deductions; under
    // the bands model the pooled taxable income is banded once and the
    // tax shared out in proportion to each stream's taxable share
    let incomeTax = 0;
    let taxableIncomeBase = 0;
    if (hasIncomeTax && taxModel === 'flat') {
      for (let incomeIndex = 0; incomeIndex < incomeCount; incomeIndex++) {
        const tax =
          yearIncomeRemaining[incomeIndex] * incomeTaxRates[incomeIndex];
        yearIncomeRemaining[incomeIndex] -= tax;
        incomeTax += tax;
      }
    } else if (taxModel === 'bands') {
      for (let incomeIndex = 0; incomeIndex < incomeCount; incomeIndex++) {
        taxableIncomeBase +=
          yearIncomeRemaining[incomeIndex] *
          incomeTaxableFractions[incomeIndex];
      }
      if (hasIncomeTax && taxableIncomeBase > 0) {
        incomeTax =
          bandTax(taxableIncomeBase / cumulativeInflationNow) *
          cumulativeInflationNow;
        for (let incomeIndex = 0; incomeIndex < incomeCount; incomeIndex++) {
          yearIncomeRemaining[incomeIndex] -=
            incomeTax *
            ((yearIncomeRemaining[incomeIndex] *
              incomeTaxableFractions[incomeIndex]) /
              taxableIncomeBase);
        }
      }
    }

    if (withContributions) {
      for (
        let contributionIndex = 0;
        contributionIndex < contributionCount;
        contributionIndex++
      ) {
        const sourceIndex = contributionSourceIndex[contributionIndex];
        if (sourceIndex === -1 || contributionBeforeTax[contributionIndex]) {
          continue;
        }
        const scheduled =
          flatContributions[contributionIndex] +
          adjustedContributions[contributionIndex] * cumulativeInflationNow;
        const amount = Math.min(scheduled, yearIncomeRemaining[sourceIndex]);
        yearIncomeRemaining[sourceIndex] -= amount;
        yearContributionAmounts[contributionIndex] = amount;
      }
    }

    let spendableIncome = 0;
    for (let incomeIndex = 0; incomeIndex < incomeCount; incomeIndex++) {
      spendableIncome += yearIncomeRemaining[incomeIndex];
    }
    return { grossIncome, incomeTax, taxableIncomeBase, spendableIncome };
  }

  // The part of each year's planned spending the pots have to fund, in
  // today's money, after the income the year brings in. Withdrawal rules
  // anchor and measure against this path - they manage what the portfolio
  // pays out, not spending the income already covers. (An anchor at
  // today's prices; the in-year requirement uses the realized amounts.)
  const potFundedPlannedTodayByYear = new Float64Array(horizonYears + 1);
  for (let year = 1; year <= horizonYears; year++) {
    const { spendableIncome } = settleYearFlows(year, 1, true);
    const potFunded = Math.max(0, plannedTodayByYear[year] - spendableIncome);
    potFundedPlannedTodayByYear[year] = isNegligibleAmount(
      potFunded,
      plannedTodayByYear[year],
    )
      ? 0
      : potFunded;
  }

  // The first year the pots fund spending - withdrawal rules anchor here
  // and only adjust from here on, so years with nothing to withdraw
  // (accumulation before retirement, or income covering everything)
  // neither trigger nor drift them
  let firstSpendingYear = Infinity;
  for (let year = 1; year <= horizonYears; year++) {
    if (potFundedPlannedTodayByYear[year] > 0) {
      firstSpendingYear = year;
      break;
    }
  }

  // When showing values in today's money, outputs are discounted by each
  // replay's own realized inflation path
  const deflate = params.deflateToTodaysMoney === true && inflationMean != null;
  // Sequence replay runs exactly one scenario per historical start year
  // (wrapping around the end of the dataset); the simulation count input
  // doesn't apply there
  const simulationCount =
    returnModel === 'historical-sequence'
      ? historyCount
      : clamp(
          Math.round(params.simulationCount),
          MIN_SIMULATION_COUNT,
          MAX_SIMULATION_COUNT,
        );

  // Block bootstrap: with an average block of L years, each year carries
  // on to the next historical year with probability 1 - 1/L
  const blockContinueProbability =
    1 -
    1 /
      clamp(
        params.historicalBlockLength,
        MIN_HISTORICAL_BLOCK_LENGTH,
        MAX_HISTORICAL_BLOCK_LENGTH,
      );

  const random = mulberry32(params.seed ?? DEFAULT_SIMULATION_SEED);
  const nextNormal = makeNormalSampler(random);

  // Year-major balance buffers (totals across pots): balancesByYear[year][simulationIndex]
  const balancesByYear: Float64Array[] = [];
  for (let year = 0; year <= horizonYears; year++) {
    balancesByYear.push(new Float64Array(simulationCount));
  }

  const depletionCounts = new Array<number>(horizonYears + 1).fill(0);
  let survivedCount = 0;

  // The unluckiest simulation: earliest depletion, or lowest ending balance
  let worstSimIndex = 0;
  let worstDepletionYear = Infinity;
  let worstFinalBalance = Infinity;

  const startingTotal = potStartBalances.reduce(
    (sum, balance) => sum + balance,
    0,
  );
  const potBalances = new Float64Array(potCount);

  const rule = params.withdrawalRule;
  const minimumSpending = clamp(params.minimumSpending, 0, MAX_AMOUNT);

  // Keep every emitted amount within the range the formatter accepts -
  // absurd configs flat-line at the cap instead of crashing the report.
  // Capped a factor of two below MAX_FORMATTABLE_AMOUNT so chart axes can
  // round their top tick above the data maximum and still format it
  const maxEmitted = 2 ** 50;
  function toSafeAmount(value: number) {
    return clamp(value, -maxEmitted, maxEmitted);
  }
  // Starting wealth that is accessible in each simulated year. Withdrawal
  // rules measure rates against the pots that can actually fund spending -
  // a locked pension mustn't earn prosperity raises during a bridge, and
  // starts counting the moment it unlocks
  const accessibleStartByYear = new Float64Array(horizonYears + 1);
  for (let year = 1; year <= horizonYears; year++) {
    let accessibleStart = 0;
    for (let potIndex = 0; potIndex < potCount; potIndex++) {
      if (year >= potAccessFromYear[potIndex]) {
        accessibleStart += potStartBalances[potIndex];
      }
    }
    accessibleStartByYear[year] = accessibleStart;
  }

  const withdrawnTotals = new Float64Array(simulationCount);
  const depletionYearBySimulation = new Int32Array(simulationCount).fill(-1);

  const captureIndex = params.captureRunDetail ?? -1;
  const runDetail: MonteCarloRunDetailRow[] | undefined =
    captureIndex >= 0 && captureIndex < simulationCount ? [] : undefined;

  for (
    let simulationIndex = 0;
    simulationIndex < simulationCount;
    simulationIndex++
  ) {
    potBalances.set(potStartBalances);
    previousReturns.fill(0);
    let total = startingTotal;
    // Cuts/raises from the withdrawal rule compound here, applied on top of
    // the planned spending path (so they persist across spending phases)
    let adjustmentFactor = 1;
    // Floor & ceiling's withdrawal rate, anchored per run in the first
    // spending year so the first retirement withdrawal is the planned
    // amount exactly
    let floorCeilingAnchorRate = 0;
    // This replay's realized inflation path: each year draws its own rate
    // when inflation volatility is set
    let cumulativeInflation = 1;
    // Block bootstrap: the historical year the previous simulated year
    // used, so this year can carry on from it; -1 before the first year
    let previousHistoryIndex = -1;
    let ratchetStreak = 0;
    let withdrawnSum = 0;
    let depleted = false;
    let simulationDepletionYear = Infinity;

    balancesByYear[0][simulationIndex] = toSafeAmount(total);

    for (let year = 1; year <= horizonYears; year++) {
      if (!depleted) {
        const startDeflator = deflate ? 1 / cumulativeInflation : 1;

        // The year's income arrives and its contributions are settled
        // (see settleYearFlows), then the deposits land in the pots at the
        // start of the year, before the withdrawal: new money can fund
        // this year's spending and earns this year's return. Locked pots
        // receive deposits too - the access age only gates withdrawals.
        const {
          grossIncome: grossIncomeThisYear,
          incomeTax: incomeTaxThisYear,
          taxableIncomeBase,
          spendableIncome,
        } = settleYearFlows(year, cumulativeInflation, true);
        let contributionsThisYear = 0;
        let preContributionPotBalances: number[] | null = null;
        // Always sized to the pots when capturing, like the other per-pot
        // arrays, so captured rows keep one entry per pot even in plans
        // with no contributions
        const capturedPotContributions =
          runDetail && simulationIndex === captureIndex
            ? new Array<number>(potCount).fill(0)
            : null;
        if (hasContributions) {
          if (capturedPotContributions) {
            // The drill-in shows contributions as their own step, so its
            // Start balance column needs the pre-contribution snapshot
            preContributionPotBalances = Array.from(potBalances);
          }
          for (
            let contributionIndex = 0;
            contributionIndex < contributionCount;
            contributionIndex++
          ) {
            const deposit = yearContributionAmounts[contributionIndex];
            if (deposit > 0) {
              const potIndex = contributionPotIndex[contributionIndex];
              potBalances[potIndex] += deposit;
              total += deposit;
              contributionsThisYear += deposit;
              if (capturedPotContributions) {
                capturedPotContributions[potIndex] += deposit;
              }
            }
          }
        }
        // One entry per configured contribution, so the cashflow chart can
        // split the year's deposits by their source
        const capturedContributionAmounts = capturedPotContributions
          ? Array.from(yearContributionAmounts)
          : null;

        // Income pays for the year's spending first; the pots fund only
        // the rest. Everything below - the withdrawal rule, the minimum
        // floor, the requirement the pots must meet - works on that
        // pot-funded plan. Income beyond the plan is unspent: it leaves
        // the model (route it into a pot with a contribution if wanted)
        const totalPlanned = plannedTodayByYear[year] * cumulativeInflation;
        const incomeTowardsSpending = Math.min(spendableIncome, totalPlanned);
        // Income that covers the plan to within rounding noise covers it;
        // a residue would otherwise be a withdrawal the pots must fund
        const potFundedPlanned = totalPlanned - incomeTowardsSpending;
        const planned = isNegligibleAmount(potFundedPlanned, totalPlanned)
          ? 0
          : potFundedPlanned;
        const unspentIncome = spendableIncome - incomeTowardsSpending;
        // Every pot experiences the same market year: historical models
        // pick one history year for all pots (normally-drawn pots share
        // one market shock scaled by their own volatility), and the same
        // sampled year supplies this year's inflation below - keeping the
        // historical correlation between returns and inflation
        let historyIndex = -1;
        if (returnModel === 'historical-bootstrap') {
          historyIndex = Math.floor(random() * historyCount);
        } else if (returnModel === 'historical-block-bootstrap') {
          // Stationary block bootstrap: carry on to the next historical
          // year with the continue probability (wrapping past the end of
          // the data, as the replay model does), otherwise start a new
          // block at a random year. The first year always starts a block.
          // Crashes keep their aftermath within a block, yet every
          // scenario is a different chain of blocks
          historyIndex =
            previousHistoryIndex >= 0 && random() < blockContinueProbability
              ? (previousHistoryIndex + 1) % historyCount
              : Math.floor(random() * historyCount);
          previousHistoryIndex = historyIndex;
        } else if (returnModel === 'historical-sequence') {
          historyIndex = (simulationIndex + year - 1) % historyCount;
        }

        let withdrawal: number;

        // Only pots that have reached their access age can fund this year's
        // withdrawal; locked pots stay invested but untouchable
        let accessibleTotal = 0;
        for (let potIndex = 0; potIndex < potCount; potIndex++) {
          if (year >= potAccessFromYear[potIndex]) {
            accessibleTotal += potBalances[potIndex];
          }
        }

        // Apply the dynamic withdrawal rule before taking this year's
        // withdrawal. Rules only operate in years with planned spending,
        // measured from the first spending year: the anchor year takes
        // the planned amount as-is, and zero-spend years (accumulation
        // before retirement, or a later zero phase) neither adjust nor
        // drift them. Rules evaluate accessible wealth only: locked pots
        // can't fund spending, so they must not drive cuts or raises
        // until they unlock
        // The drill-in shows how the rule arrived at each year's amount;
        // captured only for the inspected run
        const isCapturedRun =
          runDetail != null && simulationIndex === captureIndex;
        let capturedRuleExplanation: MonteCarloRuleExplanation | null = null;
        let capturedMinimumApplied = false;
        if (rule.type === 'floor-ceiling') {
          if (year === firstSpendingYear) {
            floorCeilingAnchorRate =
              accessibleTotal > 0 ? planned / accessibleTotal : 0;
            if (isCapturedRun) {
              capturedRuleExplanation = {
                kind: 'anchor',
                rate: floorCeilingAnchorRate,
              };
            }
          }
          if (planned > 0 && year > firstSpendingYear) {
            // A fixed share of the accessible balance, kept within
            // limits around the planned spending
            const unclamped = floorCeilingAnchorRate * accessibleTotal;
            const floorAmount = planned * (1 - rule.floorPct);
            const ceilingAmount = planned * (1 + rule.ceilingPct);
            withdrawal = clamp(unclamped, floorAmount, ceilingAmount);
            if (isCapturedRun) {
              capturedRuleExplanation = {
                kind: 'floor-ceiling',
                rate: floorCeilingAnchorRate,
                unclamped: toSafeAmount(Math.round(unclamped * startDeflator)),
                floor: toSafeAmount(Math.round(floorAmount * startDeflator)),
                ceiling: toSafeAmount(
                  Math.round(ceilingAmount * startDeflator),
                ),
                applied:
                  unclamped < floorAmount
                    ? 'floor'
                    : unclamped > ceilingAmount
                      ? 'ceiling'
                      : 'rate',
              };
            }
          } else {
            withdrawal = planned;
          }
        } else {
          if (
            planned > 0 &&
            year > firstSpendingYear &&
            rule.type !== 'none' &&
            accessibleTotal > 0 &&
            accessibleStartByYear[year] > 0
          ) {
            const currentRate = (planned * adjustmentFactor) / accessibleTotal;
            const factorBeforeDecision = adjustmentFactor;
            let ruleAction: 'cut' | 'raise' | 'none' = 'none';
            if (rule.type === 'guardrails') {
              // Drift is measured against the planned spending path, not
              // the year-1 rate, so a deliberate phase change doesn't
              // read as a trigger - only market-driven drift does.
              // Identical to the year-1 anchor for single-phase plans.
              const referenceRate =
                potFundedPlannedTodayByYear[year] / accessibleStartByYear[year];
              if (
                currentRate >
                referenceRate * (1 + rule.preservationTriggerPct)
              ) {
                adjustmentFactor *= 1 - rule.preservationCutPct;
                ruleAction = 'cut';
              } else if (
                currentRate <
                referenceRate * (1 - rule.prosperityTriggerPct)
              ) {
                adjustmentFactor *= 1 + rule.prosperityIncreasePct;
                ruleAction = 'raise';
              }
            } else if (rule.type === 'ratcheting') {
              if (
                accessibleTotal >
                accessibleStartByYear[year] * rule.balanceThresholdMultiple
              ) {
                ratchetStreak++;
                if (ratchetStreak >= rule.consecutiveYears) {
                  adjustmentFactor *= 1 + rule.ratchetIncreasePct;
                  ratchetStreak = 0;
                  ruleAction = 'raise';
                }
              } else {
                ratchetStreak = 0;
              }
            } else if (rule.type === 'boundaries') {
              if (currentRate > rule.upperRateThreshold) {
                adjustmentFactor *= 1 - rule.upperCutPct;
                ruleAction = 'cut';
              } else if (currentRate < rule.lowerRateThreshold) {
                adjustmentFactor *= 1 + rule.lowerIncreasePct;
                ruleAction = 'raise';
              }
            }
            if (
              isCapturedRun &&
              (rule.type === 'guardrails' ||
                rule.type === 'ratcheting' ||
                rule.type === 'boundaries')
            ) {
              capturedRuleExplanation = {
                kind: 'factor',
                rule: rule.type,
                factor: adjustmentFactor,
                previousFactor: factorBeforeDecision,
                planned: toSafeAmount(Math.round(planned * startDeflator)),
                adjusted: toSafeAmount(
                  Math.round(planned * adjustmentFactor * startDeflator),
                ),
                action: ruleAction,
                ...((rule.type === 'guardrails' ||
                  rule.type === 'boundaries') && { currentRate }),
                ...(rule.type === 'guardrails' && {
                  referenceRate:
                    potFundedPlannedTodayByYear[year] /
                    accessibleStartByYear[year],
                }),
                ...(rule.type === 'ratcheting' &&
                  ruleAction === 'none' && { ratchetStreak }),
              };
            }
          }
          withdrawal = planned * adjustmentFactor;
        }
        // The minimum spending floor belongs to the withdrawal rule system (the UI
        // only offers it alongside a rule); with no rule active the planned
        // spending is taken as-is. It guards against rule-driven cuts, so
        // it only applies in years with planned spending - a deliberate
        // zero-spend phase takes nothing. Like the phase amounts it's in
        // today's money, so it rises with this replay's inflation path.
        // It is a floor on spending, so income counts towards it and the
        // pots only top the year up to it. It never lifts spending above
        // the plan itself: a floor sized for full retirement must not
        // inflate a cheaper phase, such as part-time years before it
        const minimumThisYear = minimumSpending * cumulativeInflation;
        const minimumFromPots = Math.min(
          planned,
          Math.max(0, minimumThisYear - incomeTowardsSpending),
        );
        if (
          rule.type !== 'none' &&
          minimumSpending > 0 &&
          planned > 0 &&
          withdrawal < minimumFromPots
        ) {
          withdrawal = minimumFromPots;
          if (isCapturedRun) {
            capturedMinimumApplied = true;
          }
        }

        // The year's planned net spending: the part income covers plus the
        // pot-funded part after the withdrawal rule's adjustment and the
        // spending floor, before affordability capping. The cashflow chart
        // plots it against the actual flows so shortfalls stand out
        const plannedSpendingThisYear = incomeTowardsSpending + withdrawal;

        const yearStartTotal = total;
        // The spending requirement is net of tax; withdrawalTaken is the
        // gross that leaves the pots to deliver it
        const netRequired = withdrawal;
        let withdrawalTaken: number;
        let netDelivered: number;
        let fundingShortfall = false;
        // Unspent money saved into the surplus pot this year (0 without one)
        let surplusSavedThisYear = 0;

        // Per-pot balances at the point of failure: accessible pots are
        // consumed, locked pots keep their money
        let failurePotSnapshot: number[] | null = null;
        const capturedPotReturns =
          runDetail && simulationIndex === captureIndex
            ? new Array<number | null>(potCount).fill(null)
            : null;
        const capturedPotWithdrawals = capturedPotReturns
          ? new Array<number>(potCount).fill(0)
          : null;
        const capturedPotTaxes = capturedPotReturns
          ? new Array<number>(potCount).fill(0)
          : null;
        const capturedPotTaxables = capturedPotReturns
          ? new Array<number>(potCount).fill(0)
          : null;
        const capturedPotFees = capturedPotReturns
          ? new Array<number>(potCount).fill(0)
          : null;
        // Snapshot taken before the withdrawal touches the balances; with
        // contributions in play, the pre-contribution snapshot from the
        // top of the year is the displayed starting point
        const capturedPotStartBalances = capturedPotReturns
          ? (preContributionPotBalances ?? Array.from(potBalances))
          : null;

        // One-off withdrawals come out first, in config order. Under the
        // bands model each one's taxable slice stacks on the income's and
        // the regular withdrawal is then taxed above all of it. A lump sum
        // the accessible pots can't fund takes what is there and fails the
        // year, like unfunded spending
        let lumpSumGrossThisYear = 0;
        let lumpSumTaxThisYear = 0;
        let lumpSumTaxableSlice = 0;
        let lumpSumShortfall = false;
        let accessibleAfterLumpSums = accessibleTotal;
        const capturedLumpSumNets = capturedPotReturns
          ? new Array<number>(lumpSumCount).fill(0)
          : null;
        const capturedPotLumpSums = capturedPotReturns
          ? new Array<number>(potCount).fill(0)
          : null;
        if (hasLumpSums && hasLumpSumByYear[year]) {
          lumpSumTakes.fill(0);
          settleLumpSumNets(year, cumulativeInflation);
          for (
            let lumpSumIndex = 0;
            lumpSumIndex < lumpSumCount;
            lumpSumIndex++
          ) {
            const net = yearLumpSumNets[lumpSumIndex];
            if (capturedLumpSumNets) {
              capturedLumpSumNets[lumpSumIndex] = net;
            }
            if (net <= 0) {
              continue;
            }
            const taxableBase = taxableIncomeBase + lumpSumTaxableSlice;
            let gross = grossUpLumpSum(
              net,
              lumpSumIndex,
              cumulativeInflation,
              taxableBase,
            );
            if (gross > accessibleAfterLumpSums) {
              // Short by rounding noise is not short
              if (!isNegligibleAmount(gross - accessibleAfterLumpSums, gross)) {
                lumpSumShortfall = true;
              }
              gross = accessibleAfterLumpSums;
            }
            const tax = taxOnLumpSumGross(
              gross,
              lumpSumIndex,
              cumulativeInflation,
              taxableBase,
            );
            allocateLumpSumTakes(
              gross,
              year,
              lumpSumSourcePotIndex[lumpSumIndex],
              accessibleAfterLumpSums,
            );
            accessibleAfterLumpSums -= gross;
            lumpSumGrossThisYear += gross;
            lumpSumTaxThisYear += tax;
            if (taxModel === 'bands') {
              lumpSumTaxableSlice +=
                gross * lumpSumTaxableFractions[lumpSumIndex];
            }
          }
          withdrawnSum = toSafeAmount(
            withdrawnSum + lumpSumGrossThisYear * startDeflator,
          );
          if (capturedPotLumpSums) {
            for (let potIndex = 0; potIndex < potCount; potIndex++) {
              capturedPotLumpSums[potIndex] = lumpSumTakes[potIndex];
            }
          }
        }
        const taxableBaseForWithdrawal =
          taxableIncomeBase + lumpSumTaxableSlice;

        // Net capacity: what withdrawing every accessible penny would
        // actually deliver after tax. The full-drain split is only worth
        // computing when a shortfall is actually possible - even taxed at
        // the highest marginal rate, capacity above the requirement means
        // the plan funds this year
        let accessibleNetCapacity = accessibleAfterLumpSums;
        if (hasTax && accessibleAfterLumpSums * minNetFactor <= netRequired) {
          computeTakes(accessibleAfterLumpSums, year, accessibleAfterLumpSums);
          accessibleNetCapacity =
            accessibleAfterLumpSums -
            taxForTakes(cumulativeInflation, taxableBaseForWithdrawal);
        }

        // A shortfall needs an actual requirement: a zero-spend year with
        // nothing accessible (e.g. before delayed contributions start, or
        // while every pot is still locked) is not a failure. Exactly enough
        // is enough - a pot emptied to the penny funded the year, and next
        // year's income or contributions may refill it - and so is enough
        // to within rounding noise
        const netShortfall = netRequired - accessibleNetCapacity;
        if (
          lumpSumShortfall ||
          (netRequired > 0 &&
            netShortfall > 0 &&
            !isNegligibleAmount(netShortfall, netRequired))
        ) {
          fundingShortfall = true;
          // The accessible pots can't cover this year's spending (locked
          // pots may still hold money, but the plan failed to fund it);
          // they get emptied for whatever net they can deliver
          withdrawnSum = toSafeAmount(
            withdrawnSum + accessibleAfterLumpSums * startDeflator,
          );
          withdrawalTaken = accessibleAfterLumpSums;
          netDelivered = Math.max(0, accessibleNetCapacity);
          if (runDetail && simulationIndex === captureIndex) {
            failurePotSnapshot = Array.from(potBalances, (balance, potIndex) =>
              year >= potAccessFromYear[potIndex] ? 0 : Math.round(balance),
            );
            if (capturedPotWithdrawals) {
              for (let potIndex = 0; potIndex < potCount; potIndex++) {
                capturedPotWithdrawals[potIndex] =
                  year >= potAccessFromYear[potIndex]
                    ? potBalances[potIndex]
                    : 0;
              }
            }
            if (capturedPotTaxes) {
              // potTakes still holds the everything-accessible split from
              // the net-capacity check above
              attributeTaxToPots(
                accessibleAfterLumpSums - netDelivered,
                capturedPotTaxes,
              );
            }
            if (capturedPotTaxables && hasTax) {
              captureTaxables(capturedPotTaxables);
            }
          }
          potBalances.fill(0);
          total = 0;
          depleted = true;
          simulationDepletionYear = year;
          depletionCounts[year]++;
        } else {
          // Solve the gross withdrawal that delivers the net requirement,
          // taxed on the pot split it would be taken as
          let grossTotal = netRequired;
          if (hasTax) {
            grossTotal = solveGross(netRequired, gross => {
              computeTakes(gross, year, accessibleAfterLumpSums);
              return taxForTakes(cumulativeInflation, taxableBaseForWithdrawal);
            });
          }
          // Never take more than the pots hold: a requirement met to
          // within rounding noise is a hair above what is accessible
          grossTotal = Math.min(grossTotal, accessibleAfterLumpSums);

          computeTakes(grossTotal, year, accessibleAfterLumpSums);
          for (let potIndex = 0; potIndex < potCount; potIndex++) {
            potBalances[potIndex] -= potTakes[potIndex];
          }
          withdrawnSum = toSafeAmount(
            withdrawnSum + grossTotal * startDeflator,
          );
          withdrawalTaken = grossTotal;
          netDelivered = netRequired;

          if (capturedPotWithdrawals) {
            for (let potIndex = 0; potIndex < potCount; potIndex++) {
              capturedPotWithdrawals[potIndex] = potTakes[potIndex];
            }
          }
          if (capturedPotTaxes) {
            attributeTaxToPots(grossTotal - netRequired, capturedPotTaxes);
          }
          if (capturedPotTaxables && hasTax) {
            captureTaxables(capturedPotTaxables);
          }

          // Income the plan didn't need is saved into the surplus pot
          // before growth, like a contribution. Without a surplus pot it
          // leaves the plan.
          if (surplusPotIndex !== -1) {
            surplusSavedThisYear = unspentIncome;
            potBalances[surplusPotIndex] += surplusSavedThisYear;
          }

          const marketShock = hasNormalDrawPotByYear[year] ? nextNormal() : 0;

          total = 0;
          for (let potIndex = 0; potIndex < potCount; potIndex++) {
            if (potBalances[potIndex] > 0) {
              const weights = potWeightsByYear[potIndex][year];
              const yearReturn =
                weights != null && historyIndex >= 0
                  ? weights.stocks * history[historyIndex].stocks +
                    weights.bonds * history[historyIndex].bonds +
                    weights.cash * history[historyIndex].cash
                  : potMeanByYear[potIndex][year] +
                    potStdDevByYear[potIndex][year] * marketShock;
              if (capturedPotReturns) {
                capturedPotReturns[potIndex] = yearReturn;
              }
              previousReturns[potIndex] = yearReturn;
              potBalances[potIndex] *= 1 + yearReturn;
              if (potBalances[potIndex] <= 0) {
                // A sub-(-100%) return draw wiped this pot out
                potBalances[potIndex] = 0;
              }
            }
            total += potBalances[potIndex];
          }
          // Empty pots are not a failure in themselves: the plan only
          // fails in a year whose spending can't be funded (the shortfall
          // above). Future contributions or income may still carry it.
        }

        // Realize this year's inflation. Historical models take the
        // sampled year's actual US inflation - the same year that set the
        // returns - so high-inflation years keep their high-inflation
        // markets. The normal model draws from the user's settings
        // (random around the mean when volatility is set, fixed otherwise)
        let yearInflationRate: number | null = null;
        if (inflationMean != null) {
          yearInflationRate =
            historyIndex >= 0
              ? history[historyIndex].inflation
              : inflationStdDev > 0
                ? Math.max(-0.9, inflationMean + inflationStdDev * nextNormal())
                : inflationMean;
          cumulativeInflation *= 1 + yearInflationRate;
        }

        // Management fees come out at the end of the year, after growth
        // and inflation: a percentage of each pot's balance plus a fixed
        // amount (optionally inflation-adjusted so it stays constant in
        // today's money). Fees can deplete a plan on their own.
        let feesThisYear = 0;
        if (hasFees && !fundingShortfall && total > 0) {
          for (let potIndex = 0; potIndex < potCount; potIndex++) {
            if (potBalances[potIndex] <= 0) {
              continue;
            }
            const fee =
              potBalances[potIndex] * potFeeRateByYear[potIndex][year] +
              potFeeFixedByYear[potIndex][year] *
                (potFeeAdjustsByYear[potIndex][year] ? cumulativeInflation : 1);
            const charged = Math.min(potBalances[potIndex], fee);
            potBalances[potIndex] -= charged;
            feesThisYear += charged;
            if (capturedPotFees) {
              capturedPotFees[potIndex] = charged;
            }
          }
          total = 0;
          for (let potIndex = 0; potIndex < potCount; potIndex++) {
            total += potBalances[potIndex];
          }
        }
        const endDeflator = deflate ? 1 / cumulativeInflation : 1;

        if (runDetail && simulationIndex === captureIndex) {
          // Every emitted amount is deflated, rounded, and kept within the
          // formatter-safe range - one mechanism so a new field can't
          // forget the wrapper
          const emit = (value: number, deflator: number) =>
            toSafeAmount(Math.round(value * deflator));
          // Per-pot amounts are rounded so they sum exactly to their row's
          // already-rounded total: floor each part, then hand the leftover
          // cents to the parts that lost the most in flooring (largest
          // remainder, ties to the lower pot index). Independently rounded
          // parts can visibly disagree with the total by a cent or two.
          const emitParts = (
            values: ArrayLike<number> | null,
            deflator: number,
            target: number,
          ) => {
            if (!values) {
              return [];
            }
            const scaled = Array.from(values, value => value * deflator);
            const parts = scaled.map(Math.floor);
            const shortfall =
              target - parts.reduce((sum, part) => sum + part, 0);
            if (shortfall < 0 || shortfall > parts.length) {
              // The parts don't reconcile with this target (safe-amount
              // clamping, or a degenerate float path) - fall back to
              // independent rounding rather than distorting them
              return Array.from(values, value => emit(value, deflator));
            }
            const byLargestRemainder = parts
              .map((_, partIndex) => partIndex)
              .sort(
                (partIndexA, partIndexB) =>
                  scaled[partIndexB] -
                    parts[partIndexB] -
                    (scaled[partIndexA] - parts[partIndexA]) ||
                  partIndexA - partIndexB,
              );
            for (let centIndex = 0; centIndex < shortfall; centIndex++) {
              parts[byLargestRemainder[centIndex]] += 1;
            }
            return parts.map(toSafeAmount);
          };
          // The displayed starting balance excludes contributions - the
          // drill-in's chain is start + contributions - withdrawal +
          // growth - fees = end
          const startBalance = emit(
            yearStartTotal - contributionsThisYear,
            startDeflator,
          );
          const contributions = emit(contributionsThisYear, startDeflator);
          const withdrawal = emit(withdrawalTaken, startDeflator);
          const lumpSumWithdrawal = emit(lumpSumGrossThisYear, startDeflator);
          const lumpSumTax = emit(lumpSumTaxThisYear, startDeflator);
          const taxPaid = emit(withdrawalTaken - netDelivered, startDeflator);
          const income = emit(grossIncomeThisYear, startDeflator);
          const base = {
            year,
            startBalance,
            plannedSpending: emit(plannedSpendingThisYear, startDeflator),
            spent: emit(incomeTowardsSpending + netDelivered, startDeflator),
            ...(capturedRuleExplanation != null && {
              ruleExplanation: capturedRuleExplanation,
            }),
            ...(capturedMinimumApplied && { minimumApplied: true }),
            // A rate, not an amount - passed through undeflated
            inflation: yearInflationRate,
            income,
            incomeAmounts: emitParts(yearIncomeGross, startDeflator, income),
            incomeTax: emit(incomeTaxThisYear, startDeflator),
            unspentIncome: emit(unspentIncome, startDeflator),
            surplusSaved: emit(surplusSavedThisYear, startDeflator),
            contributions,
            potContributions: emitParts(
              capturedPotContributions,
              startDeflator,
              contributions,
            ),
            contributionAmounts: emitParts(
              capturedContributionAmounts,
              startDeflator,
              contributions,
            ),
            withdrawal,
            taxPaid,
            potWithdrawals: emitParts(
              capturedPotWithdrawals,
              startDeflator,
              withdrawal,
            ),
            potTaxes: emitParts(capturedPotTaxes, startDeflator, taxPaid),
            lumpSumWithdrawal,
            lumpSumTax,
            // The requested nets reconcile with gross - tax on a funded
            // year; on a failure year they exceed it and emitParts falls
            // back to rounding each on its own
            lumpSumAmounts: emitParts(
              capturedLumpSumNets,
              startDeflator,
              lumpSumWithdrawal - lumpSumTax,
            ),
            potLumpSums: emitParts(
              capturedPotLumpSums,
              startDeflator,
              lumpSumWithdrawal,
            ),
            // No displayed total to reconcile against
            potTaxables: (capturedPotTaxables ?? []).map(taxable =>
              emit(taxable, startDeflator),
            ),
            potStartBalances: emitParts(
              capturedPotStartBalances,
              startDeflator,
              startBalance,
            ),
          };
          if (fundingShortfall) {
            // The plan failed to fund this year's spending; any remaining
            // balance was locked in pots not yet accessible, not lost to
            // markets. Accessible pots gave up everything they had.
            const locked = emit(
              yearStartTotal - lumpSumGrossThisYear - withdrawalTaken,
              startDeflator,
            );
            runDetail.push({
              ...base,
              growth: 0,
              feesPaid: 0,
              // No fees on a shortfall year - the plan stops before the
              // end-of-year charge
              potFees: (capturedPotFees ?? []).map(() => 0),
              endBalance: 0,
              // The snapshot is the locked money the failure note reports
              potBalances: emitParts(failurePotSnapshot, startDeflator, locked),
              potReturns: capturedPotReturns ?? [],
              ...(locked > 0 && { inaccessibleBalance: locked }),
            });
          } else {
            const feesPaid = emit(feesThisYear, endDeflator);
            const endBalance = emit(total, endDeflator);
            runDetail.push({
              ...base,
              // In today's money, growth is the real gain: the inflation
              // drag comes out of it. Fees are reported separately, so
              // growth stays pure market performance
              growth: toSafeAmount(
                Math.round(
                  (total + feesThisYear) * endDeflator -
                    (yearStartTotal -
                      withdrawalTaken -
                      lumpSumGrossThisYear +
                      surplusSavedThisYear) *
                      startDeflator,
                ),
              ),
              feesPaid,
              potFees: emitParts(capturedPotFees, endDeflator, feesPaid),
              endBalance,
              potBalances: emitParts(potBalances, endDeflator, endBalance),
              potReturns: (capturedPotReturns ?? []).map(potReturn =>
                potReturn == null
                  ? null
                  : (1 + potReturn) * (endDeflator / startDeflator) - 1,
              ),
            });
          }
        }

        // Store this replay's balance, in today's money when deflating
        balancesByYear[year][simulationIndex] = toSafeAmount(
          total * endDeflator,
        );
      } else if (runDetail && simulationIndex === captureIndex) {
        // Capture-only: chart the plan's unfunded tail. Nothing moves
        // and no RNG is drawn (adding draws here would shift the stream
        // and change results), so cumulativeInflation stays frozen at
        // the failure year's level and amounts are priced there. Income
        // keeps arriving and still covers what it can; the withdrawal
        // rule's running adjustment persists on the pot-funded part, so
        // the tail continues the funded years' plan rather than jumping
        // back to the unadjusted schedule (a no-op for rules without one).
        // Contributions stop - there is no live plan to pay into.
        const frozenDeflator = deflate ? 1 / cumulativeInflation : 1;
        const emitFrozen = (value: number) =>
          toSafeAmount(Math.round(value * frozenDeflator));
        const {
          grossIncome: tailGrossIncome,
          incomeTax: tailIncomeTax,
          spendableIncome: tailSpendableIncome,
        } = settleYearFlows(year, cumulativeInflation, false);
        const tailTotalPlanned = plannedTodayByYear[year] * cumulativeInflation;
        const tailIncomeTowardsSpending = Math.min(
          tailSpendableIncome,
          tailTotalPlanned,
        );
        const tailIncome = emitFrozen(tailGrossIncome);
        // The one-offs the plan still called for, charted unfunded like
        // the spending
        if (hasLumpSums) {
          settleLumpSumNets(year, cumulativeInflation);
        }
        // The pot-funded part of the plan, with the rule's adjustment and
        // the spending floor applied exactly as in a funded year
        const tailPotFundedPlan = tailTotalPlanned - tailIncomeTowardsSpending;
        let tailAdjustedPlan = tailPotFundedPlan * adjustmentFactor;
        if (
          rule.type !== 'none' &&
          minimumSpending > 0 &&
          tailPotFundedPlan > 0
        ) {
          tailAdjustedPlan = Math.max(
            tailAdjustedPlan,
            Math.min(
              tailPotFundedPlan,
              minimumSpending * cumulativeInflation - tailIncomeTowardsSpending,
            ),
          );
        }
        runDetail.push({
          year,
          afterDepletion: true,
          startBalance: 0,
          plannedSpending: emitFrozen(
            tailIncomeTowardsSpending + Math.max(0, tailAdjustedPlan),
          ),
          // Only the income still reaches spending once the pots are gone
          spent: emitFrozen(tailIncomeTowardsSpending),
          withdrawal: 0,
          growth: 0,
          endBalance: 0,
          potBalances: new Array<number>(potCount).fill(0),
          potStartBalances: new Array<number>(potCount).fill(0),
          inflation: null,
          income: tailIncome,
          incomeAmounts: Array.from(yearIncomeGross, gross =>
            emitFrozen(gross),
          ),
          incomeTax: emitFrozen(tailIncomeTax),
          unspentIncome: emitFrozen(
            tailSpendableIncome - tailIncomeTowardsSpending,
          ),
          surplusSaved: 0,
          contributions: 0,
          potContributions: new Array<number>(potCount).fill(0),
          contributionAmounts: new Array<number>(contributionCount).fill(0),
          potWithdrawals: new Array<number>(potCount).fill(0),
          potTaxes: new Array<number>(potCount).fill(0),
          potTaxables: new Array<number>(potCount).fill(0),
          taxPaid: 0,
          lumpSumWithdrawal: 0,
          lumpSumTax: 0,
          lumpSumAmounts: hasLumpSums
            ? Array.from(yearLumpSumNets, net => emitFrozen(net))
            : new Array<number>(lumpSumCount).fill(0),
          potLumpSums: new Array<number>(potCount).fill(0),
          feesPaid: 0,
          potFees: new Array<number>(potCount).fill(0),
          potReturns: new Array<number | null>(potCount).fill(null),
        });
      }
      // Post-depletion years otherwise stay at zero (total is 0 here)
    }

    withdrawnTotals[simulationIndex] = withdrawnSum;
    if (simulationDepletionYear !== Infinity) {
      depletionYearBySimulation[simulationIndex] = simulationDepletionYear;
    }

    if (!depleted) {
      survivedCount++;
    }

    if (
      simulationDepletionYear < worstDepletionYear ||
      (simulationDepletionYear === worstDepletionYear &&
        total < worstFinalBalance)
    ) {
      worstSimIndex = simulationIndex;
      worstDepletionYear = simulationDepletionYear;
      worstFinalBalance = total;
    }
  }

  const worstRunPath: number[] = [];
  for (let year = 0; year <= horizonYears; year++) {
    worstRunPath.push(Math.round(balancesByYear[year][worstSimIndex]));
  }

  const percentileBands: MonteCarloPercentileBand[] = [];
  // The final year's sorted balances double as the median-ending-balance
  // source below, saving a second sort of the same array
  let finalSorted = new Float64Array(0);
  for (let year = 0; year <= horizonYears; year++) {
    const sorted = balancesByYear[year].slice().sort();
    if (year === horizonYears) {
      finalSorted = sorted;
    }
    percentileBands.push({
      year,
      p5: Math.round(percentileOfSorted(sorted, 0.05)),
      p10: Math.round(percentileOfSorted(sorted, 0.1)),
      p25: Math.round(percentileOfSorted(sorted, 0.25)),
      p30: Math.round(percentileOfSorted(sorted, 0.3)),
      p50: Math.round(percentileOfSorted(sorted, 0.5)),
      p70: Math.round(percentileOfSorted(sorted, 0.7)),
      p75: Math.round(percentileOfSorted(sorted, 0.75)),
      p90: Math.round(percentileOfSorted(sorted, 0.9)),
    });
  }

  const depletionHistogram: Array<{ year: number; count: number }> = [];
  for (let year = 1; year <= horizonYears; year++) {
    depletionHistogram.push({ year, count: depletionCounts[year] });
  }

  const depletionProbabilityByYear: number[] = [0];
  let cumulativeDepleted = 0;
  for (let year = 1; year <= horizonYears; year++) {
    cumulativeDepleted += depletionCounts[year];
    depletionProbabilityByYear.push(cumulativeDepleted / simulationCount);
  }

  // Earliest/median/latest failure years straight from the histogram
  // counts (no need to materialize one entry per failed simulation)
  const totalDepleted = simulationCount - survivedCount;
  let earliestDepletionYear: number | null = null;
  let latestDepletionYear: number | null = null;
  let medianDepletionYear: number | null = null;
  const medianTargetIndex = Math.floor((totalDepleted - 1) / 2);
  let seenDepleted = 0;
  for (let year = 1; year <= horizonYears; year++) {
    if (depletionCounts[year] === 0) {
      continue;
    }
    earliestDepletionYear ??= year;
    latestDepletionYear = year;
    if (medianDepletionYear == null) {
      seenDepleted += depletionCounts[year];
      if (seenDepleted > medianTargetIndex) {
        medianDepletionYear = year;
      }
    }
  }

  const withdrawnSorted = withdrawnTotals.slice().sort();

  return {
    successRate: survivedCount / simulationCount,
    percentileBands,
    depletionHistogram,
    depletionProbabilityByYear,
    medianEndingBalance: Math.round(percentileOfSorted(finalSorted, 0.5)),
    medianTotalWithdrawn: Math.round(percentileOfSorted(withdrawnSorted, 0.5)),
    medianDepletionYear,
    earliestDepletionYear,
    latestDepletionYear,
    worstRunPath,
    endingBalances: balancesByYear[horizonYears].slice(),
    depletionYearBySimulation,
    totalWithdrawnBySimulation: withdrawnTotals,
    runDetail,
    simulationCount,
    horizonYears,
  };
}
