/** Result of a browser → API call, with a message that is safe to show the user. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Sends JSON to one of the app's route handlers and normalizes errors. */
export async function apiRequest<T = unknown>(
  url: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = payload as { error?: string; details?: string[] } | null;
      const detail = error?.details?.length ? ` ${error.details.join(" ")}` : "";
      return { ok: false, error: `${error?.error ?? "Request failed."}${detail}` };
    }
    return { ok: true, data: payload as T };
  } catch {
    return { ok: false, error: "Could not reach the server. Check your connection and try again." };
  }
}
