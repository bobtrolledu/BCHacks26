import { describe, expect, it } from "vitest";
import { customerMatchesMessage, tierLabel, vehicleArrivalMessage } from "./match-messages";

describe("match notification text", () => {
  it("uses tier words, never raw scores", () => {
    expect(tierLabel(90)).toBe("Strong match");
    expect(tierLabel(80)).toBe("Strong match");
    expect(tierLabel(75)).toBe("Good match");
    expect(tierLabel(40)).toBe("Possible match");
    const message = vehicleArrivalMessage("Rachel Cohen", "2022 BMW M5", 90);
    expect(message.title).toBe("New match for Rachel Cohen");
    expect(message.body).toContain("strong match");
    expect(message.body).not.toMatch(/\d+\/100/);
  });

  it("announces a new customer's matches in one message, best first", () => {
    const message = customerMatchesMessage("Test Buyer", "customer_signed_up", [
      { vehicleLabel: "2022 Porsche 911", score: 86 }, { vehicleLabel: "2020 Porsche 718", score: 75 },
    ]);
    expect(message.title).toBe("New customer Test Buyer has 2 matches in stock");
    expect(message.body).toBe("Best: the 2022 Porsche 911 (strong match).");
  });

  it("words a preference change and a single match", () => {
    const message = customerMatchesMessage("Mei Lin", "preferences_updated", [{ vehicleLabel: "2022 Porsche Taycan", score: 70 }]);
    expect(message.title).toBe("Mei Lin updated what they want and now has 1 match in stock");
    expect(message.body).toContain("good match");
  });
});
