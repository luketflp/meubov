/**
 * adjustSemenStock: the farmer types the doses in the botijão. Passes still in
 * the phone's fila already took theirs from it and will take them from the
 * server's stock when they arrive, so they are added to the count sent.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Breeding } from "@/lib/types";
import type { OutboxOp } from "@/lib/offline/types";
import { makeAnimal, makeSemenBull } from "@/lib/domain/__tests__/fixtures";
import { bullStock } from "@/lib/domain/semen";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn() } }));
const { adjustPost, herdLoad, fila } = vi.hoisted(() => ({
  adjustPost: vi.fn(),
  herdLoad: vi.fn(),
  fila: { ops: [] as unknown[] },
}));
vi.mock("@/lib/auth/client", () => ({ authClient: { getSession: vi.fn() } }));
vi.mock("@/lib/api/client", () => ({
  api: { "semen-bulls": () => ({ adjustments: { post: adjustPost } }) },
}));
vi.mock("@/lib/repository/ApiHerdRepository", () => ({
  ApiHerdRepository: class {
    load = herdLoad;
  },
}));
vi.mock("@/lib/store/offlineWiring", () => ({
  getOutbox: () => ({ list: async () => fila.ops }),
  getEngine: vi.fn(),
  wireOffline: vi.fn(),
  setSyncUser: vi.fn(),
  getSyncUser: () => "u-1",
}));

import { useHerdStore } from "@/lib/store/useHerdStore";

const cobertura = (id: string, extra: Partial<Breeding> = {}): Breeding => ({
  id,
  date: "2026-12-09",
  type: "timedAI",
  bullEarTag: "NEL-4471",
  semenBullId: "sb-1",
  ...extra,
});
const pass = (extra: Partial<OutboxOp>): Partial<OutboxOp> => ({
  kind: "complete",
  state: "queued",
  body: { semenBullId: "sb-1" },
  ...extra,
});
const left = () => {
  const { semenBulls, animals } = useHerdStore.getState();
  return bullStock(semenBulls[0], animals).left;
};
/** 20 bought and 4 used, one of them still in the fila: 16 on screen, 17 on the server. */
const herd = {
  semenBulls: [
    makeSemenBull({
      id: "sb-1",
      purchases: [{ id: "p-1", date: "2026-08-01", doses: 20, totalBrl: 800 }],
    }),
  ],
  animals: [
    makeAnimal({
      id: "c-1",
      sex: "female",
      category: "cow",
      reproduction: {
        breedings: [
          cobertura("b-1"),
          cobertura("b-2"),
          cobertura("b-3"),
          cobertura("local:op-1", { localOpId: "op-1" }),
        ],
        diagnoses: [],
        calvings: [],
      },
    }),
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  fila.ops = [];
  herdLoad.mockResolvedValue({});
  useHerdStore.setState({ ...herd, activeFarmId: 7, offline: false });
});

describe("adjustSemenStock", () => {
  it("adds the doses of the fila to the count, and lands on the number typed", async () => {
    fila.ops = [
      pass({ id: "op-1" }),
      // Another bull, another kind of op and a pass refused for another reason take no dose of this one.
      pass({ id: "op-2", body: { semenBullId: "sb-2" } }),
      pass({ id: "op-3", kind: "skip" }),
      pass({ id: "op-4", state: "conflict", detail: { error: "already_done" } }),
    ];
    adjustPost.mockResolvedValue({
      data: { adjustment: { id: "adj-1", date: "2026-12-30", delta: -6 } },
      error: null,
    });

    expect(
      await useHerdStore.getState().adjustSemenStock("sb-1", { counted: 10, notes: "contei hoje" })
    ).toBe(true);
    expect(adjustPost).toHaveBeenCalledWith({ counted: 11, expected: 17, notes: "contei hoje" });
    expect(left()).toBe(10);
  });

  it("counts a pass the server refused for lack of doses: its dose left the botijão too", async () => {
    fila.ops = [
      pass({ id: "op-1" }),
      pass({ id: "op-5", state: "conflict", detail: { error: "out_of_stock" } }),
    ];
    adjustPost.mockResolvedValue({ data: { adjustment: null }, error: null });

    await useHerdStore.getState().adjustSemenStock("sb-1", { counted: 0 });
    expect(adjustPost).toHaveBeenCalledWith({ counted: 2, expected: 17, notes: undefined });
  });

  it("writes nothing on screen when the count matched", async () => {
    adjustPost.mockResolvedValue({ data: { adjustment: null }, error: null });
    expect(await useHerdStore.getState().adjustSemenStock("sb-1", { counted: 16 })).toBe(true);
    expect(left()).toBe(16);
  });

  it("answers false and reloads when the stock changed on the server", async () => {
    adjustPost.mockResolvedValue({
      data: null,
      error: { status: 409, value: { error: "stock_changed" } },
    });
    expect(await useHerdStore.getState().adjustSemenStock("sb-1", { counted: 10 })).toBe(false);
    expect(herdLoad).toHaveBeenCalledOnce();
  });
});
