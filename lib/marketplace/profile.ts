import { z } from "zod";

export const guestProfileSchema = z.object({
  name: z.string().trim().min(2).max(60),
  needs: z.string().trim().min(10).max(600),
  maxPrice: z.number().int().min(1000).max(500000).nullable(),
  bodyType: z.enum(["sedan", "suv", "truck", "coupe", "convertible", "hatchback", "minivan", "wagon"]).nullable(),
  drivetrain: z.enum(["AWD", "4WD", "FWD", "RWD"]).nullable(),
});

export type GuestProfile = z.infer<typeof guestProfileSchema>;

/** Builds the semantic-search text from a shopper's written needs and filters. */
export function guestProfileEmbeddingText(profile: GuestProfile): string {
  return [
    profile.needs,
    profile.bodyType ? `Preferred vehicle body type: ${profile.bodyType}.` : "",
    profile.drivetrain ? `Preferred drivetrain: ${profile.drivetrain}.` : "",
    profile.maxPrice !== null ? `Maximum budget: $${profile.maxPrice}.` : "",
  ].filter(Boolean).join(" ");
}
