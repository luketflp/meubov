import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { animals, calvings } from "@/lib/db/schema";
import { partoLostItsCalf } from "@/lib/domain/reproduction";
import { __throwOnBrowser } from "@/lib/api/utils/throwOnBrowser";

import { partosOfCalves } from "../_shared/calfPartos";
import { findDam, type DamError } from "../_shared/findDam";

import type { RepositoryType } from "@/lib/api/@types/repoTypes";

interface RemoveCalvingUseCaseProps {
  farmId: number;
  /** The dam. */
  animalId: string;
  calvingId: number;
}

type RemoveCalvingUseCaseResponse =
  | { calvingId: number }
  | DamError
  | "calving_not_found"
  | "calf_in_herd";

type CurrUseCase = _UseCase<RemoveCalvingUseCaseProps, RemoveCalvingUseCaseResponse>;

/**
 * Deletes a parto left on a dam after its calf was deleted: "Excluir" on a row
 * of Nascimentos with no calf. The dam and the rest of her history stay. A
 * parto whose calf is in the herd, sold and dead ones too, is refused as
 * `calf_in_herd`: that calf is deleted in Rebanho, which takes the parto along.
 */
export class RemoveCalvingUseCase implements CurrUseCase {
  private repository: RepositoryType;

  constructor(repo: RepositoryType = db) {
    __throwOnBrowser("RemoveCalvingUseCase.constructor");
    this.repository = repo;
  }

  public run: CurrUseCase["run"] = async ({ farmId, animalId, calvingId }) => {
    const dam = await findDam(this.repository, farmId, animalId);
    if (typeof dam === "string") return dam;

    // The parto must be THIS female's, which also scopes it to the farm.
    const [parto] = await this.repository
      .select({ id: calvings.id, calfEarTag: calvings.calfEarTag, date: calvings.date })
      .from(calvings)
      .where(and(eq(calvings.id, calvingId), eq(calvings.animalId, dam.id)))
      .limit(1);
    if (!parto) return "calving_not_found";

    const [holder] = await this.repository
      .select({ earTag: animals.earTag, birthDate: animals.birthDate })
      .from(animals)
      .where(and(eq(animals.farmId, farmId), eq(animals.earTag, parto.calfEarTag)))
      .limit(1);
    const partos = holder ? await partosOfCalves(this.repository, farmId, [holder]) : [];
    if (!partoLostItsCalf(parto, holder, partos)) return "calf_in_herd";

    await this.repository.delete(calvings).where(eq(calvings.id, parto.id));
    return { calvingId: parto.id };
  };
}
