/**
 * Herd reproduction rules.
 */
import type {
  Animal,
  Breeding,
  Calving,
  ReproductionRecord,
  DiagnosisResult,
  PregnancyDiagnosis,
  Weighing,
} from "@/lib/types";
import { addDays, daysBetween } from "@/lib/domain/dates";

/** Average bovine gestation duration, in days. */
export const GESTATION_DAYS = 283;

/** Expected calving date: breeding date + 283 days. */
export function expectedCalvingDate(breedingIso: string): string {
  return addDays(breedingIso, GESTATION_DAYS);
}

/**
 * Current reproductive situation: the latest breeding by date and the result of its
 * diagnosis (a breeding without a diagnosis counts as "pending").
 * Returns null if the record has no breedings.
 */
export function currentDiagnosis(
  record: ReproductionRecord
): { breeding: Breeding; result: DiagnosisResult } | null {
  if (record.breedings.length === 0) return null;
  const latest = record.breedings.reduce((mostRecent, b) =>
    b.date > mostRecent.date ? b : mostRecent
  );
  const diagnosis = record.diagnoses.find((d) => d.breedingId === latest.id);
  return { breeding: latest, result: diagnosis?.result ?? "pending" };
}

/** Days remaining until the expected calving (negative if the date has already passed). */
export function daysToCalving(expectedIso: string, todayIso: string): number {
  return daysBetween(todayIso, expectedIso);
}

/**
 * The calving forecast in words, from the days {@link daysToCalving} returns:
 * "hoje", "em 1 dia", "em N dias" — or "há N dias" once the date has passed
 * with no parto recorded. Shared by the ficha's forecast card and the
 * Reprodução rows, so the same distance reads the same on both screens.
 */
export function daysToCalvingText(days: number): string {
  if (days === 0) return "hoje";
  if (days === 1) return "em 1 dia";
  if (days === -1) return "há 1 dia";
  return days > 0 ? `em ${days} dias` : `há ${-days} dias`;
}

/**
 * Breedings that still have no diagnosis, most recent first — the ones waiting
 * for the vet. The diagnosis form defaults to the first of this list.
 */
