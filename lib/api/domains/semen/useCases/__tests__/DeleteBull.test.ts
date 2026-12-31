/**
 * deleteSemenBull: removes a bull with its purchases (cascade) under the bull's
 * row lock, and refuses while a cobertura used one of its doses or an open
 * inseminação still offers it. Nothing in the Financeiro goes with it, so the
 * caller's permissions play no part here.
 *
 * Same chainable db stub as the other use-case tests: selects answer from a
 * queued list of rows, deletes record the table they hit.
 */
import { getTableName, type Table } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { state } = vi.hoisted(() => ({
  state: {
    /** Rows each `select()` resolves to, in call order. */
    selectResults: [] as Record<string, unknown>[][],
    /** Table of every `delete()` issued, in order. */
    deletes: [] as string[],
    /** Whether any select took a row lock. */
    locked: false,
  },
}));

function selectBuilder() {
  const rows = state.selectResults.shift() ?? [];
  const builder = {
    from: () => builder,
    where: () => builder,
    for: (strength: string) => {
      if (strength === "update") state.locked = true;
      return builder;
    },
    limit: () => builder,
    then: (resolve: (value: Record<string, unknown>[]) => unknown) => resolve(rows),
  };
  return builder;
}

vi.mock("@/lib/db", () => ({
  db: {
    transaction: (run: (tx: unknown) => unknown) =>
      Promise.resolve(
        run({
          select: selectBuilder,
          delete: (table: Table) => ({
            where: () => {
              state.deletes.push(getTableName(table));
              return Promise.resolve(undefined);
            },
          }),
        })
      ),
  },
}));

import { DeleteBullUseCase } from "../DeleteBull.useCase";

const BULL_ROW = {
  id: "bull-1",
  farmId: 7,
  name: "Tufão da Serra",
  code: "NEL-4471",
  breed: null,
  central: null,
};

/** The bull lock and its counts (60 doses bought), then the open inseminações that list it. */
const stockSelects = (used: number, openSessions: Record<string, unknown>[] = []) => [
  [BULL_ROW],
  [{ bought: 60 }],
  [{ used }],
  [{ adjusted: 0 }],
  openSessions,
];

const run = () => new DeleteBullUseCase().run({ farmId: 7, id: "bull-1" });

beforeEach(() => {
  state.selectResults = [];
  state.deletes = [];
  state.locked = false;
});

describe("deleteSemenBull", () => {
  it("deletes a bull that has purchases, and only the bull row, answering its id", async () => {
    state.selectResults = stockSelects(0);

    expect(await run()).toEqual({ id: "bull-1" });
    expect(state.locked).toBe(true);
    expect(state.deletes).toEqual(["semen_bulls"]);
    // Nothing else was read: no purchase or expense lookup after the checks.
    expect(state.selectResults).toEqual([]);
  });

  it("refuses with doses_used once a cobertura took a dose", async () => {
    state.selectResults = stockSelects(1);

    expect(await run()).toBe("doses_used");
    expect(state.deletes).toEqual([]);
  });

  it("refuses with open_insemination while an open inseminação lists it", async () => {
    state.selectResults = stockSelects(0, [{ id: "s-1" }]);

    expect(await run()).toBe("open_insemination");
    expect(state.deletes).toEqual([]);
  });

  it("answers not_found for a bull that is not on the farm", async () => {
    state.selectResults = [[]];

    expect(await run()).toBe("not_found");
    expect(state.deletes).toEqual([]);
  });
});
