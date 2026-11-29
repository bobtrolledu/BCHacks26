import { redirect } from "next/navigation";

/** The old "Today" page. The board is now the manager's home; the proxy normally redirects before this renders. */
export default function AdminHome(): never {
  redirect("/admin/board");
}
