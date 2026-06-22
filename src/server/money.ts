import Decimal from "decimal.js";

Decimal.set({ precision: 32, rounding: Decimal.ROUND_HALF_UP });

export type Dec = Decimal;

const ONE = new Decimal(1);

export function D(value: string | Decimal): Decimal {
  return new Decimal(value);
}

export function bpToRate(bp: Decimal): Decimal {
  return bp.div(10000);
}

export function roundBid(value: Decimal, precision: number): Decimal {
  return value.toDecimalPlaces(precision, Decimal.ROUND_DOWN);
}

export function roundAsk(value: Decimal, precision: number): Decimal {
  return value.toDecimalPlaces(precision, Decimal.ROUND_UP);
}

export function withFeeForBuy(price: Decimal, feeRate: Decimal): Decimal {
  return price.mul(ONE.plus(feeRate));
}

export function withFeeForSell(price: Decimal, feeRate: Decimal): Decimal {
  return price.mul(ONE.minus(feeRate));
}

export function maxD(values: Decimal[]): Decimal {
  return values.reduce((a, b) => (a.greaterThan(b) ? a : b));
}

export function minD(values: Decimal[]): Decimal {
  return values.reduce((a, b) => (a.lessThan(b) ? a : b));
}
