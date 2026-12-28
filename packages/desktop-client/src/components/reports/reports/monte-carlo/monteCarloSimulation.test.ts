import i18next from 'i18next';
import { describe, expect, it } from 'vitest';

import {
  ALLOCATION_PRESETS,
  createMonteCarloIncomeStream,
  createMonteCarloInvestmentPhase,
  createMonteCarloPot,
  createMonteCarloSpendingPhase,
  getHistoricalMixStats,
  getHistoricalPresetStats,
  getMonteCarloHorizonYears,
  getMonteCarloPotLabel,
  getPotAssetWeights,
  getPotInvestmentAtAge,
  MAX_AMOUNT,
  MAX_HORIZON_YEARS,
  MIN_HORIZON_YEARS,
  MIN_SIMULATION_COUNT,
  MONTE_CARLO_DEFAULTS,
  monteCarloConfigFromMeta,
  runMonteCarloSimulation,
  WITHDRAWAL_RULE_DEFAULTS,
} from './monteCarloSimulation';
import type {
  MonteCarloContribution,
  MonteCarloIncomeStream,
  MonteCarloInvestmentPhase,
  MonteCarloLumpSum,
  MonteCarloParams,
  MonteCarloPot,
} from './monteCarloSimulation';

function makeContribution(
  overrides: Partial<MonteCarloContribution> = {},
): MonteCarloContribution {
  return {
    id: 'contribution-1',
    name: 'Test contribution',
    potId: 'pot-1',
    fromAge: null,
    toAge: null,
    annualAmount: 1_000_000,
    adjustsWithInflation: false,
    sourceIncomeStreamId: null,
    beforeTax: false,
    ...overrides,
  };
}

function makeIncomeStream(
  overrides: Partial<MonteCarloIncomeStream> = {},
): MonteCarloIncomeStream {
  return {
    id: 'income-1',
    name: 'Test income',
    fromAge: null,
    toAge: null,
    annualAmount: 1_000_000,
    adjustsWithInflation: false,
    taxRate: 0,
    taxableFraction: 1,
    ...overrides,
  };
}

function makeLumpSum(
  overrides: Partial<MonteCarloLumpSum> = {},
): MonteCarloLumpSum {
  return {
    id: 'lump-sum-1',
    name: 'Test lump sum',
    age: 60,
    amount: 1_000_000,
    adjustsWithInflation: false,
    sourcePotId: null,
    taxRate: 0,
    taxableFraction: 1,
    ...overrides,
  };
}

function makePot(overrides: Partial<MonteCarloPot> = {}): MonteCarloPot {
  return {
    id: 'pot-1',
    name: 'Test pot',
    startingBalance: 50_000_000,
    allocationPreset: 'custom',
    allocationStocks: 0.6,
    allocationBonds: 0.4,
    allocationCash: 0,
    expectedReturnMean: 0.06,
    returnStdDev: 0.1,
    accessAge: null,
    accountId: null,
    withdrawalTaxRate: 0,
    taxableFraction: 1,
    annualFeeFixed: 0,
    feeAdjustsWithInflation: false,
    annualFeeRate: 0,
    isSurplus: false,
    investmentPhases: [],
    ...overrides,
  };
}

function makeParams(
  overrides: Partial<MonteCarloParams> & { annualWithdrawal?: number } = {},
  potOverrides: Partial<MonteCarloPot> = {},
): MonteCarloParams {
  // Convenience: a plain annualWithdrawal becomes a single spending phase
  const { annualWithdrawal = 2_000_000, ...rest } = overrides;
  return {
    pots: [makePot(potOverrides)],
    withdrawalStrategy: 'proportional',
    returnModel: 'normal',
    withdrawalRule: WITHDRAWAL_RULE_DEFAULTS,
    minimumSpending: 0,
    currentAge: 60,
    spendingPhases: [
      { id: 'phase-1', name: '', fromAge: null, annualWithdrawal },
    ],
    contributions: [],
    incomeStreams: [],
    lumpSums: [],
    inflationMean: null,
    inflationStdDev: 0,
    taxModel: 'flat',
    taxBands: [],
    horizonYears: 30,
    simulationCount: 1000,
    historicalBlockLength: 10,
    seed: 42,
    ...rest,
  };
}

// Independent restatement of the deterministic (zero volatility) recurrence:
// withdrawal at the start of each year, then growth on the remainder.
function deterministicDepletionYear(
  startingBalance: number,
  withdrawal: number,
  annualReturn: number,
  inflationRate: number | null,
  horizonYears: number,
) {
  let balance = startingBalance;
  let currentWithdrawal = withdrawal;
  for (let year = 1; year <= horizonYears; year++) {
    balance -= currentWithdrawal;
    if (balance <= 0) {
      return year;
    }
    balance *= 1 + annualReturn;
    if (inflationRate != null) {
      currentWithdrawal *= 1 + inflationRate;
    }
  }
  return null;
}

const i18n = i18next.createInstance();
void i18n.init({
  lng: 'en',
  initAsync: false,
  resources: { en: { translation: {} } },
  interpolation: { escapeValue: false },
});

describe('surplus pot defaults', () => {
  it('starts new plans with a surplus cash pot ahead of an ordinary pot', () => {
    expect(MONTE_CARLO_DEFAULTS.pots.map(pot => pot.isSurplus)).toEqual([
      true,
      false,
    ]);
    expect(MONTE_CARLO_DEFAULTS.pots[0]).toMatchObject({
      startingBalance: 0,
      accessAge: null,
      withdrawalTaxRate: 0,
      taxableFraction: 0,
      annualFeeRate: 0,
      annualFeeFixed: 0,
    });
  });

  it('drops saved investment phases that have no start age', () => {
    const config = monteCarloConfigFromMeta({
      pots: [
        {
          id: 'saved-pot',
          allocationPreset: 'equity-100',
          investmentPhases: [
            { id: 'no-age', allocationPreset: 'cash' },
            { id: 'at-70', fromAge: 70, allocationPreset: 'cash' },
          ],
        },
      ],
    });
    const [pot] = config.pots;
    expect(pot.investmentPhases.map(phase => phase.id)).toEqual(['at-70']);
    // The pot's own allocation still applies before the first phase
    expect(getPotInvestmentAtAge(pot, 52, 60).weights).toEqual(
      getPotAssetWeights(pot),
    );
  });

  it('keeps saved plans without a surplus pot unchanged', () => {
    const config = monteCarloConfigFromMeta({
      pots: [{ id: 'saved-pot', startingBalance: 500_000 }],
    });
    expect(config.pots.map(pot => pot.isSurplus)).toEqual([false]);
  });

  it('numbers ordinary pots without counting the surplus pot', () => {
    const translate = i18n.t;
    const pots = MONTE_CARLO_DEFAULTS.pots;
    expect(getMonteCarloPotLabel(pots, 0, translate)).toBe('Surplus cash');
    expect(getMonteCarloPotLabel(pots, 1, translate)).toBe('Pot 1');
    expect(
      getMonteCarloPotLabel(
        [...pots, { ...pots[1], name: 'ISA' }],
        2,
        translate,
      ),
    ).toBe('ISA');
  });
});

describe('loading a saved plan', () => {
  // A plan saved by a newer app version, or edited by hand, can hold
  // settings and values this version has never heard of; the cast stands
  // in for a budget that arrived that way
  function savedPlan(meta: unknown) {
    return meta as Parameters<typeof monteCarloConfigFromMeta>[0];
  }

  it('round-trips the defaults', () => {
    expect(monteCarloConfigFromMeta(MONTE_CARLO_DEFAULTS)).toEqual(
      MONTE_CARLO_DEFAULTS,
    );
  });

  it('loads an older plan that only knew pots and spending', () => {
    const config = monteCarloConfigFromMeta({
      pots: [{ id: 'isa', startingBalance: 10_000_000 }],
      spendingPhases: [{ id: 'retired', annualWithdrawal: 400_000 }],
    });
    expect(config).toEqual({
      ...MONTE_CARLO_DEFAULTS,
      pots: [{ ...createMonteCarloPot('isa'), startingBalance: 10_000_000 }],
      spendingPhases: [
        {
          ...createMonteCarloSpendingPhase('retired'),
          annualWithdrawal: 400_000,
        },
      ],
    });
  });

  it('falls back to the default for a choice it does not know', () => {
    const config = monteCarloConfigFromMeta(
      savedPlan({
        returnModel: 'quantum',
        withdrawalStrategy: 'random',
        taxModel: 'progressive',
        withdrawalRule: { type: 'magic' },
        pots: [
          {
            id: 'isa',
            allocationPreset: 'crypto',
            investmentPhases: [
              {
                id: 'later',
                fromAge: 65,
                transition: 'leap',
                allocationPreset: 'crypto',
              },
            ],
          },
        ],
      }),
    );
    expect(config.returnModel).toBe('normal');
    expect(config.withdrawalStrategy).toBe('proportional');
    expect(config.taxModel).toBe('flat');
    expect(config.withdrawalRule.type).toBe('none');
    const [pot] = config.pots;
    expect(pot.allocationPreset).toBe(
      createMonteCarloPot('isa').allocationPreset,
    );
    expect(pot.investmentPhases[0].transition).toBe('at-once');
    // An unknown preset on a phase falls back to the pot's own
    expect(pot.investmentPhases[0].allocationPreset).toBe(pot.allocationPreset);
  });

  it('falls back to the default for a number of the wrong type', () => {
    const config = monteCarloConfigFromMeta(
      savedPlan({
        currentAge: '40',
        targetAge: Number.NaN,
        simulationCount: null,
        minimumSpending: 'none',
        inflationStdDev: Number.POSITIVE_INFINITY,
        withdrawalRule: { type: 'guardrails', prosperityTriggerPct: '20%' },
        pots: [{ id: 'isa', startingBalance: 'lots', accessAge: 'never' }],
        taxBands: [{ id: 'band', from: 0, rate: '20' }],
        incomeStreams: [{ id: 'pension', annualAmount: [], fromAge: '67' }],
      }),
    );
    expect(config.currentAge).toBe(MONTE_CARLO_DEFAULTS.currentAge);
    expect(config.targetAge).toBe(MONTE_CARLO_DEFAULTS.targetAge);
    expect(config.simulationCount).toBe(MONTE_CARLO_DEFAULTS.simulationCount);
    expect(config.minimumSpending).toBe(MONTE_CARLO_DEFAULTS.minimumSpending);
    expect(config.inflationStdDev).toBe(MONTE_CARLO_DEFAULTS.inflationStdDev);
    expect(config.withdrawalRule).toEqual({
      ...WITHDRAWAL_RULE_DEFAULTS,
      type: 'guardrails',
    });
    expect(config.pots[0].startingBalance).toBe(
      createMonteCarloPot('isa').startingBalance,
    );
    expect(config.pots[0].accessAge).toBeNull();
    expect(config.taxBands[0].rate).toBe(0);
    expect(config.incomeStreams[0].annualAmount).toBe(
      createMonteCarloIncomeStream('pension').annualAmount,
    );
    expect(config.incomeStreams[0].fromAge).toBeNull();
  });

  it('keeps null where null is a setting of its own', () => {
    const config = monteCarloConfigFromMeta({
      inflationMean: null,
      pots: [{ id: 'isa', accessAge: null, accountId: null }],
      spendingPhases: [{ id: 'now', fromAge: null }],
      contributions: [
        {
          id: 'saving',
          potId: 'isa',
          fromAge: null,
          toAge: null,
          sourceIncomeStreamId: null,
        },
      ],
    });
    expect(config.inflationMean).toBeNull();
    expect(config.pots[0].accessAge).toBeNull();
    expect(config.pots[0].accountId).toBeNull();
    expect(config.spendingPhases[0].fromAge).toBeNull();
    expect(config.contributions[0]).toMatchObject({
      fromAge: null,
      toAge: null,
      sourceIncomeStreamId: null,
    });
  });

  it('reads only the settings it knows from a saved withdrawal rule', () => {
    const config = monteCarloConfigFromMeta(
      savedPlan({
        withdrawalRule: {
          type: 'ratcheting',
          consecutiveYears: 2,
          cooldownYears: 5,
        },
      }),
    );
    expect(config.withdrawalRule).toEqual({
      ...WITHDRAWAL_RULE_DEFAULTS,
      type: 'ratcheting',
      consecutiveYears: 2,
    });
  });

  it('treats a list that is not a list as empty', () => {
    const config = monteCarloConfigFromMeta(
      savedPlan({
        pots: 'none',
        spendingPhases: 7,
        contributions: {},
        incomeStreams: null,
        lumpSums: 42,
        taxBands: 'flat',
      }),
    );
    expect(config).toEqual(MONTE_CARLO_DEFAULTS);
  });

  it('loads the defaults from a plan that is not an object', () => {
    expect(monteCarloConfigFromMeta(null)).toEqual(MONTE_CARLO_DEFAULTS);
    expect(monteCarloConfigFromMeta(undefined)).toEqual(MONTE_CARLO_DEFAULTS);
    expect(monteCarloConfigFromMeta(savedPlan('plan'))).toEqual(
      MONTE_CARLO_DEFAULTS,
    );
  });
});

describe('getMonteCarloHorizonYears', () => {
  it('derives the horizon from the configured ages', () => {
    expect(getMonteCarloHorizonYears({ currentAge: 60, targetAge: 90 })).toBe(
      30,
    );
    expect(getMonteCarloHorizonYears({ currentAge: 62.4, targetAge: 90 })).toBe(
      28,
    );
  });

  it('clamps degenerate and oversized ranges', () => {
    expect(getMonteCarloHorizonYears({ currentAge: 90, targetAge: 60 })).toBe(
      MIN_HORIZON_YEARS,
    );
    expect(getMonteCarloHorizonYears({ currentAge: 70, targetAge: 70 })).toBe(
      MIN_HORIZON_YEARS,
    );
    expect(getMonteCarloHorizonYears({ currentAge: 0, targetAge: 500 })).toBe(
      MAX_HORIZON_YEARS,
    );
  });
});