export function breedingsAwaitingDiagnosis(record: ReproductionRecord): Breeding[] {
  const diagnosed = new Set(record.diagnoses.map((d) => d.breedingId));
  return record.breedings
    .filter((b) => !diagnosed.has(b.id))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/**
 * Whether an exam result diagnosed the breeding. Only pregnant or open do: an
 * exam recorded as "pending" could not tell yet, so the cow still awaits the
 * ultrassom — and a pass undone takes that exam along with its breeding.
 */
export function isDiagnosed(result: DiagnosisResult): boolean {
  return result === "pregnant" || result === "open";
}

/**
 * True when a calving was already recorded on or after the breeding date — the
 * pregnancy ended. Without this a "pregnant" diagnosis would keep forecasting a
 * calving that already happened.
 */
export function hasCalvedSince(record: ReproductionRecord, breedingIso: string): boolean {
  return record.calvings.some((c) => c.date >= breedingIso);
}

/**
 * True while the dam carries a calf: her latest breeding was diagnosed pregnant
 * and no calving was recorded since. An older pregnant diagnosis does not
 * count — a newer breeding means that pregnancy is behind her.
 */
export function isPregnantNow(record: ReproductionRecord | undefined): boolean {
  if (!record) return false;
  const current = currentDiagnosis(record);
  if (current === null || current.result !== "pregnant") return false;
  return !hasCalvedSince(record, current.breeding.date);
}

/** What identifies a calf's birth: its brinco and the day it was born. */
export type CalfBirth = Pick<Animal, "earTag" | "birthDate">;

/** "2026-07-09" → "2026-09-07": how a CSV import used to misread a Brazilian date. */
function swapDayMonth(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${year}-${day}-${month}`;
}

/**
 * True when the parto is the one that brought this calf in. The two are linked
 * by the brinco as text, and their dates can disagree: one was corrected and the
 * other was not. A parto less than a gestação away is still this calf's, and so
 * is one dated its birth with day and month exchanged. Further than that it
 * belongs to an older calf that carried the same brinco.
 */
export function isPartoOf(calf: CalfBirth, parto: Calving): boolean {
  if (parto.calfEarTag !== calf.earTag) return false;
  return (
    Math.abs(daysBetween(calf.birthDate, parto.date)) < GESTATION_DAYS ||
    parto.date === swapDayMonth(calf.birthDate)
  );
}

/**
 * True when nothing in the herd is the calf of this parto: no animal carries
 * its brinco, or the one that does was born on the date of another parto
 * (`partos`), which is then its own. A calf's only parto is never lost, even
 * dated another day.
 */
export function partoLostItsCalf(
  parto: Calving,
  holder: Pick<Animal, "birthDate"> | undefined,
  partos: readonly Calving[]
): boolean {
  if (!holder) return true;
  return (
    parto.date !== holder.birthDate &&
    partos.some((p) => p.calfEarTag === parto.calfEarTag && p.date === holder.birthDate)
  );
}

/**
 * The partos, among `partos`, that follow this calf when its brinco or birth
 * date is corrected: the ones that brought it in, minus a stale one it already
 * replaced (see {@link partoLostItsCalf}).
 */
export function partosFollowing<P extends Calving>(calf: CalfBirth, partos: readonly P[]): P[] {
  const named = partos.filter((parto) => isPartoOf(calf, parto));
  return named.filter((parto) => !partoLostItsCalf(parto, calf, named));
}

const byDate = (a: { date: string }, b: { date: string }) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : 0;

/**
 * The herd after a calf's brinco or birth date was corrected from `before` to
 * `after`: its parto takes both, and the weighing of that parto's day (the
 * peso ao nascer) moves to the new birth date, unless a manejo wrote it, which
 * keeps the manejo's day. Mirrors UpdateAnimalUseCase; `animals` already holds
 * the calf as `after`. Without a parto nothing moves.
 */
export function movePartoWithCalf(
  animals: Animal[],
  before: CalfBirth,
  after: CalfBirth,
  manejoWeighingIds: ReadonlySet<number> = new Set()
): Animal[] {
  const following = new Set(
    partosFollowing(
      before,
      animals.flatMap((dam) => dam.reproduction?.calvings ?? [])
    )
  );
  if (following.size === 0) return animals;
  const birthDays = new Set([...following].map((parto) => parto.date));
  return animals.map((animal) => {
    let next = animal;
    const record = animal.reproduction;
    if (record?.calvings.some((parto) => following.has(parto))) {
      const calvings = record.calvings
        .map((parto) =>
          following.has(parto)
            ? { ...parto, calfEarTag: after.earTag, date: after.birthDate }
            : parto
        )
        .sort(byDate);
      next = { ...next, reproduction: { ...record, calvings } };
    }
    if (animal.earTag === after.earTag) {
      // One still in the fila (localOpId) is a manejo's too.
      const fromManejo = (w: Weighing) =>
        w.localOpId !== undefined || (w.id !== undefined && manejoWeighingIds.has(w.id));
      const weighings = animal.weighings
        .map((w) =>
          birthDays.has(w.date) && !fromManejo(w) ? { ...w, date: after.birthDate } : w
        )
        .sort(byDate);
      next = { ...next, weighings };
    }
    return next;
  });
}

/** What became of one breeding: its diagnosis and the calving it still forecasts. */
export interface BreedingOutcome {
  /** "pending" when the breeding has no diagnosis. */
  result: DiagnosisResult;
  diagnosis: PregnancyDiagnosis | null;
  /** Expected calving when pregnant and the dam has not calved since the breeding. */
  expectedCalvingDate: string | null;
}

/**
 * The outcome of one breeding, whichever its position in the record: the
 * diagnosis linked to it (none counts as "pending") and, when pregnant, the
 * calving it forecasts. A calving recorded since the breeding ends the
 * forecast — the pregnancy is over, there is nothing left to expect.
 */
export function breedingOutcome(record: ReproductionRecord, breeding: Breeding): BreedingOutcome {
  const diagnosis = record.diagnoses.find((d) => d.breedingId === breeding.id) ?? null;
  const result = diagnosis?.result ?? "pending";
  const forecasts = result === "pregnant" && !hasCalvedSince(record, breeding.date);
  return {
    result,
    diagnosis,
    expectedCalvingDate: forecasts ? expectedCalvingDate(breeding.date) : null,
  };
}
