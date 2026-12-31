/**
 * "Timeline" section: birth, weighings, treatments and reproductive events
 * merged in descending date order, with a dot per type.
 */
import type { ReactNode } from "react";
import type { Animal, SemenBull, Treatment } from "@/lib/types";
import { todayISO, formatDate } from "@/lib/domain/dates";
import { formatWeightWithArroba } from "@/lib/domain/weights";
import {
  DIAGNOSIS_RESULT_LABEL,
  BREEDING_TYPE_LABEL,
  INACTIVE_REASON_LABEL,
} from "@/lib/domain/labels";
import { deriveTreatmentStatus } from "@/lib/domain/status";
import { SectionCard } from "@/components/ui/section-card";
import { StatusDot } from "@/components/ui/status-dot";
import { StatusPill } from "@/components/ui/status-pill";
import { bullDisplay } from "@/components/semen/helpers";
import { cn } from "@/lib/utils";

interface TimelineEvent {
  key: string;
  date: string;
  label: string;
  description: ReactNode;
  dot: ReactNode;
}

function ColorDot({ className }: { className: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", className)} />;
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="font-mono">{children}</span>;
}

/** Merges all events of the animal and sorts by descending date. */
function buildEvents(
  animal: Animal,
  treatments: Treatment[],
  semenBulls: SemenBull[]
): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      key: "birth",
      date: animal.birthDate,
      label: "Nascimento",
      description: "Nascimento do animal",
      dot: <ColorDot className="bg-scheduled" />,
    },
  ];

  for (const w of animal.weighings) {
    events.push({
      key: `weighing-${w.date}-${w.weightKg}`,
      date: w.date,
      label: "Pesagem",
      description: <Mono>{formatWeightWithArroba(w.weightKg)}</Mono>,
      dot: <ColorDot className="bg-brand" />,
    });
  }

  for (const t of treatments) {
    const status = deriveTreatmentStatus(t, todayISO());
    events.push({
      key: `treatment-${t.id}`,
      date: t.date,
      label: "Tratamento",
      description: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {t.name}
          <StatusPill status={status} />
        </span>
      ),
      dot: <StatusDot status={status} />,
    });
  }

  const record = animal.reproduction;
  if (record) {
    for (const b of record.breedings) {
      // A registered semen bull reads by name; a herd bull or a semen code by its tag, in mono.
      const bull = bullDisplay(b, semenBulls);
      events.push({
        key: `breeding-${b.id}`,
        date: b.date,
        label: "Cobertura",
        description: (
          <>
            {BREEDING_TYPE_LABEL[b.type]} com touro{" "}
            {bull.href === null ? <Mono>{bull.label}</Mono> : bull.label}
          </>
        ),
        dot: <ColorDot className="bg-fmd" />,
      });
    }
    for (const d of record.diagnoses) {
      events.push({
        key: `diagnosis-${d.breedingId}`,
        date: d.date,
        label: "Diagnóstico",
        description: `Diagnóstico de gestação: ${DIAGNOSIS_RESULT_LABEL[d.result]}${
          d.notes ? ` · ${d.notes}` : ""
        }`,
        dot: <ColorDot className="bg-fmd" />,
      });
    }
    for (const c of record.calvings) {
      events.push({
        key: `calving-${c.id ?? `${c.date}-${c.calfEarTag}`}`,
        date: c.date,
        label: "Parto",
        description: (
          <>
            Nascimento do bezerro <Mono>{c.calfEarTag}</Mono>
          </>
        ),
        dot: <ColorDot className="bg-fmd" />,
      });
    }
  }

  // The animal's last event: when it left the herd and why. Legacy baixas carry
  // no date, so there is no point on the line to place them at.
  if (!animal.active && animal.inactiveDate) {
    const label = animal.inactiveReason
      ? INACTIVE_REASON_LABEL[animal.inactiveReason]
      : "Saída do rebanho";
    events.push({
      key: "baixa",
      date: animal.inactiveDate,
      label: "Baixa",
      description: animal.inactiveNotes ? `${label} — ${animal.inactiveNotes}` : label,
      dot: <ColorDot className="bg-overdue" />,
    });
  }

  return events.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

interface TimelineProps {
  animal: Animal;
  treatments: Treatment[];
  /** The farm's semen bulls, to name the bull of a cobertura that took a dose. */
  semenBulls: SemenBull[];
}

export function Timeline({ animal, treatments, semenBulls }: TimelineProps) {
  const events = buildEvents(animal, treatments, semenBulls);

  return (
    <SectionCard title="Linha do tempo">
      <ol className="relative ml-1 space-y-5 border-l border-hairline pl-5">
        {events.map((event) => (
          <li key={event.key} className="relative">
            <span className="absolute top-1 -left-6 flex rounded-full ring-4 ring-panel">
              {event.dot}
            </span>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-[11px] font-medium tracking-wide text-ink-soft uppercase">
                {event.label}
              </span>
              <span className="font-mono text-xs text-ink-soft">
                {formatDate(event.date)}
              </span>
            </div>
            <div className="mt-0.5 text-sm text-ink">{event.description}</div>
          </li>
        ))}
      </ol>
    </SectionCard>
  );
}
