/**
 * What deleting animals does to the reproduction records of the farm: the
 * partos that leave the mães. Shared by "Excluir animais" and "Excluir lote e animais".
 */
export function ReproductionPurgeNote({ calvings }: { calvings: number }) {
  if (calvings === 0) return null;
  return (
    <p className="text-sm text-ink-soft">
      {calvings === 1
        ? "Sai também o parto registrado na mãe."
        : `Saem também os ${calvings} partos registrados nas mães.`}
    </p>
  );
}
