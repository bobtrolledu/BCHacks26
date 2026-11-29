import { redirect } from "next/navigation";

/** The old Follow-ups list. Its customer–vehicle pairs are now on Insights. */
export default function FollowUpsRedirect(): never {
  redirect("/admin/insights");
}
