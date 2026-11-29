"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { UserRoundCog } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { apiRequest } from "@/lib/api/client";

export interface ReviewItem {
  id: string;
  label: string;
  customerId: string | null;
  previousOwner: string | null;
  reason: string;
}

function AssignRow({ item, managers }: { item: ReviewItem; managers: { id: string; fullName: string }[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function assign(ownerId: string) {
    startTransition(async () => {
      const result = await apiRequest(`/api/ownership-reviews/${item.id}`, "PATCH", { ownerId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${item.label} now has an owner.`);
      router.refresh();
    });
  }

  return (
    <li className="flex flex-col gap-2 rounded-md border p-3">
      <div>
        {item.customerId ? <Link href={`/customers/${item.customerId}`} className="text-sm font-medium hover:underline">{item.label}</Link> : <p className="text-sm font-medium">{item.label}</p>}
        <p className="text-xs text-muted-foreground">
          {item.previousOwner ? `Was ${item.previousOwner}'s. ` : ""}{item.reason}.
        </p>
      </div>
      <Select disabled={pending} onValueChange={assign}>
        <SelectTrigger size="sm" className="w-full" aria-label={`Owner for ${item.label}`}>
          <SelectValue placeholder={pending ? "Assigning…" : "Choose an owner"} />
        </SelectTrigger>
        <SelectContent>
          {managers.map((manager) => <SelectItem key={manager.id} value={manager.id}>{manager.fullName}</SelectItem>)}
        </SelectContent>
      </Select>
    </li>
  );
}

/**
 * Shown on the board only while some records from retired salespeople have no
 * owner, because the dealership had several managers to choose from. The
 * manager picks one per record; nothing is assigned automatically.
 */
export function OwnershipReviewNotice({ items, managers }: { items: ReviewItem[]; managers: { id: string; fullName: string }[] }) {
  return (
    <div className="mb-4 flex flex-col gap-2 rounded-md border border-amber-400/30 bg-amber-400/10 p-3 text-sm sm:flex-row sm:items-center">
      <p className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
        <UserRoundCog className="size-4 shrink-0" aria-hidden />
        {items.length === 1 ? "1 record from a former salesperson needs an owner." : `${items.length} records from former salespeople need an owner.`}
      </p>
      <Sheet>
        <SheetTrigger asChild>
          <Button size="sm" variant="outline" className="sm:ml-auto">Assign owners</Button>
        </SheetTrigger>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Records that need an owner</SheetTitle>
            <SheetDescription>These belonged to former salespeople. Your dealership has more than one manager, so choose who takes each one.</SheetDescription>
          </SheetHeader>
          <ul className="flex flex-col gap-3 px-4 pb-4">
            {items.map((item) => <AssignRow key={item.id} item={item} managers={managers} />)}
          </ul>
        </SheetContent>
      </Sheet>
    </div>
  );
}
