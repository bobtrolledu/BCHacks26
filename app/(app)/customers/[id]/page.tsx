import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Car, Mail, MessageSquare, Phone, StickyNote, type LucideIcon } from "lucide-react";
import { LeadStageSelect } from "@/components/admin/lead-stage-select";
import { CreateOpportunityButton } from "@/components/customers/create-opportunity-button";
import { LogConversationDialog } from "@/components/customers/log-conversation-dialog";
import { PreferenceChip } from "@/components/customers/preference-chip";
import { TaskList } from "@/components/customers/task-list";
import { MatchDetails } from "@/components/inventory/match-details";
import { ScoreBadge, StatusBadge } from "@/components/shared/badges";
import { EmptyState } from "@/components/shared/empty-state";
import { TableSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCustomerDetail, type CustomerDetail } from "@/lib/db/customers";
import { formatDate, formatDateTime, formatMoney, formatNumber, formatRelative, humanize } from "@/lib/format";
import { computeMatches } from "@/lib/matching/run";
import { PREFERENCE_CATEGORY_LABELS, PREFERENCE_CATEGORY_ORDER, preferenceLabel } from "@/lib/preferences";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

export const metadata: Metadata = { title: "Customer profile" };

const CONVERSATION_ICONS: Record<string, LucideIcon> = { email: Mail, sms: MessageSquare, call: Phone, note: StickyNote };
const DIRECTION_LABELS: Record<string, string> = { inbound: "From customer", outbound: "To customer", internal: "Internal note" };

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">{children}</dd>
    </div>
  );
}

function OpenTasks({ customer }: { customer: CustomerDetail }) {
  const open = customer.tasks.filter((task) => task.status === "open");
  if (open.length === 0) return null;
  return (
    <section aria-label="Open follow-up tasks">
      <TaskList
        tasks={open.map((task) => ({
          id: task.id,
          title: task.title,
          description: task.description,
          dueLabel: task.due_at ? `Due ${formatDate(task.due_at)}` : "No due date",
          assignedTo: task.users?.full_name ?? null,
        }))}
      />
    </section>
  );
}

/** The few facts needed before picking up the phone: how to reach them, who owns them, and where they stand. */
function Overview({ customer }: { customer: CustomerDetail }) {
  const profile = customer.customer_profiles;
  const name = `${customer.first_name} ${customer.last_name}`;
  return (
    <Card>
      <CardContent>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Fact label="Contact">
            {customer.email ?? "No email"}
            <span className="block text-muted-foreground">{customer.phone ?? "No phone"}</span>
          </Fact>
          <Fact label="Salesperson">{customer.users?.full_name ?? "Unassigned"}</Fact>
          <Fact label="Last contact">{formatRelative(customer.last_contacted_at)}</Fact>
          <Fact label="Ready to buy">
            <StatusBadge value={profile?.purchase_intent} />
            {profile?.purchase_timeline && <span className="ml-2 text-muted-foreground">{profile.purchase_timeline}</span>}
          </Fact>
          <Fact label="Stage"><LeadStageSelect customerId={customer.id} stage={customer.lead_status} customerName={name} /></Fact>
        </dl>
      </CardContent>
    </Card>
  );
}

