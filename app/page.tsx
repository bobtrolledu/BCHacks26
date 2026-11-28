import { redirect } from "next/navigation";

/** Entry point. Sends everyone to Customer Intelligence until role-based routing exists. */
export default function Home() {
  redirect("/customers");
}
