/**
 * removeCalving: deletes a parto whose calf is no longer in the herd. One that
 * still has its calf is refused: that calf goes through Rebanho, parto along.
 */
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { state } = vi.hoisted(() => ({
  state: {
    selectResults: [] as unknown[][],
    updates: [] as Record<string, unknown>[],
    inserts: [] as unknown[],
    deletes: 0,
    returning: [] as unknown[][],
    wheres: [] as unknown[],
  },
}));

vi.mock("@/lib/db", async () => ({
  db: (await import("@/lib/api/__tests__/dbStub")).createDbStub(state),
}));

import { renderSql } from "@/lib/api/__tests__/dbStub";
import { RemoveCalvingUseCase } from "../RemoveCalving.useCase";

const DAM = { id: "d-1", sex: "female", breed: "Nelore", lotId: "lot-1" };
const parto = { id: 11, calfEarTag: "BZ52", date: "2026-07-09" };
const run = () => new RemoveCalvingUseCase().run({ farmId: 7, animalId: "d-1", calvingId: 11 });

beforeEach(() => {
  state.selectResults = [];
  state.deletes = 0;
  state.wheres = [];
});

describe("removeCalving", () => {
  it("deletes the parto of a calf no longer in the herd", async () => {
    state.selectResults = [[DAM], [parto], []];
    expect(await run()).toEqual({ calvingId: 11 });
    expect(state.deletes).toBe(1);
    // The parto is looked up on this dam, and the calf on this farm.
    expect(renderSql(state.wheres[1] as SQL).params).toEqual([11, "d-1"]);
    expect(renderSql(state.wheres[2] as SQL).params).toEqual([7, "BZ52"]);
  });

  it("refuses the only parto of a calf that is in the herd", async () => {
    state.selectResults = [
      [DAM],
      [parto],
      [{ earTag: "BZ52", birthDate: "2026-09-07" }],
      [{ ...parto, damId: "d-1" }],
    ];
    expect(await run()).toBe("calf_in_herd");
    expect(state.deletes).toBe(0);
  });

  it("deletes the stale parto of a calf registered again with its own", async () => {
    state.selectResults = [
      [DAM],
      [parto],
      [{ earTag: "BZ52", birthDate: "2026-09-07" }],
      [
        { ...parto, damId: "d-1" },
        { id: 20, damId: "d-2", calfEarTag: "BZ52", date: "2026-09-07" },
      ],
    ];
    expect(await run()).toEqual({ calvingId: 11 });
    expect(state.deletes).toBe(1);
  });

  it("answers calving_not_found for a parto of another dam", async () => {
    state.selectResults = [[DAM], []];
    expect(await run()).toBe("calving_not_found");
    expect(state.deletes).toBe(0);
  });

  it("answers the dam error first", async () => {
    state.selectResults = [[]];
    expect(await run()).toBe("animal_not_found");
    expect(state.deletes).toBe(0);
  });
});
