// How long a session may stay idle (Settings → Session), read on every authenticated request, so it
// is cached briefly. Saving the setting clears the cache in this process.
import { eq } from "drizzle-orm";
import { appSettings, db } from "@/db";
import { DEFAULT_SESSION_TIMEOUT_MINUTES, SESSION_TIMEOUT_OPTIONS } from "@/shared/constants";

export const SESSION_POLICY_KEY = "session_policy";
const CACHE_MS = 30_000;

let cached: { minutes: number; at: number } | null = null;

export async function getSessionTimeoutMinutes(): Promise<number> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.minutes;
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, SESSION_POLICY_KEY)).limit(1);
  const stored = Number((row?.value as { idleTimeoutMinutes?: unknown } | undefined)?.idleTimeoutMinutes);
  const minutes = (SESSION_TIMEOUT_OPTIONS as readonly number[]).includes(stored) ? stored : DEFAULT_SESSION_TIMEOUT_MINUTES;
  cached = { minutes, at: Date.now() };
  return minutes;
}

export function clearSessionPolicyCache(): void {
  cached = null;
}
