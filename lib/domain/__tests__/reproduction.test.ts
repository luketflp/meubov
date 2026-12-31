import { describe, expect, it } from "vitest";
import type { ReproductionRecord } from "@/lib/types";
/** Fixed reference date for deterministic assertions. */
const TODAY_ISO = "2026-07-24";
import {
  GESTATION_DAYS,
  expectedCalvingDate,
  currentDiagnosis,
  daysToCalving,
  breedingsAwaitingDiagnosis,
  hasCalvedSince,
  breedingOutcome,
  isDiagnosed,
  isPartoOf,
  isPregnantNow,
  movePartoWithCalf,
  partoLostItsCalf,
} from "@/lib/domain/reproduction";
import { makeAnimal } from "./fixtures";

const emptyRecord: ReproductionRecord = { breedings: [], diagnoses: [], calvings: [] };

describe("expectedCalvingDate", () => {
  it("adds exactly 283 days to the breeding", () => {
    expect(GESTATION_DAYS).toBe(283);
    expect(expectedCalvingDate("2026-01-01")).toBe("2026-10-11");
  });
});

describe("currentDiagnosis", () => {
  it("returns null without breedings", () => {
    expect(currentDiagnosis(emptyRecord)).toBeNull();
  });

  it("a breeding without a diagnosis counts as pending", () => {
    const record: ReproductionRecord = {
      breedings: [{ id: "c1", date: "2026-05-01", type: "timedAI", bullEarTag: "T-10" }],
      diagnoses: [],
      calvings: [],
    };
    expect(currentDiagnosis(record)).toEqual({
      breeding: record.breedings[0],
      result: "pending",
    });
  });

  it("uses the latest breeding by date with its diagnosis", () => {
    const record: ReproductionRecord = {
      breedings: [
        { id: "c1", date: "2025-10-01", type: "naturalMating", bullEarTag: "T-10" },
        { id: "c2", date: "2026-05-01", type: "timedAI", bullEarTag: "T-11" },
      ],
      diagnoses: [
        { breedingId: "c1", result: "open", date: "2025-11-05" },
        { breedingId: "c2", result: "pregnant", date: "2026-06-05" },
      ],
      calvings: [],
    };
    const current = currentDiagnosis(record);
    expect(current?.breeding.id).toBe("c2");
    expect(current?.result).toBe("pregnant");
  });
});

describe("daysToCalving", () => {
  it("counts days until the expected date", () => {
    expect(daysToCalving("2026-08-03", TODAY_ISO)).toBe(10);
  });

  it("returns negative when the forecast has already passed", () => {
    expect(daysToCalving("2026-07-20", TODAY_ISO)).toBe(-4);
  });
});

describe("breedingsAwaitingDiagnosis", () => {
  const breedings: ReproductionRecord["breedings"] = [
    { id: "c1", date: "2025-10-01", type: "naturalMating", bullEarTag: "T-10" },
    { id: "c2", date: "2026-05-01", type: "timedAI", bullEarTag: "T-11" },
    { id: "c3", date: "2026-02-01", type: "timedAI", bullEarTag: "T-12" },
  ];

  it("returns nothing for an empty record", () => {
    expect(breedingsAwaitingDiagnosis(emptyRecord)).toEqual([]);
  });

  it("keeps only the undiagnosed ones, most recent first", () => {
    const record: ReproductionRecord = {
      breedings,
      diagnoses: [{ breedingId: "c1", result: "open", date: "2025-11-05" }],
      calvings: [],
    };
    expect(breedingsAwaitingDiagnosis(record).map((b) => b.id)).toEqual(["c2", "c3"]);
  });

  it("counts a recorded 'pending' result as already diagnosed", () => {
    const record: ReproductionRecord = {
      breedings,
      diagnoses: [
        { breedingId: "c1", result: "open", date: "2025-11-05" },
        { breedingId: "c2", result: "pending", date: "2026-06-05" },
        { breedingId: "c3", result: "pregnant", date: "2026-03-05" },
      ],
      calvings: [],
    };
    expect(breedingsAwaitingDiagnosis(record)).toEqual([]);
  });
});

describe("hasCalvedSince", () => {
  const record: ReproductionRecord = {
    breedings: [{ id: "c1", date: "2025-10-01", type: "timedAI", bullEarTag: "T-10" }],
    diagnoses: [{ breedingId: "c1", result: "pregnant", date: "2025-11-05" }],
    calvings: [{ date: "2026-07-11", calfEarTag: "BR-2001" }],
  };

  it("is true when the calf was born after the breeding", () => {
    expect(hasCalvedSince(record, "2025-10-01")).toBe(true);
  });

  it("is false for a breeding after the last calving", () => {
    expect(hasCalvedSince(record, "2026-07-20")).toBe(false);
  });

  it("is false without calvings", () => {
    expect(hasCalvedSince(emptyRecord, "2026-01-01")).toBe(false);
  });
});

