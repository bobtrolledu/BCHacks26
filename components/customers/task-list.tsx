"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api/client";

export interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  dueLabel: string;
  assignedTo: string | null;
}

/** Open follow-up tasks for a customer, each with a "Done" button. */
export function TaskList({ tasks }: { tasks: TaskItem[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function complete(taskId: string) {
    startTransition(async () => {
      const result = await apiRequest(`/api/tasks/${taskId}`, "PATCH", { status: "done" });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Task marked as done.");
      router.refresh();
    });
  }

  return (
    <ul className="flex flex-col gap-2">
      {tasks.map((task) => (
        <li key={task.id} className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-amber-400/30 bg-amber-400/10 p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">{task.title}</p>
            {task.description && <p className="mt-0.5 text-xs text-muted-foreground">{task.description}</p>}
            <p className="mt-1 text-xs text-muted-foreground">{task.dueLabel} · {task.assignedTo ?? "Unassigned"}</p>
          </div>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => complete(task.id)}>
            <Check className="size-3.5" aria-hidden />
            Done
          </Button>
        </li>
      ))}
    </ul>
  );
}
