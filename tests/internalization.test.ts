import { describe, expect, it } from "vitest";
import { calculateInternalization } from "../src/server/internalization";

describe("内部化计算", () => {
  it("订单增量与库存反向时先抵消库存", () => {
    const result = calculateInternalization(
      [{ currency: "EUR", amount: "1500000" }],
      [{ currency: "EUR", amount: "-1000000" }]
    );

    expect(result.internalized).toEqual([{ currency: "EUR", amount: "-1000000" }]);
    expect(result.residual).toEqual([]);
  });

  it("订单超过库存时仅残差进入对冲", () => {
    const result = calculateInternalization(
      [{ currency: "EUR", amount: "500000" }],
      [{ currency: "EUR", amount: "-1200000" }]
    );

    expect(result.internalized).toEqual([{ currency: "EUR", amount: "-500000" }]);
    expect(result.residual).toEqual([{ currency: "EUR", amount: "-700000" }]);
  });

  it("同向增大敞口时不内部化", () => {
    const result = calculateInternalization(
      [{ currency: "JPY", amount: "-80000000" }],
      [{ currency: "JPY", amount: "-1000000" }]
    );

    expect(result.internalized).toEqual([]);
    expect(result.residual).toEqual([{ currency: "JPY", amount: "-1000000" }]);
  });
});