describe('runMonteCarloSimulation', () => {
  it('matches the closed-form depletion year with zero volatility', () => {
    const params = makeParams(
      { annualWithdrawal: 10_000, horizonYears: 30 },
      {
        startingBalance: 100_000,
        expectedReturnMean: 0.05,
        returnStdDev: 0,
      },
    );
    const expectedYear = deterministicDepletionYear(
      100_000,
      10_000,
      0.05,
      null,
      30,
    );
    expect(expectedYear).not.toBeNull();

    const result = runMonteCarloSimulation(params);

    expect(result.successRate).toBe(0);
    expect(result.medianDepletionYear).toBe(expectedYear);
    expect(result.earliestDepletionYear).toBe(expectedYear);
    expect(result.latestDepletionYear).toBe(expectedYear);

    const histogramEntry = result.depletionHistogram.find(
      entry => entry.count > 0,
    );
    expect(histogramEntry?.year).toBe(expectedYear);
    expect(histogramEntry?.count).toBe(result.simulationCount);
  });

  it('survives the full horizon when returns outpace withdrawals', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 3_000, horizonYears: 30 },
        {
          startingBalance: 100_000,
          expectedReturnMean: 0.05,
          returnStdDev: 0,
        },
      ),
    );

    expect(result.successRate).toBe(1);
    expect(result.medianDepletionYear).toBeNull();
    expect(result.earliestDepletionYear).toBeNull();
    expect(result.depletionHistogram.every(entry => entry.count === 0)).toBe(
      true,
    );
    // Pot should have grown: withdrawals are 3% of a pot earning 5%
    expect(result.medianEndingBalance).toBeGreaterThan(100_000);
  });

  it('always succeeds with no withdrawals', () => {
    const result = runMonteCarloSimulation(
      makeParams({ annualWithdrawal: 0 }, { returnStdDev: 0.2 }),
    );
    expect(result.successRate).toBe(1);
  });

  it('depletes in year one when the withdrawal exceeds the pot', () => {
    const result = runMonteCarloSimulation(
      makeParams({ annualWithdrawal: 20_000 }, { startingBalance: 10_000 }),
    );
    expect(result.successRate).toBe(0);
    expect(result.medianDepletionYear).toBe(1);
    expect(result.depletionHistogram[0]).toEqual({
      year: 1,
      count: result.simulationCount,
    });
  });

  it('grows withdrawals by the inflation rate', () => {
    // pot 200, withdrawal 50, no growth, 100% inflation:
    // y1: 200-50=150 (w -> 100); y2: 150-100=50 (w -> 200); y3: depleted
    const inflated = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 50, inflationMean: 1, horizonYears: 10 },
        {
          startingBalance: 200,
          expectedReturnMean: 0,
          returnStdDev: 0,
        },
      ),
    );
    expect(inflated.medianDepletionYear).toBe(3);

    // Flat withdrawals last longer: y4 empties the pot to the penny,
    // which still funds that year, so the shortfall comes in y5
    const flat = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 50, inflationMean: null, horizonYears: 10 },
        {
          startingBalance: 200,
          expectedReturnMean: 0,
          returnStdDev: 0,
        },
      ),
    );
    expect(flat.medianDepletionYear).toBe(5);
  });

  it('is deterministic for a given seed', () => {
    const firstRun = runMonteCarloSimulation(makeParams({ seed: 7 }));
    const secondRun = runMonteCarloSimulation(makeParams({ seed: 7 }));
    expect(firstRun).toEqual(secondRun);

    const differentSeedRun = runMonteCarloSimulation(makeParams({ seed: 8 }));
    expect(differentSeedRun.successRate).not.toBe(firstRun.successRate);
  });

  it('produces ordered percentile bands', () => {
    const result = runMonteCarloSimulation(
      makeParams({}, { returnStdDev: 0.15 }),
    );
    for (const band of result.percentileBands) {
      expect(band.p5).toBeLessThanOrEqual(band.p10);
      expect(band.p10).toBeLessThanOrEqual(band.p25);
      expect(band.p25).toBeLessThanOrEqual(band.p30);
      expect(band.p30).toBeLessThanOrEqual(band.p50);
      expect(band.p50).toBeLessThanOrEqual(band.p70);
      expect(band.p70).toBeLessThanOrEqual(band.p75);
      expect(band.p75).toBeLessThanOrEqual(band.p90);
    }
    expect(result.percentileBands).toHaveLength(result.horizonYears + 1);
    expect(result.percentileBands[0].p10).toBe(50_000_000);
    expect(result.percentileBands[0].p90).toBe(50_000_000);
  });

  it('reports cumulative depletion probability', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 2_500_000 },
        { startingBalance: 30_000_000, returnStdDev: 0.15 },
      ),
    );
    const probabilities = result.depletionProbabilityByYear;
    expect(probabilities[0]).toBe(0);
    for (let year = 1; year < probabilities.length; year++) {
      expect(probabilities[year]).toBeGreaterThanOrEqual(
        probabilities[year - 1],
      );
    }
    expect(probabilities[result.horizonYears]).toBeCloseTo(
      1 - result.successRate,
      10,
    );
  });

  it('tracks the single worst run', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 2_500_000 },
        { startingBalance: 30_000_000, returnStdDev: 0.15 },
      ),
    );
    expect(result.worstRunPath).toHaveLength(result.horizonYears + 1);
    expect(result.worstRunPath[0]).toBe(30_000_000);

    // The worst run is the one that depletes earliest: its path hits zero
    // exactly at the earliest depletion year and stays there
    const firstZeroYear = result.worstRunPath.findIndex(
      balance => balance === 0,
    );
    expect(firstZeroYear).toBe(result.earliestDepletionYear);
    for (let year = firstZeroYear; year < result.worstRunPath.length; year++) {
      expect(result.worstRunPath[year]).toBe(0);
    }
  });

  it('treats two identical half-size pots the same as one pot', () => {
    // Holds even with volatility, since all pots share each year's market
    // shock
    for (const returnStdDev of [0, 0.15]) {
      const singlePot = runMonteCarloSimulation(
        makeParams({}, { startingBalance: 50_000_000, returnStdDev }),
      );

      for (const strategy of ['proportional', 'sequential'] as const) {
        const twoPots = runMonteCarloSimulation(
          makeParams({
            withdrawalStrategy: strategy,
            pots: [
              makePot({
                id: 'a',
                startingBalance: 25_000_000,
                returnStdDev,
              }),
              makePot({
                id: 'b',
                startingBalance: 25_000_000,
                returnStdDev,
              }),
            ],
          }),
        );

        expect(twoPots.successRate).toBe(singlePot.successRate);
        expect(twoPots.medianEndingBalance).toBe(singlePot.medianEndingBalance);
        expect(twoPots.percentileBands).toEqual(singlePot.percentileBands);
      }
    }
  });

  it('gives identically-invested pots identical yearly returns', () => {
    const result = runMonteCarloSimulation(
      makeParams({
        captureRunDetail: 7,
        pots: [
          makePot({ id: 'isa', startingBalance: 25_000_000 }),
          makePot({ id: 'pension', startingBalance: 25_000_000 }),
        ],
      }),
    );

    const rows = result.runDetail!;
    expect(rows.length).toBeGreaterThan(0);
    const invested = rows.filter(
      row => row.potReturns[0] != null && row.potReturns[1] != null,
    );
    expect(invested.map(row => row.potReturns[0])).toEqual(
      invested.map(row => row.potReturns[1]),
    );
  });

  it('applies the withdrawal strategy across pots', () => {
    // Two pots of 100 each, withdrawal 50/year over 2 years, no volatility.
    // Pot A earns 0%, pot B earns 100%.
    const pots = [
      makePot({
        id: 'a',
        startingBalance: 100,
        expectedReturnMean: 0,
        returnStdDev: 0,
      }),
      makePot({
        id: 'b',
        startingBalance: 100,
        expectedReturnMean: 1,
        returnStdDev: 0,
      }),
    ];

    // Sequential drains pot A first, leaving pot B compounding untouched:
    // y1: A 100-50=50, B 100*2=200; y2: A 0, B 200*2=400 -> total 400
    const sequential = runMonteCarloSimulation(
      makeParams({
        pots,
        withdrawalStrategy: 'sequential',
        annualWithdrawal: 50,
        horizonYears: 2,
      }),
    );
    expect(sequential.medianEndingBalance).toBe(400);

    // Proportional takes some from the growing pot each year:
    // y1: A 75, B 75*2=150 (total 225); y2: factor 1-50/225,
    // A 58.33, B 116.67*2=233.33 -> total ~292
    const proportional = runMonteCarloSimulation(
      makeParams({
        pots,
        withdrawalStrategy: 'proportional',
        annualWithdrawal: 50,
        horizonYears: 2,
      }),
    );
    expect(proportional.medianEndingBalance).toBe(292);

    // Draining the low-return pot first should always come out ahead here
    expect(sequential.medianEndingBalance).toBeGreaterThan(
      proportional.medianEndingBalance,
    );
  });

  it('matches deterministic growth when bootstrapping a one-year history', () => {
    // With a single historical year, every bootstrap draw is that year's
    // return, so the run must match a zero-volatility 5% projection
    const historical = runMonteCarloSimulation(
      makeParams(
        {
          returnModel: 'historical-bootstrap',
          historicalReturns: [
            { year: 2000, stocks: 0.05, bonds: 0.02, cash: 0.01, inflation: 0 },
          ],
          annualWithdrawal: 3_000,
          horizonYears: 30,
        },
        { startingBalance: 100_000, allocationPreset: 'equity-100' },
      ),
    );
    const deterministic = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 3_000, horizonYears: 30 },
        {
          startingBalance: 100_000,
          expectedReturnMean: 0.05,
          returnStdDev: 0,
        },
      ),
    );
    expect(historical.percentileBands).toEqual(deterministic.percentileBands);
  });

  describe('block bootstrap model', () => {
    // A 20-year history whose stock return and inflation both encode the
    // year's position, so a captured run reveals which historical year
    // each simulated year replayed
    const encodedHistory = Array.from({ length: 20 }, (_, yearIndex) => ({
      year: 2000 + yearIndex,
      stocks: yearIndex * 0.001,
      bonds: 0,
      cash: 0,
      inflation: (yearIndex + 1) * 0.0005,
    }));

    function captureHistoryIndices(
      historicalBlockLength: number,
      captureRunDetail: number,
    ) {
      const result = runMonteCarloSimulation(
        makeParams(
          {
            returnModel: 'historical-block-bootstrap',
            historicalReturns: encodedHistory,
            historicalBlockLength,
            inflationMean: 0.02,
            annualWithdrawal: 0,
            horizonYears: 100,
            captureRunDetail,
          },
          { startingBalance: 1_000_000, allocationPreset: 'equity-100' },
        ),
      );
      return result.runDetail!.map(row => ({
        historyIndex: Math.round((row.potReturns[0] ?? 0) / 0.001),
        inflation: row.inflation,
      }));
    }

    // The share of year-to-year steps that carried on to the next
    // historical year (wrapping), pooled over a few captured runs
    function getContinuationShare(historicalBlockLength: number) {
      let continued = 0;
      let steps = 0;
      for (let runIndex = 0; runIndex < 5; runIndex++) {
        const years = captureHistoryIndices(historicalBlockLength, runIndex);
        for (let position = 1; position < years.length; position++) {
          steps++;
          if (
            years[position].historyIndex ===
            (years[position - 1].historyIndex + 1) % encodedHistory.length
          ) {
            continued++;
          }
        }
      }
      return continued / steps;
    }

    it('continues to the next year about as often as the block length implies', () => {
      // Length 10 continues 90% of the time (plus the odd random jump that
      // happens to land on the next year); length 1 never continues on
      // purpose; length 30 almost always does
      const typical = getContinuationShare(10);
      expect(typical).toBeGreaterThan(0.85);
      expect(typical).toBeLessThan(0.95);
      expect(getContinuationShare(1)).toBeLessThan(0.12);
      expect(getContinuationShare(30)).toBeGreaterThan(0.94);
    });

    it('wraps from the last historical year back to the first', () => {
      const years = captureHistoryIndices(30, 0);
      const hasWrapped = years.some(
        (year, position) =>
          position > 0 &&
          years[position - 1].historyIndex === encodedHistory.length - 1 &&
          year.historyIndex === 0,
      );
      expect(hasWrapped).toBe(true);
    });

    it("pairs each year with its own historical year's inflation", () => {
      for (const year of captureHistoryIndices(10, 0)) {
        expect(year.inflation).toBeCloseTo(
          (year.historyIndex + 1) * 0.0005,
          10,
        );
      }
    });

    it('runs the requested number of scenarios, not one per start year', () => {
      const result = runMonteCarloSimulation(
        makeParams({
          returnModel: 'historical-block-bootstrap',
          historicalReturns: encodedHistory,
          simulationCount: 1_500,
        }),
      );
      expect(result.simulationCount).toBe(1_500);
    });

    it('matches deterministic growth on a one-year history', () => {
      // With a single historical year, continuing and jumping both land on
      // it, so the run must match a zero-volatility 5% projection
      const blocks = runMonteCarloSimulation(
        makeParams(
          {
            returnModel: 'historical-block-bootstrap',
            historicalReturns: [
              {
                year: 2000,
                stocks: 0.05,
                bonds: 0.02,
                cash: 0.01,
                inflation: 0,
              },
            ],
            annualWithdrawal: 3_000,
            horizonYears: 30,
          },
          { startingBalance: 100_000, allocationPreset: 'equity-100' },
        ),
      );
      const deterministic = runMonteCarloSimulation(
        makeParams(
          { annualWithdrawal: 3_000, horizonYears: 30 },
          {
            startingBalance: 100_000,
            expectedReturnMean: 0.05,
            returnStdDev: 0,
          },
        ),
      );
      expect(blocks.percentileBands).toEqual(deterministic.percentileBands);
    });

    it('is seeded, and a captured run replays the same scenario', () => {
      const params = makeParams(
        {
          returnModel: 'historical-block-bootstrap',
          annualWithdrawal: 40_000,
          horizonYears: 30,
        },
        { startingBalance: 1_000_000, allocationPreset: 'equity-60' },
      );
      const first = runMonteCarloSimulation(params);
      const second = runMonteCarloSimulation(params);
      expect(second.endingBalances).toEqual(first.endingBalances);

      // Variable draws per year must not desynchronise the capture re-run
      const captured = runMonteCarloSimulation({
        ...params,
        captureRunDetail: 7,
      });
      expect(captured.endingBalances).toEqual(first.endingBalances);
      const fundedRows = captured.runDetail!.filter(row => !row.afterDepletion);
      expect(fundedRows.at(-1)!.endBalance).toBe(
        Math.round(first.endingBalances[7]),
      );
    });
  });

  it('runs one scenario per start year in sequence mode', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        {
          returnModel: 'historical-sequence',
          historicalReturns: [
            { year: 2000, stocks: 1, bonds: 0, cash: 0, inflation: 0 },
            { year: 2001, stocks: -0.5, bonds: 0, cash: 0, inflation: 0 },
          ],
          annualWithdrawal: 10,
          horizonYears: 2,
        },
        { startingBalance: 100, allocationPreset: 'equity-100' },
      ),
    );

    // start 2000: y1 (100-10)*2 = 180, y2 (180-10)*0.5 = 85
    // start 2001: y1 (100-10)*0.5 = 45, y2 (45-10)*2 = 70
    expect(result.simulationCount).toBe(2);
    expect(result.successRate).toBe(1);
    expect(result.percentileBands[2].p90).toBe(84);
    expect(result.medianEndingBalance).toBe(78); // midpoint of 70 and 85
  });

  it("historical models use each sampled year's own inflation", () => {
    // Two flat-return years with very different inflation; in today's
    // money the untouched balance shrinks by exactly each year's rate
    const jointInflationParams = makeParams(
      {
        returnModel: 'historical-sequence',
        historicalReturns: [
          { year: 2000, stocks: 0, bonds: 0, cash: 0, inflation: 0.1 },
          { year: 2001, stocks: 0, bonds: 0, cash: 0, inflation: 0.25 },
        ],
        annualWithdrawal: 0,
        horizonYears: 2,
        inflationMean: 0.025,
        inflationStdDev: 0,
        deflateToTodaysMoney: true,
        captureRunDetail: 0,
      },
      { startingBalance: 100_000, allocationPreset: 'equity-100' },
    );
    const result = runMonteCarloSimulation(jointInflationParams);

    // 100,000 / 1.1 then / (1.1 x 1.25)
    expect(result.runDetail!.map(row => row.endBalance)).toEqual([
      90_909, 72_727,
    ]);
    // Each captured year reports the sampled year's rate
    expect(result.runDetail!.map(row => row.inflation)).toEqual([0.1, 0.25]);

    // The user's inflation settings are inert under historical models -
    // only the sampled years' inflation matters
    const differentSettings = runMonteCarloSimulation({
      ...jointInflationParams,
      inflationMean: 0.9,
      inflationStdDev: 0.5,
    });
    expect(differentSettings.percentileBands).toEqual(result.percentileBands);
  });

  it('disabling inflation keeps historical models flat', () => {
    // An explicit opt-out (blank mean) wins over the sampled years'
    // inflation - withdrawals and balances stay nominal
    const result = runMonteCarloSimulation(
      makeParams(
        {
          returnModel: 'historical-sequence',
          historicalReturns: [
            { year: 2000, stocks: 0, bonds: 0, cash: 0, inflation: 0.5 },
            { year: 2001, stocks: 0, bonds: 0, cash: 0, inflation: 0.5 },
          ],
          annualWithdrawal: 0,
          horizonYears: 2,
          inflationMean: null,
          captureRunDetail: 0,
        },
        { startingBalance: 100_000, allocationPreset: 'equity-100' },
      ),
    );

    expect(result.runDetail!.map(row => row.endBalance)).toEqual([
      100_000, 100_000,
    ]);
    expect(result.runDetail!.map(row => row.inflation)).toEqual([null, null]);
  });

  it('reports the fixed inflation rate on captured rows under the normal model', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 3,
          inflationMean: 0.025,
          inflationStdDev: 0,
          captureRunDetail: 0,
        },
        { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.runDetail!.map(row => row.inflation)).toEqual([
      0.025, 0.025, 0.025,
    ]);
  });

  it('captures the planned spending, inflation-adjusted, on each row', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 10_000,
          horizonYears: 3,
          inflationMean: 0.1,
          inflationStdDev: 0,
          captureRunDetail: 0,
        },
        { startingBalance: 1_000_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    expect(rows.map(row => row.plannedSpending)).toEqual([
      10_000, 11_000, 12_100,
    ]);
    // Fully funded and untaxed, so the withdrawal matches the plan
    expect(rows.map(row => row.withdrawal)).toEqual([10_000, 11_000, 12_100]);
  });

  it('captures each contribution separately on the rows', () => {
    // One flat and one inflation-adjusted contribution into the same pot,
    // with different age windows
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 3,
          inflationMean: 0.1,
          inflationStdDev: 0,
          contributions: [
            makeContribution({
              id: 'contribution-1',
              annualAmount: 10_000,
              adjustsWithInflation: false,
            }),
            makeContribution({
              id: 'contribution-2',
              annualAmount: 5_000,
              fromAge: 61,
              adjustsWithInflation: true,
            }),
          ],
          captureRunDetail: 0,
        },
        { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    // Age 60: only the flat one; 61: 5,000 x 1.1; 62: 5,000 x 1.21
    expect(rows.map(row => row.contributionAmounts)).toEqual([
      [10_000, 0],
      [10_000, 5_500],
      [10_000, 6_050],
    ]);
    // Each year's parts reconcile with the row's contribution total
    for (const row of rows) {
      const partsTotal = row.contributionAmounts.reduce(
        (sum, amount) => sum + amount,
        0,
      );
      expect(partsTotal).toBe(row.contributions);
    }
  });

  it('captures zero planned spending through accumulation phases', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        {
          spendingPhases: [
            { id: 'phase-1', name: '', fromAge: null, annualWithdrawal: 0 },
            { id: 'phase-2', name: '', fromAge: 62, annualWithdrawal: 24_000 },
          ],
          horizonYears: 4,
          captureRunDetail: 0,
        },
        { startingBalance: 1_000_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    // Ages 60-61 accumulate, ages 62-63 spend
    expect(result.runDetail!.map(row => row.plannedSpending)).toEqual([
      0, 0, 24_000, 24_000,
    ]);
  });

  it('planned spending rises to the floor when the minimum overrides a rule cut', () => {
    // A crash pushes the withdrawal rate above the guardrails trigger, so
    // the rule cuts spending - but the minimum spending floor pulls the
    // plan back up: the floor is what the household lives on, so both the
    // plan and the withdrawal sit at it, and the rule's cut amount is only
    // kept in the explanation
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 4_000,
          horizonYears: 2,
          withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
          minimumSpending: 4_000,
          captureRunDetail: 0,
        },
        { startingBalance: 100_000, expectedReturnMean: -0.5, returnStdDev: 0 },
      ),
    );

    const cutYear = result.runDetail![1];
    expect(cutYear.minimumApplied).toBe(true);
    if (cutYear.ruleExplanation?.kind !== 'factor') {
      throw new Error('expected a factor rule explanation');
    }
    expect(cutYear.ruleExplanation.adjusted).toBeLessThan(4_000);
    expect(cutYear.withdrawal).toBe(4_000);
    expect(cutYear.plannedSpending).toBe(4_000);
    expect(cutYear.spent).toBe(4_000);
  });

  it('planned spending stays above the withdrawal on a shortfall year', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 10_000,
          horizonYears: 2,
          captureRunDetail: 0,
        },
        { startingBalance: 5_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const shortfallYear = result.runDetail![0];
    expect(shortfallYear.plannedSpending).toBe(10_000);
    expect(shortfallYear.withdrawal).toBe(5_000);
    expect(shortfallYear.endBalance).toBe(0);

    // The year after the failure is still captured - as a synthetic
    // unfunded row for the cashflow chart
    const unfundedYear = result.runDetail![1];
    expect(unfundedYear.afterDepletion).toBe(true);
    expect(unfundedYear.plannedSpending).toBe(10_000);
    expect(unfundedYear.withdrawal).toBe(0);
    expect(unfundedYear.endBalance).toBe(0);
  });

  it('captures the unfunded years after a failure at frozen prices', () => {
    // Fails in year 2; the remaining years chart the plan's spending at
    // the price level reached by the failure year, since no further
    // inflation is realized on a dead run
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 10_000,
          horizonYears: 4,
          inflationMean: 0.1,
          inflationStdDev: 0,
          captureRunDetail: 0,
        },
        { startingBalance: 15_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    expect(rows).toHaveLength(4);
    // Year 1 spends 10,000; year 2 needs 11,000 but only 5,000 remains
    expect(rows.map(row => row.afterDepletion ?? false)).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(rows.map(row => row.withdrawal)).toEqual([10_000, 5_000, 0, 0]);
    // The failure year still realizes its own inflation (cumulative
    // 1.21 after year 2); the unfunded years stay at that level rather
    // than compounding on
    expect(rows.map(row => row.plannedSpending)).toEqual([
      10_000, 11_000, 12_100, 12_100,
    ]);
    // No inflation is realized on synthetic years
    expect(rows[2].inflation).toBeNull();
    expect(rows[3].inflation).toBeNull();
    // Per-pot arrays keep their shape
    expect(rows[3].potWithdrawals).toEqual([0]);
    expect(rows[3].potBalances).toEqual([0]);
  });

  it('keeps the rule-adjusted plan on the unfunded years after a failure', () => {
    // Guardrails keeps cutting spending as the crash drives the withdrawal
    // rate up, until the pot can't fund even the cut amount. The tail must
    // carry that running cut forward, not jump back to the full schedule
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 4_000,
          horizonYears: 12,
          withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
          captureRunDetail: 0,
        },
        { startingBalance: 100_000, expectedReturnMean: -0.5, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    const fundedRows = rows.filter(row => !row.afterDepletion);
    const failureRow = fundedRows[fundedRows.length - 1];
    const unfundedRows = rows.filter(row => row.afterDepletion);
    expect(unfundedRows.length).toBeGreaterThan(0);
    // The failure year's plan already carried several compounded cuts
    expect(failureRow.plannedSpending).toBeLessThan(4_000);
    for (const row of unfundedRows) {
      expect(row.plannedSpending).toBe(failureRow.plannedSpending);
    }
  });

  it('captures no synthetic rows for a surviving run', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 1_000, horizonYears: 5, captureRunDetail: 0 },
        { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.runDetail!).toHaveLength(5);
    expect(
      result.runDetail!.every(row => row.afterDepletion === undefined),
    ).toBe(true);
  });

  it('keeps custom pots on normal draws in historical modes', () => {
    // An absurd history that would explode the balance if it were used
    const historical = runMonteCarloSimulation(
      makeParams(
        {
          returnModel: 'historical-bootstrap',
          historicalReturns: [
            { year: 2000, stocks: 9, bonds: 9, cash: 9, inflation: 0 },
          ],
        },
        { expectedReturnMean: 0.05, returnStdDev: 0 },
      ),
    );
    const normal = runMonteCarloSimulation(
      makeParams({}, { expectedReturnMean: 0.05, returnStdDev: 0 }),
    );
    expect(historical.percentileBands).toEqual(normal.percentileBands);
  });

  it('blends a custom mix like the preset with the same weights', () => {
    // A custom 80/20 mix must be indistinguishable from the equity-80
    // preset under a historical model - same blended series, same runs
    const preset = runMonteCarloSimulation(
      makeParams(
        { returnModel: 'historical-sequence' },
        { allocationPreset: 'equity-80' },
      ),
    );
    const customMix = runMonteCarloSimulation(
      makeParams(
        { returnModel: 'historical-sequence' },
        {
          allocationPreset: 'custom-mix',
          allocationStocks: 0.8,
          allocationBonds: 0.2,
          allocationCash: 0,
        },
      ),
    );
    expect(customMix.percentileBands).toEqual(preset.percentileBands);
    expect(customMix.successRate).toBe(preset.successRate);
  });

  it('falls back to normal draws when a custom mix does not total 100%', () => {
    // An incomplete mix is treated like a Custom pot: an absurd history
    // must not leak into its returns until the shares total 100%
    const incomplete = runMonteCarloSimulation(
      makeParams(
        {
          returnModel: 'historical-bootstrap',
          historicalReturns: [
            { year: 2000, stocks: 9, bonds: 9, cash: 9, inflation: 0 },
          ],
        },
        {
          allocationPreset: 'custom-mix',
          allocationStocks: 0.85,
          allocationBonds: 0.15,
          allocationCash: 1,
          expectedReturnMean: 0.05,
          returnStdDev: 0,
        },
      ),
    );
    const normal = runMonteCarloSimulation(
      makeParams({}, { expectedReturnMean: 0.05, returnStdDev: 0 }),
    );
    expect(incomplete.percentileBands).toEqual(normal.percentileBands);
  });

  it('keeps a zero-share custom mix on normal draws in historical modes', () => {
    // With no usable mix the pot behaves like a Custom pot: an absurd
    // history must not leak into its returns
    const historical = runMonteCarloSimulation(
      makeParams(
        {
          returnModel: 'historical-bootstrap',
          historicalReturns: [
            { year: 2000, stocks: 9, bonds: 9, cash: 9, inflation: 0 },
          ],
        },
        {
          allocationPreset: 'custom-mix',
          allocationStocks: 0,
          allocationBonds: 0,
          allocationCash: 0,
          expectedReturnMean: 0.05,
          returnStdDev: 0,
        },
      ),
    );
    const normal = runMonteCarloSimulation(
      makeParams({}, { expectedReturnMean: 0.05, returnStdDev: 0 }),
    );
    expect(historical.percentileBands).toEqual(normal.percentileBands);
  });

  it('a custom mix under the normal model uses the manual assumptions', () => {
    // The mix only drives historical models; random draws still come
    // from the pot's own expected return and volatility
    const customMix = runMonteCarloSimulation(
      makeParams(
        {},
        {
          allocationPreset: 'custom-mix',
          allocationStocks: 0.85,
          allocationBonds: 0.15,
          allocationCash: 0,
          expectedReturnMean: 0.05,
          returnStdDev: 0,
        },
      ),
    );
    const custom = runMonteCarloSimulation(
      makeParams({}, { expectedReturnMean: 0.05, returnStdDev: 0 }),
    );
    expect(customMix.percentileBands).toEqual(custom.percentileBands);
  });

  it('guardrails raise withdrawals when the pot races ahead', () => {
    // 4% initial rate with steady 20% growth: the withdrawal rate quickly
    // falls below 80% of the initial rate, triggering prosperity increases
    const base = makeParams(
      { annualWithdrawal: 4_000, horizonYears: 20 },
      { startingBalance: 100_000, expectedReturnMean: 0.2, returnStdDev: 0 },
    );
    const withoutRule = runMonteCarloSimulation(base);
    const withRule = runMonteCarloSimulation({
      ...base,
      withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
    });

    expect(withoutRule.medianTotalWithdrawn).toBe(20 * 4_000);
    expect(withRule.medianTotalWithdrawn).toBeGreaterThan(
      withoutRule.medianTotalWithdrawn,
    );
    expect(withRule.successRate).toBe(1);
  });

  it('does not treat a planned phase change as guardrails drift', () => {
    // On-track plan stepping from a 1% to a 2% planned rate at year 11:
    // guardrails measures drift against the planned phase path, so the
    // deliberate jump must not trigger a preservation cut by itself
    const result = runMonteCarloSimulation(
      makeParams(
        {
          horizonYears: 13,
          captureRunDetail: 0,
          withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
          spendingPhases: [
            {
              id: 'phase-1',
              name: '',
              fromAge: null,
              annualWithdrawal: 10_000,
            },
            { id: 'phase-2', name: '', fromAge: 70, annualWithdrawal: 20_000 },
          ],
        },
        { startingBalance: 1_000_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    expect(rows.map(row => row.withdrawal)).toEqual([
      ...new Array(10).fill(10_000),
      ...new Array(3).fill(20_000),
    ]);
  });

  it('boundaries cut withdrawals and extend survival', () => {
    // 10% withdrawal rate on a flat pot empties it in year 10, so year
    // 11 is the first that can't be funded
    const base = makeParams(
      { annualWithdrawal: 10_000, horizonYears: 30 },
      { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
    );
    const withoutRule = runMonteCarloSimulation(base);
    expect(withoutRule.medianDepletionYear).toBe(11);

    const withRule = runMonteCarloSimulation({
      ...base,
      withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'boundaries' },
    });
    expect(withRule.medianDepletionYear ?? Infinity).toBeGreaterThan(11);
    // The extra years come at the cost of income
    expect(withRule.medianTotalWithdrawn).toBeLessThanOrEqual(100_000);
  });

  it('floor-ceiling anchors its rate in the first spending year', () => {
    // User-reported bug: with a zero-spend phase before retirement, the
    // rule anchored to year 1's planned spending of 0, so every
    // retirement year withdrew the floor (planned x 0.85). The anchor
    // must instead be set where spending starts.
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 30,
          currentAge: 55,
          spendingPhases: [
            { id: 'working', name: '', fromAge: null, annualWithdrawal: 0 },
            {
              id: 'retired',
              name: '',
              fromAge: 65,
              annualWithdrawal: 60_000,
            },
          ],
          withdrawalRule: {
            ...WITHDRAWAL_RULE_DEFAULTS,
            type: 'floor-ceiling',
          },
          captureRunDetail: 0,
        },
        {
          startingBalance: 1_000_000,
          expectedReturnMean: 0.05,
          returnStdDev: 0,
        },
      ),
    );

    const rows = result.runDetail!;
    // Accumulation years take nothing
    for (const row of rows.slice(0, 10)) {
      expect(row.withdrawal).toBe(0);
    }
    // The first retirement year withdraws exactly the planned amount
    expect(rows[10].withdrawal).toBe(60_000);
    // ...and explains that it anchored the rule's rate there
    const anchorRate = 60_000 / (1_000_000 * 1.05 ** 10);
    const anchorExplanation = rows[10].ruleExplanation;
    if (anchorExplanation?.kind !== 'anchor') {
      throw new Error(
        'expected an anchor explanation on the first spending year',
      );
    }
    expect(anchorExplanation.rate).toBeCloseTo(anchorRate, 12);
    // Zero-spend years carry no explanation
    expect(rows[0].ruleExplanation).toBeUndefined();
    // With steady growth the rate rule rises above the plan - it must
    // not sit pinned at the 51,000 floor
    expect(rows[11].withdrawal).toBeGreaterThan(60_000);
    // The following year explains the clamp arithmetic
    const year12Balance = (1_000_000 * 1.05 ** 10 - 60_000) * 1.05;
    const clampExplanation = rows[11].ruleExplanation;
    if (clampExplanation?.kind !== 'floor-ceiling') {
      throw new Error('expected a floor-ceiling explanation');
    }
    expect(clampExplanation).toMatchObject({
      unclamped: Math.round(anchorRate * year12Balance),
      floor: 51_000,
      ceiling: 72_000,
      applied: 'rate',
    });
    expect(clampExplanation.rate).toBeCloseTo(anchorRate, 12);
    for (const row of rows.slice(11)) {
      expect(row.withdrawal).toBeGreaterThanOrEqual(51_000);
      expect(row.withdrawal).toBeLessThanOrEqual(72_000);
    }
  });

  it('boundaries does not compound raises through zero-spend years', () => {
    // A zero-spend year has a withdrawal rate of 0 - below any lower
    // threshold - which must not be read as a "raise spending" signal
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 12,
          currentAge: 55,
          spendingPhases: [
            { id: 'working', name: '', fromAge: null, annualWithdrawal: 0 },
            {
              id: 'retired',
              name: '',
              fromAge: 65,
              annualWithdrawal: 40_000,
            },
          ],
          withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'boundaries' },
          captureRunDetail: 0,
        },
        {
          startingBalance: 1_000_000,
          expectedReturnMean: 0,
          returnStdDev: 0,
        },
      ),
    );

    expect(result.runDetail![10].withdrawal).toBe(40_000);
    // The anchor year carries no explanation; the next year evaluates
    // the rule (rate 40,000/960,000 = 4.17%, inside the 4-6% band)
    expect(result.runDetail![10].ruleExplanation).toBeUndefined();
    expect(result.runDetail![11].ruleExplanation).toEqual({
      kind: 'factor',
      rule: 'boundaries',
      factor: 1,
      previousFactor: 1,
      planned: 40_000,
      adjusted: 40_000,
      action: 'none',
      currentRate: 40_000 / 960_000,
    });
  });

  it('ratcheting does not ratchet before spending starts', () => {
    // Strong accumulation growth blows past the balance threshold long
    // before retirement; the streak must not start counting until
    // spending does
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 10,
          currentAge: 60,
          spendingPhases: [
            { id: 'working', name: '', fromAge: null, annualWithdrawal: 0 },
            {
              id: 'retired',
              name: '',
              fromAge: 65,
              annualWithdrawal: 10_000,
            },
          ],
          withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'ratcheting' },
          captureRunDetail: 0,
        },
        {
          startingBalance: 100_000,
          expectedReturnMean: 0.2,
          returnStdDev: 0,
        },
      ),
    );

    expect(result.runDetail![5].withdrawal).toBe(10_000);
    // Streaks start counting once spending does: 1 and 2 above the
    // threshold, then the third year ratchets
    expect(result.runDetail![6].ruleExplanation).toEqual({
      kind: 'factor',
      rule: 'ratcheting',
      factor: 1,
      previousFactor: 1,
      planned: 10_000,
      adjusted: 10_000,
      action: 'none',
      ratchetStreak: 1,
    });
    expect(result.runDetail![8].ruleExplanation).toEqual({
      kind: 'factor',
      rule: 'ratcheting',
      factor: 1.05,
      previousFactor: 1,
      planned: 10_000,
      adjusted: 10_500,
      action: 'raise',
    });
  });

  it('floor-ceiling scales withdrawals with the pot within limits', () => {
    const base = makeParams(
      { annualWithdrawal: 10_000, horizonYears: 30 },
      { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
    );
    const withRule = runMonteCarloSimulation({
      ...base,
      withdrawalRule: {
        ...WITHDRAWAL_RULE_DEFAULTS,
        type: 'floor-ceiling',
        floorPct: 0.5,
        ceilingPct: 0.5,
      },
    });

    // Withdrawing ~10% of a shrinking pot (floored at 5,000/year) lasts far
    // longer than a fixed 10,000/year, which dies in year 10
    expect(withRule.medianDepletionYear ?? Infinity).toBeGreaterThan(14);
  });

  it('ratcheting increases withdrawals after consecutive years above the threshold', () => {
    const base = makeParams(
      { annualWithdrawal: 1_000, horizonYears: 20 },
      { startingBalance: 100_000, expectedReturnMean: 0.3, returnStdDev: 0 },
    );
    const withoutRule = runMonteCarloSimulation(base);
    const withRule = runMonteCarloSimulation({
      ...base,
      withdrawalRule: {
        ...WITHDRAWAL_RULE_DEFAULTS,
        type: 'ratcheting',
        balanceThresholdMultiple: 1.5,
        consecutiveYears: 3,
        ratchetIncreasePct: 0.5,
      },
    });

    expect(withoutRule.medianTotalWithdrawn).toBe(20 * 1_000);
    expect(withRule.medianTotalWithdrawn).toBeGreaterThan(
      withoutRule.medianTotalWithdrawn,
    );
  });

  it('keeps the spending floor on the unfunded tail after a failure', () => {
    // A small pot under guardrails: repeated cuts would take the rule's
    // plan below the 1,800 floor, so the post-failure rows must still
    // chart the floor rather than the cut-down figure
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 2_000,
          horizonYears: 8,
          inflationMean: null,
          withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
          minimumSpending: 1_800,
          captureRunDetail: 0,
        },
        { startingBalance: 5_000, expectedReturnMean: -0.5, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    const tailRows = rows.filter(row => row.afterDepletion);
    expect(tailRows.length).toBeGreaterThan(0);
    expect(tailRows.map(row => row.plannedSpending)).toEqual(
      tailRows.map(() => 1_800),
    );
  });

  it('never lifts a cheaper phase above its plan to reach the floor', () => {
    // A staged retirement: 10,000 a year of part-time spending for three
    // years, then 100,000 in full retirement. A 75,000 floor sized for
    // the second phase must leave the first phase at its 10,000 plan
    const result = runMonteCarloSimulation(
      makeParams(
        {
          horizonYears: 5,
          inflationMean: null,
          spendingPhases: [
            {
              id: 'part-time',
              name: '',
              fromAge: null,
              annualWithdrawal: 10_000,
            },
            { id: 'retired', name: '', fromAge: 63, annualWithdrawal: 100_000 },
          ],
          withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
          minimumSpending: 75_000,
          captureRunDetail: 0,
        },
        { startingBalance: 1_000_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );
    const rows = result.runDetail!;
    expect(rows.map(row => row.plannedSpending)).toEqual([
      10_000, 10_000, 10_000, 100_000, 100_000,
    ]);
    expect(rows.some(row => row.minimumApplied)).toBe(false);
  });

  it('minimum spending floor neutralizes rule cuts', () => {
    const base = makeParams(
      { annualWithdrawal: 10_000, horizonYears: 30 },
      { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
    );
    const withoutRule = runMonteCarloSimulation(base);
    const cutsFloored = runMonteCarloSimulation({
      ...base,
      withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'boundaries' },
      minimumSpending: 10_000,
    });

    expect(cutsFloored.percentileBands).toEqual(withoutRule.percentileBands);
    expect(cutsFloored.medianTotalWithdrawn).toBe(
      withoutRule.medianTotalWithdrawn,
    );
  });

  it('takes nothing in zero-spend phases even with a minimum spending floor', () => {
    // Working years first (costs covered by salary), retirement at 65;
    // the floor guards against rule-driven cuts and must not invent
    // withdrawals during a deliberate zero-spend phase
    // The horizon stops before spend-down drift would cross the
    // preservation trigger, so retirement withdrawals stay at the
    // planned amount and the assertions are exact
    const result = runMonteCarloSimulation(
      makeParams(
        {
          horizonYears: 8,
          captureRunDetail: 0,
          minimumSpending: 15_000,
          withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
          spendingPhases: [
            { id: 'working', name: '', fromAge: null, annualWithdrawal: 0 },
            { id: 'retired', name: '', fromAge: 65, annualWithdrawal: 40_000 },
          ],
        },
        { startingBalance: 500_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    // currentAge is 60, so years 1-5 (ages 60-64) are the zero phase
    for (const row of rows.slice(0, 5)) {
      expect(row.withdrawal).toBe(0);
    }
    // From 65 the planned spending applies, already above the floor
    for (const row of rows.slice(5)) {
      expect(row.withdrawal).toBe(40_000);
    }
  });

  it("keeps the minimum spending floor in today's money under inflation", () => {
    // Guardrails cut hard while prices rise; the floor must rise with
    // inflation too, so in today's money withdrawals never dip below it
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 10_000,
          horizonYears: 8,
          inflationMean: 0.05,
          inflationStdDev: 0,
          deflateToTodaysMoney: true,
          captureRunDetail: 0,
          minimumSpending: 8_000,
          withdrawalRule: {
            ...WITHDRAWAL_RULE_DEFAULTS,
            type: 'guardrails',
            preservationTriggerPct: 0.1,
            preservationCutPct: 0.5,
          },
        },
        { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    expect(rows).toHaveLength(8);
    expect(rows[0].withdrawal).toBe(10_000);
    // Year 2's 50% cut lands well below the floor, so the floor binds
    expect(rows[1].withdrawal).toBe(8_000);
    expect(rows[1].ruleExplanation).toEqual({
      kind: 'factor',
      rule: 'guardrails',
      factor: 0.5,
      previousFactor: 1,
      planned: 10_000,
      adjusted: 5_000,
      action: 'cut',
      currentRate: (10_000 * 1.05) / 90_000,
      referenceRate: 10_000 / 100_000,
    });
    expect(rows[1].minimumApplied).toBe(true);
    // The anchor year has neither
    expect(rows[0].ruleExplanation).toBeUndefined();
    expect(rows[0].minimumApplied).toBeUndefined();
    for (const row of rows.slice(1)) {
      expect(row.withdrawal).toBeGreaterThanOrEqual(8_000);
    }
  });

  it('fails when accessible pots run dry before a locked pot unlocks', () => {
    // Current age 60; the big pot only unlocks at 120, far past the horizon.
    // The accessible pot funds 30/year from 100: y1 70, y2 40, y3 10, then
    // year 4 can't be covered - the locked money doesn't save the plan.
    const result = runMonteCarloSimulation(
      makeParams({
        pots: [
          makePot({
            id: 'isa',
            startingBalance: 100,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'pension',
            startingBalance: 1_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            accessAge: 120,
          }),
        ],
        annualWithdrawal: 30,
        horizonYears: 20,
      }),
    );

    expect(result.successRate).toBe(0);
    expect(result.medianDepletionYear).toBe(4);
  });

  it('survives when the locked pot unlocks in time', () => {
    // Same setup, but the pension unlocks at 63 - exactly year 4, just as
    // the accessible pot runs out
    const result = runMonteCarloSimulation(
      makeParams({
        pots: [
          makePot({
            id: 'isa',
            startingBalance: 100,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'pension',
            startingBalance: 1_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            accessAge: 63,
          }),
        ],
        annualWithdrawal: 30,
        horizonYears: 20,
      }),
    );

    expect(result.successRate).toBe(1);
  });

  it('treats an access age at or below the current age as immediate', () => {
    const immediate = runMonteCarloSimulation(
      makeParams({}, { accessAge: null }),
    );
    const alreadyReached = runMonteCarloSimulation(
      makeParams({}, { accessAge: 40 }),
    );
    expect(alreadyReached).toEqual(immediate);
  });

  it('sequential order skips locked pots until they unlock', () => {
    // The first-listed pot is locked past the horizon, so sequential
    // withdrawals drain the second pot: 100 at 10/year empties it in
    // year 10 and fails in year 11
    const result = runMonteCarloSimulation(
      makeParams({
        withdrawalStrategy: 'sequential',
        pots: [
          makePot({
            id: 'locked-first',
            startingBalance: 1_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            accessAge: 120,
          }),
          makePot({
            id: 'open-second',
            startingBalance: 100,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
        ],
        annualWithdrawal: 10,
        horizonYears: 20,
      }),
    );

    expect(result.medianDepletionYear).toBe(11);
  });

  it('best-performer order drains the pot with the highest return last year', () => {
    // Pot A (0% return) is listed first, pot B earns 50% every year.
    // Year 1 has no returns yet, so the listed order drains A; from year
    // 2 onward B is always last year's best performer and gets drained.
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 10,
        horizonYears: 4,
        withdrawalStrategy: 'best-performer',
        captureRunDetail: 0,
        pots: [
          makePot({
            id: 'a',
            startingBalance: 100,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'b',
            startingBalance: 100,
            expectedReturnMean: 0.5,
            returnStdDev: 0,
          }),
        ],
      }),
    );

    // Hand recurrence: y1 drains A then B grows 50%; y2-y4 drain B only
    expect(result.runDetail!.map(row => row.potBalances)).toEqual([
      [90, 150],
      [90, 210],
      [90, 300],
      [90, 435],
    ]);
    expect(result.runDetail!.map(row => row.potWithdrawals)).toEqual([
      [10, 0],
      [0, 10],
      [0, 10],
      [0, 10],
    ]);
  });

  it('best-performer order switches pots as the market flips', () => {
    // Alternating real years: stocks crash, boom, crash, boom while cash
    // stays flat. After a crash the cash pot funds the withdrawal (stocks
    // left to recover); after a boom the stocks pot funds it.
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 100,
        horizonYears: 4,
        withdrawalStrategy: 'best-performer',
        returnModel: 'historical-sequence',
        captureRunDetail: 0,
        historicalReturns: [
          { year: 2001, stocks: -0.5, bonds: 0, cash: 0, inflation: 0 },
          { year: 2002, stocks: 1, bonds: 0, cash: 0, inflation: 0 },
          { year: 2003, stocks: -0.5, bonds: 0, cash: 0, inflation: 0 },
          { year: 2004, stocks: 1, bonds: 0, cash: 0, inflation: 0 },
        ],
        pots: [
          makePot({
            id: 'stocks',
            startingBalance: 1_000,
            allocationPreset: 'equity-100',
          }),
          makePot({
            id: 'cash',
            startingBalance: 1_000,
            allocationPreset: 'cash',
          }),
        ],
      }),
    );

    // y1: listed order drains stocks, then the crash halves them;
    // y2: cash beat stocks last year -> drain cash, stocks double back;
    // y3: stocks boomed last year -> drain stocks, then they halve;
    // y4: cash beat stocks again -> drain cash, stocks double back
    expect(result.runDetail!.map(row => row.potBalances)).toEqual([
      [450, 1_000],
      [900, 900],
      [400, 900],
      [800, 800],
    ]);
  });

  it('best-performer order falls back to the listed order on ties', () => {
    // Identical pots share every market shock, so their returns always
    // tie and best-performer must behave exactly like draining in order
    const pots = [
      makePot({ id: 'a', startingBalance: 25_000_000 }),
      makePot({ id: 'b', startingBalance: 25_000_000 }),
    ];
    const sequential = runMonteCarloSimulation(
      makeParams({ withdrawalStrategy: 'sequential', pots }),
    );
    const bestPerformer = runMonteCarloSimulation(
      makeParams({ withdrawalStrategy: 'best-performer', pots }),
    );

    expect(bestPerformer.successRate).toBe(sequential.successRate);
    expect(bestPerformer.percentileBands).toEqual(sequential.percentileBands);
    expect(bestPerformer.medianTotalWithdrawn).toBe(
      sequential.medianTotalWithdrawn,
    );
  });

  it('target-mix order withdraws from overweight pots back toward the mix', () => {
    // 50/50 starting mix; pot B doubles every year while A is flat, so B
    // is always the overweight pot and funds every withdrawal after year 1
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 30,
        horizonYears: 3,
        withdrawalStrategy: 'target-mix',
        captureRunDetail: 0,
        pots: [
          makePot({
            id: 'a',
            startingBalance: 100,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'b',
            startingBalance: 100,
            expectedReturnMean: 1,
            returnStdDev: 0,
          }),
        ],
      }),
    );

    // y1: both pots sit exactly at target, so each gives up its share
    // (15 each); afterwards only B is ever above its ideal balance
    expect(result.runDetail!.map(row => row.potBalances)).toEqual([
      [85, 170],
      [85, 280],
      [85, 500],
    ]);
    expect(result.runDetail!.map(row => row.potWithdrawals)).toEqual([
      [15, 15],
      [0, 30],
      [0, 30],
    ]);
  });

  it('target-mix order matches proportional when pots never drift', () => {
    // Identical returns keep every pot exactly at its target share, so
    // pulling toward the mix and splitting proportionally take the same
    // amounts from the same pots
    const pots = [
      makePot({ id: 'a', startingBalance: 30_000_000 }),
      makePot({ id: 'b', startingBalance: 20_000_000 }),
    ];
    const proportional = runMonteCarloSimulation(
      makeParams({ withdrawalStrategy: 'proportional', pots }),
    );
    const targetMix = runMonteCarloSimulation(
      makeParams({ withdrawalStrategy: 'target-mix', pots }),
    );

    expect(targetMix.successRate).toBe(proportional.successRate);
    expect(
      Math.abs(
        targetMix.medianEndingBalance - proportional.medianEndingBalance,
      ),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(
        targetMix.medianTotalWithdrawn - proportional.medianTotalWithdrawn,
      ),
    ).toBeLessThanOrEqual(1);
  });

  it('guardrails ignore a booming locked pot during a bridge', () => {
    // Accessible bridge pot drains while a locked pension quintuples: the
    // rule must measure the withdrawal rate against accessible wealth and
    // CUT spending, not hand out prosperity raises against locked money
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 10_000,
        horizonYears: 5,
        captureRunDetail: 0,
        withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
        pots: [
          makePot({
            id: 'bridge',
            startingBalance: 100_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'pension',
            startingBalance: 1_000_000,
            expectedReturnMean: 0.2,
            returnStdDev: 0,
            accessAge: 120,
          }),
        ],
      }),
    );

    // Reference rate is 10% of the accessible start; the draining bridge
    // pot pushes the rate past the guardrail and spending steps down
    expect(result.runDetail!.map(row => row.withdrawal)).toEqual([
      10_000, 10_000, 9_000, 8_100, 7_290,
    ]);
  });

  it('ratcheting ignores a booming locked pot during a bridge', () => {
    // Pre-fix, total wealth (locked pension included) crossing the
    // threshold ratcheted spending up while only the bridge pot could pay
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 10_000,
        horizonYears: 5,
        captureRunDetail: 0,
        withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'ratcheting' },
        pots: [
          makePot({
            id: 'bridge',
            startingBalance: 100_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'pension',
            startingBalance: 1_000_000,
            expectedReturnMean: 0.5,
            returnStdDev: 0,
            accessAge: 120,
          }),
        ],
      }),
    );

    expect(result.runDetail!.map(row => row.withdrawal)).toEqual([
      10_000, 10_000, 10_000, 10_000, 10_000,
    ]);
  });

  it('reports per-run summaries consistent with the aggregates', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 2_500_000 },
        { startingBalance: 30_000_000, returnStdDev: 0.15 },
      ),
    );

    expect(result.endingBalances).toHaveLength(result.simulationCount);
    expect(result.depletionYearBySimulation).toHaveLength(
      result.simulationCount,
    );
    expect(result.totalWithdrawnBySimulation).toHaveLength(
      result.simulationCount,
    );

    const depletionYears = Array.from(result.depletionYearBySimulation);
    const depletedBalances = Array.from(result.endingBalances).filter(
      (_, simulationIndex) => depletionYears[simulationIndex] !== -1,
    );
    // Depleted runs end at zero
    expect(depletedBalances.filter(balance => balance !== 0)).toEqual([]);

    const survived = result.simulationCount - depletedBalances.length;
    expect(survived / result.simulationCount).toBe(result.successRate);
  });

  it('captures a run year by year matching the closed-form recurrence', () => {
    const params = makeParams(
      { annualWithdrawal: 10_000, horizonYears: 30, captureRunDetail: 0 },
      {
        startingBalance: 100_000,
        expectedReturnMean: 0.05,
        returnStdDev: 0,
      },
    );
    const result = runMonteCarloSimulation(params);
    const rows = result.runDetail;
    expect(rows).toBeDefined();

    // Replicate the recurrence independently
    let balance = 100_000;
    for (const row of rows!) {
      expect(row.startBalance).toBe(Math.round(balance));
      // In the depletion year only the remainder could be withdrawn
      const isDepletionYear = balance <= 10_000;
      expect(row.withdrawal).toBe(
        isDepletionYear ? Math.round(balance) : 10_000,
      );
      const afterWithdrawal = isDepletionYear ? 0 : balance - 10_000;
      balance = afterWithdrawal * 1.05;
      expect(row.endBalance).toBe(Math.round(balance));
      if (isDepletionYear) {
        break;
      }
      expect(row.growth).toBe(Math.round(balance - afterWithdrawal));
    }

    // Funded rows stop at the depletion year; the capture continues to
    // the horizon with synthetic unfunded rows for the cashflow chart
    const fundedRows = rows!.filter(row => !row.afterDepletion);
    const lastFundedRow = fundedRows[fundedRows.length - 1];
    expect(lastFundedRow.year).toBe(result.medianDepletionYear);
    expect(lastFundedRow.endBalance).toBe(0);
    expect(rows!).toHaveLength(30);
  });

  it('replays a volatile run identically to the original', () => {
    const base = makeParams({}, { returnStdDev: 0.15 });
    const original = runMonteCarloSimulation(base);

    const simulationIndex = 123;
    const replay = runMonteCarloSimulation({
      ...base,
      captureRunDetail: simulationIndex,
    });
    const rows = replay.runDetail!;

    const depletionYear = original.depletionYearBySimulation[simulationIndex];
    const isDepleted = depletionYear !== -1;
    const fundedRows = rows.filter(row => !row.afterDepletion);
    expect(rows).toHaveLength(original.horizonYears);
    expect(fundedRows).toHaveLength(
      isDepleted ? depletionYear : original.horizonYears,
    );
    expect(fundedRows[fundedRows.length - 1].endBalance).toBe(
      isDepleted ? 0 : Math.round(original.endingBalances[simulationIndex]),
    );
  });

  it('marks locked money on a captured bridge-gap failure row', () => {
    const result = runMonteCarloSimulation(
      makeParams({
        pots: [
          makePot({
            id: 'isa',
            startingBalance: 100,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'pension',
            startingBalance: 1_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            accessAge: 120,
          }),
        ],
        annualWithdrawal: 30,
        horizonYears: 20,
        captureRunDetail: 0,
      }),
    );

    const rows = result.runDetail!;
    const fundedRows = rows.filter(row => !row.afterDepletion);
    const failureRow = fundedRows[fundedRows.length - 1];
    // y1 70, y2 40, y3 10 accessible; year 4 fails with 10 reachable
    expect(failureRow.year).toBe(4);
    expect(failureRow.withdrawal).toBe(10);
    // The locked pension is not an investment loss
    expect(failureRow.growth).toBe(0);
    expect(failureRow.endBalance).toBe(0);
    expect(failureRow.inaccessibleBalance).toBe(1_000);
    // Per-pot view: the ISA was consumed, the pension stayed locked
    expect(failureRow.potBalances).toEqual([0, 1_000]);
    expect(rows[0].potBalances).toEqual([70, 1_000]);
    // The shortfall year took the ISA's last 10; the locked pension
    // funded nothing in any year
    expect(rows[0].potWithdrawals).toEqual([30, 0]);
    expect(failureRow.potWithdrawals).toEqual([10, 0]);
    // Zero-volatility pots return exactly 0% each year; on the failure year
    // no returns are applied at all
    expect(rows[0].potReturns).toEqual([0, 0]);
    expect(failureRow.potReturns).toEqual([null, null]);
  });

  it('switches spending phases at their starting age', () => {
    // 30/year for the first 10 years (ages 60-69), 20/year onwards
    const result = runMonteCarloSimulation(
      makeParams(
        {
          spendingPhases: [
            { id: 'a', name: '', fromAge: null, annualWithdrawal: 30 },
            { id: 'b', name: '', fromAge: 70, annualWithdrawal: 20 },
          ],
          horizonYears: 20,
        },
        { startingBalance: 1_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.successRate).toBe(1);
    expect(result.medianTotalWithdrawn).toBe(30 * 10 + 20 * 10);
  });

  it('applies inflation from the simulation start across phase switches', () => {
    // 100% inflation; phase 2 starts in year 3 (age 62):
    // y1: 10x1 = 10; y2: 10x2 = 20; y3: 20x4 = 80
    const result = runMonteCarloSimulation(
      makeParams(
        {
          spendingPhases: [
            { id: 'a', name: '', fromAge: null, annualWithdrawal: 10 },
            { id: 'b', name: '', fromAge: 62, annualWithdrawal: 20 },
          ],
          inflationMean: 1,
          horizonYears: 3,
          captureRunDetail: 0,
        },
        { startingBalance: 1_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.runDetail!.map(row => row.withdrawal)).toEqual([10, 20, 80]);
    expect(result.medianTotalWithdrawn).toBe(110);
  });

  it('keeps rule adjustments across phase boundaries', () => {
    // Boundaries rule cuts 10% in year 2 (rate 1000/9000 > 10%); the cut
    // factor must still discount the smaller phase-2 amount in year 3
    const result = runMonteCarloSimulation(
      makeParams(
        {
          spendingPhases: [
            { id: 'a', name: '', fromAge: null, annualWithdrawal: 1_000 },
            { id: 'b', name: '', fromAge: 62, annualWithdrawal: 500 },
          ],
          withdrawalRule: {
            ...WITHDRAWAL_RULE_DEFAULTS,
            type: 'boundaries',
            upperRateThreshold: 0.1,
            upperCutPct: 0.1,
            lowerRateThreshold: 0,
            lowerIncreasePct: 0,
          },
          horizonYears: 3,
          captureRunDetail: 0,
        },
        { startingBalance: 10_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.runDetail!.map(row => row.withdrawal)).toEqual([
      1_000,
      900, // 10% cut
      450, // phase-2 amount 500 x the persisted 0.9 factor
    ]);
  });

  it('ignores the minimum spending floor when no rule is active', () => {
    // A leftover floor higher than the planned spending must not raise
    // withdrawals once the rule is switched back to None
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 10_000,
          minimumSpending: 20_000,
          horizonYears: 10,
        },
        { startingBalance: 500_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.medianTotalWithdrawn).toBe(10 * 10_000);
  });

  it("shows flat real withdrawals when deflating to today's money", () => {
    // Nominal withdrawals grow with inflation; in today's money the planned
    // spending reads as a constant amount and the total is years x amount
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 10_000,
          inflationMean: 0.1,
          horizonYears: 5,
          deflateToTodaysMoney: true,
          captureRunDetail: 0,
        },
        { startingBalance: 1_000_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.runDetail!.map(row => row.withdrawal)).toEqual([
      10_000, 10_000, 10_000, 10_000, 10_000,
    ]);
    expect(result.medianTotalWithdrawn).toBe(5 * 10_000);
  });

  it('deflated results match an equivalent real-return simulation', () => {
    // Deflating a nominal simulation must equal simulating directly with
    // the real return: (1 + nominal) / (1 + inflation) - 1
    const deflated = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 10_000,
          inflationMean: 1,
          horizonYears: 10,
          deflateToTodaysMoney: true,
        },
        {
          startingBalance: 200_000,
          expectedReturnMean: 1.1, // 110% nominal
          returnStdDev: 0,
        },
      ),
    );
    const real = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 10_000, inflationMean: null, horizonYears: 10 },
        {
          startingBalance: 200_000,
          expectedReturnMean: 2.1 / 2 - 1, // 5% real
          returnStdDev: 0,
        },
      ),
    );

    for (let year = 0; year <= 10; year++) {
      expect(
        Math.abs(
          deflated.percentileBands[year].p50 - real.percentileBands[year].p50,
        ),
      ).toBeLessThanOrEqual(1);
    }
    expect(
      Math.abs(deflated.medianEndingBalance - real.medianEndingBalance),
    ).toBeLessThanOrEqual(1);
  });

  it('is deterministic with inflation volatility and differs from a fixed rate', () => {
    const volatileParams = makeParams(
      { inflationMean: 0.025, inflationStdDev: 0.04 },
      { returnStdDev: 0.15 },
    );
    const firstRun = runMonteCarloSimulation(volatileParams);
    const secondRun = runMonteCarloSimulation(volatileParams);
    expect(firstRun).toEqual(secondRun);

    const fixed = runMonteCarloSimulation(
      makeParams(
        { inflationMean: 0.025, inflationStdDev: 0 },
        { returnStdDev: 0.15 },
      ),
    );
    expect(firstRun.successRate).not.toBe(fixed.successRate);

    // Percentile ordering holds under inflation volatility too
    for (const band of firstRun.percentileBands) {
      expect(band.p10).toBeLessThanOrEqual(band.p50);
      expect(band.p50).toBeLessThanOrEqual(band.p90);
    }
  });

  it('shows flat real withdrawals even under volatile inflation', () => {
    // However wild the drawn inflation path, deflating by that same path
    // must bring the planned spending back to its flat today's-money amount
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 10_000,
          inflationMean: 0.1,
          inflationStdDev: 0.5,
          horizonYears: 5,
          deflateToTodaysMoney: true,
          captureRunDetail: 3,
        },
        {
          startingBalance: 100_000_000,
          expectedReturnMean: 0,
          returnStdDev: 0,
        },
      ),
    );

    expect(result.runDetail!.map(row => row.withdrawal)).toEqual([
      10_000, 10_000, 10_000, 10_000, 10_000,
    ]);
  });

  it('clamps out-of-range inputs', () => {
    const result = runMonteCarloSimulation(
      makeParams({ simulationCount: 50, horizonYears: 500 }),
    );
    expect(result.simulationCount).toBe(MIN_SIMULATION_COUNT);
    expect(result.horizonYears).toBe(MAX_HORIZON_YEARS);
  });

  it('flat tax grosses up withdrawals to deliver the net spending', () => {
    // 20% tax pot: delivering 8,000 net costs 10,000 gross each year, so
    // 95,000 funds nine full years and fails in year ten with the last
    // 5,000 delivering only 4,000 net
    const result = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 8_000, horizonYears: 12, captureRunDetail: 0 },
        {
          startingBalance: 95_000,
          expectedReturnMean: 0,
          returnStdDev: 0,
          withdrawalTaxRate: 0.2,
        },
      ),
    );

    expect(result.successRate).toBe(0);
    expect(result.medianDepletionYear).toBe(10);
    // 10 funded years plus 2 synthetic unfunded years to the horizon
    const rows = result.runDetail!;
    expect(rows).toHaveLength(12);
    expect(rows.filter(row => !row.afterDepletion)).toHaveLength(10);
    for (const row of rows.slice(0, 9)) {
      expect(row.withdrawal).toBe(10_000);
      expect(row.taxPaid).toBe(2_000);
    }
    expect(rows[9].withdrawal).toBe(5_000);
    expect(rows[9].taxPaid).toBe(1_000);
    expect(rows[9].endBalance).toBe(0);
  });

  it('flat tax applies per pot as sequential order crosses pots', () => {
    // Tax-free ISA pays the first three years at face value; once it runs
    // dry the 25%-taxed pension must gross up to 13,333 for the same
    // 10,000 of spending
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 10_000,
        horizonYears: 5,
        withdrawalStrategy: 'sequential',
        captureRunDetail: 0,
        pots: [
          makePot({
            id: 'isa',
            startingBalance: 30_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'pension',
            startingBalance: 100_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            withdrawalTaxRate: 0.25,
          }),
        ],
      }),
    );

    const rows = result.runDetail!;
    expect(rows.map(row => row.withdrawal)).toEqual([
      10_000, 10_000, 10_000, 13_333, 13_333,
    ]);
    expect(rows.map(row => row.taxPaid)).toEqual([0, 0, 0, 3_333, 3_333]);
    expect(rows[3].potWithdrawals).toEqual([0, 13_333]);
    // Flat-model tax attributes exactly to the pot that paid it; the
    // taxable amount is the whole take for a pot with a nonzero rate
    expect(rows[0].potTaxes).toEqual([0, 0]);
    expect(rows[3].potTaxes).toEqual([0, 3_333]);
    expect(rows[0].potTaxables).toEqual([0, 0]);
    expect(rows[3].potTaxables).toEqual([0, 13_333]);
  });

  it('tax bands gross up progressively over the taxable income', () => {
    // Bands: first 10,000 tax-free, 20% above. Delivering 18,000 net
    // needs 20,000 gross (tax 2,000 on the 10,000 above the threshold)
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 18_000,
          horizonYears: 3,
          captureRunDetail: 0,
          taxModel: 'bands',
          taxBands: [
            { id: 'a', from: 0, rate: 0 },
            { id: 'b', from: 10_000, rate: 0.2 },
          ],
        },
        { startingBalance: 200_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    expect(rows.map(row => row.withdrawal)).toEqual([20_000, 20_000, 20_000]);
    expect(rows.map(row => row.taxPaid)).toEqual([2_000, 2_000, 2_000]);
  });

  it('tax bands pool taxable income across pots by taxable fraction', () => {
    // Proportional split takes half the gross from each pot; only the
    // pension half is 75% taxable, so taxable income is 0.375x the gross.
    // Solving 0.925g = 38,000 gives g = 41,081 for 40,000 net
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 40_000,
        horizonYears: 1,
        captureRunDetail: 0,
        taxModel: 'bands',
        taxBands: [
          { id: 'a', from: 0, rate: 0 },
          { id: 'b', from: 10_000, rate: 0.2 },
        ],
        pots: [
          makePot({
            id: 'isa',
            startingBalance: 100_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            taxableFraction: 0,
          }),
          makePot({
            id: 'pension',
            startingBalance: 100_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            taxableFraction: 0.75,
          }),
        ],
      }),
    );

    const row = result.runDetail![0];
    expect(row.withdrawal).toBe(41_081);
    expect(row.taxPaid).toBe(1_081);
    // Raw takes are 20,540.5 each; the parts reconcile to the 41,081
    // total (equal remainders break toward the earlier pot) instead of
    // both rounding up to a sum of 41,082
    expect(row.potWithdrawals).toEqual([20_541, 20_540]);
    // Bands-model tax prorates by taxable share: the tax-free pot
    // contributes no taxable income, so the pension carries all the tax
    expect(row.potTaxes).toEqual([0, 1_081]);
    // Taxable amounts: take x taxable fraction (20,540.54 x 0.75)
    expect(row.potTaxables).toEqual([0, 15_405]);
  });

  it("tax band thresholds are in today's money and rise with inflation", () => {
    // With 5% fixed inflation the nominal gross grows every year, but in
    // today's money the withdrawal and tax stay exactly 20,000 and 2,000
    // because the thresholds inflate along with spending
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 18_000,
          horizonYears: 4,
          inflationMean: 0.05,
          inflationStdDev: 0,
          deflateToTodaysMoney: true,
          captureRunDetail: 0,
          taxModel: 'bands',
          taxBands: [
            { id: 'a', from: 0, rate: 0 },
            { id: 'b', from: 10_000, rate: 0.2 },
          ],
        },
        { startingBalance: 500_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    expect(rows.map(row => row.withdrawal)).toEqual([
      20_000, 20_000, 20_000, 20_000,
    ]);
    expect(rows.map(row => row.taxPaid)).toEqual([2_000, 2_000, 2_000, 2_000]);
  });

  it('a single tax band behaves like the same flat rate', () => {
    const flat = runMonteCarloSimulation(
      makeParams({}, { withdrawalTaxRate: 0.25 }),
    );
    const bands = runMonteCarloSimulation(
      makeParams(
        {
          taxModel: 'bands',
          taxBands: [{ id: 'a', from: 0, rate: 0.25 }],
        },
        { taxableFraction: 1 },
      ),
    );

    expect(bands.successRate).toBe(flat.successRate);
    expect(
      Math.abs(bands.medianEndingBalance - flat.medianEndingBalance),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(bands.medianTotalWithdrawn - flat.medianTotalWithdrawn),
    ).toBeLessThanOrEqual(1);
  });

  it('zero-rate tax configurations match the untaxed engine exactly', () => {
    const untaxed = runMonteCarloSimulation(makeParams());
    const zeroBands = runMonteCarloSimulation(
      makeParams({
        taxModel: 'bands',
        taxBands: [{ id: 'a', from: 0, rate: 0 }],
      }),
    );

    expect(zeroBands.percentileBands).toEqual(untaxed.percentileBands);
    expect(zeroBands.successRate).toBe(untaxed.successRate);
  });

  it('deducts a fixed yearly fee at the end of each year', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 0, horizonYears: 3, captureRunDetail: 0 },
        {
          startingBalance: 100_000,
          expectedReturnMean: 0,
          returnStdDev: 0,
          annualFeeFixed: 1_000,
        },
      ),
    );

    const rows = result.runDetail!;
    expect(rows.map(row => row.endBalance)).toEqual([99_000, 98_000, 97_000]);
    expect(rows.map(row => row.feesPaid)).toEqual([1_000, 1_000, 1_000]);
    // Growth stays pure market performance (zero here) - fees are separate
    expect(rows.map(row => row.growth)).toEqual([0, 0, 0]);
  });

  it('deducts a percentage fee from the end-of-year balance', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        { annualWithdrawal: 0, horizonYears: 3, captureRunDetail: 0 },
        {
          startingBalance: 100_000,
          expectedReturnMean: 0,
          returnStdDev: 0,
          annualFeeRate: 0.01,
        },
      ),
    );

    const rows = result.runDetail!;
    expect(rows.map(row => row.endBalance)).toEqual([99_000, 98_010, 97_030]);
    expect(rows.map(row => row.feesPaid)).toEqual([1_000, 990, 980]);
  });

  it("captures each pot's own fee in the run detail", () => {
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 0,
        horizonYears: 2,
        captureRunDetail: 0,
        pots: [
          makePot({
            id: 'fixed-fee',
            startingBalance: 100_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            annualFeeFixed: 1_000,
          }),
          makePot({
            id: 'rate-fee',
            startingBalance: 200_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            annualFeeRate: 0.01,
          }),
          makePot({
            id: 'no-fee',
            startingBalance: 50_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
        ],
      }),
    );

    const rows = result.runDetail!;
    // Year 1: 1,000 fixed; 1% of 200,000; nothing from the fee-free pot
    expect(rows[0].potFees).toEqual([1_000, 2_000, 0]);
    // Year 2: the percentage pot's balance shrank to 198,000
    expect(rows[1].potFees).toEqual([1_000, 1_980, 0]);
    // Each year opens with the previous year's post-fee balances
    expect(rows[0].potStartBalances).toEqual([100_000, 200_000, 50_000]);
    expect(rows[1].potStartBalances).toEqual([99_000, 198_000, 50_000]);
    for (const row of rows) {
      expect(row.potFees.reduce((sum, fee) => sum + fee, 0)).toBe(row.feesPaid);
      expect(
        row.potStartBalances.reduce((sum, balance) => sum + balance, 0),
      ).toBe(row.startBalance);
      expect(row.potBalances.reduce((sum, balance) => sum + balance, 0)).toBe(
        row.endBalance,
      );
    }
  });

  it('rounds per-pot amounts so they sum exactly to the row totals', () => {
    // Each pot's raw fee is 10.5: rounded independently both would show
    // 11, summing to 22 against a fees-paid total of 21. The largest-
    // remainder split keeps the parts reconciled with the total instead.
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 0,
        horizonYears: 1,
        captureRunDetail: 0,
        pots: [
          makePot({
            id: 'pot-a',
            startingBalance: 1_050,
            expectedReturnMean: 0,
            returnStdDev: 0,
            annualFeeRate: 0.01,
          }),
          makePot({
            id: 'pot-b',
            startingBalance: 1_050,
            expectedReturnMean: 0,
            returnStdDev: 0,
            annualFeeRate: 0.01,
          }),
        ],
      }),
    );

    const row = result.runDetail![0];
    expect(row.feesPaid).toBe(21);
    // Equal remainders break ties toward the earlier pot
    expect(row.potFees).toEqual([11, 10]);
  });

  it("keeps an inflation-adjusted fixed fee constant in today's money", () => {
    const base = {
      annualWithdrawal: 0,
      horizonYears: 3,
      inflationMean: 0.05,
      inflationStdDev: 0,
      deflateToTodaysMoney: true,
      captureRunDetail: 0,
    };
    const adjusted = runMonteCarloSimulation(
      makeParams(base, {
        startingBalance: 100_000,
        expectedReturnMean: 0,
        returnStdDev: 0,
        annualFeeFixed: 1_000,
        feeAdjustsWithInflation: true,
      }),
    );
    expect(adjusted.runDetail!.map(row => row.feesPaid)).toEqual([
      1_000, 1_000, 1_000,
    ]);

    // A non-adjusted fee shrinks in real terms as prices rise
    const flat = runMonteCarloSimulation(
      makeParams(base, {
        startingBalance: 100_000,
        expectedReturnMean: 0,
        returnStdDev: 0,
        annualFeeFixed: 1_000,
      }),
    );
    const flatFees = flat.runDetail!.map(row => row.feesPaid);
    expect(flatFees[0]).toBeLessThan(1_000);
    expect(flatFees[2]).toBeLessThan(flatFees[0]);
  });

  it('adds contributions at the start of each year', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 3,
          captureRunDetail: 0,
          contributions: [makeContribution({ annualAmount: 10_000 })],
        },
        { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    const rows = result.runDetail!;
    // No withdrawal rule configured - rows carry no rule explanation
    expect(rows[0].ruleExplanation).toBeUndefined();
    expect(rows.map(row => row.startBalance)).toEqual([
      100_000, 110_000, 120_000,
    ]);
    expect(rows.map(row => row.contributions)).toEqual([
      10_000, 10_000, 10_000,
    ]);
    expect(rows.map(row => row.endBalance)).toEqual([
      110_000, 120_000, 130_000,
    ]);
  });

  it("an inflation-adjusted contribution stays constant in today's money", () => {
    const base = {
      annualWithdrawal: 0,
      horizonYears: 3,
      inflationMean: 0.05,
      inflationStdDev: 0,
      deflateToTodaysMoney: true,
      captureRunDetail: 0,
    };
    const potSettings = {
      startingBalance: 100_000,
      expectedReturnMean: 0,
      returnStdDev: 0,
    };
    const adjusted = runMonteCarloSimulation(
      makeParams(
        {
          ...base,
          contributions: [
            makeContribution({
              annualAmount: 10_000,
              adjustsWithInflation: true,
            }),
          ],
        },
        potSettings,
      ),
    );
    expect(adjusted.runDetail!.map(row => row.contributions)).toEqual([
      10_000, 10_000, 10_000,
    ]);

    // A flat contribution buys less each year as prices rise
    const flat = runMonteCarloSimulation(
      makeParams(
        {
          ...base,
          contributions: [makeContribution({ annualAmount: 10_000 })],
        },
        potSettings,
      ),
    );
    const flatContributions = flat.runDetail!.map(row => row.contributions);
    expect(flatContributions[0]).toBe(10_000);
    expect(flatContributions[1]).toBeLessThan(10_000);
    expect(flatContributions[2]).toBeLessThan(flatContributions[1]);
  });

  it('respects the contribution age window, inclusive on both ends', () => {
    // currentAge is 60, so years 3-4 are ages 62-63
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 5,
          captureRunDetail: 0,
          contributions: [
            makeContribution({ annualAmount: 10_000, fromAge: 62, toAge: 63 }),
          ],
        },
        { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.runDetail!.map(row => row.contributions)).toEqual([
      0, 0, 10_000, 10_000, 0,
    ]);
  });

  it('deposits into locked pots - access age only gates withdrawals', () => {
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 0,
        horizonYears: 2,
        captureRunDetail: 0,
        contributions: [
          makeContribution({ potId: 'locked-pot', annualAmount: 10_000 }),
        ],
        pots: [
          makePot({
            id: 'open-pot',
            startingBalance: 50_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'locked-pot',
            startingBalance: 20_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            accessAge: 100,
          }),
        ],
      }),
    );

    const rows = result.runDetail!;
    expect(rows[0].potContributions).toEqual([0, 10_000]);
    expect(rows[1].potBalances).toEqual([50_000, 40_000]);
  });

  it('ignores reversed and beyond-horizon contribution windows', () => {
    // currentAge 60 with a 5-year horizon simulates ages 60-64. A
    // reversed window can never match an age, and a window starting at
    // the final age (65) is past the last simulated year - both must
    // contribute nothing rather than misbehave.
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 5,
          captureRunDetail: 0,
          contributions: [
            makeContribution({
              id: 'reversed',
              annualAmount: 10_000,
              fromAge: 63,
              toAge: 61,
            }),
            makeContribution({
              id: 'too-late',
              annualAmount: 10_000,
              fromAge: 65,
            }),
          ],
        },
        { startingBalance: 50_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    for (const row of result.runDetail!) {
      expect(row.contributions).toBe(0);
    }
    expect(result.runDetail![4].endBalance).toBe(50_000);
  });

  it('emits one pot contribution entry per pot even without contributions', () => {
    // A contribution into a pot that no longer exists is ignored, but the
    // captured rows must still carry a per-pot array in pot order, like
    // every other per-pot field
    const result = runMonteCarloSimulation(
      makeParams({
        annualWithdrawal: 0,
        horizonYears: 2,
        captureRunDetail: 0,
        contributions: [
          makeContribution({ potId: 'deleted-pot', annualAmount: 10_000 }),
        ],
        pots: [
          makePot({
            id: 'pot-a',
            startingBalance: 50_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
          makePot({
            id: 'pot-b',
            startingBalance: 20_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
          }),
        ],
      }),
    );

    for (const row of result.runDetail!) {
      expect(row.contributions).toBe(0);
      expect(row.potContributions).toEqual([0, 0]);
      expect(row.potContributions).toHaveLength(row.potWithdrawals.length);
    }
  });

  it('keeps an empty pot alive while contributions are still coming', () => {
    // A pure accumulation plan: nothing saved yet, no spending, steady
    // deposits - this must not be declared depleted at the start
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 5,
          captureRunDetail: 0,
          contributions: [makeContribution({ annualAmount: 10_000 })],
        },
        { startingBalance: 0, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.successRate).toBe(1);
    expect(result.runDetail!.map(row => row.endBalance)).toEqual([
      10_000, 20_000, 30_000, 40_000, 50_000,
    ]);
    for (
      let simulationIndex = 0;
      simulationIndex < result.simulationCount;
      simulationIndex++
    ) {
      expect(result.depletionYearBySimulation[simulationIndex]).toBe(-1);
    }
  });

  it('an empty zero-spend plan survives until delayed contributions begin', () => {
    // Nothing saved and nothing spent for the first two years; deposits
    // only start at age 62. The empty early years must not read as a
    // funding shortfall.
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 5,
          captureRunDetail: 0,
          contributions: [
            makeContribution({ annualAmount: 10_000, fromAge: 62 }),
          ],
        },
        { startingBalance: 0, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.successRate).toBe(1);
    expect(result.runDetail!.map(row => row.endBalance)).toEqual([
      0, 0, 10_000, 20_000, 30_000,
    ]);
  });

  it('a funding shortfall still fails the plan despite pending contributions', () => {
    // Spending outstrips the pot in year 1; deposits starting at age 70
    // arrive too late to save it
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 20_000,
          horizonYears: 15,
          contributions: [
            makeContribution({ annualAmount: 5_000, fromAge: 70 }),
          ],
        },
        { startingBalance: 10_000, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.successRate).toBe(0);
    expect(result.medianDepletionYear).toBe(1);
  });

  it('a contributing year reconciles column by column in the run detail', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 8_000,
          horizonYears: 3,
          captureRunDetail: 0,
          contributions: [makeContribution({ annualAmount: 10_000 })],
        },
        {
          startingBalance: 100_000,
          expectedReturnMean: 0,
          returnStdDev: 0,
          annualFeeFixed: 1_000,
        },
      ),
    );

    const rows = result.runDetail!;
    expect(rows.map(row => row.endBalance)).toEqual([
      101_000, 102_000, 103_000,
    ]);
    for (const row of rows) {
      expect(
        row.startBalance +
          row.contributions -
          row.withdrawal +
          row.growth -
          row.feesPaid,
      ).toBe(row.endBalance);
      expect(
        row.potContributions.reduce((sum, amount) => sum + amount, 0),
      ).toBe(row.contributions);
    }
  });

  it('fees can empty a pot, and the plan fails once spending goes unfunded', () => {
    // A 400 fee drains 1,000 by year 3; nothing is spent until age 64
    // (year 5), so the plan only fails there, when the first bill can't
    // be paid
    const feeDrainedPot = {
      startingBalance: 1_000,
      expectedReturnMean: 0,
      returnStdDev: 0,
      annualFeeFixed: 400,
    };
    const result = runMonteCarloSimulation(
      makeParams(
        {
          spendingPhases: [
            { id: 'phase-1', name: '', fromAge: null, annualWithdrawal: 0 },
            { id: 'phase-2', name: '', fromAge: 64, annualWithdrawal: 100 },
          ],
          horizonYears: 6,
        },
        feeDrainedPot,
      ),
    );
    expect(result.successRate).toBe(0);
    expect(result.medianDepletionYear).toBe(5);

    // With nothing to fund, empty pots are not a failure
    const nothingToFund = runMonteCarloSimulation(
      makeParams({ annualWithdrawal: 0, horizonYears: 5 }, feeDrainedPot),
    );
    expect(nothingToFund.successRate).toBe(1);
    expect(nothingToFund.medianEndingBalance).toBe(0);
  });

  describe('income streams', () => {
    it('income pays for spending first and the pots fund the rest', () => {
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 4_000,
            horizonYears: 3,
            incomeStreams: [makeIncomeStream({ annualAmount: 1_200 })],
            captureRunDetail: 0,
          },
          { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.withdrawal)).toEqual([2_800, 2_800, 2_800]);
      expect(rows.map(row => row.income)).toEqual([1_200, 1_200, 1_200]);
      expect(rows[0].incomeAmounts).toEqual([1_200]);
      expect(rows[0].incomeTax).toBe(0);
      expect(rows[0].unspentIncome).toBe(0);
      // The plan is still the household's 4,000
      expect(rows[0].plannedSpending).toBe(4_000);
      expect(result.medianEndingBalance).toBe(100_000 - 3 * 2_800);
    });

    it('respects the income age window and the flat tax rate', () => {
      // 1,000 gross at 20% tax from age 61 to 62 (years 2 and 3)
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 4_000,
            horizonYears: 4,
            incomeStreams: [
              makeIncomeStream({
                annualAmount: 1_000,
                fromAge: 61,
                toAge: 62,
                taxRate: 0.2,
              }),
            ],
            captureRunDetail: 0,
          },
          { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.income)).toEqual([0, 1_000, 1_000, 0]);
      expect(rows.map(row => row.incomeTax)).toEqual([0, 200, 200, 0]);
      // 800 net offsets the 4,000 plan
      expect(rows.map(row => row.withdrawal)).toEqual([
        4_000, 3_200, 3_200, 4_000,
      ]);
    });

    it('under tax bands, income fills the lower bands and pot withdrawals stack on top', () => {
      // 20% above 1,000: a 1,500 pension is taxed 100 and leaves 1,400
      // net. The pots must deliver 600 net - entirely inside the 20% band
      // now that the pension has used the tax-free allowance, so the
      // gross-up is 750 (tax 150), where alone it would have been untaxed
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 2_000,
            horizonYears: 1,
            taxModel: 'bands',
            taxBands: [
              { id: 'band-1', from: 0, rate: 0 },
              { id: 'band-2', from: 1_000, rate: 0.2 },
            ],
            incomeStreams: [makeIncomeStream({ annualAmount: 1_500 })],
            captureRunDetail: 0,
          },
          { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const [row] = result.runDetail!;
      expect(row.incomeTax).toBe(100);
      expect(row.withdrawal).toBe(750);
      expect(row.taxPaid).toBe(150);
      expect(row.plannedSpending).toBe(2_000);
    });

    it('caps an income-sourced contribution at what the stream pays', () => {
      // 1,500 wanted from a 1,000 stream that stops at age 61
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 0,
            horizonYears: 3,
            incomeStreams: [
              makeIncomeStream({ annualAmount: 1_000, toAge: 61 }),
            ],
            contributions: [
              makeContribution({
                annualAmount: 1_500,
                sourceIncomeStreamId: 'income-1',
              }),
            ],
            captureRunDetail: 0,
          },
          { startingBalance: 0, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.contributions)).toEqual([1_000, 1_000, 0]);
      expect(rows.map(row => row.contributionAmounts[0])).toEqual([
        1_000, 1_000, 0,
      ]);
      expect(rows.map(row => row.unspentIncome)).toEqual([0, 0, 0]);
      expect(result.medianEndingBalance).toBe(2_000);
    });

    it('a before-tax contribution reduces the income tax; an after-tax one does not', () => {
      const income = makeIncomeStream({ annualAmount: 1_000, taxRate: 0.2 });
      const sourced = (beforeTax: boolean) =>
        runMonteCarloSimulation(
          makeParams(
            {
              annualWithdrawal: 0,
              horizonYears: 1,
              incomeStreams: [income],
              contributions: [
                makeContribution({
                  annualAmount: 400,
                  sourceIncomeStreamId: 'income-1',
                  beforeTax,
                }),
              ],
              captureRunDetail: 0,
            },
            { startingBalance: 0, expectedReturnMean: 0, returnStdDev: 0 },
          ),
        ).runDetail![0];

      // Salary sacrifice: tax on the remaining 600, leaving 480 to spend
      const beforeTax = sourced(true);
      expect(beforeTax.contributions).toBe(400);
      expect(beforeTax.incomeTax).toBe(120);
      expect(beforeTax.unspentIncome).toBe(480);
      // After tax: 200 tax on the full 1,000, then 400 out of the 800 net
      const afterTax = sourced(false);
      expect(afterTax.contributions).toBe(400);
      expect(afterTax.incomeTax).toBe(200);
      expect(afterTax.unspentIncome).toBe(400);
    });

    it('a before-tax contribution reduces taxable income under the bands model', () => {
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 0,
            horizonYears: 1,
            taxModel: 'bands',
            taxBands: [
              { id: 'band-1', from: 0, rate: 0 },
              { id: 'band-2', from: 1_000, rate: 0.2 },
            ],
            incomeStreams: [makeIncomeStream({ annualAmount: 1_500 })],
            contributions: [
              makeContribution({
                annualAmount: 600,
                sourceIncomeStreamId: 'income-1',
                beforeTax: true,
              }),
            ],
            captureRunDetail: 0,
          },
          { startingBalance: 0, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const [row] = result.runDetail!;
      // 1,500 - 600 = 900 taxable, below the 1,000 threshold
      expect(row.incomeTax).toBe(0);
      expect(row.contributions).toBe(600);
      expect(row.unspentIncome).toBe(900);
    });

    it('income beyond the plan is unspent and leaves the pots untouched', () => {
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 400,
            horizonYears: 2,
            incomeStreams: [makeIncomeStream({ annualAmount: 1_000 })],
            captureRunDetail: 0,
          },
          { startingBalance: 5_000, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.withdrawal)).toEqual([0, 0]);
      expect(rows.map(row => row.unspentIncome)).toEqual([600, 600]);
      expect(result.medianEndingBalance).toBe(5_000);
    });

    it('a plan whose income covers its spending survives with empty pots', () => {
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 800,
            horizonYears: 10,
            incomeStreams: [makeIncomeStream({ annualAmount: 1_000 })],
          },
          { startingBalance: 0, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      expect(result.successRate).toBe(1);
      expect(result.medianEndingBalance).toBe(0);
    });

    it('withdrawal rules work on the pot-funded part of the plan', () => {
      // 4,000 planned, 2,000 covered by income: the rule sees a 2,000
      // withdrawal, not the household's 4,000
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 4_000,
            horizonYears: 3,
            withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
            incomeStreams: [makeIncomeStream({ annualAmount: 2_000 })],
            captureRunDetail: 0,
          },
          { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const explanation = result.runDetail![1].ruleExplanation;
      if (explanation?.kind !== 'factor') {
        throw new Error('expected a factor rule explanation');
      }
      expect(explanation.planned).toBe(2_000);
      expect(explanation.action).toBe('none');
      expect(result.runDetail![1].withdrawal).toBe(2_000);
    });

    it('the minimum spending floor counts income towards it', () => {
      // 2,000 planned, 1,000 covered by income, 1,800 floor: a crash makes
      // guardrails cut the pot-funded 1,000 by 10% a year (900, 810, 729)
      // until the floor bites - and the pots only top spending up to it,
      // so the floor withdrawal is 800, not 1,800
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 2_000,
            horizonYears: 4,
            withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
            minimumSpending: 1_800,
            incomeStreams: [makeIncomeStream({ annualAmount: 1_000 })],
            captureRunDetail: 0,
          },
          {
            startingBalance: 100_000,
            expectedReturnMean: -0.5,
            returnStdDev: 0,
          },
        ),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.withdrawal)).toEqual([1_000, 900, 810, 800]);
      expect(rows.map(row => row.minimumApplied ?? false)).toEqual([
        false,
        false,
        false,
        true,
      ]);
      expect(rows[3].plannedSpending).toBe(1_800);
      expect(rows[3].spent).toBe(1_800);
    });

    it('the minimum spending floor does not apply when income covers the plan', () => {
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 2_000,
            horizonYears: 2,
            withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
            minimumSpending: 3_000,
            incomeStreams: [makeIncomeStream({ annualAmount: 2_000 })],
            captureRunDetail: 0,
          },
          { startingBalance: 100_000, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.withdrawal)).toEqual([0, 0]);
      expect(rows.every(row => row.minimumApplied === undefined)).toBe(true);
    });

    it('the unfunded tail after a failure keeps receiving income', () => {
      // 1,000 planned, 400 income: the 500 pot can't fund the 600 gap in
      // year 1. The tail still shows the income and the full plan
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 1_000,
            horizonYears: 3,
            incomeStreams: [makeIncomeStream({ annualAmount: 400 })],
            captureRunDetail: 0,
          },
          { startingBalance: 500, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.afterDepletion ?? false)).toEqual([
        false,
        true,
        true,
      ]);
      expect(rows.map(row => row.income)).toEqual([400, 400, 400]);
      expect(rows.map(row => row.plannedSpending)).toEqual([
        1_000, 1_000, 1_000,
      ]);
      expect(rows[2].unspentIncome).toBe(0);
    });

    it('captures what actually reached spending each year', () => {
      // 1,200 income + 2,800 net withdrawal fund the 4,000 plan until the
      // 5,000 pot runs dry in year 2; the tail only has the income
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 4_000,
            horizonYears: 3,
            incomeStreams: [makeIncomeStream({ annualAmount: 1_200 })],
            captureRunDetail: 0,
          },
          { startingBalance: 5_000, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.plannedSpending)).toEqual([
        4_000, 4_000, 4_000,
      ]);
      // Year 2 fails: the remaining 2,200 plus the income is all that's
      // spent; year 3 is the unfunded tail with only the income
      expect(rows.map(row => row.spent)).toEqual([4_000, 3_400, 1_200]);
      expect(rows.map(row => row.afterDepletion ?? false)).toEqual([
        false,
        false,
        true,
      ]);
    });

    it('saves unspent income into the surplus pot and draws on it first', () => {
      // 1,000 income against a 400 plan for two years, then no income:
      // the 600 left each year is saved, and once the income stops the
      // plan is paid from the surplus pot before the main pot is touched
      const result = runMonteCarloSimulation(
        makeParams({
          annualWithdrawal: 400,
          // The surplus pot is pinned to the cash preset, so give it a
          // zero-return history to keep the arithmetic exact; the custom
          // main pot keeps its own draws under historical models
          returnModel: 'historical-bootstrap',
          historicalReturns: [
            { year: 2000, stocks: 0, bonds: 0, cash: 0, inflation: 0 },
          ],
          horizonYears: 4,
          incomeStreams: [makeIncomeStream({ annualAmount: 1_000, toAge: 61 })],
          pots: [
            makePot({
              id: 'surplus',
              isSurplus: true,
              startingBalance: 0,
              expectedReturnMean: 0,
              returnStdDev: 0,
            }),
            makePot({
              id: 'main',
              startingBalance: 5_000,
              expectedReturnMean: 0,
              returnStdDev: 0,
            }),
          ],
          captureRunDetail: 0,
        }),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.surplusSaved)).toEqual([600, 600, 0, 0]);
      expect(rows.map(row => row.potWithdrawals)).toEqual([
        [0, 0],
        [0, 0],
        [400, 0],
        [400, 0],
      ]);
      expect(rows.map(row => row.potBalances)).toEqual([
        [600, 5_000],
        [1_200, 5_000],
        [800, 5_000],
        [400, 5_000],
      ]);
      for (const row of rows) {
        expect(
          row.startBalance +
            row.contributions +
            row.surplusSaved -
            row.withdrawal +
            row.growth -
            row.feesPaid,
        ).toBe(row.endBalance);
      }
    });

    it('lifts the plan to the spending floor instead of saving the difference', () => {
      // The spending-floor scenario again, now with a surplus pot: the
      // 800 floor withdrawal is 71 above the rule's 729, but the floor is
      // money to live on, so the plan rises to it and nothing is saved
      const result = runMonteCarloSimulation(
        makeParams({
          annualWithdrawal: 2_000,
          // The surplus pot is pinned to the cash preset, so give it a
          // zero-return history to keep the arithmetic exact; the custom
          // main pot keeps its own draws under historical models
          returnModel: 'historical-bootstrap',
          historicalReturns: [
            { year: 2000, stocks: 0, bonds: 0, cash: 0, inflation: 0 },
          ],
          horizonYears: 4,
          withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
          minimumSpending: 1_800,
          incomeStreams: [makeIncomeStream({ annualAmount: 1_000 })],
          pots: [
            makePot({
              id: 'surplus',
              isSurplus: true,
              startingBalance: 0,
              expectedReturnMean: 0,
              returnStdDev: 0,
            }),
            makePot({
              id: 'main',
              startingBalance: 100_000,
              expectedReturnMean: -0.5,
              returnStdDev: 0,
            }),
          ],
          captureRunDetail: 0,
        }),
      );

      const rows = result.runDetail!;
      expect(rows.map(row => row.withdrawal)).toEqual([1_000, 900, 810, 800]);
      expect(rows.map(row => row.surplusSaved)).toEqual([0, 0, 0, 0]);
      expect(rows[3].potBalances[0]).toBe(0);
      expect(rows[3].plannedSpending).toBe(1_800);
      expect(rows[3].spent).toBe(1_800);
    });

    it('survives on income that passes through a pot each year', () => {
      // Empty pots, 40k untaxed income paid into the cash pot by a
      // sourced contribution, and 40k spending: every year empties the
      // pot to the penny and is still fully funded
      const result = runMonteCarloSimulation(
        makeParams({
          annualWithdrawal: 40_000,
          horizonYears: 5,
          incomeStreams: [
            makeIncomeStream({ id: 'salary', annualAmount: 40_000 }),
          ],
          contributions: [
            makeContribution({
              potId: 'cash',
              sourceIncomeStreamId: 'salary',
              annualAmount: 40_000,
            }),
          ],
          pots: [
            makePot({
              id: 'cash',
              startingBalance: 0,
              expectedReturnMean: 0,
              returnStdDev: 0,
            }),
          ],
          captureRunDetail: 0,
        }),
      );

      expect(result.successRate).toBe(1);
      const rows = result.runDetail!;
      expect(rows).toHaveLength(5);
      expect(rows.map(row => row.withdrawal)).toEqual(
        new Array(5).fill(40_000),
      );
      expect(rows.map(row => row.spent)).toEqual(new Array(5).fill(40_000));
      expect(rows.map(row => row.endBalance)).toEqual(new Array(5).fill(0));
    });

    it('reconciles each stream to the row total in the run detail', () => {
      const result = runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 0,
            horizonYears: 2,
            inflationMean: 0.1,
            inflationStdDev: 0,
            deflateToTodaysMoney: true,
            incomeStreams: [
              makeIncomeStream({ id: 'income-1', annualAmount: 1_001 }),
              makeIncomeStream({
                id: 'income-2',
                annualAmount: 333,
                adjustsWithInflation: true,
              }),
            ],
            captureRunDetail: 0,
          },
          { startingBalance: 0, expectedReturnMean: 0, returnStdDev: 0 },
        ),
      );

      for (const row of result.runDetail!) {
        expect(row.incomeAmounts.reduce((sum, amount) => sum + amount, 0)).toBe(
          row.income,
        );
      }
    });
  });

  it('keeps every output formatter-safe under absurdly large configs', () => {
    // A trillion at 100% yearly growth over a century overflows the safe
    // integer range many times over; the engine must clamp instead of
    // producing values the app's formatter refuses to render
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 1_000_000,
          horizonYears: 100,
          captureRunDetail: 0,
        },
        {
          // Over-cap input: clamped to MAX_AMOUNT before simulating
          startingBalance: 9_000_000_000_000_000,
          expectedReturnMean: 1,
          returnStdDev: 0.5,
        },
      ),
    );

    expect(result.percentileBands[0].p50).toBe(MAX_AMOUNT);

    // Outputs are capped at 2^50 - a factor of two below the formatter's
    // 2^51 - 1 limit, leaving room for chart axes to round ticks upward
    const maxFormattable = 2 ** 50;
    for (const band of result.percentileBands) {
      expect(band.p5).toBeGreaterThanOrEqual(0);
      expect(band.p90).toBeLessThanOrEqual(maxFormattable);
    }
    for (
      let simulationIndex = 0;
      simulationIndex < result.simulationCount;
      simulationIndex++
    ) {
      expect(result.endingBalances[simulationIndex]).toBeLessThanOrEqual(
        maxFormattable,
      );
      expect(
        result.totalWithdrawnBySimulation[simulationIndex],
      ).toBeLessThanOrEqual(maxFormattable);
    }
    for (const row of result.runDetail!) {
      const values = [
        row.startBalance,
        row.withdrawal,
        row.growth,
        row.endBalance,
        ...row.potBalances,
        ...row.potWithdrawals,
      ];
      for (const value of values) {
        expect(Number.isSafeInteger(value)).toBe(true);
        expect(Math.abs(value)).toBeLessThanOrEqual(maxFormattable);
      }
    }
  });
});

