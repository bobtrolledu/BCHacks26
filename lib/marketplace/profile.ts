import { z } from "zod";
import { BODY_TYPES, DRIVETRAINS } from "@/lib/matching/normalize";
import { EMPTY_PREFERENCES, type PortalPreferences } from "@/lib/portal/preferences-form";

/**
 * What a visitor types on the public shop page: their needs in their own words
 * plus three optional filters. It is used for one search and is not stored. To
 * keep it, the visitor creates an account and it becomes their portal profile.
 */
export const shopperProfileSchema = z.object({
  needs: z.string().trim().min(10, "Describe what you need in a sentence or two.").max(600),
  maxPrice: z.number().int().min(1000).max(1_000_000).nullable(),
  bodyType: z.enum(BODY_TYPES).nullable(),
  drivetrain: z.enum(DRIVETRAINS).nullable(),
});

export type ShopperProfile = z.infer<typeof shopperProfileSchema>;

export const EMPTY_SHOPPER_PROFILE: ShopperProfile = { needs: "", maxPrice: null, bodyType: null, drivetrain: null };

/** Where the shop page leaves an unsaved profile for the sign-up flow to pick up (browser session storage). */
export const SHOPPER_DRAFT_KEY = "deadstock-shopper-draft";

/** Text that represents the shopper's needs for semantic (meaning-based) matching. */
export function shopperEmbeddingText(profile: ShopperProfile): string {
  return [
    profile.needs,
    profile.bodyType ? `Preferred vehicle body type: ${profile.bodyType}.` : "",
    profile.drivetrain ? `Preferred drivetrain: ${profile.drivetrain}.` : "",
    profile.maxPrice !== null ? `Maximum budget: $${profile.maxPrice}.` : "",
  ].filter(Boolean).join(" ");
}

/**
 * The same profile in the shape the customer portal saves, so the shop page and
 * the portal share one matching path. All-wheel and four-wheel drive become the
 * portal's "I need all-wheel drive"; a two-wheel-drive choice stays in the text.
 */
export function toPortalPreferences(profile: ShopperProfile): PortalPreferences {
  const allWheel = profile.drivetrain === "AWD" || profile.drivetrain === "4WD";
  return {
    ...EMPTY_PREFERENCES,
    bodyTypes: profile.bodyType ? [profile.bodyType] : [],
    budgetMax: profile.maxPrice,
    needsAwd: allWheel,
    notes: profile.drivetrain && !allWheel ? `${profile.needs} Drivetrain: ${profile.drivetrain}.` : profile.needs,
  };
}
