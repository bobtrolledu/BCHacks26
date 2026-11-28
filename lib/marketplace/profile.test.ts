import { describe, expect, it } from "vitest";
import { buildPreferenceStatements } from "@/lib/portal/statements";
import { shopperEmbeddingText, shopperProfileSchema, toPortalPreferences, type ShopperProfile } from "./profile";

const profile: ShopperProfile = {
  needs: "A comfortable vehicle for winter commuting and weekend trips.",
  maxPrice: 45000,
  bodyType: "suv",
  drivetrain: "AWD",
};

describe("shopperProfileSchema", () => {
  it("accepts a complete shopper profile", () => {
    expect(shopperProfileSchema.safeParse(profile).success).toBe(true);
  });

  it("rejects oversized or invalid preferences", () => {
    expect(shopperProfileSchema.safeParse({ ...profile, needs: "car" }).success).toBe(false);
    expect(shopperProfileSchema.safeParse({ ...profile, maxPrice: 9_000_000 }).success).toBe(false);
    expect(shopperProfileSchema.safeParse({ ...profile, drivetrain: "AWD-ish" }).success).toBe(false);
  });
});

describe("shopperEmbeddingText", () => {
  it("combines the shopper's words with their filters", () => {
    const text = shopperEmbeddingText(profile);
    expect(text).toContain(profile.needs);
    expect(text).toContain("Preferred vehicle body type: suv");
    expect(text).toContain("Maximum budget: $45000");
  });

  it("omits unset filters", () => {
    expect(shopperEmbeddingText({ ...profile, maxPrice: null, bodyType: null, drivetrain: null })).toBe(profile.needs);
  });
});

describe("toPortalPreferences", () => {
  it("maps a shop profile onto the portal's saved form", () => {
    expect(toPortalPreferences(profile)).toMatchObject({ bodyTypes: ["suv"], budgetMax: 45000, needsAwd: true, notes: profile.needs });
  });

  it("keeps a two-wheel-drive choice by writing it into the text, where matching reads it", () => {
    const portal = toPortalPreferences({ ...profile, drivetrain: "RWD" });
    expect(portal.needsAwd).toBe(false);
    expect(buildPreferenceStatements(portal).statements.some((statement) => statement.category === "drivetrain" && statement.normalizedValue === "RWD")).toBe(true);
  });
});
