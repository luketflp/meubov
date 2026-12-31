"use client";

/**
 * "Excluir nascimento": takes off a mãe the parto of a calf that is no longer
 * in the herd. Only the parto goes; she and the rest of her history stay. A
 * calf that is still there is deleted in Rebanho, which takes the parto along.
 */
import { useState } from "react";
import { toast } from "sonner";
import { formatDate } from "@/lib/domain/dates";
import type { Birth } from "@/lib/store/selectors";
import { useHerdStore } from "@/lib/store/useHerdStore";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface DeleteBirthDialogProps {
  birth: Birth | null;
  onOpenChange: (open: boolean) => void;
}

export function DeleteBirthDialog({ birth, onOpenChange }: DeleteBirthDialogProps) {
  const removeCalving = useHerdStore((s) => s.removeCalving);
  const [saving, setSaving] = useState(false);

  // The last birth stays on screen while the dialog closes.
  const [shown, setShown] = useState(birth);
  if (birth !== null && birth !== shown) setShown(birth);
  if (shown === null || shown.dam === null || shown.calvingId === undefined) return null;
  const calfEarTag = shown.calfEarTag;
  const calvingId = shown.calvingId;
  const damEarTag = shown.dam.earTag;

  async function confirm() {
    setSaving(true);
    try {
      if (await removeCalving(damEarTag, calvingId)) {
        toast.success(`Nascimento de ${calfEarTag} excluído`);
      } else {
        toast.error(`${calfEarTag} está no rebanho. Para excluir o bezerro, use a tela Rebanho.`);
      }
    } catch {
      return; // The store already showed the failure.
    } finally {
      setSaving(false);
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={birth !== null} onOpenChange={(open) => !saving && onOpenChange(open)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir o nascimento de {calfEarTag}?</DialogTitle>
          <DialogDescription>
            Sai só o parto de {formatDate(shown.date)} da ficha da mãe {damEarTag}. Ela continua
            no rebanho. Não tem como desfazer.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-ink-soft">
          Se o bezerro só trocou de brinco, não exclua: este é o registro de quem é a mãe dele.
        </p>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 md:min-h-9"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            className="min-h-11 md:min-h-9"
            disabled={saving}
            onClick={() => void confirm()}
          >
            {saving ? "Excluindo…" : "Excluir nascimento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
