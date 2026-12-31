/**
 * updateAnimal: a calf's parto names it by brinco and day, so correcting either
 * on the calf corrects the parto on its dam, and moves the peso ao nascer.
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
import { UpdateAnimalUseCase, type AnimalPatchInput } from "../Edit.useCase";

const calf = { id: "c-1", earTag: "BZ52", birthDate: "2026-07-09", lotId: "lot-1" };
const saved = (changes: Record<string, unknown>) => [
  { ...calf, category: "calf", customCategoryId: null, breed: "Nelore", ...changes },
];
const edit = (patch: AnimalPatchInput) =>
  new UpdateAnimalUseCase().run({ farmId: 1, animalId: "c-1", patch });
/** Bound params of the where whose SQL starts with `column`. */
const paramsOf = (column: string) =>
  state.wheres
    .map((where) => renderSql(where as SQL))
    .find(({ sql }) => sql.startsWith(column))?.params;

beforeEach(() => {
  state.selectResults = [];
  state.updates = [];
  state.returning = [];
  state.wheres = [];
});

describe("updateAnimal", () => {
  it("takes the parto and the peso ao nascer to the corrected birth date", async () => {
    state.selectResults = [
      [calf],
      [
        { id: 11, damId: "d-1", calfEarTag: "BZ52", date: "2026-07-09" },
        // An older calf that carried the same brinco.
        { id: 12, damId: "d-1", calfEarTag: "BZ52", date: "2024-09-01" },
      ],
      [{ id: 70 }],
    ];
    state.returning = [saved({ birthDate: "2026-09-07" })];

    expect(await edit({ birthDate: "2026-09-07" })).toMatchObject({
      earTag: "BZ52",
      changes: { birthDate: "2026-09-07" },
    });
    expect(state.updates).toEqual([
      { birthDate: "2026-09-07" },
      { calfEarTag: "BZ52", date: "2026-09-07" },
      { date: "2026-09-07" },
    ]);
    expect(paramsOf('"calvings"."id" in')).toEqual([11]);
    expect(paramsOf('"weighings"."id" in')).toEqual([70]);
  });

  it("takes the parto to the new brinco, the weighings staying put", async () => {
    state.selectResults = [
      [calf],
      [],
      [{ id: 11, damId: "d-1", calfEarTag: "BZ52", date: "2026-07-09" }],
    ];
    state.returning = [saved({ earTag: "BZ52A" })];

    await edit({ earTag: "BZ52A" });
    expect(state.updates).toEqual([
      { earTag: "BZ52A" },
      { calfEarTag: "BZ52A", date: "2026-07-09" },
    ]);
  });

  it("looks for no parto when neither the brinco nor the birth date changed", async () => {
    // The edit form sends every field, changed or not.
    state.selectResults = [
      [calf],
      [{ id: 11, damId: "d-1", calfEarTag: "BZ52", date: "2026-07-09" }],
    ];
    state.returning = [saved({ breed: "Angus" })];

    await edit({ earTag: "BZ52", birthDate: "2026-07-09", breed: "Angus" });
    expect(state.updates).toHaveLength(1);
    expect(state.selectResults).toHaveLength(1);
  });
});
