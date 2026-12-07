"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Dialog, TextButton } from "@/components/Dialog";
import { sessionTimeoutLabel } from "@/shared/constants";

/** Last activity in any tab of this browser (shared through localStorage). */
const ACTIVITY_KEY = "virtusms:last-activity";
/** The warning shows this long before the sign-out. */
const WARN_MS = 60_000;
/** Tell the server about activity at most this often (keep-alive). */
const PING_EVERY_MS = 60_000;
/** Write the shared timestamp at most this often while the mouse moves. */
const WRITE_EVERY_MS = 5_000;
const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "touchstart"] as const;

function readLastActivity(): number {
  try {
    return Number(localStorage.getItem(ACTIVITY_KEY)) || 0;
  } catch {
    return 0;
  }
}

/**
 * Signs the user out after the idle timeout set in Settings → Session. Activity in any tab keeps
 * every tab signed in; a warning appears in the middle of the screen one minute before.
 * Data that refreshes by itself does not count as activity.
 */
export function SessionTimeout() {
  const { user, idleTimeoutMinutes, expireSession, logout } = useAuth();
  const [minutes, setMinutes] = useState<number | null>(idleTimeoutMinutes);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const warning = useRef(false);
  const expiring = useRef(false);
  const lastPing = useRef(0);
  const lastWrite = useRef(0);

  useEffect(() => setMinutes(idleTimeoutMinutes), [idleTimeoutMinutes]);

  const ping = useCallback(async () => {
    lastPing.current = Date.now();
    try {
      const res = await fetch("/api/auth/activity", { method: "POST" });
      if (res.ok) {
        const data = (await res.json()) as { idleTimeoutMinutes?: number };
        if (data.idleTimeoutMinutes) setMinutes(data.idleTimeoutMinutes);
      }
      // 401: the session is already gone; AuthProvider signs the user out.
    } catch {
      // offline: try again with the next activity
    }
  }, []);

  const markActive = useCallback(
    (force = false) => {
      const now = Date.now();
      if (force || now - lastWrite.current >= WRITE_EVERY_MS) {
        lastWrite.current = now;
        try {
          localStorage.setItem(ACTIVITY_KEY, String(now));
        } catch {
          // storage blocked: this tab still tracks its own activity through lastWrite
        }
      }
      if (force || now - lastPing.current >= PING_EVERY_MS) void ping();
    },
    [ping]
  );

  useEffect(() => {
    if (!user || !minutes) return;
    expiring.current = false;
    markActive(true); // opening or reloading a page counts as activity

    const onActivity = () => {
      if (!warning.current) markActive();
    };
    // The CM report editor runs in a frame; it reports activity with a message.
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && (e.data as { type?: string } | null)?.type === "cm:activity") onActivity();
    };

    const tick = () => {
      if (expiring.current) return;
      const last = Math.max(readLastActivity(), lastWrite.current);
      const left = minutes * 60_000 - (Date.now() - last);
      if (left <= 0) {
        expiring.current = true;
        warning.current = false;
        setSecondsLeft(null);
        void expireSession(`You were signed out after ${sessionTimeoutLabel(minutes)} without activity. Please sign in again.`);
      } else if (left <= WARN_MS) {
        warning.current = true;
        setSecondsLeft(Math.ceil(left / 1000));
      } else if (warning.current) {
        // "Stay signed in" in another tab
        warning.current = false;
        setSecondsLeft(null);
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };

    ACTIVITY_EVENTS.forEach((t) => window.addEventListener(t, onActivity, { passive: true, capture: true }));
    window.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(tick, 1000);
    return () => {
      ACTIVITY_EVENTS.forEach((t) => window.removeEventListener(t, onActivity, { capture: true }));
      window.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
      warning.current = false;
      setSecondsLeft(null);
    };
  }, [user, minutes, markActive, expireSession]);

  const stay = () => {
    warning.current = false;
    setSecondsLeft(null);
    markActive(true);
  };

  if (!user || secondsLeft === null) return null;
  return (
    <Dialog
      open
      title="Are you still there?"
      onClose={stay}
      width="max-w-md"
      footer={
        <>
          <TextButton onClick={() => void logout()}>Sign out</TextButton>
          <TextButton tone="primary" autoFocus onClick={stay}>
            Stay signed in
          </TextButton>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <Clock className="w-5 h-5 mt-0.5 shrink-0 text-[#1668AC]" />
        <div className="text-[13px] leading-relaxed text-[#2B3036]">
          There has been no activity for a while. For security you will be signed out in{" "}
          <strong className="tabular-nums">{secondsLeft} second{secondsLeft === 1 ? "" : "s"}</strong>.
        </div>
      </div>
    </Dialog>
  );
}