describe('investment phases', () => {
  // makePot keeps its own 6% mean whatever the preset; these tests want
  // the preset's illustrative numbers so the glide arithmetic is readable
  const stocksPot = makePot({
    allocationPreset: 'equity-100',
    expectedReturnMean: ALLOCATION_PRESETS['equity-100'].mean,
    returnStdDev: ALLOCATION_PRESETS['equity-100'].stdDev,
  });
  const flatHistory = [
    { year: 2000, stocks: 0.1, bonds: 0, cash: 0, inflation: 0 },
  ];

  function phase(
    overrides: Partial<MonteCarloInvestmentPhase> & { fromAge: number },
  ): MonteCarloInvestmentPhase {
    return {
      ...createMonteCarloInvestmentPhase('phase', stocksPot, overrides.fromAge),
      ...overrides,
    };
  }

  describe('getPotInvestmentAtAge', () => {
    it('is the pot itself when it has no phases', () => {
      const investment = getPotInvestmentAtAge(stocksPot, 60, 75);
      expect(investment.weights).toEqual({ stocks: 1, bonds: 0, cash: 0 });
      expect(investment.mean).toBe(ALLOCATION_PRESETS['equity-100'].mean);
      expect(investment.feeRate).toBe(0);
    });

    it('switches at once on the phase birthday', () => {
      const pot = makePot({
        allocationPreset: 'equity-100',
        investmentPhases: [
          phase({ fromAge: 65, allocationPreset: 'cash', annualFeeRate: 0.01 }),
        ],
      });
      expect(getPotInvestmentAtAge(pot, 60, 64).weights).toEqual({
        stocks: 1,
        bonds: 0,
        cash: 0,
      });
      expect(getPotInvestmentAtAge(pot, 60, 64).feeRate).toBe(0);
      expect(getPotInvestmentAtAge(pot, 60, 65).weights).toEqual({
        stocks: 0,
        bonds: 0,
        cash: 1,
      });
      expect(getPotInvestmentAtAge(pot, 60, 65).feeRate).toBe(0.01);
    });

    it('glides in a straight line from the previous start age to the phase age', () => {
      // 100% stocks now, 60/40 by 70: a 4% shift a year from age 60
      const pot = makePot({
        allocationPreset: 'equity-100',
        expectedReturnMean: 0.07,
        investmentPhases: [
          phase({
            fromAge: 70,
            transition: 'gradual',
            allocationPreset: 'equity-60',
            expectedReturnMean: ALLOCATION_PRESETS['equity-60'].mean,
          }),
        ],
      });
      expect(getPotInvestmentAtAge(pot, 60, 60).weights).toEqual({
        stocks: 1,
        bonds: 0,
        cash: 0,
      });
      const halfway = getPotInvestmentAtAge(pot, 60, 65);
      expect(halfway.weights!.stocks).toBeCloseTo(0.8, 10);
      expect(halfway.weights!.bonds).toBeCloseTo(0.2, 10);
      expect(halfway.mean).toBeCloseTo(0.065, 10);
      expect(getPotInvestmentAtAge(pot, 60, 70).weights!.stocks).toBeCloseTo(
        0.6,
        10,
      );
      expect(getPotInvestmentAtAge(pot, 60, 80).weights!.stocks).toBeCloseTo(
        0.6,
        10,
      );
    });

    it('glides return and volatility, without a mix, to or from a hand-typed phase', () => {
      const pot = makePot({
        allocationPreset: 'equity-100',
        expectedReturnMean: 0.07,
        returnStdDev: 0.15,
        investmentPhases: [
          phase({
            fromAge: 70,
            transition: 'gradual',
            allocationPreset: 'custom',
            expectedReturnMean: 0.03,
            returnStdDev: 0.05,
          }),
        ],
      });
      const halfway = getPotInvestmentAtAge(pot, 60, 65);
      expect(halfway.weights).toBeNull();
      expect(halfway.mean).toBeCloseTo(0.05, 10);
      expect(halfway.stdDev).toBeCloseTo(0.1, 10);
    });

    it('treats phases already reached as the starting point', () => {
      const pot = makePot({
        allocationPreset: 'equity-100',
        investmentPhases: [
          phase({ fromAge: 55, allocationPreset: 'cash' }),
          phase({ fromAge: 60, allocationPreset: 'equity-40' }),
        ],
      });
      // Both phases lie at or before the current age of 60; the latest wins
      expect(getPotInvestmentAtAge(pot, 60, 60).weights).toEqual(
        getPotAssetWeights(makePot({ allocationPreset: 'equity-40' })),
      );
      expect(getPotInvestmentAtAge(pot, 60, 90).weights).toEqual(
        getPotAssetWeights(makePot({ allocationPreset: 'equity-40' })),
      );
    });

    it('orders phases by age however they were entered', () => {
      const pot = makePot({
        allocationPreset: 'equity-100',
        investmentPhases: [
          phase({ fromAge: 80, allocationPreset: 'cash' }),
          phase({ fromAge: 70, allocationPreset: 'equity-40' }),
        ],
      });
      expect(getPotInvestmentAtAge(pot, 60, 75).weights).toEqual(
        getPotAssetWeights(makePot({ allocationPreset: 'equity-40' })),
      );
      expect(getPotInvestmentAtAge(pot, 60, 85).weights).toEqual(
        getPotAssetWeights(makePot({ allocationPreset: 'cash' })),
      );
    });

    it('glides fees and keeps the earlier inflation setting until the switch', () => {
      const pot = makePot({
        annualFeeRate: 0,
        annualFeeFixed: 0,
        feeAdjustsWithInflation: false,
        investmentPhases: [
          phase({
            fromAge: 70,
            transition: 'gradual',
            annualFeeRate: 0.01,
            annualFeeFixed: 1_000,
            feeAdjustsWithInflation: true,
          }),
        ],
      });
      const halfway = getPotInvestmentAtAge(pot, 60, 65);
      expect(halfway.feeRate).toBeCloseTo(0.005, 10);
      expect(halfway.feeFixed).toBe(500);
      expect(halfway.feeAdjusts).toBe(false);
      expect(getPotInvestmentAtAge(pot, 60, 70).feeAdjusts).toBe(true);
    });
  });

  describe('in the engine', () => {
    it('applies an at-once switch from the phase year under a historical model', () => {
      // Stocks return 10% every year, cash 0%: growth stops at the switch
      const result = runMonteCarloSimulation(
        makeParams(
          {
            returnModel: 'historical-sequence',
            historicalReturns: flatHistory,
            inflationMean: null,
            currentAge: 60,
            annualWithdrawal: 0,
            horizonYears: 4,
          },
          {
            startingBalance: 100_000,
            allocationPreset: 'equity-100',
            investmentPhases: [
              phase({ fromAge: 62, allocationPreset: 'cash' }),
            ],
          },
        ),
      );
      expect(result.percentileBands.map(band => band.p50)).toEqual([
        100_000, 110_000, 121_000, 121_000, 121_000,
      ]);
    });

    it('glides the blended return under a historical model', () => {
      // Halfway to cash at 61 the pot is half stocks: 5% that year
      const result = runMonteCarloSimulation(
        makeParams(
          {
            returnModel: 'historical-sequence',
            historicalReturns: flatHistory,
            inflationMean: null,
            currentAge: 60,
            annualWithdrawal: 0,
            horizonYears: 3,
          },
          {
            startingBalance: 100_000,
            allocationPreset: 'equity-100',
            investmentPhases: [
              phase({
                fromAge: 62,
                transition: 'gradual',
                allocationPreset: 'cash',
              }),
            ],
          },
        ),
      );
      expect(result.percentileBands.map(band => band.p50)).toEqual([
        100_000, 110_000, 115_500, 115_500,
      ]);
    });

    it('switches the expected return under the random model', () => {
      const result = runMonteCarloSimulation(
        makeParams(
          {
            inflationMean: null,
            currentAge: 60,
            annualWithdrawal: 0,
            horizonYears: 4,
          },
          {
            startingBalance: 100_000,
            expectedReturnMean: 0.05,
            returnStdDev: 0,
            investmentPhases: [
              phase({
                fromAge: 62,
                allocationPreset: 'custom',
                expectedReturnMean: 0.02,
                returnStdDev: 0,
              }),
            ],
          },
        ),
      );
      expect(result.percentileBands.map(band => band.p50)).toEqual([
        100_000, 105_000, 110_250, 112_455, 114_704,
      ]);
    });

    it('charges the phase fee from its year', () => {
      const result = runMonteCarloSimulation(
        makeParams(
          {
            inflationMean: null,
            currentAge: 60,
            annualWithdrawal: 0,
            horizonYears: 4,
          },
          {
            startingBalance: 100_000,
            expectedReturnMean: 0,
            returnStdDev: 0,
            investmentPhases: [
              phase({
                fromAge: 62,
                allocationPreset: 'custom',
                expectedReturnMean: 0,
                returnStdDev: 0,
                annualFeeRate: 0.1,
              }),
            ],
          },
        ),
      );
      expect(result.percentileBands.map(band => band.p50)).toEqual([
        100_000, 100_000, 100_000, 90_000, 81_000,
      ]);
    });
  });
});

