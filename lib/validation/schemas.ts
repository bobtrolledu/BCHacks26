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

const currentYear = new Date().getFullYear();
const csvList = z.union([z.array(z.string()), z.string()]).transform((value) =>
  (Array.isArray(value) ? value : value.split(/[;|]/)).map((item) => item.trim()).filter(Boolean),
);
const blankToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

/** A vehicle as entered in the form or a CSV row. Numbers may arrive as strings. */
export const vehicleInputSchema = z.object({
  stock_number: z.preprocess(blankToUndefined, z.string().trim().max(40).optional()),
  vin: z.preprocess(blankToUndefined, z.string().trim().max(17).optional()),
  year: z.coerce.number().int().min(1980).max(currentYear + 2),
  make: z.string().trim().min(1, "make is required").max(40),
  model: z.string().trim().min(1, "model is required").max(60),
  trim: z.preprocess(blankToUndefined, z.string().trim().max(80).optional()),
  body_type: z.string().trim().min(1, "body_type is required"),
  drivetrain: z.string().trim().min(1, "drivetrain is required"),
  fuel_type: z.string().trim().min(1, "fuel_type is required"),
  transmission: z.preprocess(blankToUndefined, z.string().trim().max(40).optional()),
  engine: z.preprocess(blankToUndefined, z.string().trim().max(80).optional()),
  mileage: z.coerce.number().int().min(0).max(2_000_000),
  price: z.coerce.number().min(0).max(10_000_000),
  exterior_color: z.preprocess(blankToUndefined, z.string().trim().max(40).optional()),
  seats: z.preprocess(blankToUndefined, z.coerce.number().int().min(1).max(15).optional()),
  features: z.preprocess((value) => value ?? [], csvList),
  description: z.preprocess(blankToUndefined, z.string().trim().max(2000).optional()),
});
export type VehicleInput = z.infer<typeof vehicleInputSchema>;

export const vehicleUpdateSchema = z
  .object({
    status: z.enum(["available", "pending", "sold"]).optional(),
    price: z.number().min(0).max(10_000_000).optional(),
  })
  .refine((value) => value.status !== undefined || value.price !== undefined, { message: "Nothing to update." });
