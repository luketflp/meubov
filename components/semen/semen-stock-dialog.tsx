"use client";

/**
 * "Corrigir estoque": the farmer counts the doses in the botijão and types the
 * number. The app keeps the difference as a dated correction on the bull's page;
 * purchases, coberturas and the cost per dose stay as they are.
 */
import { useState, type FormEvent } from "react";
import { PencilLine } from "lucide-react";
import type { SemenBull } from "@/lib/types";
import { useHerdStore } from "@/lib/store/useHerdStore";
import { useToast } from "@/components/providers/Toasts";
import { dosesLabel } from "@/components/semen/helpers";
import { MonoDoses } from "@/components/semen/stock-pill";
import { useSemenStock } from "@/components/semen/use-semen-stock";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Doses typed as a whole number, zero included; null otherwise. */
function parseCount(text: string): number | null {
  const count = Number(text.trim());
  return text.trim() !== "" && Number.isInteger(count) && count >= 0 ? count : null;
}

/** "Igual ao programa.", "3 doses a menos que no programa." */
function differenceLabel(difference: number): string {
  if (difference === 0) return "Igual ao programa.";
  return `${dosesLabel(Math.abs(difference))} a ${difference < 0 ? "menos" : "mais"} que no programa.`;
}

/** The dialog's body. It mounts on every open, so the count starts blank. */
function StockForm({ bull, onSaved }: { bull: SemenBull; onSaved: () => void }) {
  const adjustSemenStock = useHerdStore((s) => s.adjustSemenStock);
  const { dosesLeft } = useSemenStock();
  const { addToast } = useToast();

  const [count, setCount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const left = dosesLeft(bull.id);
  const counted = parseCount(count);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (counted === null) {
      setError("Informe quantas doses há no botijão.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const saved = await adjustSemenStock(bull.id, {
        counted,
        notes: notes.trim() === "" ? undefined : notes.trim(),
      });
      if (!saved) {
        setError("O estoque mudou em outro aparelho. Confira o número acima e salve de novo.");
        return;
      }
      addToast({
        messageType: "success",
        text: `Estoque de ${bull.name}: ${dosesLabel(counted)}`,
      });
      onSaved();
    } catch {
      // The store already told the farmer; the dialog stays open to try again.
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <div className="rounded-lg border border-hairline bg-surface px-3 py-2.5">
        <p className="text-[11px] font-medium tracking-wide text-ink-soft uppercase">Touro</p>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
          <span className="font-medium text-ink">{bull.name}</span>
          {bull.code ? <span className="font-mono text-ink-soft">{bull.code}</span> : null}
          <span className="ml-auto text-ink-soft">
            <MonoDoses doses={left} className="text-ink" /> no programa
          </span>
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="semen-stock-count">Doses no botijão</Label>
        <Input
          id="semen-stock-count"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={count}
          onChange={(e) => setCount(e.target.value)}
          aria-describedby="semen-stock-difference"
          className="min-h-11 font-mono"
        />
        <p id="semen-stock-difference" className="min-h-5 text-sm text-ink-soft" aria-live="polite">
          {counted === null ? null : differenceLabel(counted - left)}
        </p>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="semen-stock-notes">Observação (opcional)</Label>
        <Input
          id="semen-stock-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ex.: palheta quebrada"
          className="min-h-11"
        />
      </div>

      {error ? (
        <p role="alert" className="text-xs text-overdue">
          {error}
        </p>
      ) : null}

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" className="min-h-11">
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={saving} className="min-h-11">
          {saving ? "Salvando…" : "Corrigir estoque"}
        </Button>
      </DialogFooter>
    </form>
  );
}

interface SemenStockDialogProps {
  bull: SemenBull;
  /** "row" is a pencil beside the stock, "card" spans the phone card, "header" sits among the page's actions. */
  variant: "row" | "card" | "header";
}

export function SemenStockDialog({ bull, variant }: SemenStockDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {variant === "row" ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Corrigir estoque de ${bull.name}`}
            className="size-11 shrink-0 text-ink-soft hover:text-ink md:size-9"
          >
            <PencilLine className="size-4" aria-hidden />
          </Button>
        ) : variant === "card" ? (
          <Button
            variant="outline"
            aria-label={`Corrigir estoque de ${bull.name}`}
            className="mt-2 min-h-11 w-full"
          >
            Corrigir estoque
          </Button>
        ) : (
          <Button variant="outline" className="min-h-11">
            <PencilLine data-icon="inline-start" aria-hidden />
            Corrigir estoque
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Corrigir estoque</DialogTitle>
          <DialogDescription>
            Conte as doses no botijão e digite o número. As compras, as inseminações e o custo por
            dose não mudam.
          </DialogDescription>
        </DialogHeader>

        <StockForm bull={bull} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
