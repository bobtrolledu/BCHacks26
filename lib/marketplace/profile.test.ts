import { describe, expect, it } from "vitest";
import { guestProfileEmbeddingText, guestProfileSchema, type GuestProfile } from "./profile";

const validProfile: GuestProfile = {
  name: "Riley",
  needs: "A comfortable vehicle for winter commuting and weekend trips.",
  maxPrice: 45000,
  bodyType: "suv",
  drivetrain: "AWD",
};

describe("guestProfileSchema", () => {
  it("accepts a complete public shopper profile", () => {
    expect(guestProfileSchema.safeParse(validProfile).success).toBe(true);
  });

  it("rejects oversized or invalid preferences", () => {
    expect(guestProfileSchema.safeParse({ ...validProfile, needs: "car" }).success).toBe(false);
    expect(guestProfileSchema.safeParse({ ...validProfile, maxPrice: 900000 }).success).toBe(false);
    expect(guestProfileSchema.safeParse({ ...validProfile, drivetrain: "AWD-ish" }).success).toBe(false);
  });
});

describe("guestProfileEmbeddingText", () => {
  it("combines semantic needs with concrete constraints without including the shopper name", () => {
    const text = guestProfileEmbeddingText(validProfile);
    expect(text).toContain(validProfile.needs);
    expect(text).toContain("Preferred vehicle body type: suv");
    expect(text).toContain("Preferred drivetrain: AWD");
    expect(text).toContain("Maximum budget: $45000");
    expect(text).not.toContain(validProfile.name);
  });

  it("omits unset filters", () => {
    const text = guestProfileEmbeddingText({ ...validProfile, maxPrice: null, bodyType: null, drivetrain: null });
    expect(text).toBe(validProfile.needs);
  });
});
