import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env/public";
import type { Database } from "@/types/database";

const PUBLIC_PATHS = ["/login", "/shop"];
const SIGNED_IN_ONLY_PATHS = ["/login"];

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
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const isSignedInOnly = SIGNED_IN_ONLY_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  const redirectTo = (path: string) => {
    const redirectResponse = NextResponse.redirect(new URL(path, request.url));
    for (const cookie of response.cookies.getAll()) redirectResponse.cookies.set(cookie);
    return redirectResponse;
  };

  if (!signedIn && !isPublic) return redirectTo("/login");
  if (signedIn && isSignedInOnly) return redirectTo("/");

  // Role-based redirects happen here, as real HTTP redirects. Doing them while the
  // page streams makes React report a failed Suspense boundary before the browser moves on.
  const isHome = pathname === "/";
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  if (signedIn && (isHome || isAdmin)) {
    const { data: user } = await supabase.from("users").select("role").eq("id", data!.claims.sub).maybeSingle();
    if (user && isHome) return redirectTo(user.role === "manager" ? "/admin" : "/customers");
    if (user && user.role !== "manager") return redirectTo("/customers");
  }
  return response;
}
