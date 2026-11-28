import { z } from "zod";
import { BODY_TYPES, DRIVETRAINS } from "@/lib/matching/normalize";

const stringList = z.array(z.string().trim().min(1).max(60)).max(20).default([]);
const optionalMoney = z.number().min(0).max(10_000_000).nullable().default(null);

export const conversationInputSchema = z.object({
  customerId: z.uuid(),
  type: z.enum(["email", "sms", "call", "note"]),
  direction: z.enum(["inbound", "outbound", "internal"]),
  subject: z.string().trim().max(200).optional(),
  content: z.string().trim().min(1, "Enter the conversation text.").max(20_000),
  occurredAt: z.iso.datetime().optional(),
});
export type ConversationInput = z.infer<typeof conversationInputSchema>;

export const alertInputSchema = z
  .object({
    customerId: z.uuid("Choose a customer."),
    makes: stringList,
    models: stringList,
    bodyTypes: z.array(z.enum(BODY_TYPES)).default([]),
    drivetrains: z.array(z.enum(DRIVETRAINS)).default([]),
    budgetMin: optionalMoney,
    budgetMax: optionalMoney,
    mileageMax: z.number().int().min(0).max(1_000_000).nullable().default(null),
    yearMin: z.number().int().min(1980).max(2100).nullable().default(null),
    features: stringList,
    frequency: z.enum(["instant", "daily", "weekly"]).default("instant"),
    notifyCustomer: z.boolean().default(false),
  })
  .refine((alert) => alert.budgetMin === null || alert.budgetMax === null || alert.budgetMin <= alert.budgetMax, {
    message: "Minimum budget cannot be higher than maximum budget.",
    path: ["budgetMin"],
  })
  .refine(
    (alert) =>
      alert.makes.length + alert.models.length + alert.bodyTypes.length + alert.drivetrains.length + alert.features.length > 0 ||
      alert.budgetMax !== null || alert.mileageMax !== null || alert.yearMin !== null,
    { message: "Add at least one preference to watch for.", path: ["makes"] },
  );
export type AlertInput = z.infer<typeof alertInputSchema>;

export const alertUpdateSchema = z.object({ isActive: z.boolean() });

export const opportunityUpdateSchema = z.object({
  status: z.enum(["new", "contacted", "interested", "dismissed", "won", "lost"]),
});
