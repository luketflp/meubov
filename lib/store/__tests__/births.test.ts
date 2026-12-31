/**
 * Partos in the store: deleting one that lost its calf, replacing the stale one
 * when the calf is registered again, and taking it along when the calf's brinco
 * or birth date is corrected. The last two mirror the server without a reload.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Calving } from "@/lib/types";
import { makeAnimal } from "@/lib/domain/__tests__/fixtures";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn() } }));
const { calvingDelete, calvingPost, animalPatch, herdLoad } = vi.hoisted(() => ({
  calvingDelete: vi.fn(),
  calvingPost: vi.fn(),
  animalPatch: vi.fn(),
  herdLoad: vi.fn(),
}));
vi.mock("@/lib/auth/client", () => ({ authClient: { getSession: vi.fn() } }));
vi.mock("@/lib/api/client", () => ({
  api: {
    animals: () => ({
      patch: animalPatch,
      calvings: Object.assign(() => ({ delete: calvingDelete }), { post: calvingPost }),
    }),
  },
}));
vi.mock("@/lib/repository/ApiHerdRepository", () => ({
  ApiHerdRepository: class {
    load = herdLoad;
  },
}));
vi.mock("@/lib/store/offlineWiring", () => ({
  getOutbox: () => ({ list: async () => [] }),
  getEngine: vi.fn(),
  wireOffline: vi.fn(),
  setSyncUser: vi.fn(),
  getSyncUser: vi.fn(),
}));

import { useHerdStore } from "@/lib/store/useHerdStore";

const damWith = (calvings: Calving[]) =>
  makeAnimal({
    id: "d-1",
    earTag: "MT100",
    sex: "female",
    category: "cow",
    reproduction: { breedings: [], diagnoses: [], calvings },
  });
const stale: Calving = { id: 11, date: "2026-07-09", calfEarTag: "BZ52" };
const partos = () =>
  useHerdStore.getState().animals.find((a) => a.id === "d-1")?.reproduction?.calvings;

beforeEach(() => {
  vi.clearAllMocks();
  herdLoad.mockResolvedValue({ animals: [damWith([])] });
  useHerdStore.setState({
    animals: [damWith([stale])],
    manejoSessions: [],
    treatments: [],
    offline: false,
  });
});

describe("removeCalving", () => {
  it("takes the parto off the dam", async () => {
    calvingDelete.mockResolvedValue({ data: { calvingId: 11 }, error: null });
    expect(await useHerdStore.getState().removeCalving("MT100", 11)).toBe(true);
    expect(partos()).toEqual([]);
    expect(herdLoad).not.toHaveBeenCalled();
  });

  it("answers false and reloads when the server found the calf in the herd", async () => {
    calvingDelete.mockResolvedValue({
      data: null,
      error: { status: 409, value: { error: "calf_in_herd" } },
    });
    expect(await useHerdStore.getState().removeCalving("MT100", 11)).toBe(false);
    expect(herdLoad).toHaveBeenCalledOnce();
  });

  it("counts as done a parto another device already deleted", async () => {
    calvingDelete.mockResolvedValue({
      data: null,
      error: { status: 404, value: { error: "calving_not_found" } },
    });
    expect(await useHerdStore.getState().removeCalving("MT100", 11)).toBe(true);
    expect(partos()).toEqual([]);
  });
});

describe("recordCalving", () => {
  it("replaces the parto the dam still had of the same calf", async () => {
    const calving = { id: 20, date: "2026-09-07", calfEarTag: "BZ52" };
    const calf = makeAnimal({ id: "c-9", earTag: "BZ52", birthDate: "2026-09-07" });
    calvingPost.mockResolvedValue({ data: { calving, calf }, error: null });

    await useHerdStore
      .getState()
      .recordCalving("MT100", { date: "2026-09-07", calfEarTag: "BZ52", calfSex: "male" });

    expect(partos()).toEqual([calving]);
  });
});

describe("updateAnimal", () => {
  it("takes the parto to the calf's corrected brinco and birth date, without a reload", async () => {
    const calf = makeAnimal({
      id: "c-1",
      earTag: "BZ52",
      birthDate: "2026-07-09",
      weighings: [{ id: 70, date: "2026-07-09", weightKg: 31 }],
    });
    useHerdStore.setState({ animals: [damWith([stale]), calf] });
    animalPatch.mockResolvedValue({
      data: { earTag: "BZ52", changes: { earTag: "BZ52A", birthDate: "2026-09-07" } },
      error: null,
    });

    await useHerdStore
      .getState()
      .updateAnimal("BZ52", { earTag: "BZ52A", birthDate: "2026-09-07" });

    expect(partos()).toEqual([{ id: 11, date: "2026-09-07", calfEarTag: "BZ52A" }]);
    const edited = useHerdStore.getState().animals.find((a) => a.id === "c-1");
    expect(edited?.weighings).toEqual([{ id: 70, date: "2026-09-07", weightKg: 31 }]);
    expect(herdLoad).not.toHaveBeenCalled();
  });
});