describe('getHistoricalPresetStats', () => {
  const history = [
    { year: 2000, stocks: 0.1, bonds: 0.05, cash: 0.02, inflation: 0 },
    { year: 2001, stocks: -0.1, bonds: 0.01, cash: 0.02, inflation: 0 },
  ];

  it('blends the series by the preset weights', () => {
    // equity-60: 0.6 x stocks + 0.4 x bonds -> [0.08, -0.056]
    const stats = getHistoricalPresetStats('equity-60', history);
    expect(stats.mean).toBeCloseTo(0.012, 12);
    // Sample standard deviation of two points equidistant from the mean
    expect(stats.stdDev).toBeCloseTo(0.068 * Math.sqrt(2), 12);
  });

  it('a cash preset tracks the cash series exactly', () => {
    const stats = getHistoricalPresetStats('cash', history);
    expect(stats.mean).toBeCloseTo(0.02, 12);
    expect(stats.stdDev).toBeCloseTo(0, 12);
  });

  it('returns plausible values for the real dataset', () => {
    const stats = getHistoricalPresetStats('equity-100');
    // Long-run US stocks: roughly 8-15% mean, 15-25% volatility
    expect(stats.mean).toBeGreaterThan(0.08);
    expect(stats.mean).toBeLessThan(0.15);
    expect(stats.stdDev).toBeGreaterThan(0.15);
    expect(stats.stdDev).toBeLessThan(0.25);
  });

  it('matches getHistoricalMixStats for the same weights', () => {
    const presetStats = getHistoricalPresetStats('equity-60', history);
    const mixStats = getHistoricalMixStats(
      { stocks: 0.6, bonds: 0.4, cash: 0 },
      history,
    );
    expect(mixStats).toEqual(presetStats);
  });
});