describe("breedingOutcome", () => {
  const breeding: ReproductionRecord["breedings"][number] = {
    id: "c1",
    date: "2026-01-01",
    type: "timedAI",
    bullEarTag: "T-10",
  };

  it("is pending without a diagnosis and forecasts nothing", () => {
    const record: ReproductionRecord = { breedings: [breeding], diagnoses: [], calvings: [] };

    expect(breedingOutcome(record, breeding)).toEqual({
      result: "pending",
      diagnosis: null,
      expectedCalvingDate: null,
    });
  });

  it("forecasts the calving 283 days after a breeding diagnosed pregnant", () => {
    const diagnosis = { breedingId: "c1", result: "pregnant" as const, date: "2026-02-05" };
    const record: ReproductionRecord = {
      breedings: [breeding],
      diagnoses: [diagnosis],
      calvings: [],
    };

    expect(breedingOutcome(record, breeding)).toEqual({
      result: "pregnant",
      diagnosis,
      expectedCalvingDate: "2026-10-11",
    });
  });

  it("stops forecasting once the dam has calved since the breeding", () => {
    const diagnosis = { breedingId: "c1", result: "pregnant" as const, date: "2026-02-05" };
    const record: ReproductionRecord = {
      breedings: [breeding],
      diagnoses: [diagnosis],
      calvings: [{ date: "2026-10-05", calfEarTag: "BR-2001" }],
    };

    expect(breedingOutcome(record, breeding)).toEqual({
      result: "pregnant",
      diagnosis,
      expectedCalvingDate: null,
    });
  });

  it("forecasts nothing for an open diagnosis", () => {
    const diagnosis = { breedingId: "c1", result: "open" as const, date: "2026-02-05" };
    const record: ReproductionRecord = {
      breedings: [breeding],
      diagnoses: [diagnosis],
      calvings: [],
    };

    expect(breedingOutcome(record, breeding)).toEqual({
      result: "open",
      diagnosis,
      expectedCalvingDate: null,
    });
  });

  it("reads the diagnosis of this breeding, not of another one", () => {
    const other: ReproductionRecord["breedings"][number] = {
      id: "c2",
      date: "2025-10-01",
      type: "naturalMating",
      bullEarTag: "T-11",
    };
    const record: ReproductionRecord = {
      breedings: [other, breeding],
      diagnoses: [{ breedingId: "c2", result: "open", date: "2025-11-05" }],
      calvings: [],
    };

    expect(breedingOutcome(record, breeding).result).toBe("pending");
    expect(breedingOutcome(record, other).result).toBe("open");
  });
});

describe("isDiagnosed", () => {
  it("is true only for a result that called the breeding pregnant or open", () => {
    expect(isDiagnosed("pregnant")).toBe(true);
    expect(isDiagnosed("open")).toBe(true);
    expect(isDiagnosed("pending")).toBe(false);
  });
});

describe("isPregnantNow", () => {
  const older: ReproductionRecord["breedings"][number] = {
    id: "c1",
    date: "2025-10-01",
    type: "naturalMating",
    bullEarTag: "T-10",
  };
  const latest: ReproductionRecord["breedings"][number] = {
    id: "c2",
    date: "2026-05-01",
    type: "timedAI",
    bullEarTag: "T-11",
  };

  it("is false without a record or without breedings", () => {
    expect(isPregnantNow(undefined)).toBe(false);
    expect(isPregnantNow(emptyRecord)).toBe(false);
  });

  it("is true when the latest breeding was diagnosed pregnant", () => {
    const record: ReproductionRecord = {
      breedings: [older, latest],
      diagnoses: [
        { breedingId: "c1", result: "open", date: "2025-11-05" },
        { breedingId: "c2", result: "pregnant", date: "2026-06-05" },
      ],
      calvings: [],
    };
    expect(isPregnantNow(record)).toBe(true);
  });

  it("is false once a calving was recorded on or after that breeding", () => {
    const record = (calvingDate: string): ReproductionRecord => ({
      breedings: [latest],
      diagnoses: [{ breedingId: "c2", result: "pregnant", date: "2026-06-05" }],
      calvings: [{ date: calvingDate, calfEarTag: "BR-2001" }],
    });
    expect(isPregnantNow(record("2026-05-01"))).toBe(false);
    expect(isPregnantNow(record("2027-02-08"))).toBe(false);
    expect(isPregnantNow(record("2026-04-30"))).toBe(true);
  });

  it("is false when the latest breeding still waits, even if an older one was pregnant", () => {
    const record: ReproductionRecord = {
      breedings: [older, latest],
      diagnoses: [{ breedingId: "c1", result: "pregnant", date: "2025-11-05" }],
      calvings: [],
    };
    expect(isPregnantNow(record)).toBe(false);
  });

  it("is false when the latest breeding was diagnosed open", () => {
    const record: ReproductionRecord = {
      breedings: [latest],
      diagnoses: [{ breedingId: "c2", result: "open", date: "2026-06-05" }],
      calvings: [],
    };
    expect(isPregnantNow(record)).toBe(false);
  });
});

