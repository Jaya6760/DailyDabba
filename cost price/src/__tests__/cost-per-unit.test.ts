import { describe, it, expect } from 'vitest';
import { withDerivedRate } from '../data';
import { Ingredient } from '../types';

describe('withDerivedRate', () => {
  it('recomputes stale costPerUnit for Ghee (1 litre, 850 -> 0.85)', () => {
    const stale: Ingredient = {
      id: '4',
      name: 'Ghee',
      purchaseQty: 1,
      purchaseUnit: 'litre',
      purchaseCost: 850,
      costPerUnit: 0.72,
    };

    const result = withDerivedRate(stale);
    expect(result.costPerUnit).toBeCloseTo(0.85, 10);
  });

  it('derives costPerUnit accurately for every supported unit', () => {
    const cases: Array<{
      purchaseQty: number;
      purchaseUnit: Ingredient['purchaseUnit'];
      purchaseCost: number;
      expected: number;
    }> = [
      { purchaseQty: 1, purchaseUnit: 'kg', purchaseCost: 100, expected: 0.1 },
      { purchaseQty: 500, purchaseUnit: 'g', purchaseCost: 200, expected: 0.4 },
      { purchaseQty: 5, purchaseUnit: 'litre', purchaseCost: 964, expected: 0.1928 },
      { purchaseQty: 100, purchaseUnit: 'ml', purchaseCost: 18, expected: 0.18 },
    ];

    for (const c of cases) {
      const ing: Ingredient = {
        id: `test-${c.purchaseUnit}`,
        name: `Test ${c.purchaseUnit}`,
        purchaseQty: c.purchaseQty,
        purchaseUnit: c.purchaseUnit,
        purchaseCost: c.purchaseCost,
        costPerUnit: 999,
      };
      expect(withDerivedRate(ing).costPerUnit).toBeCloseTo(c.expected, 10);
    }
  });

  it('returns 0 (not Infinity or NaN) when purchaseQty is 0', () => {
    const zeroQty: Ingredient = {
      id: 'zero',
      name: 'Zero Qty',
      purchaseQty: 0,
      purchaseUnit: 'kg',
      purchaseCost: 100,
      costPerUnit: 5,
    };

    const result = withDerivedRate(zeroQty);
    expect(result.costPerUnit).toBe(0);
    expect(Number.isFinite(result.costPerUnit)).toBe(true);
    expect(Number.isNaN(result.costPerUnit)).toBe(false);
  });

  it('does not mutate the input object', () => {
    const input: Ingredient = {
      id: '4',
      name: 'Ghee',
      purchaseQty: 1,
      purchaseUnit: 'litre',
      purchaseCost: 850,
      costPerUnit: 0.72,
    };
    const snapshot = { ...input };

    const result = withDerivedRate(input);
    expect(result).not.toBe(input);
    expect(input).toEqual(snapshot);
  });

  it('corrects the 3 other stale spice rows', () => {
    const rows: Array<{ input: Ingredient; expected: number }> = [
      {
        input: {
          id: 'jeera',
          name: 'Jeera Powder',
          purchaseQty: 500,
          purchaseUnit: 'g',
          purchaseCost: 181,
          costPerUnit: 0,
        },
        expected: 0.362,
      },
      {
        input: {
          id: 'kalimirch',
          name: 'Kali Mirch Powder',
          purchaseQty: 100,
          purchaseUnit: 'g',
          purchaseCost: 127,
          costPerUnit: 0,
        },
        expected: 1.27,
      },
      {
        input: {
          id: 'bhunajeera',
          name: 'Bhuna Jeera Powder',
          purchaseQty: 500,
          purchaseUnit: 'g',
          purchaseCost: 190,
          costPerUnit: 0,
        },
        expected: 0.38,
      },
    ];

    for (const { input, expected } of rows) {
      expect(withDerivedRate(input).costPerUnit).toBeCloseTo(expected, 10);
    }
  });
});
