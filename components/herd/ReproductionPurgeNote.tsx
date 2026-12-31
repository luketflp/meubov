/**
 * What deleting animals does to the reproduction records of the farm: the
 * partos that leave the mães, and the doses that return to the semen stock.
 * Shared by "Excluir animais" and "Excluir lote e animais".
 */
export function ReproductionPurgeNote({ calvings, doses }: { calvings: number; doses: number }) {
  if (calvings === 0 && doses === 0) return null;
  return (
    <div className="grid gap-1.5 text-sm text-ink-soft">
      {calvings > 0 ? (
        <p>
          {calvings === 1
            ? "Sai também o parto registrado na mãe."
            : `Saem também os ${calvings} partos registrados nas mães.`}
        </p>
      ) : null}
      {doses > 0 ? (
        <p>
          {doses === 1
            ? "1 dose de sêmen volta ao estoque do touro. Se ela foi mesmo usada, corrija o estoque depois."
            : `${doses} doses de sêmen voltam ao estoque dos touros. Se foram mesmo usadas, corrija o estoque depois.`}
        </p>
      ) : null}
    </div>
  );
}
