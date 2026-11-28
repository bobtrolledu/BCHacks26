import type { Enums } from "@/types/database";
import type { UserKey } from "./types";

export const DEMO_DEALERSHIP = { id: "00000000-0000-4000-8000-000000000001", name: "Cascade Auto Group" };
/** A second, tiny dealership used to prove that RLS keeps tenants apart. */
export const OTHER_DEALERSHIP = { id: "00000000-0000-4000-8000-000000000002", name: "Northside Motors" };

export const demoUsers: { key: UserKey; fullName: string; email: string; role: Enums<"user_role"> }[] = [
  { key: "manager", fullName: "Grace Thompson", email: "manager@deadstock.demo", role: "manager" },
  { key: "maya", fullName: "Maya Chen", email: "maya@deadstock.demo", role: "salesperson" },
  { key: "daniel", fullName: "Daniel Okafor", email: "daniel@deadstock.demo", role: "salesperson" },
  { key: "sofia", fullName: "Sofia Ramirez", email: "sofia@deadstock.demo", role: "salesperson" },
];

export const otherDealershipUser = {
  fullName: "Owen Park", email: "manager@northside.demo", role: "manager" as const,
};

/** A customer portal login for the demo, linked to the designed customer with this key. Uses DEMO_USER_PASSWORD like the staff accounts. */
export const DEMO_PORTAL_CUSTOMER = { customerKey: "james", email: "james@deadstock.demo" };