describe('getPotAssetWeights', () => {
  const mixPot = (stocks: number, bonds: number, cash: number) =>
    makePot({
      allocationPreset: 'custom-mix',
      allocationStocks: stocks,
      allocationBonds: bonds,
      allocationCash: cash,
    });

  it('returns the fixed mix behind a preset', () => {
    expect(
      getPotAssetWeights(makePot({ allocationPreset: 'equity-80' })),
    ).toEqual({ stocks: 0.8, bonds: 0.2, cash: 0 });
  });

  it('returns null for custom pots', () => {
    expect(
      getPotAssetWeights(makePot({ allocationPreset: 'custom' })),
    ).toBeNull();
  });

  it('returns a complete custom mix as-is', () => {
    expect(getPotAssetWeights(mixPot(0.85, 0.15, 0))).toEqual({
      stocks: 0.85,
      bonds: 0.15,
      cash: 0,
    });
  });

  it('tolerates float dust in a complete mix and returns exact weights', () => {
    // 0.7 + 0.3 = 0.9999999999999999 in floating point
    const weights = getPotAssetWeights(mixPot(0.7, 0.3, 0));
    expect(weights).not.toBeNull();
    if (weights == null) {
      throw new Error('expected weights');
    }
    expect(weights.stocks).toBeCloseTo(0.7, 12);
    expect(weights.bonds).toBeCloseTo(0.3, 12);
    expect(weights.stocks + weights.bonds + weights.cash).toBe(1);
  });

  it('ignores negative and non-finite shares', () => {
    expect(getPotAssetWeights(mixPot(1, -5, Number.NaN))).toEqual({
      stocks: 1,
      bonds: 0,
      cash: 0,
    });
  });

  it('returns null when the shares do not total 100%', () => {
    expect(getPotAssetWeights(mixPot(0, 0, 0))).toBeNull();
    expect(getPotAssetWeights(mixPot(0.5, 0.2, 0))).toBeNull();
    expect(getPotAssetWeights(mixPot(85, 15, 0))).toBeNull();
  });
});

