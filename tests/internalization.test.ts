import { beforeEach, describe, expect, it } from "vitest";
import { InventoryStore, resetInventoryForTests } from "../src/server/inventory-store";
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

  it("零库存时全部进入残差", () => {
    const result = calculateInternalization(
      [{ currency: "EUR", amount: "0" }],
      [{ currency: "EUR", amount: "-100" }]
    );

    expect(result.internalized).toEqual([]);
    expect(result.residual).toEqual([{ currency: "EUR", amount: "-100" }]);
  });

  it("零增量不进入内部化或残差", () => {
    const result = calculateInternalization(
      [{ currency: "EUR", amount: "100" }],
      [{ currency: "EUR", amount: "0" }]
    );

    expect(result.internalized).toEqual([]);
    expect(result.residual).toEqual([]);
  });

  it("负库存向正方向翻转时仅内部化可抵消部分", () => {
    const result = calculateInternalization(
      [{ currency: "USD", amount: "-100" }],
      [{ currency: "USD", amount: "150" }]
    );

    expect(result.internalized).toEqual([{ currency: "USD", amount: "100" }]);
    expect(result.residual).toEqual([{ currency: "USD", amount: "50" }]);
  });

  it("多币种同次输入分别计算", () => {
    const result = calculateInternalization(
      [
        { currency: "EUR", amount: "100" },
        { currency: "JPY", amount: "-200" }
      ],
      [
        { currency: "EUR", amount: "-30" },
        { currency: "JPY", amount: "250" }
      ]
    );

    expect(result.internalized).toEqual([
      { currency: "EUR", amount: "-30" },
      { currency: "JPY", amount: "200" }
    ]);
    expect(result.residual).toEqual([{ currency: "JPY", amount: "50" }]);
  });

  it("同币种重复增量不得超过可抵消库存", () => {
    const result = calculateInternalization(
      [{ currency: "EUR", amount: "100" }],
      [
        { currency: "EUR", amount: "-70" },
        { currency: "EUR", amount: "-70" }
      ]
    );

    expect(result.internalized).toEqual([
      { currency: "EUR", amount: "-70" },
      { currency: "EUR", amount: "-30" }
    ]);
    expect(result.residual).toEqual([{ currency: "EUR", amount: "-40" }]);
  });
});

describe("库存仓库", () => {
  beforeEach(async () => {
    await resetInventoryForTests();
  });

  it("apply() 并发执行时不丢失更新", async () => {
    const store = new InventoryStore();

    await Promise.all([
      store.apply([{ currency: "EUR", amount: "1" }]),
      store.apply([{ currency: "EUR", amount: "2" }])
    ]);

    await expect(store.get("EUR")).resolves.toEqual({ currency: "EUR", amount: "3" });
  });

  it("不同仓库实例并发 apply() 时不丢失更新", async () => {
    const firstStore = new InventoryStore();
    const secondStore = new InventoryStore();

    await Promise.all([
      firstStore.apply([{ currency: "EUR", amount: "1" }]),
      secondStore.apply([{ currency: "EUR", amount: "2" }])
    ]);

    await expect(firstStore.get("EUR")).resolves.toEqual({ currency: "EUR", amount: "3" });
  });

  it("前一 apply() 失败后后一 apply() 仍可执行", async () => {
    const store = new InventoryStore();

    await expect(store.apply([{ currency: "EUR", amount: "无效金额" }])).rejects.toThrow();
    await store.apply([{ currency: "EUR", amount: "5" }]);

    await expect(store.get("EUR")).resolves.toEqual({ currency: "EUR", amount: "5" });
  });

  it("seed() 不覆盖既有库存", async () => {
    const store = new InventoryStore();
    await store.apply([{ currency: "EUR", amount: "10" }]);

    await store.seed();

    await expect(store.get("EUR")).resolves.toEqual({ currency: "EUR", amount: "10" });
  });

  it("apply() 会从零插入未存在库存行", async () => {
    const store = new InventoryStore();

    await store.apply([{ currency: "GBP", amount: "7" }]);

    await expect(store.get("GBP")).resolves.toEqual({ currency: "GBP", amount: "7" });
  });
});