function ProfilePanel({ customer }: { customer: CustomerDetail }) {
  const profile = customer.customer_profiles;
  const active = customer.customer_preferences.filter((preference) => preference.is_active);
  const superseded = customer.customer_preferences.filter((preference) => !preference.is_active);
  const groups = PREFERENCE_CATEGORY_ORDER
    .map((category) => ({ category, items: active.filter((preference) => preference.category === category) }))
    .filter((group) => group.items.length > 0);

  const toChip = (preference: CustomerDetail["customer_preferences"][number]) => ({
    id: preference.id,
    label: preferenceLabel(preference),
    excluded: preference.polarity === "exclude",
    quote: preference.evidence_quote,
    statedLabel: `Stated ${formatDate(preference.stated_at)}`,
    confidencePercent: Math.round(preference.confidence * 100),
    sourceLabel: preference.source === "ai" ? "Extracted by AI" : preference.source === "manual" ? "Entered manually" : "Demo data",
    conversationId: preference.conversation_id,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Customer profile</CardTitle>
        <CardDescription>
          Built from what the customer said. Click any preference to see the words it came from.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <p className="text-sm">{profile?.summary ?? "No profile has been generated yet."}</p>

        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Fact label="Budget">
            {profile?.budget_max != null ? `Up to ${formatMoney(profile.budget_max)}` : "Not stated"}
          </Fact>
          <Fact label="Trade-in">{profile?.trade_in == null ? "Not stated" : profile.trade_in ? "Yes" : "No"}</Fact>
          <Fact label="Profile updated">{profile ? formatDate(profile.generated_at) : "—"}</Fact>
        </dl>

        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This customer has not stated any specific vehicle preferences yet.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((group) => (
              <div key={group.category} className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-3">
                <p className="w-40 shrink-0 pt-0.5 text-xs text-muted-foreground">{PREFERENCE_CATEGORY_LABELS[group.category]}</p>
                <div className="flex flex-wrap gap-1.5">
                  {group.items.map((preference) => (
                    <PreferenceChip key={preference.id} preference={toChip(preference)} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {superseded.length > 0 && (
          <div className="rounded-md border border-amber-400/30 bg-amber-400/10 p-3">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Changed over time</p>
            <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">
              The customer said these earlier and later changed their mind. The most recent statement is used.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {superseded.map((preference) => (
                <span key={preference.id} className="line-through decoration-amber-700/60">
                  <PreferenceChip preference={toChip(preference)} />
                </span>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

async function Recommendations({ customer }: { customer: CustomerDetail }) {
  const supabase = await createClient();
  const matches = await computeMatches(supabase, { customerId: customer.id });
  const conversationDates = new Map(customer.conversations.map((conversation) => [conversation.id, conversation.occurred_at]));
  const opportunityByVehicle = new Map(customer.opportunities.map((opportunity) => [opportunity.vehicles.id, opportunity]));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Vehicle recommendations</CardTitle>
        <CardDescription>Inventory that fits what this customer asked for, with the evidence behind each match.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {matches.length === 0 ? (
          <EmptyState
            icon={Car}
            title="No matching vehicles right now"
            description={
              customer.status === "purchased"
                ? "This customer has already purchased, so no vehicles are recommended."
                : "When inventory fits this customer's stated preferences, it will appear here."
            }
          />
        ) : (
          matches.map((match) => {
            const opportunity = opportunityByVehicle.get(match.vehicle.id);
            return (
              <div key={match.vehicle.id} className="rounded-lg border p-4">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{match.vehicle.label} {match.vehicle.trim}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatMoney(match.vehicle.price)} · {formatNumber(match.vehicle.mileage)} km · {match.vehicle.drivetrain}
                    </p>
                  </div>
                  <ScoreBadge score={match.result.score} />
                </div>
                <MatchDetails
                  result={match.result}
                  sourceFor={(conversationId) => `Conversation on ${formatDate(conversationDates.get(conversationId))}`}
                />
                <div className="mt-3 flex justify-end">
                  {opportunity
                    ? <StatusBadge value={opportunity.status} label={`Opportunity: ${humanize(opportunity.status).toLowerCase()}`} />
                    : <CreateOpportunityButton customerId={customer.id} vehicleId={match.vehicle.id} />}
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

function Timeline({ customer }: { customer: CustomerDetail }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>Conversation history</CardTitle>
          <CardDescription>Original messages, newest first. These records are never altered.</CardDescription>
        </div>
        <LogConversationDialog customerId={customer.id} />
      </CardHeader>
      <CardContent>
        {customer.conversations.length === 0 ? (
          <EmptyState icon={MessageSquare} title="No conversations yet" description="Log a call, email or text to start this customer's history." />
        ) : (
          <ol className="flex flex-col gap-4">
            {customer.conversations.map((conversation) => {
              const Icon = CONVERSATION_ICONS[conversation.type] ?? MessageSquare;
              return (
                <li key={conversation.id} id={`conversation-${conversation.id}`} className="scroll-mt-20 rounded-lg border p-4 target:ring-2 target:ring-ring">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Icon className="size-4" aria-hidden />
                    <span className="font-medium text-foreground">{humanize(conversation.type === "sms" ? "text message" : conversation.type)}</span>
                    <Badge variant="outline">{DIRECTION_LABELS[conversation.direction]}</Badge>
                    <span>{formatDateTime(conversation.occurred_at)}</span>
                    {conversation.users?.full_name && <span>· {conversation.users.full_name}</span>}
                    <span>· Source: {conversation.source === "seed" ? "demo data" : conversation.source === "csv" ? "CSV import" : "entered manually"}</span>
                  </div>
                  {conversation.subject && <p className="mt-2 text-sm font-medium">{conversation.subject}</p>}
                  <p className="mt-2 whitespace-pre-wrap text-sm">{conversation.content}</p>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

async function CustomerProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const customer = await getCustomerDetail(supabase, id);
  if (!customer) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-3xl font-medium uppercase tracking-wide text-primary">
          {customer.first_name} {customer.last_name}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Customer since {formatDate(customer.created_at)}</p>
      </div>
      <OpenTasks customer={customer} />
      <Overview customer={customer} />
      <div className="grid gap-6 xl:grid-cols-2">
        <ProfilePanel customer={customer} />
        <Suspense fallback={<TableSkeleton rows={3} />}>
          <Recommendations customer={customer} />
        </Suspense>
      </div>
      <Timeline customer={customer} />
    </div>
  );
}

export default function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  return (
    <>
      <Link href="/customers" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        All customers
      </Link>
      <Suspense fallback={<TableSkeleton />}>
        <CustomerProfile params={params} />
      </Suspense>
    </>
  );
}
