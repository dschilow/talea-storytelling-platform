import { isAndroidApp } from "../platform/native";

const DONE_FLAG = "talea:auth-redirect-refreshed";

/**
 * Until 2026-12-30 the web server answered a direct visit to /auth with a
 * permanent redirect to an address nobody can reach. Browsers keep such an
 * answer for good and never ask again, so whoever saw it could not sign in
 * even after the server was fixed. Fetching the page once past the cache
 * replaces the kept answer. Without a connection it is tried again next time.
 */
export async function refreshStaleAuthRedirect(): Promise<void> {
  if (isAndroidApp()) return;
  try {
    if (localStorage.getItem(DONE_FLAG)) return;
    const response = await fetch("/auth", { cache: "reload", redirect: "manual" });
    if (response.ok) localStorage.setItem(DONE_FLAG, "1");
  } catch {
    // Offline or storage blocked: nothing is lost, the next start tries again.
  }
}
