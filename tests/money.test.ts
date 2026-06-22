import { describe, expect, it } from "vitest";
import { D, roundAsk, roundBid, withFeeForBuy, withFeeForSell } from "../src/server/money";

describe("金额工具", () => {
  it("买价向下取整，卖价向上取整", () => {
    expect(roundBid(D("1.085009"), 5).toString()).toBe("1.085");
    expect(roundAsk(D("1.085001"), 5).toString()).toBe("1.08501");
  });

  it("买入基础货币时费用提高净成本，卖出基础货币时费用降低净收入", () => {
    expect(withFeeForBuy(D("1.08505"), D("0.00002")).toFixed(8)).toBe("1.08507170");
    expect(withFeeForSell(D("1.08505"), D("0.00002")).toFixed(8)).toBe("1.08502830");
  });

  it("十进制计算不会泄漏二进制浮点误差", () => {
    expect(D("0.1").plus(D("0.2")).toString()).toBe("0.3");
  });
});
