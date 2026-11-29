import { UserX } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";

/** Shown when a portal login has no customer record behind it, for example after the dealership removed it. */
export function AccountNotLinked() {
  return (
    <EmptyState
      icon={UserX}
      title="We could not find your customer record"
      description="Your login works, but it is no longer linked to a dealership. Please contact the dealership to have it restored."
    />
  );
}