describe("isPartoOf", () => {
  const calf = { earTag: "BZ52", birthDate: "2026-09-07" };

  it("takes the parto dated the calf's birth", () => {
    expect(isPartoOf(calf, { date: "2026-09-07", calfEarTag: "BZ52" })).toBe(true);
    expect(isPartoOf(calf, { date: "2026-09-07", calfEarTag: "BZ56" })).toBe(false);
  });

  it("takes a parto whose date was corrected only on the calf", () => {
    // The old CSV import read 07/09 as 09/07.
    expect(isPartoOf(calf, { date: "2026-07-09", calfEarTag: "BZ52" })).toBe(true);
  });

  it("takes day and month exchanged even further apart than a gestação", () => {
    const december = { earTag: "BZ60", birthDate: "2026-12-01" };
    expect(isPartoOf(december, { date: "2026-01-12", calfEarTag: "BZ60" })).toBe(true);
    expect(isPartoOf(december, { date: "2026-01-13", calfEarTag: "BZ60" })).toBe(false);
  });

  it("leaves the parto of last season's calf that carried the same brinco", () => {
    expect(isPartoOf(calf, { date: "2025-09-10", calfEarTag: "BZ52" })).toBe(false);
  });
});

describe("partoLostItsCalf", () => {
  const swapped = { id: 1, date: "2026-07-09", calfEarTag: "BZ52" };
  const right = { id: 2, date: "2026-09-07", calfEarTag: "BZ52" };

  it("is true when no animal carries the brinco", () => {
    expect(partoLostItsCalf(swapped, undefined, [swapped])).toBe(true);
  });

  it("is true for the old row once the calf was registered again with its own parto", () => {
    const calf = { birthDate: "2026-09-07" };
    expect(partoLostItsCalf(swapped, calf, [swapped, right])).toBe(true);
    expect(partoLostItsCalf(right, calf, [swapped, right])).toBe(false);
  });

  it("keeps the only parto of a calf, even dated another day", () => {
    expect(partoLostItsCalf(swapped, { birthDate: "2026-09-07" }, [swapped])).toBe(false);
  });
});

describe("movePartoWithCalf", () => {
  const dam = makeAnimal({
    id: "d-1",
    earTag: "MT100",
    sex: "female",
    category: "cow",
    reproduction: {
      breedings: [],
      diagnoses: [],
      calvings: [
        { id: 1, date: "2024-08-01", calfEarTag: "BZ52" },
        { id: 2, date: "2026-07-09", calfEarTag: "BZ52" },
      ],
    },
  });
  const calf = makeAnimal({
    id: "c-1",
    earTag: "BZ52A",
    birthDate: "2026-09-07",
    weighings: [
      { date: "2026-07-09", weightKg: 31 },
      { date: "2026-08-20", weightKg: 60 },
    ],
  });
  const before = { earTag: "BZ52", birthDate: "2026-07-09" };

  it("gives the parto the calf's new brinco and birth date, birth weighing along", () => {
    const [movedDam, movedCalf] = movePartoWithCalf([dam, calf], before, calf);
    expect(movedDam.reproduction?.calvings).toEqual([
      { id: 1, date: "2024-08-01", calfEarTag: "BZ52" },
      { id: 2, date: "2026-09-07", calfEarTag: "BZ52A" },
    ]);
    expect(movedCalf.weighings).toEqual([
      { date: "2026-08-20", weightKg: 60 },
      { date: "2026-09-07", weightKg: 31 },
    ]);
  });

  it("leaves the stale parto of the brinco where it is, once the calf has its own", () => {
    const own = { id: 3, date: "2026-08-15", calfEarTag: "BZ60" };
    const stale = { id: 4, date: "2026-07-09", calfEarTag: "BZ60" };
    const mother = {
      ...dam,
      reproduction: { breedings: [], diagnoses: [], calvings: [stale, own] },
    };
    const born = { earTag: "BZ60", birthDate: "2026-08-15" };
    const [moved] = movePartoWithCalf([mother], born, { earTag: "BZ60", birthDate: "2026-08-16" });
    expect(moved.reproduction?.calvings).toEqual([stale, { ...own, date: "2026-08-16" }]);
  });

  it("keeps the day of a weighing a manejo wrote", () => {
    const weighed = { ...calf, weighings: [{ id: 7, date: "2026-07-09", weightKg: 31 }] };
    const [, movedCalf] = movePartoWithCalf([dam, weighed], before, weighed, new Set([7]));
    expect(movedCalf.weighings).toEqual([{ id: 7, date: "2026-07-09", weightKg: 31 }]);
    // One still waiting in the fila has no entry on the session yet.
    const queued = { ...calf, weighings: [{ id: -1, date: "2026-07-09", weightKg: 31, localOpId: "op-1" }] };
    expect(movePartoWithCalf([dam, queued], before, queued)[1].weighings[0].date).toBe("2026-07-09");
  });

  it("leaves the weighings of an animal without parto alone", () => {
    const herd = [calf];
    expect(movePartoWithCalf(herd, before, calf)).toBe(herd);
  });
});
