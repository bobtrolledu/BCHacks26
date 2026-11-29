/**
 * Retires salesperson accounts after the move to manager-only staff.
 *
 * For every dealership: moves salesperson-owned customers, opportunities, open
 * tasks and unread notifications to the manager when there is exactly one, or
 * lists them for a manager to assign when there is not; then disables each
 * salesperson's sign-in (a reversible Supabase ban). Deletes nothing.
 *
 * Run with: npm run retire:salespeople -- --dry-run   (report only)
 *           npm run retire:salespeople                (apply)
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { retireSalespeople } = await import("@/lib/staff/retire-salespeople");
  const report = await retireSalespeople(createAdminClient(), { dryRun });

  console.log(dryRun ? "Dry run: nothing was changed.\n" : "Done.\n");
  for (const entry of report) {
    const owned = entry.salespersonOwned;
    console.log(`${entry.dealershipName} (${entry.managers} manager${entry.managers === 1 ? "" : "s"})`);
    console.log(`  owned by salespeople: ${owned.customers} customers, ${owned.opportunities} opportunities, ${owned.openTasks} open tasks`);
    if (dryRun) {
      console.log(entry.managers === 1 ? "  would move all of it to the manager" : "  would list all of it for a manager to assign");
      continue;
    }
    const moved = entry.moved;
    console.log(`  moved: ${moved.customers} customers, ${moved.opportunities} opportunities, ${moved.tasks} tasks, ${moved.notifications} notifications`);
    console.log(`  listed for a manager to assign: ${entry.flagged}`);
    console.log(`  sign-in disabled: ${entry.loginsDisabled.join(", ") || "none"}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
