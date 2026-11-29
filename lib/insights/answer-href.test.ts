import { describe, expect, it } from "vitest";
import { answerHref } from "./answer-href";

const customer = (id: string) => ({ id, name: id, detail: "", bestMatch: null });
const vehicle = (id: string) => ({ id, label: id, detail: "" });

describe("answerHref", () => {
  it("shows a vehicle-demand answer by its vehicles, not its buyers", () => {
    const href = answerHref("/admin/insights", new URLSearchParams(), "vintage cars", {
      about: "vehicles", customers: [customer("c1")], vehicles: [vehicle("v1"), vehicle("v2")],
    });
    const params = new URL(href, "http://x").searchParams;
    expect(params.get("vehicles")).toBe("v1,v2");
    expect(params.get("ids")).toBeNull();
  });

  it("limits a customer answer to the vehicles the question was about", () => {
    const href = answerHref("/admin/insights", new URLSearchParams("show=new&page=3"), "dormant customers for vintage cars", {
      about: "customers", customers: [customer("c1"), customer("c2")], vehicles: [], cardVehicleIds: ["v9"],
    });
    const params = new URL(href, "http://x").searchParams;
    expect(params.get("ids")).toBe("c1,c2");
    expect(params.get("vehicles")).toBe("v9");
    expect(params.get("show")).toBe("new");
    expect(params.get("page")).toBeNull();
  });

  it("shows nothing rather than everything when no vehicle fits", () => {
    const href = answerHref("/admin/insights", new URLSearchParams(), "q", { about: "customers", customers: [customer("c1")], vehicles: [], cardVehicleIds: [] });
    expect(new URL(href, "http://x").searchParams.get("vehicles")).toBe("none");
  });

  it("keeps older saved answers working", () => {
    const href = answerHref("/admin/insights", new URLSearchParams(), "q", { customers: [customer("c1")], vehicles: [vehicle("v1")] });
    const params = new URL(href, "http://x").searchParams;
    expect(params.get("ids")).toBe("c1");
    expect(params.get("vehicles")).toBeNull();
  });

  it("keeps a vague question's reading so cards can say why each car fits, and clears an old one", () => {
    const href = answerHref("/admin/insights", new URLSearchParams("reading=manual:core"), "track car", {
      about: "customers", customers: [customer("c1")], vehicles: [], cardVehicleIds: ["v1"],
      reading: [{ trait: "performance_trim", importance: "core" }],
    });
    expect(new URL(href, "http://x").searchParams.get("reading")).toBe("performance_trim:core");
    const plain = answerHref("/admin/insights", new URLSearchParams("reading=manual:core"), "AWD sedans", { about: "customers", customers: [customer("c1")], vehicles: [] });
    expect(new URL(plain, "http://x").searchParams.get("reading")).toBeNull();
  });
});
