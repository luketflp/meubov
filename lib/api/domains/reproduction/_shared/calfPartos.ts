/**
 * The partos that brought calves in, shared by every write that has to keep a
 * parto and its calf together: both purges, the edit of an animal and the
 * registration of a birth. A parto names its calf by brinco only, so the match
 * is {@link isPartoOf}, the same rule the screens count with.
 */
import { and, eq, inArray } from "drizzle-orm";

import { animals, calvings } from "@/lib/db/schema";
import { isPartoOf, type CalfBirth } from "@/lib/domain/reproduction";

import type { RepositoryType } from "@/lib/api/@types/repoTypes";

/** A parto on its dam. */
export interface CalfParto {
  id: number;
  damId: string;
  calfEarTag: string;
  date: string;
}

/** The partos of these calves on any dam of the farm, sold and dead ones too. */
export async function partosOfCalves(
  repository: RepositoryType,
  farmId: number,
  calves: readonly CalfBirth[]
): Promise<CalfParto[]> {
  const calfByTag = new Map(calves.map((calf) => [calf.earTag, calf]));
  const rows = await repository
    .select({
      id: calvings.id,
      damId: calvings.animalId,
      calfEarTag: calvings.calfEarTag,
      date: calvings.date,
    })
    .from(calvings)
    .innerJoin(animals, eq(calvings.animalId, animals.id))
    .where(and(eq(animals.farmId, farmId), inArray(calvings.calfEarTag, [...calfByTag.keys()])));
  return rows.filter((parto) => {
    const calf = calfByTag.get(parto.calfEarTag);
    return calf !== undefined && isPartoOf(calf, parto);
  });
}