describe('one-off withdrawals', () => {
  // Every plan here has 0% return and no inflation unless stated, so the
  // balances can be followed by hand
  const flatPot = { expectedReturnMean: 0, returnStdDev: 0 };

  it('leaves a plan without lump sums in its year untouched', () => {
    // Ages 59 and 90 both fall outside a three-year plan from 60
    const base = makeParams(
      { annualWithdrawal: 10_000, horizonYears: 3, captureRunDetail: 0 },
      { startingBalance: 100_000, ...flatPot },
    );
    const baseline = runMonteCarloSimulation(base);
    const result = runMonteCarloSimulation({
      ...base,
      lumpSums: [
        makeLumpSum({ id: 'before', age: 59, amount: 20_000 }),
        makeLumpSum({ id: 'after', age: 90, amount: 20_000 }),
      ],
    });
    expect(result.successRate).toBe(baseline.successRate);
    expect(result.medianTotalWithdrawn).toBe(baseline.medianTotalWithdrawn);
    expect(result.percentileBands).toEqual(baseline.percentileBands);
    expect(result.runDetail!.map(row => row.endBalance)).toEqual(
      baseline.runDetail!.map(row => row.endBalance),
    );
    for (const row of result.runDetail!) {
      expect(row.lumpSumWithdrawal).toBe(0);
      expect(row.lumpSumTax).toBe(0);
      expect(row.lumpSumAmounts).toEqual([0, 0]);
      expect(row.potLumpSums).toEqual([0]);
    }
  });

  it('comes from the chosen pot first, then the withdrawal order', () => {
    const pots = [
      makePot({ id: 'a', startingBalance: 50_000, ...flatPot }),
      makePot({ id: 'b', startingBalance: 50_000, ...flatPot }),
    ];
    const result = runMonteCarloSimulation(
      makeParams({
        pots,
        withdrawalStrategy: 'sequential',
        annualWithdrawal: 10_000,
        horizonYears: 3,
        captureRunDetail: 0,
        lumpSums: [makeLumpSum({ age: 61, amount: 20_000, sourcePotId: 'b' })],
      }),
    );
    const rows = result.runDetail!;
    // Year 1: spending drains pot a; year 2: the lump sum leaves pot b
    // while spending keeps coming from pot a
    expect(rows[0].potBalances).toEqual([40_000, 50_000]);
    expect(rows[1]).toMatchObject({
      startBalance: 90_000,
      withdrawal: 10_000,
      lumpSumWithdrawal: 20_000,
      lumpSumTax: 0,
      lumpSumAmounts: [20_000],
      potLumpSums: [0, 20_000],
      potWithdrawals: [10_000, 0],
      spent: 10_000,
      plannedSpending: 10_000,
      endBalance: 60_000,
      potBalances: [30_000, 30_000],
    });
    expect(rows[0].lumpSumAmounts).toEqual([0]);
    expect(rows[2].lumpSumWithdrawal).toBe(0);
    expect(result.medianTotalWithdrawn).toBe(50_000);

    // A chosen pot too small for it is emptied and the rest follows the
    // order (sequential: pot a next)
    const spilled = runMonteCarloSimulation(
      makeParams({
        pots: [pots[0], { ...pots[1], startingBalance: 10_000 }],
        withdrawalStrategy: 'sequential',
        annualWithdrawal: 0,
        horizonYears: 2,
        captureRunDetail: 0,
        lumpSums: [makeLumpSum({ age: 61, amount: 20_000, sourcePotId: 'b' })],
      }),
    );
    expect(spilled.runDetail![1].potLumpSums).toEqual([10_000, 10_000]);
    expect(spilled.runDetail![1].potBalances).toEqual([40_000, 0]);
  });

  it('falls back to the withdrawal order when the chosen pot is locked', () => {
    const result = runMonteCarloSimulation(
      makeParams({
        pots: [
          makePot({ id: 'isa', startingBalance: 50_000, ...flatPot }),
          makePot({
            id: 'pension',
            startingBalance: 50_000,
            accessAge: 70,
            ...flatPot,
          }),
        ],
        annualWithdrawal: 0,
        horizonYears: 3,
        captureRunDetail: 0,
        lumpSums: [
          makeLumpSum({ age: 62, amount: 20_000, sourcePotId: 'pension' }),
        ],
      }),
    );
    const lumpYear = result.runDetail![2];
    expect(lumpYear.potLumpSums).toEqual([20_000, 0]);
    expect(lumpYear.potBalances).toEqual([30_000, 50_000]);
    expect(result.successRate).toBe(1);
  });

  it("is grossed up at its own flat rate, not the pot's", () => {
    const taxedLumpSum = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 1,
          captureRunDetail: 0,
          lumpSums: [makeLumpSum({ age: 60, amount: 10_000, taxRate: 0.2 })],
        },
        { startingBalance: 100_000, withdrawalTaxRate: 0, ...flatPot },
      ),
    );
    // 10,000 net at 20% needs 12,500 gross
    expect(taxedLumpSum.runDetail![0]).toMatchObject({
      lumpSumWithdrawal: 12_500,
      lumpSumTax: 2_500,
      lumpSumAmounts: [10_000],
      potLumpSums: [12_500],
      withdrawal: 0,
      taxPaid: 0,
      endBalance: 87_500,
    });
    expect(taxedLumpSum.medianTotalWithdrawn).toBe(12_500);

    // The pot's own rate does not reach the lump sum
    const taxedPot = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 1,
          captureRunDetail: 0,
          lumpSums: [makeLumpSum({ age: 60, amount: 10_000, taxRate: 0 })],
        },
        { startingBalance: 100_000, withdrawalTaxRate: 0.2, ...flatPot },
      ),
    );
    expect(taxedPot.runDetail![0]).toMatchObject({
      lumpSumWithdrawal: 10_000,
      lumpSumTax: 0,
      endBalance: 90_000,
    });
  });

  it('stacks on the income under tax bands, and the withdrawal stacks on both', () => {
    // Bands: 10,000 tax-free, then 20%. The 4,000 income uses part of the
    // free band; the lump sum fills the rest and pays 20% above it:
    // g - 0.2 (4,000 + g - 10,000) = 8,000 gives g = 8,500, tax 500.
    // The pots' 2,000 towards spending then sits wholly at 20%: gross
    // 2,500, tax 500 - without the lump sum it would have been tax-free
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 6_000,
          horizonYears: 1,
          captureRunDetail: 0,
          taxModel: 'bands',
          taxBands: [
            { id: 'a', from: 0, rate: 0 },
            { id: 'b', from: 10_000, rate: 0.2 },
          ],
          incomeStreams: [
            makeIncomeStream({ annualAmount: 4_000, taxableFraction: 1 }),
          ],
          lumpSums: [
            makeLumpSum({ age: 60, amount: 8_000, taxableFraction: 1 }),
          ],
        },
        { startingBalance: 100_000, ...flatPot },
      ),
    );
    expect(result.runDetail![0]).toMatchObject({
      income: 4_000,
      incomeTax: 0,
      lumpSumWithdrawal: 8_500,
      lumpSumTax: 500,
      lumpSumAmounts: [8_000],
      withdrawal: 2_500,
      taxPaid: 500,
      spent: 6_000,
      plannedSpending: 6_000,
      endBalance: 89_000,
    });
  });

  it('does not wake the withdrawal rule or the floor in a zero-spend year', () => {
    const run = (lumpSumAmount: number) =>
      runMonteCarloSimulation(
        makeParams(
          {
            horizonYears: 5,
            captureRunDetail: 0,
            spendingPhases: [
              { id: 'working', name: '', fromAge: null, annualWithdrawal: 0 },
              {
                id: 'retired',
                name: '',
                fromAge: 63,
                annualWithdrawal: 10_000,
              },
            ],
            withdrawalRule: { ...WITHDRAWAL_RULE_DEFAULTS, type: 'guardrails' },
            minimumSpending: 5_000,
            lumpSums: [makeLumpSum({ age: 61, amount: lumpSumAmount })],
          },
          { startingBalance: 200_000, ...flatPot },
        ),
      );
    const rows = run(40_000).runDetail!;
    for (const row of rows.slice(0, 3)) {
      expect(row.withdrawal).toBe(0);
      expect(row.plannedSpending).toBe(0);
      expect(row.ruleExplanation).toBeUndefined();
      expect(row.minimumApplied).toBeUndefined();
    }
    expect(rows[1].lumpSumWithdrawal).toBe(40_000);
    // The first spending year anchors the rule; the year after sees the
    // smaller pot (150,000) - a 6.7% rate against the 5% planned path -
    // and cuts, which is the intended later reaction
    expect(rows[3].withdrawal).toBe(10_000);
    expect(rows[3].ruleExplanation).toBeUndefined();
    expect(rows[4].withdrawal).toBe(9_000);
    expect(rows[4].ruleExplanation).toMatchObject({ action: 'cut' });

    // A smaller lump sum leaves the rate inside the band
    const gentle = run(20_000).runDetail!;
    expect(gentle[4].withdrawal).toBe(10_000);
    expect(gentle[4].ruleExplanation).toMatchObject({ action: 'none' });
  });

  it('fails the run when the pots cannot fund it, like unfunded spending', () => {
    const lumpSumOnly = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 0,
          horizonYears: 3,
          captureRunDetail: 0,
          lumpSums: [
            makeLumpSum({ id: 'first', age: 60, amount: 20_000 }),
            makeLumpSum({ id: 'second', age: 62, amount: 5_000 }),
          ],
        },
        { startingBalance: 15_000, ...flatPot },
      ),
    );
    expect(lumpSumOnly.successRate).toBe(0);
    expect(lumpSumOnly.medianDepletionYear).toBe(1);
    const rows = lumpSumOnly.runDetail!;
    // The requested amount is reported against what could be taken
    expect(rows[0]).toMatchObject({
      lumpSumWithdrawal: 15_000,
      lumpSumAmounts: [20_000, 0],
      potLumpSums: [15_000],
      withdrawal: 0,
      spent: 0,
      endBalance: 0,
    });
    expect(rows[0].inaccessibleBalance).toBeUndefined();
    expect(rows[1].afterDepletion).toBe(true);
    expect(rows[2]).toMatchObject({
      afterDepletion: true,
      lumpSumWithdrawal: 0,
      lumpSumAmounts: [0, 5_000],
      potLumpSums: [0],
    });

    // A funded lump sum that leaves too little for the spending
    const starvedSpending = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 10_000,
          horizonYears: 1,
          captureRunDetail: 0,
          lumpSums: [makeLumpSum({ age: 60, amount: 20_000 })],
        },
        { startingBalance: 25_000, ...flatPot },
      ),
    );
    expect(starvedSpending.successRate).toBe(0);
    expect(starvedSpending.runDetail![0]).toMatchObject({
      withdrawal: 5_000,
      lumpSumWithdrawal: 20_000,
      spent: 5_000,
      plannedSpending: 10_000,
      potWithdrawals: [5_000],
      potLumpSums: [20_000],
    });
    expect(starvedSpending.medianTotalWithdrawn).toBe(25_000);
  });

  it('rises with inflation when asked to', () => {
    const run = (adjustsWithInflation: boolean, deflateToTodaysMoney = false) =>
      runMonteCarloSimulation(
        makeParams(
          {
            annualWithdrawal: 0,
            horizonYears: 3,
            inflationMean: 0.1,
            inflationStdDev: 0,
            deflateToTodaysMoney,
            captureRunDetail: 0,
            lumpSums: [
              makeLumpSum({ age: 62, amount: 10_000, adjustsWithInflation }),
            ],
          },
          { startingBalance: 100_000, ...flatPot },
        ),
      ).runDetail![2];
    // Two years of 10% inflation have passed by the third year
    expect(run(true)).toMatchObject({
      lumpSumWithdrawal: 12_100,
      lumpSumAmounts: [12_100],
      endBalance: 87_900,
    });
    expect(run(false)).toMatchObject({
      lumpSumWithdrawal: 10_000,
      endBalance: 90_000,
    });
    // In today's money the adjusted lump sum reads as what was typed
    expect(run(true, true).lumpSumWithdrawal).toBe(10_000);
  });

  it('loads saved lump sums, dropping any without an age', () => {
    const config = monteCarloConfigFromMeta({
      lumpSums: [
        { id: 'no-age', amount: 5_000 },
        { id: 'deposit', age: 65, amount: 5_000_000, sourcePotId: 'isa' },
      ],
    });
    expect(config.lumpSums).toEqual([
      {
        id: 'deposit',
        name: '',
        age: 65,
        amount: 5_000_000,
        adjustsWithInflation: true,
        sourcePotId: 'isa',
        taxRate: 0,
        taxableFraction: 0,
      },
    ]);
    expect(monteCarloConfigFromMeta({}).lumpSums).toEqual([]);
  });
});

