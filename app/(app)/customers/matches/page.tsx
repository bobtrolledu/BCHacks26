import { redirect } from "next/navigation";

/** The old Follow-ups list. Insights now shows the same customer–vehicle pairs, with open opportunities as a filter. */
export default function FollowUpsRedirect(): never {
  redirect("/admin/insights?show=open");
}
