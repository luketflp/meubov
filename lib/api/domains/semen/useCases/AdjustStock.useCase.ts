import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import { semenAdjustments } from "@/lib/db/schema";
import { todayISO } from "@/lib/domain/dates";
import { toSemenAdjustment } from "@/lib/api/mappers";
import { __throwOnBrowser } from "@/lib/api/utils/throwOnBrowser";

import { lockBullStock } from "../_shared/stock";
import { textOrNull } from "../_shared/text";

import type { RepositoryType } from "@/lib/api/@types/repoTypes";
import type { SemenAdjustment } from "@/lib/types";

export interface AdjustStockInput {
  /** Doses counted in the botijão. */
  counted: number;
  /** Stock on the farmer's screen when they corrected it. */
  expected: number;
  notes?: string;
}

interface AdjustStockUseCaseProps {
  farmId: number;
  bullId: string;
  input: AdjustStockInput;
}

/** A null adjustment: the count matched the stock and nothing was written. */
type AdjustStockUseCaseResponse =
  | { adjustment: SemenAdjustment | null }
  | "not_found"
  | "stock_changed";

type CurrUseCase = _UseCase<AdjustStockUseCaseProps, AdjustStockUseCaseResponse>;

/**
 * Corrects a bull's stock to the doses counted, as one more dated entry: the
 * difference from what the app had. Refused with `stock_changed` when the stock
 * is no longer the one on the farmer's screen (a dose taken on another phone),
 * since the difference would then be another. Runs under the bull's row lock.
 */
export class AdjustStockUseCase implements CurrUseCase {
  private repository: RepositoryType;

  constructor(repo: RepositoryType = db) {
    __throwOnBrowser("AdjustStockUseCase.constructor");
    this.repository = repo;
  }

  public run: CurrUseCase["run"] = async ({ farmId, bullId, input }) => {
    return this.repository.transaction(async (tx) => {
      const stock = await lockBullStock(tx, farmId, bullId);
      if (!stock) return "not_found";
      if (stock.left !== input.expected) return "stock_changed";

      const delta = input.counted - stock.left;
      if (delta === 0) return { adjustment: null };
      const [row] = await tx
        .insert(semenAdjustments)
        .values({
          id: randomUUID(),
          bullId: stock.bull.id,
          date: todayISO(),
          delta,
          notes: textOrNull(input.notes),
        })
        .returning();
      return { adjustment: toSemenAdjustment(row) };
    });
  };
}