describe('rounding noise between income, contributions and spending', () => {
  // Inflating the same figures along different arithmetic routes can leave
  // them a ten-billionth of a cent apart; that residue must not become a
  // withdrawal the pots have to fund
  it('never touches locked pots when income exactly covers spending and contributions', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        {
          currentAge: 40,
          annualWithdrawal: 2_000_000,
          incomeStreams: [
            makeIncomeStream({
              annualAmount: 3_000_000,
              adjustsWithInflation: true,
              taxRate: 0.1,
            }),
          ],
          contributions: [
            makeContribution({
              annualAmount: 700_000,
              adjustsWithInflation: true,
              sourceIncomeStreamId: 'income-1',
            }),
          ],
          inflationMean: 0.03,
          inflationStdDev: 0.02,
          captureRunDetail: 0,
        },
        { accessAge: 120 },
      ),
    );

    expect(result.successRate).toBe(1);
    const rows = result.runDetail ?? [];
    expect(rows.length).toBe(30);
    for (const row of rows) {
      expect(row.withdrawal).toBe(0);
      expect(row.unspentIncome).toBe(0);
      expect(row.spent).toBe(row.plannedSpending);
    }
  });

  it('funds spending from a pot refilled to the penny by contributions', () => {
    const result = runMonteCarloSimulation(
      makeParams(
        {
          annualWithdrawal: 2_000_000,
          contributions: [
            makeContribution({
              id: 'contribution-1',
              annualAmount: 1_234_567,
              adjustsWithInflation: true,
            }),
            makeContribution({
              id: 'contribution-2',
              annualAmount: 765_433,
              adjustsWithInflation: true,
            }),
          ],
          inflationMean: 0.03,
          inflationStdDev: 0.02,
          captureRunDetail: 0,
        },
        { startingBalance: 0, expectedReturnMean: 0, returnStdDev: 0 },
      ),
    );

    expect(result.successRate).toBe(1);
    for (const row of result.runDetail ?? []) {
      expect(row.endBalance).toBe(0);
    }
  });
});
