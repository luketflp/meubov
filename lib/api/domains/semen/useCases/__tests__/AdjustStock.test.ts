/** adjustSemenStock: the stock becomes the doses counted, as one dated correction. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { state } = vi.hoisted(() => ({
  state: {
    selectResults: [] as unknown[][],
    updates: [] as Record<string, unknown>[],
    inserts: [] as unknown[],
    deletes: 0,
    returning: [] as unknown[][],
  },
}));

vi.mock("@/lib/db", async () => ({
  db: (await import("@/lib/api/__tests__/dbStub")).createDbStub(state),
}));
vi.mock("@/lib/domain/dates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/domain/dates")>()),
  todayISO: () => "2026-12-30",
}));

import { AdjustStockUseCase } from "../AdjustStock.useCase";

/** 60 bought − 40 used + the corrections so far. */
const stock = (adjusted = 0) => [
  [{ id: "bull-1", farmId: 7, name: "Tufão" }],
  [{ bought: 60 }],
  [{ used: 40 }],
  [{ adjusted }],
];
const run = (input: { counted: number; expected: number; notes?: string }) =>
  new AdjustStockUseCase().run({ farmId: 7, bullId: "bull-1", input });

const ROW = {
  id: "adj-1",
  bullId: "bull-1",
  date: "2026-12-30",
  delta: -3,
  notes: null,
  createdAt: new Date("2026-12-30T12:00:00Z"),
};

beforeEach(() => {
  state.selectResults = [];
  state.inserts = [];
  state.returning = [[ROW], [ROW]];
});

describe("adjustSemenStock", () => {
  it("writes the difference down to the doses counted", async () => {
    state.selectResults = stock();
    expect(await run({ counted: 17, expected: 20, notes: "  " })).toEqual({
      adjustment: { id: "adj-1", date: "2026-12-30", delta: -3 },
    });
    expect(state.inserts).toEqual([
      { id: expect.any(String), bullId: "bull-1", date: "2026-12-30", delta: -3, notes: null },
    ]);
  });

  it("counts on top of the corrections made before, up or down to zero", async () => {
    state.selectResults = stock(-3);
    await run({ counted: 25, expected: 17, notes: " palheta achada " });
    state.selectResults = stock(-3);
    await run({ counted: 0, expected: 17 });
    expect(state.inserts).toMatchObject([
      { delta: 8, notes: "palheta achada" },
      { delta: -17, notes: null },
    ]);
  });

  it("writes nothing when the count matches", async () => {
    state.selectResults = stock();
    expect(await run({ counted: 20, expected: 20 })).toEqual({ adjustment: null });
    expect(state.inserts).toEqual([]);
  });

  it("refuses when the stock is no longer the one the farmer saw", async () => {
    state.selectResults = stock();
    expect(await run({ counted: 17, expected: 21 })).toBe("stock_changed");
    expect(state.inserts).toEqual([]);
  });

  it("answers not_found for a bull that is not on the farm", async () => {
    state.selectResults = [[]];
    expect(await run({ counted: 17, expected: 20 })).toBe("not_found");
  });
});
