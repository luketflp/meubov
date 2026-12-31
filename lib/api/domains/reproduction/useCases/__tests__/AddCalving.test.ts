/**
 * addCalving: registering a calf again on the same dam replaces the parto its
 * deleted record left behind, instead of giving her a second one.
 */
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { state, insertAnimal } = vi.hoisted(() => ({
  state: {
    selectResults: [] as unknown[][],
    updates: [] as Record<string, unknown>[],
    inserts: [] as unknown[],
    deletes: 0,
    returning: [] as unknown[][],
    wheres: [] as unknown[],
  },
  insertAnimal: vi.fn(),
}));

vi.mock("@/lib/db", async () => ({
  db: (await import("@/lib/api/__tests__/dbStub")).createDbStub(state),
}));
vi.mock("@/lib/api/domains/animals/useCases/Insert.useCase", () => ({
  InsertAnimalUseCase: class {
    run = insertAnimal;
  },
}));

import { renderSql } from "@/lib/api/__tests__/dbStub";
import { AddCalvingUseCase } from "../AddCalving.useCase";

const DAM = { id: "d-1", sex: "female", breed: "Nelore", lotId: "lot-1" };
const run = () =>
  new AddCalvingUseCase().run({
    farmId: 1,
    animalId: "d-1",
    input: { date: "2026-09-07", calfEarTag: "BZ52", calfSex: "male" },
  });

beforeEach(() => {
  state.selectResults = [];
  state.inserts = [];
  state.deletes = 0;
  state.returning = [[{ id: 20, animalId: "d-1", date: "2026-09-07", calfEarTag: "BZ52" }]];
  state.wheres = [];
  insertAnimal.mockReset().mockResolvedValue({ id: "c-9", earTag: "BZ52" });
});

describe("addCalving", () => {
  it("replaces the parto this dam already had of the calf", async () => {
    state.selectResults = [
      [DAM],
      [
        { id: 11, damId: "d-1", calfEarTag: "BZ52", date: "2026-07-09" },
        // On another dam it is not this birth: the farmer deletes it in Nascimentos.
        { id: 12, damId: "d-2", calfEarTag: "BZ52", date: "2026-07-09" },
        { id: 13, damId: "d-1", calfEarTag: "BZ52", date: "2024-09-01" },
      ],
    ];

    expect(await run()).toMatchObject({
      calving: { id: 20, date: "2026-09-07", calfEarTag: "BZ52" },
      calf: { id: "c-9" },
    });
    expect(state.deletes).toBe(1);
    expect(renderSql(state.wheres.at(-1) as SQL).params).toEqual([11]);
    expect(state.inserts).toEqual([
      { animalId: "d-1", date: "2026-09-07", calfEarTag: "BZ52" },
    ]);
  });

  it("deletes nothing for a calf entered for the first time", async () => {
    state.selectResults = [[DAM], []];
    await run();
    expect(state.deletes).toBe(0);
    expect(state.inserts).toHaveLength(1);
  });

  it("writes no parto when the calf could not enter", async () => {
    state.selectResults = [[DAM]];
    insertAnimal.mockResolvedValue("lot_not_found");
    expect(await run()).toBe("lot_not_found");
    expect(state.deletes).toBe(0);
    expect(state.inserts).toEqual([]);
  });
});
