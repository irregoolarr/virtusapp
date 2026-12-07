import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, touchSession } from "@/lib/auth";
import { getSessionTimeoutMinutes } from "@/lib/sessionPolicy";

/**
 * Keep-alive: the browser calls this (at most about once a minute) while the user is actually
 * using the app, so the session stays open. Background refreshes don't call it, so an unattended
 * browser is signed out after the idle timeout set in Settings → Session.
 */
export async function POST(req: NextRequest) {
  const alive = await touchSession(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!alive) return NextResponse.json({ error: "Your session has expired" }, { status: 401 });
  return NextResponse.json({ ok: true, idleTimeoutMinutes: await getSessionTimeoutMinutes() });
}
