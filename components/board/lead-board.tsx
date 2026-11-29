"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";
import { LeadStageSelect } from "@/components/admin/lead-stage-select";
import { StatusBadge } from "@/components/shared/badges";
import { apiRequest } from "@/lib/api/client";
import { BOARD_STAGES, LEAD_STAGE_LABELS } from "@/lib/leads";
import { cn } from "@/lib/utils";
import type { Enums } from "@/types/database";

type Stage = Enums<"lead_status">;

/** What a board card shows. Built on the server from the lead query. */
export interface BoardLead {
  id: string;
  name: string;
  stage: Stage;
  intent: Enums<"intent_level"> | null;
  interest: string;
  bestMatch: string | null;
  otherMatches: number;
  nextAction: string | null;
  lastContactLabel: string;
}

function CardBody({ lead }: { lead: BoardLead }) {
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <Link href={`/customers/${lead.id}`} className="text-sm font-medium hover:underline" onPointerDown={(event) => event.stopPropagation()}>
          {lead.name}
        </Link>
        <StatusBadge value={lead.intent} />
      </div>
      <p className="line-clamp-2 text-xs text-muted-foreground">{lead.interest}</p>
      <dl className="space-y-0.5 text-xs">
        <div className="flex gap-1">
          <dt className="text-muted-foreground">Match:</dt>
          <dd>{lead.bestMatch ?? "None yet"}{lead.otherMatches > 0 && <span className="text-muted-foreground"> +{lead.otherMatches}</span>}</dd>
        </div>
        <div className="flex gap-1"><dt className="text-muted-foreground">Next:</dt><dd>{lead.nextAction ?? "Nothing scheduled"}</dd></div>
        <div className="flex gap-1"><dt className="text-muted-foreground">Contact:</dt><dd>{lead.lastContactLabel}</dd></div>
      </dl>
    </>
  );
}

function LeadCard({ lead }: { lead: BoardLead }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, data: { lead } });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-roledescription="Draggable lead"
      aria-label={`${lead.name}, ${LEAD_STAGE_LABELS[lead.stage]}. Press space to pick up and move with the arrow keys.`}
      className={cn(
        "flex cursor-grab touch-manipulation select-none flex-col gap-2 rounded-md border bg-card p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
    >
      <CardBody lead={lead} />
      {/* The dropdown is the fallback for anyone who cannot drag. */}
      <div onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
        <LeadStageSelect customerId={lead.id} stage={lead.stage} customerName={lead.name} />
      </div>
    </li>
  );
}

function Column({ stage, leads }: { stage: Stage; leads: BoardLead[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <section
      ref={setNodeRef}
      aria-label={LEAD_STAGE_LABELS[stage]}
      className={cn(
        "flex w-72 shrink-0 flex-col rounded-lg bg-muted/50 p-2 transition-colors",
        isOver && "bg-primary/15 ring-2 ring-primary/60",
      )}
    >
      <h2 className="flex items-center justify-between px-2 py-1.5 text-sm font-medium">
        {LEAD_STAGE_LABELS[stage]}
        <span className="rounded-full bg-background px-2 text-xs tabular-nums text-muted-foreground">{leads.length}</span>
      </h2>
      <ul className="flex min-h-24 flex-col gap-2">
        {leads.length === 0 && <li className="px-2 py-6 text-center text-xs text-muted-foreground">Drop a lead here</li>}
        {leads.map((lead) => <LeadCard key={lead.id} lead={lead} />)}
      </ul>
    </section>
  );
}

/**
 * The pipeline as columns. Dragging a card to another column changes the
 * lead's stage at once and saves it; if saving fails the card goes back and
 * the reason is shown. Keyboard users can pick a card up with space and move
 * it with the arrow keys, or use the stage dropdown on the card.
 */
export function LeadBoard({ initialLeads }: { initialLeads: BoardLead[] }) {
  const router = useRouter();
  const [leads, setLeads] = useState(initialLeads);
  const [synced, setSynced] = useState(initialLeads);
  const [active, setActive] = useState<BoardLead | null>(null);
  const [, startTransition] = useTransition();
  const dndId = useId();

  // New data from the server (after a save, a dropdown change or a search) replaces the local copy.
  if (initialLeads !== synced) {
    setSynced(initialLeads);
    setLeads(initialLeads);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // A short press starts a drag on touch screens, so swiping still scrolls the board.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const moveTo = (id: string, stage: Stage) => setLeads((current) => current.map((lead) => (lead.id === id ? { ...lead, stage } : lead)));

  function onDragStart(event: DragStartEvent) {
    setActive((event.active.data.current?.lead as BoardLead | undefined) ?? null);
  }

  function onDragEnd(event: DragEndEvent) {
    setActive(null);
    const lead = leads.find((item) => item.id === event.active.id);
    const stage = event.over?.id as Stage | undefined;
    if (!lead || !stage || stage === lead.stage) return;

    const previous = lead.stage;
    moveTo(lead.id, stage);
    startTransition(async () => {
      const result = await apiRequest(`/api/customers/${lead.id}/lead-status`, "PATCH", { leadStatus: stage });
      if (!result.ok) {
        moveTo(lead.id, previous);
        toast.error(`Could not move ${lead.name}: ${result.error}`);
        return;
      }
      toast.success(`${lead.name} moved to ${LEAD_STAGE_LABELS[stage]}.`);
      router.refresh();
    });
  }

  return (
    <DndContext
      // dnd-kit numbers its accessibility ids with a module counter, which differs between server and browser; React's id matches on both.
      id={dndId}
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
      accessibility={{
        announcements: {
          onDragStart: ({ active: item }) => `Picked up ${(item.data.current?.lead as BoardLead | undefined)?.name ?? "lead"}.`,
          onDragOver: ({ over }) => (over ? `Over ${LEAD_STAGE_LABELS[over.id as Stage]}.` : "Not over a stage."),
          onDragEnd: ({ active: item, over }) =>
            over ? `Moved ${(item.data.current?.lead as BoardLead | undefined)?.name ?? "lead"} to ${LEAD_STAGE_LABELS[over.id as Stage]}.` : "Dropped outside a stage. Nothing changed.",
          onDragCancel: () => "Move cancelled. Nothing changed.",
        },
      }}
    >
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:px-0">
        {BOARD_STAGES.map((stage) => <Column key={stage} stage={stage} leads={leads.filter((lead) => lead.stage === stage)} />)}
      </div>
      <DragOverlay>
        {active && (
          <div className="flex w-68 rotate-2 scale-105 cursor-grabbing flex-col gap-2 rounded-md border border-primary/60 bg-card p-3 shadow-xl">
            <CardBody lead={active} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
