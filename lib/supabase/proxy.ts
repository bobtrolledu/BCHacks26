import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { CUSTOMER_ACCOUNT_TYPE } from "@/lib/auth/account-type";
import { getPublicEnv } from "@/lib/env/public";
import type { Database } from "@/types/database";

/** Reachable signed out. Anyone already signed in is sent to their own area instead. */
const PUBLIC_PATHS = ["/login", "/signup", "/shop"];

/**
 * Refreshes the Supabase session cookie on every request and performs the
 * auth and role redirects. Real authorization still happens in the data
 * layer (RLS) and in requireUser/requireManager.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const env = getPublicEnv();

  const supabase = createServerClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims.sub);
  const isCustomer = data?.claims.app_metadata?.account_type === CUSTOMER_ACCOUNT_TYPE;
  const { pathname } = request.nextUrl;
  const under = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  const isPublic = PUBLIC_PATHS.some(under);

  const redirectTo = (path: string) => {
    const redirectResponse = NextResponse.redirect(new URL(path, request.url));
    for (const cookie of response.cookies.getAll()) redirectResponse.cookies.set(cookie);
    return redirectResponse;
  };

  if (!signedIn) return isPublic ? response : redirectTo("/login");

  // Customers only ever see the portal; staff never do.
  if (isCustomer) return under("/portal") ? response : redirectTo("/portal");
  if (isPublic || under("/portal")) return redirectTo("/");

  // Role-based redirects happen here, as real HTTP redirects. Doing them while the
  // page streams makes React report a failed Suspense boundary before the browser moves on.
  const isHome = pathname === "/";
  if (isHome || under("/admin")) {
    const { data: user } = await supabase.from("users").select("role").eq("id", data!.claims.sub).maybeSingle();
    if (user && isHome) return redirectTo(user.role === "manager" ? "/admin" : "/customers/matches");
    if (user && user.role !== "manager") return redirectTo("/customers/matches");
  }
  return response;
}
