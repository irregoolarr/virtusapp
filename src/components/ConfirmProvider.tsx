"use client";

import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog, TextButton } from "@/components/Dialog";

export interface ConfirmOptions {
  title?: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger: deleting or other things that can't be undone. */
  tone?: "primary" | "danger";
}

type Ask = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask>(async () => false);

/**
 * Asks for confirmation in a window in the middle of the screen (instead of the browser's own
 * confirm box): `if (!(await confirm({ message: "Delete …?" }))) return;`
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [asking, setAsking] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback<Ask>(
    (options) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false); // a second question replaces an unanswered one
        resolver.current = resolve;
        setAsking(options);
      }),
    []
  );

  const answer = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setAsking(null);
  };

  const danger = asking?.tone === "danger";
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog
        open={asking !== null}
        title={asking?.title ?? "Please confirm"}
        onClose={() => answer(false)}
        width="max-w-md"
        footer={
          <>
            <TextButton onClick={() => answer(false)}>{asking?.cancelLabel ?? "Cancel"}</TextButton>
            <TextButton tone={danger ? "danger" : "primary"} autoFocus onClick={() => answer(true)}>
              {asking?.confirmLabel ?? "OK"}
            </TextButton>
          </>
        }
      >
        <div className="flex items-start gap-3">
          {danger && <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 text-[#B42318]" />}
          <div className="whitespace-pre-line text-[13px] leading-relaxed text-[#2B3036]">{asking?.message}</div>
        </div>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);
